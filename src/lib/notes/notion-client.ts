import { getNotionConfig, normalizeNotionId } from "./notion-config";
import type { NotionEnvConfig } from "./notion-config";
import { extractOutboundPageIds, extractPlainTextFromBlocks } from "./notion-renderer";
import type {
  NoteSummary,
  NotionAnnotations,
  NotionBlockNode,
  NotionMediaRef,
  NotionRichTextItem,
  SyncedWikiSection,
  SyncedWikiSubPage,
} from "./types";

const NOTION_API_BASE = "https://api.notion.com/v1";
const NOTION_API_VERSION = "2022-06-28";
const DEFAULT_CATEGORY = "随笔";

type RawRecord = Record<string, unknown>;

export interface NotionPageRecord {
  pageId: string;
  summary: NoteSummary;
  coverMedia?: NotionMediaRef;
  iconMedia?: NotionMediaRef;
}

export interface NotionFetchedPost {
  summary: NoteSummary;
  blocks: NotionBlockNode[];
  outboundPageIds: string[];
  coverMedia?: NotionMediaRef;
  wikiSections?: SyncedWikiSection[];
}

function asRecord(value: unknown): RawRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as RawRecord)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function notionFetch<T>(
  token: string,
  endpoint: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
  attempt = 0,
): Promise<T> {
  const response = await fetch(`${NOTION_API_BASE}${endpoint}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": NOTION_API_VERSION,
      "Content-Type": "application/json",
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });

  if (response.status === 429 && attempt < 4) {
    const retryAfterSec = Number(response.headers.get("retry-after") ?? "1");
    const delayMs = Math.max(500, Math.min(10000, (Number.isFinite(retryAfterSec) ? retryAfterSec : 1) * 1000));
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return notionFetch<T>(token, endpoint, init, attempt + 1);
  }

  if (response.status >= 500 && attempt < 2) {
    await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
    return notionFetch<T>(token, endpoint, init, attempt + 1);
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Notion API ${response.status} on ${endpoint}: ${errText.slice(0, 300)}`);
  }

  return (await response.json()) as T;
}

function parseAnnotations(raw: unknown): NotionAnnotations {
  const rec = asRecord(raw);
  return {
    bold: Boolean(rec?.bold),
    italic: Boolean(rec?.italic),
    strikethrough: Boolean(rec?.strikethrough),
    underline: Boolean(rec?.underline),
    code: Boolean(rec?.code),
    color: asString(rec?.color) || "default",
  };
}

function parseRichText(rawList: unknown): NotionRichTextItem[] {
  return asArray(rawList)
    .map((entry): NotionRichTextItem | null => {
      const rec = asRecord(entry);
      if (!rec) return null;

      const rawType = asString(rec.type);
      const plain_text = asString(rec.plain_text);
      const href = typeof rec.href === "string" ? rec.href : null;
      const annotations = parseAnnotations(rec.annotations);

      if (rawType === "equation") {
        const eq = asRecord(rec.equation);
        return {
          type: "equation",
          plain_text,
          href,
          annotations,
          equation: { expression: asString(eq?.expression) || plain_text },
        };
      }

      if (rawType === "mention") {
        const mention = asRecord(rec.mention);
        const mentionType = asString(mention?.type);
        const page = asRecord(mention?.page);
        const database = asRecord(mention?.database);
        const date = asRecord(mention?.date);
        const linkPreview = asRecord(mention?.link_preview);
        return {
          type: "mention",
          plain_text,
          href: href ?? (asString(linkPreview?.url) || null),
          annotations,
          mention: {
            type: mentionType,
            pageId: normalizeNotionId(asString(page?.id)) ?? undefined,
            databaseId: normalizeNotionId(asString(database?.id)) ?? undefined,
            dateStart: asString(date?.start) || undefined,
            dateEnd: typeof date?.end === "string" ? date.end : null,
            linkUrl: asString(linkPreview?.url) || undefined,
          },
        };
      }

      return {
        type: "text",
        plain_text,
        href,
        annotations,
      };
    })
    .filter((item): item is NotionRichTextItem => item !== null);
}

