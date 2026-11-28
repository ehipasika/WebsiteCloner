import fs from "node:fs";
import path from "node:path";

import { fetchNotionPageList, fetchNotionPostContent } from "./notion-client";
import type { NotionPageRecord } from "./notion-client";
import {
  BLOG_PRIMARY_CATEGORIES,
  getNotionConfig,
  NOTION_INDEX_PATH,
  NOTION_POSTS_DIR,
} from "./notion-config";
import { renderNotionBlocks } from "./notion-renderer";
import type {
  BacklinkItem,
  NoteCategory,
  NoteDetail,
  NotesSourceInfo,
  NoteSummary,
  NotionBlockNode,
  SyncedNotionIndex,
  SyncedNotionPost,
} from "./types";

const DEFAULT_CATEGORY = "随笔";
const LIVE_INDEX_TTL_MS = 60_000;
const LIVE_POST_TTL_MS = 60_000;

interface LiveIndexCache {
  timestamp: number;
  pages: NotionPageRecord[];
  categories: NoteCategory[];
  bySlug: Map<string, NotionPageRecord>;
  byPageId: Map<string, NotionPageRecord>;
}

interface LivePostCacheEntry {
  timestamp: number;
  detail: NoteDetail;
}

let liveIndexCache: LiveIndexCache | null = null;
const livePostCache = new Map<string, LivePostCacheEntry>();

export function clearNotionLiveCache(): void {
  liveIndexCache = null;
  livePostCache.clear();
}

function buildCategories(posts: NoteSummary[]): NoteCategory[] {
  const counts = new Map<string, number>();
  for (const primary of BLOG_PRIMARY_CATEGORIES) {
    counts.set(primary, 0);
  }
  for (const post of posts) {
    counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
  }

  const primaryOrder = new Map<string, number>(
    BLOG_PRIMARY_CATEGORIES.map((name, idx) => [name, idx]),
  );

  return [...counts.entries()]
    .sort((a, b) => {
      const aPrimary = primaryOrder.get(a[0]);
      const bPrimary = primaryOrder.get(b[0]);
      if (aPrimary !== undefined && bPrimary !== undefined) return aPrimary - bPrimary;
      if (aPrimary !== undefined) return -1;
      if (bPrimary !== undefined) return 1;
      if (a[0] === DEFAULT_CATEGORY && b[0] !== DEFAULT_CATEGORY) return 1;
      if (b[0] === DEFAULT_CATEGORY && a[0] !== DEFAULT_CATEGORY) return -1;
      return a[0].localeCompare(b[0], "zh-CN");
    })
    .map(([name, count]) => ({ name, count }));
}

