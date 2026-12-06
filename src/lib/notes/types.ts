export type NotesSourceMode = "notion-live" | "notion-synced" | "vault" | "fallback";

export interface NoteSummary {
  slug: string;
  shortCode?: string;
  title: string;
  date: string;
  updated?: string;
  category: string;
  subCategory?: string;
  tags: string[];
  summary: string;
  readingTime: number;
  cover?: string;
  icon?: string;
  pinned?: boolean;
  kind?: "article" | "wiki";
  wikiTargetId?: string;
  wikiPageCount?: number;
  notionPageId?: string;
  notionUrl?: string;
  lastEditedTime?: string;
  relativePath: string;
}

export interface NoteCategory {
  name: string;
  count: number;
}

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface BacklinkItem {
  slug: string;
  title: string;
  date: string;
}

export interface AdjacentNote {
  slug: string;
  title: string;
}

export interface RenderedWikiSubPage {
  id: string;
  slug: string;
  title: string;
  icon?: string;
  summary: string;
  readingTime: number;
  html: string;
  toc: TocItem[];
}

export interface RenderedWikiSection {
  id: string;
  title: string;
  kind: "pages" | "database";
  pages: RenderedWikiSubPage[];
}

export interface NoteDetail {
  meta: NoteSummary;
  html: string;
  toc: TocItem[];
  backlinks: BacklinkItem[];
  prev: AdjacentNote | null;
  next: AdjacentNote | null;
  wiki?: {
    sections: RenderedWikiSection[];
  };
}

export interface NotesSourceInfo {
  mode: NotesSourceMode;
  vaultRoot: string;
  notesRoot: string;
  syncedAt?: string;
}

export interface NotionAnnotations {
  bold: boolean;
  italic: boolean;
  strikethrough: boolean;
  underline: boolean;
  code: boolean;
  color: string;
}

export interface NotionRichTextItem {
  type: "text" | "mention" | "equation";
  plain_text: string;
  href?: string | null;
  annotations: NotionAnnotations;
  equation?: { expression: string };
  mention?: {
    type: string;
    pageId?: string;
    databaseId?: string;
    dateStart?: string;
    dateEnd?: string | null;
    linkUrl?: string;
  };
}

export interface NotionMediaRef {
  url: string;
  expiryTime?: string | null;
  sourceType: "file" | "external";
  localPath?: string;
}

export interface NotionBlockNode {
  id: string;
  type: string;
  color?: string;
  richText?: NotionRichTextItem[];
  caption?: NotionRichTextItem[];
  checked?: boolean;
  isToggleable?: boolean;
  language?: string;
  expression?: string;
  icon?: { type: "emoji" | "image"; value: string } | null;
  media?: NotionMediaRef;
  url?: string;
  title?: string;
  tableWidth?: number;
  hasColumnHeader?: boolean;
  hasRowHeader?: boolean;
  cells?: NotionRichTextItem[][];
  columnRatio?: number;
  children?: NotionBlockNode[];
}

export interface SyncedWikiSubPage {
  id: string;
  slug: string;
  title: string;
  icon?: string;
  summary: string;
  readingTime: number;
  lastEditedTime?: string;
  blocks: NotionBlockNode[];
}

export interface SyncedWikiSection {
  id: string;
  title: string;
  kind: "pages" | "database";
  pages: SyncedWikiSubPage[];
}

export interface SyncedNotionPost {
  meta: NoteSummary;
  blocks: NotionBlockNode[];
  outboundPageIds: string[];
  wikiSections?: SyncedWikiSection[];
}

export interface SyncedNotionIndex {
  version: 1;
  syncedAt: string;
  sourceKind: "database" | "page";
  sourceId: string;
  categories: NoteCategory[];
  posts: NoteSummary[];
}
