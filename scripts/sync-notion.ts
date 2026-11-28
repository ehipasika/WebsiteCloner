import fs from "node:fs";
import path from "node:path";

import {
  fetchNotionPageList,
  fetchNotionPostContent,
} from "../src/lib/notes/notion-client";
import {
  BLOG_PRIMARY_CATEGORIES,
  getNotionConfig,
  NOTION_CONTENT_DIR,
  NOTION_INDEX_PATH,
  NOTION_MARKDOWN_DIR,
  NOTION_POSTS_DIR,
  NOTION_PUBLIC_ASSETS_DIR,
} from "../src/lib/notes/notion-config";
import { blocksToMarkdownSnapshot } from "../src/lib/notes/notion-renderer";
import type {
  NoteCategory,
  NoteSummary,
  NotionBlockNode,
  NotionMediaRef,
  SyncedNotionIndex,
  SyncedNotionPost,
  SyncedWikiSection,
} from "../src/lib/notes/types";

const DEFAULT_CATEGORY = "随笔";

async function writeFileSafe(filePath: string, data: string | Buffer): Promise<void> {
  if (typeof data === "string" && fs.existsSync(filePath)) {
    try {
      const existing = fs.readFileSync(filePath, "utf-8");
      if (existing === data) return;
    } catch {
      // fall through to overwrite
    }
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const tmpPath = `${filePath}.${process.pid}.${attempt}.tmp`;
      fs.writeFileSync(tmpPath, data);
      fs.renameSync(tmpPath, filePath);
      return;
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
}

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || !process.env[key]) {
      process.env[key] = value;
    }
  }
}

function guessExtension(url: string, contentType: string | null): string {
  const mime = (contentType ?? "").split(";")[0]?.trim().toLowerCase();
  const mimeMap: Record<string, string> = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "image/avif": ".avif",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "audio/mpeg": ".mp3",
    "audio/ogg": ".ogg",
    "application/pdf": ".pdf",
  };
  if (mime && mimeMap[mime]) return mimeMap[mime];

  try {
    const pathname = new URL(url).pathname;
    const ext = path.extname(pathname).toLowerCase();
    if (ext && ext.length <= 6 && /^\.[a-z0-9]+$/.test(ext)) {
      return ext;
    }
  } catch {
    // ignore invalid URL
  }
  return ".bin";
}

async function downloadMediaAsset(
  media: NotionMediaRef,
  slug: string,
  baseName: string,
  keptFiles: Set<string>,
  allowExternal = false,
): Promise<string> {
  if (media.sourceType !== "file" && !allowExternal) {
    return media.url;
  }

  const slugDir = path.join(NOTION_PUBLIC_ASSETS_DIR, slug);

  // Reuse already-downloaded asset for this block (faster sync & avoids Windows file-lock issues during dev)
  if (fs.existsSync(slugDir)) {
    const existing = fs
      .readdirSync(slugDir, { withFileTypes: true })
      .find((entry) => entry.isFile() && entry.name.startsWith(`${baseName}.`));
    if (existing) {
      const existingPath = path.join(slugDir, existing.name);
      if (fs.statSync(existingPath).size > 0) {
        keptFiles.add(existingPath);
        const publicUrl = `/notion-assets/${encodeURIComponent(slug)}/${encodeURIComponent(existing.name)}`;
        media.localPath = publicUrl;
        return publicUrl;
      }
    }
  }

  let response: Response;
  try {
    response = await fetch(media.url, {
      cache: "no-store",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ehipasika-notion-sync/1.0)",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(`  [warn] Failed to download media (${msg}): ${baseName}`);
    return media.url;
  }

  if (!response.ok) {
    console.warn(`  [warn] Failed to download media (${response.status}): ${baseName} (${media.url.slice(0, 80)})`);
    return media.url;
  }

  const contentType = response.headers.get("content-type");
  if (allowExternal && contentType && contentType.includes("text/html")) {
    console.warn(`  [warn] External image returned HTML instead of image: ${baseName}`);
    return media.url;
  }

  const ext = guessExtension(media.url, contentType);
  const fileName = `${baseName}${ext}`;
  fs.mkdirSync(slugDir, { recursive: true });

  const destPath = path.join(slugDir, fileName);
  const buffer = Buffer.from(await response.arrayBuffer());
  await writeFileSafe(destPath, buffer);
  keptFiles.add(destPath);

  const publicUrl = `/notion-assets/${encodeURIComponent(slug)}/${encodeURIComponent(fileName)}`;
  media.localPath = publicUrl;
  return publicUrl;
}

async function localizeBlockMedia(
  blocks: NotionBlockNode[],
  slug: string,
  keptFiles: Set<string>,
): Promise<void> {
  for (const block of blocks) {
    if (block.media && (block.media.sourceType === "file" || block.type === "image")) {
      await downloadMediaAsset(
        block.media,
        slug,
        block.id.replace(/-/g, ""),
        keptFiles,
        block.type === "image",
      );
    }
    if (block.children && block.children.length > 0) {
      await localizeBlockMedia(block.children, slug, keptFiles);
    }
  }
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

function buildMarkdownFile(
  meta: NoteSummary,
  blocks: NotionBlockNode[],
  wikiSections?: SyncedWikiSection[],
): string {
  const frontmatterLines = [
    "---",
    `title: ${JSON.stringify(meta.title)}`,
    `slug: ${JSON.stringify(meta.slug)}`,
    `date: ${JSON.stringify(meta.date)}`,
    ...(meta.updated ? [`updated: ${JSON.stringify(meta.updated)}`] : []),
    `category: ${JSON.stringify(meta.category)}`,
    ...(meta.subCategory ? [`subCategory: ${JSON.stringify(meta.subCategory)}`] : []),
    ...(meta.kind === "wiki" ? [`kind: "wiki"`, `wikiPageCount: ${meta.wikiPageCount ?? 0}`] : []),
    `tags: ${JSON.stringify(meta.tags)}`,
    ...(meta.summary ? [`summary: ${JSON.stringify(meta.summary)}`] : []),
    ...(meta.cover ? [`cover: ${JSON.stringify(meta.cover)}`] : []),
    ...(meta.notionPageId ? [`notionPageId: ${JSON.stringify(meta.notionPageId)}`] : []),
    "---",
    "",
  ];

  const parts: string[] = [blocksToMarkdownSnapshot(blocks)];
  if (wikiSections && wikiSections.length > 0) {
    for (const sec of wikiSections) {
      parts.push(`\n## ${sec.title}\n`);
      for (const sub of sec.pages) {
        parts.push(`### ${sub.title}\n\n${blocksToMarkdownSnapshot(sub.blocks)}`);
      }
    }
  }

  return `${frontmatterLines.join("\n")}${parts.filter(Boolean).join("\n\n")}\n`;
}

function removeStaleFiles(dir: string, validFileNames: Set<string>): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && !validFileNames.has(entry.name)) {
      fs.unlinkSync(path.join(dir, entry.name));
    }
  }
}

