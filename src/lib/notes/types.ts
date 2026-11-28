export interface NoteSummary {
  slug: string;
  title: string;
  date: string;
  updated?: string;
  category: string;
  subCategory?: string;
  tags: string[];
  summary: string;
  readingTime: number;
  cover?: string;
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

export interface NoteDetail {
  meta: NoteSummary;
  html: string;
  toc: TocItem[];
  backlinks: BacklinkItem[];
  prev: AdjacentNote | null;
  next: AdjacentNote | null;
}

export interface NotesSourceInfo {
  mode: "vault" | "fallback";
  vaultRoot: string;
  notesRoot: string;
}