function readSyncedIndex(): SyncedNotionIndex | null {
  if (!fs.existsSync(NOTION_INDEX_PATH)) return null;
  try {
    const raw = fs.readFileSync(NOTION_INDEX_PATH, "utf-8");
    const parsed = JSON.parse(raw) as SyncedNotionIndex;
    if (!parsed || !Array.isArray(parsed.posts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function readSyncedPost(slug: string): SyncedNotionPost | null {
  const safeName = `${slug}.json`;
  const filePath = path.join(NOTION_POSTS_DIR, safeName);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw) as SyncedNotionPost;
  } catch {
    return null;
  }
}

export function getSyncedNotionSnapshot(): {
  source: NotesSourceInfo;
  notes: NoteSummary[];
  categories: NoteCategory[];
} | null {
  const index = readSyncedIndex();
  if (!index) return null;

  return {
    source: {
      mode: "notion-synced",
      vaultRoot: NOTION_POSTS_DIR,
      notesRoot: NOTION_POSTS_DIR,
      syncedAt: index.syncedAt,
    },
    notes: index.posts,
    categories: index.categories.length > 0 ? index.categories : buildCategories(index.posts),
  };
}

export async function getSyncedNotionDetailBySlug(rawSlug: string): Promise<NoteDetail | null> {
  const index = readSyncedIndex();
  if (!index) return null;

  const decoded = decodeURIComponent(rawSlug).trim().toLowerCase();
  const matchedSummary = index.posts.find((p) => p.slug.toLowerCase() === decoded);
  if (!matchedSummary) return null;

  const post = readSyncedPost(matchedSummary.slug);
  if (!post) return null;

  const byPageId = new Map<string, NoteSummary>();
  for (const item of index.posts) {
    if (item.notionPageId) {
      byPageId.set(item.notionPageId.toLowerCase(), item);
    }
  }

  const { html, toc } = await renderNotionBlocks(post.blocks, {
    resolvePageMention: (pageId) => {
      const target = byPageId.get(pageId.toLowerCase());
      return target ? { slug: target.slug, title: target.title } : null;
    },
    resolveMediaUrl: (block: NotionBlockNode) => block.media?.localPath ?? block.media?.url ?? null,
  });

  // Compute backlinks across synced posts
  const backlinks: BacklinkItem[] = [];
  const currentPageId = post.meta.notionPageId?.toLowerCase();
  if (currentPageId) {
    for (const candidate of index.posts) {
      if (candidate.slug === post.meta.slug) continue;
      const other = readSyncedPost(candidate.slug);
      if (other?.outboundPageIds?.some((id) => id.toLowerCase() === currentPageId)) {
        backlinks.push({
          slug: candidate.slug,
          title: candidate.title,
          date: candidate.date,
        });
      }
    }
  }

  const currentIndex = index.posts.findIndex((p) => p.slug === matchedSummary.slug);
  const prev = currentIndex > 0 ? index.posts[currentIndex - 1] : null;
  const next =
    currentIndex >= 0 && currentIndex < index.posts.length - 1
      ? index.posts[currentIndex + 1]
      : null;

  return {
    meta: post.meta,
    html,
    toc,
    backlinks,
    prev: prev ? { slug: prev.slug, title: prev.title } : null,
    next: next ? { slug: next.slug, title: next.title } : null,
  };
}

async function getLiveIndex(): Promise<LiveIndexCache> {
  if (liveIndexCache && Date.now() - liveIndexCache.timestamp < LIVE_INDEX_TTL_MS) {
    return liveIndexCache;
  }

  const config = getNotionConfig();
  const { pages } = await fetchNotionPageList(config);
  const summaries = pages.map((p) => p.summary);
  const categories = buildCategories(summaries);

  const bySlug = new Map<string, NotionPageRecord>();
  const byPageId = new Map<string, NotionPageRecord>();
  for (const page of pages) {
    bySlug.set(page.summary.slug.toLowerCase(), page);
    byPageId.set(page.pageId.toLowerCase(), page);
  }

  liveIndexCache = {
    timestamp: Date.now(),
    pages,
    categories,
    bySlug,
    byPageId,
  };
  return liveIndexCache;
}

export async function getLiveNotionSnapshot(): Promise<{
  source: NotesSourceInfo;
  notes: NoteSummary[];
  categories: NoteCategory[];
}> {
  const index = await getLiveIndex();
  return {
    source: {
      mode: "notion-live",
      vaultRoot: "notion",
      notesRoot: "notion",
    },
    notes: index.pages.map((p) => p.summary),
    categories: index.categories,
  };
}

export async function getLiveNotionDetailBySlug(rawSlug: string): Promise<NoteDetail | null> {
  const decoded = decodeURIComponent(rawSlug).trim().toLowerCase();
  const cached = livePostCache.get(decoded);
  if (cached && Date.now() - cached.timestamp < LIVE_POST_TTL_MS) {
    return cached.detail;
  }

  const config = getNotionConfig();
  if (!config.token) return null;

  const index = await getLiveIndex();
  const pageRecord = index.bySlug.get(decoded);
  if (!pageRecord) return null;

  const fetched = await fetchNotionPostContent(config.token, pageRecord);

  const { html, toc } = await renderNotionBlocks(fetched.blocks, {
    resolvePageMention: (pageId) => {
      const target = index.byPageId.get(pageId.toLowerCase());
      return target ? { slug: target.summary.slug, title: target.summary.title } : null;
    },
    resolveMediaUrl: (block: NotionBlockNode) => {
      if (!block.media) return null;
      if (block.media.sourceType === "file" || block.type === "image") {
        return `/api/notion/media?blockId=${encodeURIComponent(block.id)}`;
      }
      return block.media.url;
    },
  });

  const currentIndex = index.pages.findIndex(
    (p) => p.summary.slug === pageRecord.summary.slug,
  );
  const prev = currentIndex > 0 ? index.pages[currentIndex - 1] : null;
  const next =
    currentIndex >= 0 && currentIndex < index.pages.length - 1
      ? index.pages[currentIndex + 1]
      : null;

  const detail: NoteDetail = {
    meta: fetched.summary,
    html,
    toc,
    backlinks: [],
    prev: prev ? { slug: prev.summary.slug, title: prev.summary.title } : null,
    next: next ? { slug: next.summary.slug, title: next.summary.title } : null,
  };

  livePostCache.set(decoded, { timestamp: Date.now(), detail });
  return detail;
}
