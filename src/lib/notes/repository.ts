import fs from "node:fs";
import path from "node:path";

import matter from "gray-matter";

import { getPublishMode, isPathInside, resolveNotesSource } from "./config";
import { renderObsidianMarkdown } from "./markdown";
import {
  getNotionConfig,
  hasNotionCredentials,
  hasSyncedNotionContent,
} from "./notion-config";
import {
  getLiveNotionDetailBySlug,
  getLiveNotionSnapshot,
  getSyncedNotionDetailBySlug,
  getSyncedNotionSnapshot,
} from "./notion-repository";
import { assignShortCodes, getNoteShortCode } from "./short-link";
import type {
  BacklinkItem,
  NoteCategory,
  NoteDetail,
  NotesSourceInfo,
  NoteSummary,
} from "./types";

interface IndexedNote {
  summary: NoteSummary;
  absolutePath: string;
  body: string;
  outboundTargets: string[];
  aliases: string[];
}

interface VaultSnapshot {
  timestamp: number;
  source: NotesSourceInfo;
  notes: IndexedNote[];
  categories: NoteCategory[];
  bySlug: Map<string, IndexedNote>;
  wikilinkLookup: Map<string, IndexedNote>;
  assetByRelPath: Map<string, string>;
  assetByBasename: Map<string, string>;
  backlinksBySlug: Map<string, BacklinkItem[]>;
}

const IGNORED_DIRS = new Set([
  ".obsidian",
  ".git",
  ".trash",
  ".stfolder",
  "node_modules",
]);

const ASSET_ONLY_DIRS = new Set([
  "assets",
  "attachments",
  "images",
  "img",
  "media",
  "files",
]);

const WRAPPER_BLOG_DIRS = new Set(["我的博客", "blog", "posts", "notes"]);
const DEFAULT_CATEGORY = "随笔";

const SNAPSHOT_TTL_MS = 2000;
let cachedSnapshot: VaultSnapshot | null = null;

function toPosix(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

function normalizeLookupKey(value: string): string {
  return value.trim().replace(/\.md$/i, "").toLowerCase();
}

function formatDate(value: unknown, fallbackDate: Date): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = new Date(value.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    const isoLike = /^\d{4}-\d{2}-\d{2}/.exec(value.trim());
    if (isoLike) return isoLike[0];
  }
  return fallbackDate.toISOString().slice(0, 10);
}

function parseStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item).trim().replace(/^#/, ""))
      .filter(Boolean);
  }
  if (typeof value === "string" && value.trim().length > 0) {
    return value
      .split(/[,\s]+/)
      .map((item) => item.trim().replace(/^#/, ""))
      .filter(Boolean);
  }
  return [];
}

function stripFencedCode(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, "");
}

function extractInlineTags(markdown: string): string[] {
  const withoutCode = stripFencedCode(markdown);
  const tags = new Set<string>();
  const regex = /(?:^|[\s(])#([\p{L}\p{N}_/-]+)/gu;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(withoutCode)) !== null) {
    const tag = match[1]?.trim();
    if (tag && !/^\d+$/.test(tag)) {
      tags.add(tag);
    }
  }
  return [...tags];
}

function extractOutboundWikilinks(markdown: string): string[] {
  const withoutCode = stripFencedCode(markdown);
  const targets = new Set<string>();
  const regex = /(?<!!)\[\[([^[\]\n]+)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(withoutCode)) !== null) {
    const raw = match[1]?.split("|")[0]?.split("#")[0]?.trim();
    if (raw) targets.add(raw);
  }
  return [...targets];
}