function pruneStaleAssetDirs(validSlugs: Set<string>, keptFiles: Set<string>): void {
  if (!fs.existsSync(NOTION_PUBLIC_ASSETS_DIR)) return;
  for (const entry of fs.readdirSync(NOTION_PUBLIC_ASSETS_DIR, { withFileTypes: true })) {
    const fullPath = path.join(NOTION_PUBLIC_ASSETS_DIR, entry.name);
    if (entry.isDirectory()) {
      if (!validSlugs.has(entry.name)) {
        fs.rmSync(fullPath, { recursive: true, force: true });
      } else {
        for (const asset of fs.readdirSync(fullPath, { withFileTypes: true })) {
          const assetPath = path.join(fullPath, asset.name);
          if (asset.isFile() && !keptFiles.has(assetPath)) {
            fs.unlinkSync(assetPath);
          }
        }
      }
    }
  }
}

function collectExistingLocalAssets(
  blocks: NotionBlockNode[],
  cover: string | undefined,
  keptFiles: Set<string>,
  wikiSections?: SyncedWikiSection[],
): void {
  const registerUrl = (publicUrl?: string) => {
    if (!publicUrl || !publicUrl.startsWith("/notion-assets/")) return;
    const rel = publicUrl
      .slice("/notion-assets/".length)
      .split("/")
      .map((seg) => decodeURIComponent(seg))
      .join(path.sep);
    keptFiles.add(path.join(NOTION_PUBLIC_ASSETS_DIR, rel));
  };

  registerUrl(cover);
  const walk = (nodes: NotionBlockNode[]) => {
    for (const node of nodes) {
      registerUrl(node.media?.localPath);
      if (node.children?.length) walk(node.children);
    }
  };
  walk(blocks);
  for (const sec of wikiSections ?? []) {
    for (const sub of sec.pages) {
      walk(sub.blocks);
    }
  }
}