function parseMediaRef(raw: unknown): NotionMediaRef | undefined {
  const rec = asRecord(raw);
  if (!rec) return undefined;
  const mediaType = asString(rec.type);
  if (mediaType === "file") {
    const file = asRecord(rec.file);
    const url = asString(file?.url);
    if (!url) return undefined;
    return {
      url,
      expiryTime: asString(file?.expiry_time) || null,
      sourceType: "file",
    };
  }
  if (mediaType === "external") {
    const ext = asRecord(rec.external);
    const url = asString(ext?.url);
    if (!url) return undefined;
    return {
      url,
      expiryTime: null,
      sourceType: "external",
    };
  }
  return undefined;
}

function parseIcon(raw: unknown): { type: "emoji" | "image"; value: string } | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const iconType = asString(rec.type);
  if (iconType === "emoji") {
    const emoji = asString(rec.emoji);
    return emoji ? { type: "emoji", value: emoji } : null;
  }
  const media = parseMediaRef(rec);
  if (media?.url) {
    return { type: "image", value: media.url };
  }
  return null;
}

function formatDate(raw?: string | null, fallbackIso?: string): string {
  const candidate = raw?.trim() || fallbackIso?.trim();
  if (candidate) {
    const isoPrefix = /^\d{4}-\d{2}-\d{2}/.exec(candidate);
    if (isoPrefix) return isoPrefix[0];
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function createSlug(input: string, fallbackId: string): string {
  const normalized = input
    .trim()
    .replace(/[\\/:*?"<>|#%]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return normalized || fallbackId.slice(0, 8);
}

function estimateReadingTimeFromText(plainText: string): number {
  const cjkChars = (plainText.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) ?? []).length;
  const latinWords = (
    plainText.replace(/[\u4e00-\u9fff\u3040-\u30ff]/g, " ").match(/\b\w+\b/g) ?? []
  ).length;
  return Math.max(1, Math.ceil(cjkChars / 320 + latinWords / 200));
}

function extractSummaryFromText(plainText: string): string {
  if (plainText.length <= 140) return plainText;
  return `${plainText.slice(0, 140).trim()}…`;
}

function findPropertyByNames(
  properties: RawRecord,
  candidateNames: string[],
): RawRecord | null {
  const lowerCandidates = new Set(candidateNames.map((n) => n.toLowerCase()));
  for (const [key, value] of Object.entries(properties)) {
    if (lowerCandidates.has(key.trim().toLowerCase())) {
      return asRecord(value);
    }
  }
  return null;
}

function findPropertyByType(properties: RawRecord, propType: string): RawRecord | null {
  for (const value of Object.values(properties)) {
    const rec = asRecord(value);
    if (rec && asString(rec.type) === propType) {
      return rec;
    }
  }
  return null;
}

function readPropertyPlainText(prop: RawRecord | null): string {
  if (!prop) return "";
  const type = asString(prop.type);
  if (type === "title") {
    return parseRichText(prop.title).map((t) => t.plain_text).join("").trim();
  }
  if (type === "rich_text") {
    return parseRichText(prop.rich_text).map((t) => t.plain_text).join("").trim();
  }
  if (type === "select") {
    return asString(asRecord(prop.select)?.name).trim();
  }
  if (type === "status") {
    return asString(asRecord(prop.status)?.name).trim();
  }
  if (type === "url") {
    return asString(prop.url).trim();
  }
  if (type === "formula") {
    const formula = asRecord(prop.formula);
    return asString(formula?.string).trim();
  }
  return "";
}

function readPropertyMultiStrings(prop: RawRecord | null): string[] {
  if (!prop) return [];
  const type = asString(prop.type);
  if (type === "multi_select") {
    return asArray(prop.multi_select)
      .map((item) => asString(asRecord(item)?.name).trim())
      .filter(Boolean);
  }
  if (type === "select") {
    const single = asString(asRecord(prop.select)?.name).trim();
    return single ? [single] : [];
  }
  const plain = readPropertyPlainText(prop);
  if (!plain) return [];
  return plain
    .split(/[,，\s]+/)
    .map((item) => item.trim().replace(/^#/, ""))
    .filter(Boolean);
}

function readPropertyDate(prop: RawRecord | null): string | null {
  if (!prop) return null;
  const type = asString(prop.type);
  if (type === "date") {
    return asString(asRecord(prop.date)?.start) || null;
  }
  if (type === "created_time") {
    return asString(prop.created_time) || null;
  }
  if (type === "last_edited_time") {
    return asString(prop.last_edited_time) || null;
  }
  return null;
}

function isDatabasePagePublished(
  properties: RawRecord,
  publishStatuses: Set<string>,
): boolean {
  // Explicit Draft checkbox
  const draftProp = findPropertyByNames(properties, ["draft", "草稿"]);
  if (draftProp && asString(draftProp.type) === "checkbox" && draftProp.checkbox === true) {
    return false;
  }

  // Explicit Published checkbox
  const publishBoolProp = findPropertyByNames(properties, [
    "published",
    "publish",
    "public",
    "已发布",
    "发布",
    "公开",
  ]);
  if (publishBoolProp && asString(publishBoolProp.type) === "checkbox") {
    return publishBoolProp.checkbox === true;
  }

  // Status / Select property
  const statusProp =
    findPropertyByNames(properties, ["status", "状态", "发布状态", "publish status", "state"]) ??
    findPropertyByType(properties, "status");
  if (statusProp) {
    const statusValue = readPropertyPlainText(statusProp).toLowerCase();
    if (!statusValue) return false;
    return publishStatuses.has(statusValue);
  }

  // If the database has no status/publish/draft property at all, treat pages as published
  return true;
}

function extractPageRecord(
  rawPage: RawRecord,
  options: {
    defaultCategory?: string;
    subCategory?: string;
    usedSlugs: Set<string>;
  },
): NotionPageRecord | null {
  const pageId = normalizeNotionId(asString(rawPage.id));
  if (!pageId) return null;
  if (rawPage.archived === true || rawPage.in_trash === true) return null;

  const properties = asRecord(rawPage.properties) ?? {};
  const titleProp =
    findPropertyByType(properties, "title") ??
    findPropertyByNames(properties, ["title", "name", "标题", "名称", "文章标题"]);
  const titleRichText = titleProp ? parseRichText(titleProp.title) : [];
  const title = readPropertyPlainText(titleProp) || "Untitled";

  // Detect if this database row points to a Notion Wiki (via "Wiki链接" URL property or @mention in Title)
  const wikiProp = findPropertyByNames(properties, [
    "wiki链接",
    "wiki link",
    "wiki url",
    "wiki",
    "专题链接",
  ]);
  let wikiTargetId = normalizeNotionId(readPropertyPlainText(wikiProp));
  if (!wikiTargetId) {
    const mentionedTarget = titleRichText.find(
      (item) =>
        item.type === "mention" &&
        (item.mention?.databaseId || item.mention?.pageId),
    );
    wikiTargetId =
      mentionedTarget?.mention?.databaseId ??
      mentionedTarget?.mention?.pageId ??
      null;
  }

  const slugProp = findPropertyByNames(properties, ["slug", "url", "路径", "链接", "别名"]);
  const rawSlug = readPropertyPlainText(slugProp) || title;
  const baseSlug = createSlug(rawSlug, pageId);

  let slug = baseSlug;
  let suffix = 2;
  while (options.usedSlugs.has(slug.toLowerCase())) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  options.usedSlugs.add(slug.toLowerCase());

  const categoryProp = findPropertyByNames(properties, [
    "category",
    "分类",
    "栏目",
    "type",
    "类型",
    "section",
  ]);
  const category =
    readPropertyPlainText(categoryProp) || options.defaultCategory || DEFAULT_CATEGORY;

  const subCategoryProp = findPropertyByNames(properties, ["subcategory", "sub_category", "子分类"]);
  const subCategory = readPropertyPlainText(subCategoryProp) || options.subCategory || undefined;

  const tagsProp = findPropertyByNames(properties, ["tags", "tag", "标签", "keywords", "关键词"]);
  const tags = Array.from(new Set(readPropertyMultiStrings(tagsProp)));

  const dateProp = findPropertyByNames(properties, [
    "date",
    "published date",
    "publish date",
    "created",
    "日期",
    "发布日期",
    "创建时间",
  ]);
  const createdTime = asString(rawPage.created_time);
  const lastEditedTime = asString(rawPage.last_edited_time);
  const date = formatDate(readPropertyDate(dateProp), createdTime);
  const updated = lastEditedTime ? formatDate(lastEditedTime) : undefined;

  const summaryProp = findPropertyByNames(properties, [
    "summary",
    "description",
    "excerpt",
    "摘要",
    "简介",
    "描述",
  ]);
  const summary = readPropertyPlainText(summaryProp);

  const pinnedProp = findPropertyByNames(properties, ["pinned", "pin", "置顶", "精选"]);
  const pinned = Boolean(
    pinnedProp && asString(pinnedProp.type) === "checkbox" && pinnedProp.checkbox === true,
  );

  const coverMedia = parseMediaRef(rawPage.cover);
  const icon = parseIcon(rawPage.icon);
  const iconMedia = icon?.type === "image" ? parseMediaRef(rawPage.icon) : undefined;

  const coverUrl = coverMedia
    ? coverMedia.sourceType === "file"
      ? `/api/notion/media?pageId=${encodeURIComponent(pageId)}&kind=cover`
      : coverMedia.url
    : undefined;

  const iconDisplay =
    icon?.type === "emoji"
      ? icon.value
      : icon?.type === "image"
        ? iconMedia?.sourceType === "file"
          ? `/api/notion/media?pageId=${encodeURIComponent(pageId)}&kind=icon`
          : icon.value
        : undefined;

  return {
    pageId,
    coverMedia,
    iconMedia,
    summary: {
      slug,
      title,
      date,
      updated: updated && updated !== date ? updated : undefined,
      category,
      subCategory,
      tags,
      summary,
      readingTime: 1,
      cover: coverUrl,
      icon: iconDisplay,
      pinned: pinned || undefined,
      kind: wikiTargetId ? "wiki" : "article",
      wikiTargetId: wikiTargetId ?? undefined,
      notionPageId: pageId,
      notionUrl: asString(rawPage.url) || undefined,
      lastEditedTime: lastEditedTime || undefined,
      relativePath: `notion:${pageId}`,
    },
  };
}

async function fetchBlockChildrenRaw(token: string, blockId: string): Promise<RawRecord[]> {
  const results: RawRecord[] = [];
  let cursor: string | undefined;

  do {
    const query = cursor
      ? `?page_size=100&start_cursor=${encodeURIComponent(cursor)}`
      : "?page_size=100";
    const data = await notionFetch<{
      results?: unknown[];
      has_more?: boolean;
      next_cursor?: string | null;
    }>(token, `/blocks/${blockId}/children${query}`);

    for (const item of asArray(data.results)) {
      const rec = asRecord(item);
      if (rec && rec.archived !== true && rec.in_trash !== true) {
        results.push(rec);
      }
    }

    cursor = data.has_more && data.next_cursor ? data.next_cursor : undefined;
  } while (cursor);

  return results;
}

function normalizeBlock(raw: RawRecord): NotionBlockNode | null {
  const id = normalizeNotionId(asString(raw.id));
  const type = asString(raw.type);
  if (!id || !type) return null;

  const payload = asRecord(raw[type]) ?? {};
  const node: NotionBlockNode = {
    id,
    type,
    color: asString(payload.color) || undefined,
  };

  if (payload.rich_text) {
    node.richText = parseRichText(payload.rich_text);
  }
  if (payload.caption) {
    node.caption = parseRichText(payload.caption);
  }

  switch (type) {
    case "heading_1":
    case "heading_2":
    case "heading_3":
      node.isToggleable = Boolean(payload.is_toggleable);
      break;
    case "to_do":
      node.checked = Boolean(payload.checked);
      break;
    case "code":
      node.language = asString(payload.language) || "plain text";
      break;
    case "equation":
      node.expression = asString(payload.expression);
      break;
    case "callout":
      node.icon = parseIcon(payload.icon);
      break;
    case "image":
    case "video":
    case "audio":
    case "file":
    case "pdf":
      node.media = parseMediaRef(payload);
      node.title = asString(payload.name) || undefined;
      break;
    case "bookmark":
    case "link_preview":
    case "embed":
      node.url = asString(payload.url) || undefined;
      break;
    case "table":
      node.tableWidth = typeof payload.table_width === "number" ? payload.table_width : undefined;
      node.hasColumnHeader = Boolean(payload.has_column_header);
      node.hasRowHeader = Boolean(payload.has_row_header);
      break;
    case "table_row":
      node.cells = asArray(payload.cells).map((cell) => parseRichText(cell));
      break;
    case "column":
      if (typeof payload.width_ratio === "number") {
        node.columnRatio = payload.width_ratio;
      }
      break;
    case "child_page":
    case "child_database":
      node.title = asString(payload.title) || undefined;
      break;
    default:
      break;
  }

  return node;
}

export async function fetchNotionBlockTree(
  token: string,
  blockId: string,
  depth = 0,
): Promise<NotionBlockNode[]> {
  if (depth > 8) return [];
  const rawBlocks = await fetchBlockChildrenRaw(token, blockId);
  const nodes: NotionBlockNode[] = [];

  for (const raw of rawBlocks) {
    const node = normalizeBlock(raw);
    if (!node) continue;

    // Skip recursing into child_page / child_database content blocks
    if (node.type === "child_page" || node.type === "child_database") {
      nodes.push(node);
      continue;
    }

    if (raw.has_children === true) {
      // Handle synced_block pointing to another source block
      let targetChildrenId = node.id;
      if (node.type === "synced_block") {
        const syncedPayload = asRecord(raw.synced_block);
        const syncedFrom = asRecord(syncedPayload?.synced_from);
        const originalId = normalizeNotionId(asString(syncedFrom?.block_id));
        if (originalId) {
          targetChildrenId = originalId;
        }
      }
      node.children = await fetchNotionBlockTree(token, targetChildrenId, depth + 1);
    }

    nodes.push(node);
  }

  return nodes;
}

async function queryDatabasePages(
  token: string,
  databaseId: string,
  publishStatuses: Set<string>,
  usedSlugs: Set<string>,
  defaultCategory?: string,
): Promise<NotionPageRecord[]> {
  const pages: NotionPageRecord[] = [];
  let cursor: string | undefined;

  do {
    const body: RawRecord = { page_size: 100 };
    if (cursor) body.start_cursor = cursor;

    const data = await notionFetch<{
      results?: unknown[];
      has_more?: boolean;
      next_cursor?: string | null;
    }>(token, `/databases/${databaseId}/query`, { method: "POST", body });

    for (const item of asArray(data.results)) {
      const rec = asRecord(item);
      if (!rec || asString(rec.object) !== "page") continue;
      const properties = asRecord(rec.properties) ?? {};
      if (!isDatabasePagePublished(properties, publishStatuses)) continue;

      const parsed = extractPageRecord(rec, { defaultCategory, usedSlugs });
      if (parsed) pages.push(parsed);
    }

    cursor = data.has_more && data.next_cursor ? data.next_cursor : undefined;
  } while (cursor);

  return pages;
}

async function discoverChildPagesFromRoot(
  token: string,
  rootPageId: string,
  publishStatuses: Set<string>,
  usedSlugs: Set<string>,
): Promise<NotionPageRecord[]> {
  const pages: NotionPageRecord[] = [];
  const rootChildren = await fetchBlockChildrenRaw(token, rootPageId);

  for (const child of rootChildren) {
    const childType = asString(child.type);
    const childId = normalizeNotionId(asString(child.id));
    if (!childId) continue;

    if (childType === "child_database") {
      const dbTitle = asString(asRecord(child.child_database)?.title) || undefined;
      const dbPages = await queryDatabasePages(
        token,
        childId,
        publishStatuses,
        usedSlugs,
        dbTitle,
      );
      pages.push(...dbPages);
      continue;
    }

    if (childType === "child_page") {
      const folderTitle = asString(asRecord(child.child_page)?.title) || DEFAULT_CATEGORY;
      const subBlocks = await fetchBlockChildrenRaw(token, childId);
      const nestedChildPages = subBlocks.filter((b) => asString(b.type) === "child_page");
      const nestedDatabases = subBlocks.filter((b) => asString(b.type) === "child_database");

      // If this child_page acts as a category folder (contains child pages/databases and little else)
      const nonContainerBlocks = subBlocks.filter((b) => {
        const t = asString(b.type);
        return t !== "child_page" && t !== "child_database";
      });

      if ((nestedChildPages.length > 0 || nestedDatabases.length > 0) && nonContainerBlocks.length <= 2) {
        for (const db of nestedDatabases) {
          const dbId = normalizeNotionId(asString(db.id));
          if (!dbId) continue;
          const dbPages = await queryDatabasePages(
            token,
            dbId,
            publishStatuses,
            usedSlugs,
            folderTitle,
          );
          pages.push(...dbPages);
        }
        for (const nested of nestedChildPages) {
          const nestedId = normalizeNotionId(asString(nested.id));
          if (!nestedId) continue;
          const rawPage = await notionFetch<RawRecord>(token, `/pages/${nestedId}`);
          const parsed = extractPageRecord(rawPage, {
            defaultCategory: folderTitle,
            usedSlugs,
          });
          if (parsed) pages.push(parsed);
        }
      } else {
        const rawPage = await notionFetch<RawRecord>(token, `/pages/${childId}`);
        const parsed = extractPageRecord(rawPage, {
          defaultCategory: DEFAULT_CATEGORY,
          usedSlugs,
        });
        if (parsed) pages.push(parsed);
      }
    }
  }

  return pages;
}

export async function fetchNotionPageList(
  config: NotionEnvConfig = getNotionConfig(),
): Promise<{ sourceKind: "database" | "page"; sourceId: string; pages: NotionPageRecord[] }> {
  if (!config.token) {
    throw new Error("NOTION_TOKEN is not configured.");
  }

  const usedSlugs = new Set<string>();
  let sourceKind: "database" | "page";
  let sourceId: string;
  let pages: NotionPageRecord[];

  if (config.databaseId) {
    sourceKind = "database";
    sourceId = config.databaseId;
    pages = await queryDatabasePages(
      config.token,
      config.databaseId,
      config.publishStatuses,
      usedSlugs,
    );
  } else if (config.rootPageId) {
    sourceKind = "page";
    sourceId = config.rootPageId;
    pages = await discoverChildPagesFromRoot(
      config.token,
      config.rootPageId,
      config.publishStatuses,
      usedSlugs,
    );
  } else {
    throw new Error("Neither NOTION_DATABASE_ID nor NOTION_ROOT_PAGE_ID is configured.");
  }

  pages.sort((a, b) => {
    const pinnedDiff = Number(Boolean(b.summary.pinned)) - Number(Boolean(a.summary.pinned));
    if (pinnedDiff !== 0) return pinnedDiff;
    const dateCompare = b.summary.date.localeCompare(a.summary.date);
    if (dateCompare !== 0) return dateCompare;
    return a.summary.title.localeCompare(b.summary.title, "zh-CN");
  });

  return { sourceKind, sourceId, pages };
}

export async function fetchNotionPostContent(
  token: string,
  pageRecord: NotionPageRecord,
  existingWikiSections?: SyncedWikiSection[],
): Promise<NotionFetchedPost> {
  if (pageRecord.summary.wikiTargetId) {
    return fetchNotionWikiContent(token, pageRecord, existingWikiSections);
  }

  const blocks = await fetchNotionBlockTree(token, pageRecord.pageId);
  const plainText = extractPlainTextFromBlocks(blocks);
  const outboundPageIds = extractOutboundPageIds(blocks);

  const summary: NoteSummary = {
    ...pageRecord.summary,
    summary: pageRecord.summary.summary || extractSummaryFromText(plainText),
    readingTime: estimateReadingTimeFromText(plainText),
  };

  return {
    summary,
    blocks,
    outboundPageIds,
    coverMedia: pageRecord.coverMedia,
  };
}

function createSubPageSlug(title: string, usedSlugs: Set<string>, fallbackId: string): string {
  const cleaned = title
    .replace(/\s*-\s*请点击跳转到该页面\s*/g, "")
    .trim();
  const base = createSlug(cleaned, fallbackId);
  let slug = base;
  let suffix = 2;
  while (usedSlugs.has(slug.toLowerCase())) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  usedSlugs.add(slug.toLowerCase());
  return slug;
}

function cleanWikiSubTitle(rawTitle: string): string {
  return rawTitle.replace(/\s*-\s*请点击跳转到该页面\s*/g, "").trim() || "Untitled";
}

function walkWikiStructure(
  blocks: NotionBlockNode[],
  childPages: Array<{ id: string; title: string }>,
  childDatabases: Array<{ id: string; title: string }>,
): void {
  for (const block of blocks) {
    if (block.type === "child_page" && block.id) {
      childPages.push({ id: block.id, title: block.title || "Untitled" });
    } else if (block.type === "child_database" && block.id) {
      childDatabases.push({ id: block.id, title: block.title || "专题列表" });
    } else if (block.children && block.children.length > 0) {
      walkWikiStructure(block.children, childPages, childDatabases);
    }
  }
}

async function queryRawDatabaseRows(token: string, databaseId: string): Promise<RawRecord[]> {
  const rows: RawRecord[] = [];
  let cursor: string | undefined;

  do {
    const body: RawRecord = { page_size: 100 };
    if (cursor) body.start_cursor = cursor;

    const data = await notionFetch<{
      results?: unknown[];
      has_more?: boolean;
      next_cursor?: string | null;
    }>(token, `/databases/${databaseId}/query`, { method: "POST", body });

    for (const item of asArray(data.results)) {
      const rec = asRecord(item);
      if (rec && asString(rec.object) === "page" && rec.archived !== true && rec.in_trash !== true) {
        rows.push(rec);
      }
    }

    cursor = data.has_more && data.next_cursor ? data.next_cursor : undefined;
  } while (cursor);

  return rows;
}

export async function fetchNotionWikiContent(
  token: string,
  pageRecord: NotionPageRecord,
  existingWikiSections?: SyncedWikiSection[],
): Promise<NotionFetchedPost> {
  const wikiId = pageRecord.summary.wikiTargetId!;

  // Resolve Wiki home metadata (title/icon/cover/last_edited_time)
  let wikiTitle = pageRecord.summary.title;
  let wikiIcon = pageRecord.summary.icon;
  let wikiCoverMedia = pageRecord.coverMedia;
  let wikiLastEdited = pageRecord.summary.lastEditedTime;

  try {
    const rawWiki = await notionFetch<RawRecord>(token, `/databases/${wikiId}`);
    const dbTitle = parseRichText(rawWiki.title).map((t) => t.plain_text).join("").trim();
    if (dbTitle && (!wikiTitle || wikiTitle === "Untitled")) {
      wikiTitle = dbTitle;
    }
    if (!wikiIcon) {
      const parsedIcon = parseIcon(rawWiki.icon);
      if (parsedIcon?.type === "emoji") wikiIcon = parsedIcon.value;
    }
    if (!wikiCoverMedia) {
      wikiCoverMedia = parseMediaRef(rawWiki.cover);
    }
    const dbEdited = asString(rawWiki.last_edited_time);
    if (dbEdited && (!wikiLastEdited || dbEdited > wikiLastEdited)) {
      wikiLastEdited = dbEdited;
    }
  } catch {
    try {
      const rawPage = await notionFetch<RawRecord>(token, `/pages/${wikiId}`);
      const props = asRecord(rawPage.properties) ?? {};
      const pageTitle = readPropertyPlainText(findPropertyByType(props, "title"));
      if (pageTitle && (!wikiTitle || wikiTitle === "Untitled")) {
        wikiTitle = pageTitle;
      }
      if (!wikiIcon) {
        const parsedIcon = parseIcon(rawPage.icon);
        if (parsedIcon?.type === "emoji") wikiIcon = parsedIcon.value;
      }
    } catch {
      // keep existing metadata
    }
  }

  const blocks = await fetchNotionBlockTree(token, wikiId);
  const plainText = extractPlainTextFromBlocks(blocks);
  const outboundPageIds = extractOutboundPageIds(blocks);

  const existingById = new Map<string, SyncedWikiSubPage>();
  for (const section of existingWikiSections ?? []) {
    for (const sub of section.pages) {
      existingById.set(sub.id.toLowerCase(), sub);
    }
  }

  const discoveredPages: Array<{ id: string; title: string }> = [];
  const discoveredDatabases: Array<{ id: string; title: string }> = [];
  walkWikiStructure(blocks, discoveredPages, discoveredDatabases);

  const usedSubSlugs = new Set<string>();
  const wikiSections: SyncedWikiSection[] = [];

  // 1. Direct child_page entries (e.g., 游戏特色, 目标玩家群体)
  if (discoveredPages.length > 0) {
    const pages: SyncedWikiSubPage[] = [];
    for (const item of discoveredPages) {
      let rawSub: RawRecord | null = null;
      try {
        rawSub = await notionFetch<RawRecord>(token, `/pages/${item.id}`);
      } catch {
        continue;
      }
      const subEdited = asString(rawSub.last_edited_time) || undefined;
      const props = asRecord(rawSub.properties) ?? {};
      const rawTitle = readPropertyPlainText(findPropertyByType(props, "title")) || item.title;
      const cleanTitle = cleanWikiSubTitle(rawTitle);
      const parsedIcon = parseIcon(rawSub.icon);
      const iconEmoji = parsedIcon?.type === "emoji" ? parsedIcon.value : undefined;
      const subSlug = createSubPageSlug(cleanTitle, usedSubSlugs, item.id);

      const cached = existingById.get(item.id.toLowerCase());
      if (cached && subEdited && cached.lastEditedTime === subEdited) {
        pages.push({
          ...cached,
          slug: subSlug,
          title: cleanTitle,
          icon: iconEmoji ?? cached.icon,
        });
        continue;
      }

      const subBlocks = await fetchNotionBlockTree(token, item.id);
      const subPlain = extractPlainTextFromBlocks(subBlocks);
      pages.push({
        id: item.id,
        slug: subSlug,
        title: cleanTitle,
        icon: iconEmoji,
        summary: extractSummaryFromText(subPlain),
        readingTime: estimateReadingTimeFromText(subPlain),
        lastEditedTime: subEdited,
        blocks: subBlocks,
      });
    }
    if (pages.length > 0) {
      wikiSections.push({
        id: "wiki-core-pages",
        title: "核心设定",
        kind: "pages",
        pages,
      });
    }
  }

  // 2. Embedded child_database entries (e.g., 架空世界构建, 游戏机制)
  for (const db of discoveredDatabases) {
    let rows: RawRecord[] = [];
    try {
      rows = await queryRawDatabaseRows(token, db.id);
    } catch {
      continue;
    }

    const pages: SyncedWikiSubPage[] = [];
    for (const row of rows) {
      const rowId = normalizeNotionId(asString(row.id));
      if (!rowId) continue;
      const subEdited = asString(row.last_edited_time) || undefined;
      const props = asRecord(row.properties) ?? {};
      const rawTitle = readPropertyPlainText(findPropertyByType(props, "title")) || "Untitled";
      const cleanTitle = cleanWikiSubTitle(rawTitle);
      const parsedIcon = parseIcon(row.icon);
      const iconEmoji = parsedIcon?.type === "emoji" ? parsedIcon.value : undefined;
      const subSlug = createSubPageSlug(cleanTitle, usedSubSlugs, rowId);

      const cached = existingById.get(rowId.toLowerCase());
      if (cached && subEdited && cached.lastEditedTime === subEdited) {
        pages.push({
          ...cached,
          slug: subSlug,
          title: cleanTitle,
          icon: iconEmoji ?? cached.icon,
        });
        continue;
      }

      const subBlocks = await fetchNotionBlockTree(token, rowId);
      const subPlain = extractPlainTextFromBlocks(subBlocks);
      pages.push({
        id: rowId,
        slug: subSlug,
        title: cleanTitle,
        icon: iconEmoji,
        summary: extractSummaryFromText(subPlain),
        readingTime: estimateReadingTimeFromText(subPlain),
        lastEditedTime: subEdited,
        blocks: subBlocks,
      });
    }

    if (pages.length > 0) {
      wikiSections.push({
        id: db.id,
        title: db.title,
        kind: "database",
        pages,
      });
    }
  }

  const totalWikiPages = wikiSections.reduce((sum, sec) => sum + sec.pages.length, 0);
  const resolvedSlug =
    pageRecord.summary.slug === "Untitled" && wikiTitle && wikiTitle !== "Untitled"
      ? createSlug(wikiTitle, wikiId)
      : pageRecord.summary.slug;

  const coverUrl = wikiCoverMedia
    ? wikiCoverMedia.sourceType === "file"
      ? `/api/notion/media?pageId=${encodeURIComponent(wikiId)}&kind=cover`
      : wikiCoverMedia.url
    : pageRecord.summary.cover;

  const summary: NoteSummary = {
    ...pageRecord.summary,
    slug: resolvedSlug,
    title: wikiTitle,
    icon: wikiIcon,
    cover: coverUrl,
    kind: "wiki",
    wikiTargetId: wikiId,
    wikiPageCount: totalWikiPages,
    lastEditedTime: wikiLastEdited,
    summary: pageRecord.summary.summary || extractSummaryFromText(plainText),
    readingTime: estimateReadingTimeFromText(plainText),
  };

  return {
    summary,
    blocks,
    outboundPageIds,
    coverMedia: wikiCoverMedia,
    wikiSections,
  };
}

export async function fetchFreshBlockMediaUrl(
  token: string,
  blockId: string,
): Promise<string | null> {
  const normalized = normalizeNotionId(blockId);
  if (!normalized) return null;
  const raw = await notionFetch<RawRecord>(token, `/blocks/${normalized}`);
  const node = normalizeBlock(raw);
  return node?.media?.url ?? null;
}

export async function fetchFreshPageMediaUrl(
  token: string,
  pageId: string,
  kind: "cover" | "icon",
): Promise<string | null> {
  const normalized = normalizeNotionId(pageId);
  if (!normalized) return null;
  const raw = await notionFetch<RawRecord>(token, `/pages/${normalized}`);
  const media = parseMediaRef(kind === "cover" ? raw.cover : raw.icon);
  return media?.url ?? null;
}