function extractSummary(markdown: string): string {
  const cleaned = stripFencedCode(markdown)
    .replace(/^\s*#+\s+.*$/gm, "")
    .replace(/^\s*>\s*\[![^\]]+\].*$/gm, "")
    .replace(/!\[\[[^\]]+\]\]/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/==([^=]+)==/g, "$1")
    .replace(/[*_`~>#]/g, "")
    .replace(/\$\$[\s\S]*?\$\$/g, "")
    .replace(/\$[^$\n]+\$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= 140) return cleaned;
  return `${cleaned.slice(0, 140).trim()}…`;
}

function estimateReadingTime(markdown: string): number {
  const plain = stripFencedCode(markdown);
  const cjkChars = (plain.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) ?? []).length;
  const latinWords = (plain.replace(/[\u4e00-\u9fff\u3040-\u30ff]/g, " ").match(/\b\w+\b/g) ?? []).length;
  const minutes = Math.ceil(cjkChars / 320 + latinWords / 200);
  return Math.max(1, minutes);
}

function createBaseSlug(input: string): string {
  const normalized = input
    .trim()
    .replace(/\.md$/i, "")
    .replace(/[\\/:*?"<>|#%]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return normalized || "note";
}

function walkDirectory(rootDir: string, onFile: (absPath: string, relPath: string) => void): void {
  if (!fs.existsSync(rootDir)) return;

  const stack: string[] = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.name.startsWith(".") && IGNORED_DIRS.has(entry.name)) {
        continue;
      }
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }

      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile()) {
        onFile(fullPath, toPosix(path.relative(rootDir, fullPath)));
      }
    }
  }
}

function encodeAssetRoute(relPosixPath: string): string {
  const encodedSegments = relPosixPath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment));
  return `/api/notes/assets/${encodedSegments.join("/")}`;
}

function resolveAssetPathFromSnapshot(
  snapshot: Pick<VaultSnapshot, "assetByRelPath" | "assetByBasename">,
  rawTarget: string,
  currentNoteDir: string,
): string | null {
  const decoded = decodeURIComponent(rawTarget.trim().split("?")[0]?.split("#")[0] ?? "");
  if (!decoded) return null;

  const normalizedRel = toPosix(
    path.posix.normalize(
      currentNoteDir ? path.posix.join(currentNoteDir, decoded) : decoded,
    ),
  ).replace(/^\.\//, "");

  const directFromNote = snapshot.assetByRelPath.get(normalizedRel.toLowerCase());
  if (directFromNote) return encodeAssetRoute(directFromNote);

  const directFromVault = snapshot.assetByRelPath.get(decoded.replace(/^\.\//, "").toLowerCase());
  if (directFromVault) return encodeAssetRoute(directFromVault);

  const baseName = path.posix.basename(decoded).toLowerCase();
  const byBase = snapshot.assetByBasename.get(baseName);
  if (byBase) return encodeAssetRoute(byBase);

  return null;
}

function isIgnoredDirName(name: string): boolean {
  return name.startsWith(".") || IGNORED_DIRS.has(name);
}

function isAssetOnlyDirName(name: string): boolean {
  return ASSET_ONLY_DIRS.has(name.toLowerCase());
}

function isWrapperDirName(name: string): boolean {
  return WRAPPER_BLOG_DIRS.has(name.toLowerCase());
}

function discoverCategoryFolders(notesRoot: string): string[] {
  if (!fs.existsSync(notesRoot)) return [];
  const discovered = new Set<string>();

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(notesRoot, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (isIgnoredDirName(entry.name) || isAssetOnlyDirName(entry.name)) continue;

    if (isWrapperDirName(entry.name)) {
      const wrapperPath = path.join(notesRoot, entry.name);
      try {
        const subEntries = fs.readdirSync(wrapperPath, { withFileTypes: true });
        for (const sub of subEntries) {
          if (!sub.isDirectory()) continue;
          if (isIgnoredDirName(sub.name) || isAssetOnlyDirName(sub.name)) continue;
          discovered.add(sub.name);
        }
      } catch {
        // ignore unreadable wrapper dir
      }
    } else {
      discovered.add(entry.name);
    }
  }

  return [...discovered].sort((a, b) => a.localeCompare(b, "zh-CN"));
}

function deriveNoteCategory(relFromNotesRoot: string): {
  category: string;
  subCategory?: string;
} {
  const parts = relFromNotesRoot.split("/").filter(Boolean);
  const dirParts = parts.slice(0, -1);

  if (dirParts.length === 0) {
    return { category: DEFAULT_CATEGORY };
  }

  const effectiveDirs = isWrapperDirName(dirParts[0] ?? "")
    ? dirParts.slice(1)
    : dirParts;

  if (effectiveDirs.length === 0) {
    return { category: DEFAULT_CATEGORY };
  }

  const [category, ...rest] = effectiveDirs;
  return {
    category: category ?? DEFAULT_CATEGORY,
    subCategory: rest.length > 0 ? rest.join(" / ") : undefined,
  };
}

function buildSnapshot(): VaultSnapshot {
  const source = resolveNotesSource();
  const publishMode = getPublishMode();
  const discoveredFolders = discoverCategoryFolders(source.notesRoot);

  const assetByRelPath = new Map<string, string>();
  const assetByBasename = new Map<string, string>();

  // Index non-markdown assets across the entire vaultRoot
  walkDirectory(source.vaultRoot, (_absPath, relPosix) => {
    if (relPosix.toLowerCase().endsWith(".md")) return;
    const relKey = relPosix.toLowerCase();
    assetByRelPath.set(relKey, relPosix);
    const baseKey = path.posix.basename(relPosix).toLowerCase();
    if (!assetByBasename.has(baseKey)) {
      assetByBasename.set(baseKey, relPosix);
    }
  });

  const notes: IndexedNote[] = [];
  const usedSlugs = new Set<string>();

  walkDirectory(source.notesRoot, (absPath, relFromNotesRoot) => {
    if (!relFromNotesRoot.toLowerCase().endsWith(".md")) return;

    let rawContent: string;
    let stat: fs.Stats;
    try {
      rawContent = fs.readFileSync(absPath, "utf-8");
      stat = fs.statSync(absPath);
    } catch {
      return;
    }

    const parsed = matter(rawContent);
    const data = parsed.data as Record<string, unknown>;

    if (data.draft === true || data.publish === false) return;
    if (publishMode === "opt-in" && data.publish !== true) return;

    const fileBaseName = path.basename(absPath, ".md");
    const title =
      typeof data.title === "string" && data.title.trim().length > 0
        ? data.title.trim()
        : fileBaseName;

    const rawSlug =
      typeof data.slug === "string" && data.slug.trim().length > 0
        ? createBaseSlug(data.slug)
        : createBaseSlug(fileBaseName);

    let slug = rawSlug;
    let suffix = 2;
    while (usedSlugs.has(slug.toLowerCase())) {
      slug = `${rawSlug}-${suffix}`;
      suffix += 1;
    }
    usedSlugs.add(slug.toLowerCase());

    const frontmatterTags = parseStringList(data.tags);
    const inlineTags = extractInlineTags(parsed.content);
    const mergedTags = Array.from(new Set([...frontmatterTags, ...inlineTags]));

    const date = formatDate(data.date ?? data.created, stat.mtime);
    const updated = data.updated ? formatDate(data.updated, stat.mtime) : undefined;
    const summary =
      typeof data.summary === "string" && data.summary.trim().length > 0
        ? data.summary.trim()
        : typeof data.description === "string" && data.description.trim().length > 0
          ? data.description.trim()
          : extractSummary(parsed.content);

    const relFromVault = toPosix(path.relative(source.vaultRoot, absPath));
    const currentNoteDir = path.posix.dirname(relFromVault) === "." ? "" : path.posix.dirname(relFromVault);

    let cover: string | undefined;
    if (typeof data.cover === "string" && data.cover.trim().length > 0) {
      const rawCover = data.cover.trim().replace(/^!\[\[|\]\]$/g, "");
      if (/^(?:https?:|\/)/i.test(rawCover)) {
        cover = rawCover;
      } else {
        cover =
          resolveAssetPathFromSnapshot(
            { assetByRelPath, assetByBasename },
            rawCover,
            currentNoteDir,
          ) ?? undefined;
      }
    }

    const aliases = parseStringList(data.aliases);
    const derived = deriveNoteCategory(relFromNotesRoot);
    const category =
      typeof data.category === "string" && data.category.trim().length > 0
        ? data.category.trim()
        : derived.category;

    notes.push({
      summary: {
        slug,
        title,
        date,
        updated,
        category,
        subCategory: derived.subCategory,
        tags: mergedTags,
        summary,
        readingTime: estimateReadingTime(parsed.content),
        cover,
        relativePath: relFromVault,
      },
      absolutePath: absPath,
      body: parsed.content,
      outboundTargets: extractOutboundWikilinks(parsed.content),
      aliases,
    });
  });

  notes.sort((a, b) => {
    const dateCompare = b.summary.date.localeCompare(a.summary.date);
    if (dateCompare !== 0) return dateCompare;
    return a.summary.title.localeCompare(b.summary.title, "zh-CN");
  });

  const bySlug = new Map<string, IndexedNote>();
  const wikilinkLookup = new Map<string, IndexedNote>();

  for (const note of notes) {
    bySlug.set(note.summary.slug.toLowerCase(), note);

    const candidateKeys = [
      note.summary.slug,
      note.summary.title,
      path.basename(note.absolutePath, ".md"),
      note.summary.relativePath.replace(/\.md$/i, ""),
      ...note.aliases,
    ];

    for (const key of candidateKeys) {
      const normalized = normalizeLookupKey(key);
      if (normalized && !wikilinkLookup.has(normalized)) {
        wikilinkLookup.set(normalized, note);
      }
    }
  }

  const backlinksBySlug = new Map<string, BacklinkItem[]>();
  for (const note of notes) {
    const seenTargets = new Set<string>();
    for (const rawTarget of note.outboundTargets) {
      const resolved = wikilinkLookup.get(normalizeLookupKey(rawTarget));
      if (!resolved) continue;
      if (resolved.summary.slug === note.summary.slug) continue;
      if (seenTargets.has(resolved.summary.slug)) continue;
      seenTargets.add(resolved.summary.slug);

      const list = backlinksBySlug.get(resolved.summary.slug) ?? [];
      list.push({
        slug: note.summary.slug,
        title: note.summary.title,
        date: note.summary.date,
      });
      backlinksBySlug.set(resolved.summary.slug, list);
    }
  }

  const categoryCounts = new Map<string, number>();
  for (const folder of discoveredFolders) {
    categoryCounts.set(folder, 0);
  }
  for (const note of notes) {
    categoryCounts.set(
      note.summary.category,
      (categoryCounts.get(note.summary.category) ?? 0) + 1,
    );
  }

  const categories: NoteCategory[] = [...categoryCounts.entries()]
    .sort((a, b) => {
      if (a[0] === DEFAULT_CATEGORY && b[0] !== DEFAULT_CATEGORY) return 1;
      if (b[0] === DEFAULT_CATEGORY && a[0] !== DEFAULT_CATEGORY) return -1;
      return a[0].localeCompare(b[0], "zh-CN");
    })
    .map(([name, count]) => ({ name, count }));

  return {
    timestamp: Date.now(),
    source,
    notes,
    categories,
    bySlug,
    wikilinkLookup,
    assetByRelPath,
    assetByBasename,
    backlinksBySlug,
  };
}

function getSnapshot(): VaultSnapshot {
  if (cachedSnapshot && Date.now() - cachedSnapshot.timestamp < SNAPSHOT_TTL_MS) {
    return cachedSnapshot;
  }
  cachedSnapshot = buildSnapshot();
  return cachedSnapshot;
}

export interface NotesIndexBundle {
  notes: NoteSummary[];
  categories: NoteCategory[];
  source: NotesSourceInfo;
}

type ActiveBackend = "notion-live" | "notion-synced" | "local";

function resolveActiveBackend(): ActiveBackend {
  const config = getNotionConfig();
  const hasCreds = hasNotionCredentials(config);
  const hasSynced = hasSyncedNotionContent();

  if (config.sourceMode === "local") return "local";
  if (config.sourceMode === "live") {
    return hasCreds ? "notion-live" : hasSynced ? "notion-synced" : "local";
  }
  if (config.sourceMode === "synced") {
    return hasSynced ? "notion-synced" : hasCreds ? "notion-live" : "local";
  }

  // auto mode:
  // - Prefer GitHub-versioned synced Notion snapshots & local images whenever available (instant load, zero hotlink/expiry issues).
  // - Fall back to live Notion API when credentials exist and no synced snapshot is present yet.
  // - To force live preview during editing, set NOTION_SOURCE_MODE=live in .env.local.
  if (hasSynced) {
    return "notion-synced";
  }
  if (hasCreds) {
    return "notion-live";
  }
  return "local";
}

function getLocalIndexBundle(): NotesIndexBundle {
  const snapshot = getSnapshot();
  return {
    notes: snapshot.notes.map((item) => item.summary),
    categories: snapshot.categories,
    source: snapshot.source,
  };
}

export async function getNotesIndexData(): Promise<NotesIndexBundle> {
  const backend = resolveActiveBackend();

  if (backend === "notion-synced") {
    const synced = getSyncedNotionSnapshot();
    if (synced) {
      return { ...synced, notes: assignShortCodes(synced.notes) };
    }
  }

  if (backend === "notion-live") {
    try {
      const live = await getLiveNotionSnapshot();
      return { ...live, notes: assignShortCodes(live.notes) };
    } catch (error) {
      console.error("[notion-blog] Live Notion fetch failed, falling back:", error);
      const synced = getSyncedNotionSnapshot();
      if (synced) {
        return { ...synced, notes: assignShortCodes(synced.notes) };
      }
    }
  }

  const local = getLocalIndexBundle();
  return { ...local, notes: assignShortCodes(local.notes) };
}

export function getNotesSourceInfo(): NotesSourceInfo {
  return getSnapshot().source;
}

export function getAllNoteSummaries(): NoteSummary[] {
  return getSnapshot().notes.map((item) => item.summary);
}

export function getAllNoteCategories(): NoteCategory[] {
  return getSnapshot().categories;
}

function withShortCode(detail: NoteDetail): NoteDetail {
  if (detail.meta.shortCode) return detail;
  return {
    ...detail,
    meta: {
      ...detail.meta,
      shortCode: getNoteShortCode(detail.meta),
    },
  };
}

export async function getNoteDetailBySlug(rawSlug: string): Promise<NoteDetail | null> {
  const backend = resolveActiveBackend();

  if (backend === "notion-synced") {
    const detail = await getSyncedNotionDetailBySlug(rawSlug);
    if (detail) return withShortCode(detail);
  }

  if (backend === "notion-live") {
    try {
      const detail = await getLiveNotionDetailBySlug(rawSlug);
      if (detail) return withShortCode(detail);
    } catch (error) {
      console.error("[notion-blog] Live Notion detail fetch failed, falling back:", error);
      const syncedDetail = await getSyncedNotionDetailBySlug(rawSlug);
      if (syncedDetail) return withShortCode(syncedDetail);
    }
  }

  const snapshot = getSnapshot();
  const decodedSlug = decodeURIComponent(rawSlug).trim().toLowerCase();
  const note = snapshot.bySlug.get(decodedSlug);
  if (!note) return null;

  const currentIndex = snapshot.notes.findIndex((item) => item.summary.slug === note.summary.slug);
  const prevNote = currentIndex > 0 ? snapshot.notes[currentIndex - 1] : null;
  const nextNote =
    currentIndex >= 0 && currentIndex < snapshot.notes.length - 1
      ? snapshot.notes[currentIndex + 1]
      : null;

  const currentNoteDir =
    path.posix.dirname(note.summary.relativePath) === "."
      ? ""
      : path.posix.dirname(note.summary.relativePath);

  const { html, toc } = await renderObsidianMarkdown(note.body, {
    currentNoteDir,
    resolveWikilink: (target) => {
      const found = snapshot.wikilinkLookup.get(normalizeLookupKey(target));
      if (!found) return null;
      return {
        slug: found.summary.slug,
        title: found.summary.title,
      };
    },
    resolveAssetUrl: (rawTarget, dir) =>
      resolveAssetPathFromSnapshot(snapshot, rawTarget, dir),
  });

  return withShortCode({
    meta: note.summary,
    html,
    toc,
    backlinks: snapshot.backlinksBySlug.get(note.summary.slug) ?? [],
    prev: prevNote
      ? { slug: prevNote.summary.slug, title: prevNote.summary.title }
      : null,
    next: nextNote
      ? { slug: nextNote.summary.slug, title: nextNote.summary.title }
      : null,
  });
}

export async function getNoteDetailByShortCode(rawCode: string): Promise<NoteDetail | null> {
  const normalizedCode = decodeURIComponent(rawCode).trim().toLowerCase();
  if (!normalizedCode) return null;

  const { notes } = await getNotesIndexData();
  const matched = notes.find(
    (note) => getNoteShortCode(note).toLowerCase() === normalizedCode,
  );
  if (!matched) return null;

  const detail = await getNoteDetailBySlug(matched.slug);
  if (!detail) return null;

  return {
    ...detail,
    meta: {
      ...detail.meta,
      shortCode: matched.shortCode ?? getNoteShortCode(detail.meta),
    },
  };
}

export function resolveVaultAssetFile(segments: string[]): string | null {
  const snapshot = getSnapshot();
  const cleanRel = segments
    .map((segment) => decodeURIComponent(segment))
    .join(path.sep);

  const candidate = path.resolve(snapshot.source.vaultRoot, cleanRel);
  if (!isPathInside(snapshot.source.vaultRoot, candidate)) {
    return null;
  }
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    return null;
  }
  if (candidate.toLowerCase().endsWith(".md")) {
    return null;
  }
  return candidate;
}