function readExistingSyncedPostBySlugOrPageId(
  slug: string,
  notionPageId: string,
): SyncedNotionPost | null {
  const directPath = path.join(NOTION_POSTS_DIR, `${slug}.json`);
  if (fs.existsSync(directPath)) {
    try {
      return JSON.parse(fs.readFileSync(directPath, "utf-8")) as SyncedNotionPost;
    } catch {
      // fall through
    }
  }
  if (!fs.existsSync(NOTION_POSTS_DIR)) return null;
  for (const entry of fs.readdirSync(NOTION_POSTS_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    try {
      const parsed = JSON.parse(
        fs.readFileSync(path.join(NOTION_POSTS_DIR, entry.name), "utf-8"),
      ) as SyncedNotionPost;
      if (parsed.meta.notionPageId === notionPageId) return parsed;
    } catch {
      // ignore corrupted file
    }
  }
  return null;
}

async function main(): Promise<void> {
  loadEnvFile(path.join(process.cwd(), ".env.local"));
  loadEnvFile(path.join(process.cwd(), ".env"));

  const forceFullSync = process.argv.includes("--force") || process.argv.includes("-f");

  const config = getNotionConfig();
  if (!config.token) {
    console.error("Error: NOTION_TOKEN is not set. Add it to .env.local or GitHub Secrets.");
    process.exit(1);
  }
  if (!config.databaseId && !config.rootPageId) {
    console.error(
      "Error: Set NOTION_DATABASE_ID or NOTION_ROOT_PAGE_ID in .env.local or GitHub Secrets.",
    );
    process.exit(1);
  }

  console.log(
    `[sync:notion] Fetching published pages from Notion (${forceFullSync ? "full" : "incremental"} mode)...`,
  );
  const { sourceKind, sourceId, pages } = await fetchNotionPageList(config);
  console.log(`[sync:notion] Found ${pages.length} published page(s) from ${sourceKind} (${sourceId}).`);

  fs.mkdirSync(NOTION_CONTENT_DIR, { recursive: true });
  fs.mkdirSync(NOTION_POSTS_DIR, { recursive: true });
  fs.mkdirSync(NOTION_MARKDOWN_DIR, { recursive: true });

  const summaries: NoteSummary[] = [];
  const validJsonFiles = new Set<string>();
  const validMdFiles = new Set<string>();
  const validSlugs = new Set<string>();
  const keptAssetFiles = new Set<string>();
  let syncedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < pages.length; i += 1) {
    const pageRecord = pages[i]!;
    const isWiki = Boolean(pageRecord.summary.wikiTargetId);
    const existing = !forceFullSync
      ? readExistingSyncedPostBySlugOrPageId(pageRecord.summary.slug, pageRecord.pageId)
      : null;

    if (
      !isWiki &&
      existing &&
      existing.meta.notionPageId === pageRecord.pageId &&
      existing.meta.lastEditedTime &&
      pageRecord.summary.lastEditedTime &&
      existing.meta.lastEditedTime === pageRecord.summary.lastEditedTime &&
      fs.existsSync(path.join(NOTION_MARKDOWN_DIR, `${existing.meta.slug}.md`))
    ) {
      // Unchanged article in Notion — reuse cached blocks, markdown, and local media!
      collectExistingLocalAssets(
        existing.blocks,
        existing.meta.cover,
        keptAssetFiles,
        existing.wikiSections,
      );
      summaries.push(existing.meta);
      validJsonFiles.add(`${existing.meta.slug}.json`);
      validMdFiles.add(`${existing.meta.slug}.md`);
      validSlugs.add(existing.meta.slug);
      skippedCount += 1;
      continue;
    }

    console.log(
      `[sync:notion] (${i + 1}/${pages.length}) Syncing ${isWiki ? "Wiki " : ""}"${pageRecord.summary.title}" (${pageRecord.summary.slug})...`,
    );
    syncedCount += 1;

    const fetched = await fetchNotionPostContent(
      config.token,
      pageRecord,
      existing?.wikiSections,
    );

    if (fetched.coverMedia && fetched.coverMedia.sourceType === "file") {
      fetched.summary.cover = await downloadMediaAsset(
        fetched.coverMedia,
        fetched.summary.slug,
        "cover",
        keptAssetFiles,
      );
    }

    await localizeBlockMedia(fetched.blocks, fetched.summary.slug, keptAssetFiles);
    for (const sec of fetched.wikiSections ?? []) {
      for (const sub of sec.pages) {
        await localizeBlockMedia(sub.blocks, fetched.summary.slug, keptAssetFiles);
      }
    }

    const syncedPost: SyncedNotionPost = {
      meta: fetched.summary,
      blocks: fetched.blocks,
      outboundPageIds: fetched.outboundPageIds,
      wikiSections: fetched.wikiSections,
    };

    const jsonName = `${fetched.summary.slug}.json`;
    const mdName = `${fetched.summary.slug}.md`;
    await writeFileSafe(
      path.join(NOTION_POSTS_DIR, jsonName),
      `${JSON.stringify(syncedPost, null, 2)}\n`,
    );
    await writeFileSafe(
      path.join(NOTION_MARKDOWN_DIR, mdName),
      buildMarkdownFile(fetched.summary, fetched.blocks, fetched.wikiSections),
    );

    summaries.push(fetched.summary);
    validJsonFiles.add(jsonName);
    validMdFiles.add(mdName);
    validSlugs.add(fetched.summary.slug);
  }

  removeStaleFiles(NOTION_POSTS_DIR, validJsonFiles);
  removeStaleFiles(NOTION_MARKDOWN_DIR, validMdFiles);
  pruneStaleAssetDirs(validSlugs, keptAssetFiles);

  const indexPayload: SyncedNotionIndex = {
    version: 1,
    syncedAt: new Date().toISOString(),
    sourceKind,
    sourceId,
    categories: buildCategories(summaries),
    posts: summaries,
  };

  await writeFileSafe(NOTION_INDEX_PATH, `${JSON.stringify(indexPayload, null, 2)}\n`);

  console.log(
    `[sync:notion] Done! Updated ${syncedCount}, skipped ${skippedCount} unchanged (${summaries.length} total, ${keptAssetFiles.size} local asset(s)).`,
  );
}

main().catch((error) => {
  console.error("[sync:notion] Sync failed:", error);
  process.exit(1);
});
