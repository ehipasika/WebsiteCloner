import fs from "node:fs";
import path from "node:path";

export type NotionSourcePreference = "auto" | "live" | "synced" | "local";

export interface NotionEnvConfig {
  token: string | null;
  databaseId: string | null;
  rootPageId: string | null;
  sourceMode: NotionSourcePreference;
  publishStatuses: Set<string>;
  revalidateSecret: string | null;
}

export const NOTION_CONTENT_DIR = path.join(process.cwd(), "content", "notion");
export const NOTION_INDEX_PATH = path.join(NOTION_CONTENT_DIR, "index.json");
export const NOTION_POSTS_DIR = path.join(NOTION_CONTENT_DIR, "posts");
export const NOTION_MARKDOWN_DIR = path.join(NOTION_CONTENT_DIR, "markdown");
export const NOTION_PUBLIC_ASSETS_DIR = path.join(process.cwd(), "public", "notion-assets");

export const BLOG_PRIMARY_CATEGORIES = [
  "佛学相关",
  "游戏策划",
  "概念艺术",
  "计算机图形学",
  "物理模拟仿真",
  "技术策划",
  "小说创作",
] as const;

const DEFAULT_PUBLISH_STATUSES = [
  "published",
  "publish",
  "public",
  "live",
  "done",
  "已发布",
  "发布",
  "公开",
  "完成",
];

/**
 * Accepts a raw 32-char hex ID, a hyphenated UUID, or a full Notion page/database URL
 * and returns a hyphenated UUID (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx).
 */
export function normalizeNotionId(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip query string / hash if a full URL was pasted
  const withoutQuery = trimmed.split("?")[0]?.split("#")[0] ?? trimmed;

  // Match hyphenated UUID first
  const hyphenated = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(withoutQuery);
  if (hyphenated) {
    return hyphenated[0].toLowerCase();
  }

  // Match 32-char hex ID (usually at the end of a Notion URL slug)
  const hexMatches = withoutQuery.match(/[0-9a-f]{32}/gi);
  const lastHex = hexMatches?.[hexMatches.length - 1];
  if (lastHex) {
    const clean = lastHex.toLowerCase();
    return `${clean.slice(0, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}-${clean.slice(16, 20)}-${clean.slice(20)}`;
  }

  return null;
}

export function getNotionConfig(): NotionEnvConfig {
  const token = process.env.NOTION_TOKEN?.trim() || null;
  const databaseId = normalizeNotionId(process.env.NOTION_DATABASE_ID);
  const rootPageId = normalizeNotionId(process.env.NOTION_ROOT_PAGE_ID);

  const rawMode = process.env.NOTION_SOURCE_MODE?.trim().toLowerCase();
  const sourceMode: NotionSourcePreference =
    rawMode === "live" || rawMode === "synced" || rawMode === "local" ? rawMode : "auto";

  const rawStatuses = process.env.NOTION_PUBLISH_STATUS?.trim();
  const statusList = rawStatuses
    ? rawStatuses
        .split(/[,，]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean)
    : DEFAULT_PUBLISH_STATUSES;

  const revalidateSecret = process.env.NOTION_REVALIDATE_SECRET?.trim() || null;

  return {
    token,
    databaseId,
    rootPageId,
    sourceMode,
    publishStatuses: new Set(statusList),
    revalidateSecret,
  };
}

export function hasNotionCredentials(config: NotionEnvConfig = getNotionConfig()): boolean {
  return Boolean(config.token && (config.databaseId || config.rootPageId));
}

export function hasSyncedNotionContent(): boolean {
  return fs.existsSync(NOTION_INDEX_PATH);
}
