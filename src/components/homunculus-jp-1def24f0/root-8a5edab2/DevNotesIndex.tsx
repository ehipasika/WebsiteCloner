"use client";

import { useMemo, useState } from "react";

import type { NoteCategory, NotesSourceMode, NoteSummary } from "@/lib/notes/types";

import blogStyles from "./BlogProse.module.css";
import styles from "./Homunculus.module.css";

const ALL_TAB = "ALL";

type DevNotesIndexProps = {
  notes: NoteSummary[];
  categories: NoteCategory[];
  activeTab: string | null;
  sourceMode: NotesSourceMode;
  onSelectTab: (tab: string | null) => void;
  onSelectNote: (slug: string) => void;
  onPrefetchNote?: (slug: string) => void;
};

export function DevNotesIndex({
  notes,
  categories,
  activeTab,
  sourceMode,
  onSelectTab,
  onSelectNote,
  onPrefetchNote,
}: DevNotesIndexProps) {
  const [selectedTag, setSelectedTag] = useState<string>("ALL");

  const resolvedTab = useMemo(() => {
    if (!activeTab) return ALL_TAB;
    return categories.some((category) => category.name === activeTab)
      ? activeTab
      : ALL_TAB;
  }, [activeTab, categories]);

  const notesInTab = useMemo(() => {
    if (resolvedTab === ALL_TAB) return notes;
    return notes.filter((note) => note.category === resolvedTab);
  }, [notes, resolvedTab]);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notesInTab) {
      for (const tag of note.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
      .map(([tag]) => tag);
  }, [notesInTab]);

  const effectiveTag = selectedTag !== "ALL" && tags.includes(selectedTag) ? selectedTag : "ALL";

  const filteredNotes = useMemo(() => {
    if (effectiveTag === "ALL") return notesInTab;
    return notesInTab.filter((note) => note.tags.includes(effectiveTag));
  }, [effectiveTag, notesInTab]);

  const handleTabClick = (tabName: string | null) => {
    setSelectedTag("ALL");
    onSelectTab(tabName);
  };

  return (
    <div className={blogStyles.notesBlock}>
      <span className={styles.detailRule} aria-hidden="true" />
      <h2>我的博客</h2>
      <p className={blogStyles.notesLead}>
        来自 Notion 的游戏艺术思考、技术沉淀与互动实验记录。
      </p>

      {sourceMode === "fallback" ? (
        <div className={blogStyles.sourceNotice}>
          当前展示内置示例文章。在项目根目录创建 <code>.env.local</code> 并配置{" "}
          <code>NOTION_TOKEN</code> 与 <code>NOTION_DATABASE_ID</code>（或{" "}
          <code>NOTION_ROOT_PAGE_ID</code>）后，即可直连你的 Notion 账户渲染文章；运行{" "}
          <code>npm run sync:notion</code> 可将文章与图片沉淀到 GitHub 仓库进行版本控制。
        </div>
      ) : null}

      <nav className={blogStyles.tabBar} role="tablist" aria-label="博客分类">
        <button
          type="button"
          role="tab"
          aria-selected={resolvedTab === ALL_TAB}
          className={`${blogStyles.tabButton} ${
            resolvedTab === ALL_TAB ? blogStyles.tabButtonActive : ""
          }`}
          onClick={() => handleTabClick(null)}
        >
          <span>全部</span>
          <span className={blogStyles.tabCount}>{notes.length}</span>
        </button>

        {categories.map((category) => {
          const isActive = resolvedTab === category.name;
          return (
            <button
              key={category.name}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`${blogStyles.tabButton} ${
                isActive ? blogStyles.tabButtonActive : ""
              }`}
              onClick={() => handleTabClick(category.name)}
            >
              <span>{category.name}</span>
              <span className={blogStyles.tabCount}>{category.count}</span>
            </button>
          );
        })}
      </nav>

      {tags.length > 0 ? (
        <nav className={blogStyles.filterBar} aria-label="按标签筛选">
          <button
            type="button"
            className={`${blogStyles.filterButton} ${
              effectiveTag === "ALL" ? blogStyles.filterButtonActive : ""
            }`}
            onClick={() => setSelectedTag("ALL")}
          >
            All ({notesInTab.length})
          </button>
          {tags.map((tag) => (
            <span key={tag} className={blogStyles.filterTagGroup}>
              <span className={blogStyles.filterSlash} aria-hidden="true">
                /
              </span>
              <button
                type="button"
                className={`${blogStyles.filterButton} ${
                  effectiveTag === tag ? blogStyles.filterButtonActive : ""
                }`}
                onClick={() => setSelectedTag(tag)}
              >
                #{tag}
              </button>
            </span>
          ))}
        </nav>
      ) : null}

      {filteredNotes.length === 0 ? (
        <p className={blogStyles.emptyState}>
          {resolvedTab === ALL_TAB
            ? "暂无可展示的文章。请检查 Notion 中对应文章是否已设为 Published / 已发布，并已通过 Connections 授权给你的 Integration。"
            : `「${resolvedTab}」分类下暂无文章，在 Notion 中新增对应分类文章后刷新或重新同步即可显示。`}
        </p>
      ) : (
        <div className={blogStyles.notesList}>
          {filteredNotes.map((note) => (
            <button
              key={note.slug}
              type="button"
              className={blogStyles.noteItem}
              onClick={() => onSelectNote(note.slug)}
              onMouseEnter={() => onPrefetchNote?.(note.slug)}
            >
              <div className={blogStyles.noteMetaRow}>
                <time dateTime={note.date}>{note.date}</time>
                {resolvedTab === ALL_TAB ? (
                  <span className={blogStyles.noteCategoryBadge}>{note.category}</span>
                ) : null}
                {note.kind === "wiki" ? (
                  <span className={blogStyles.wikiBadge}>
                    WIKI{note.wikiPageCount ? ` · ${note.wikiPageCount} 篇` : ""}
                  </span>
                ) : null}
                {note.subCategory ? <span>{note.subCategory}</span> : null}
                <span>{note.readingTime} min read</span>
              </div>
              <h3 className={blogStyles.noteTitle}>
                {note.icon && !note.icon.startsWith("http") && !note.icon.startsWith("/") ? (
                  <span className={blogStyles.noteIcon} aria-hidden="true">
                    {note.icon}
                  </span>
                ) : null}
                {note.title}
              </h3>
              {note.summary ? (
                <p className={blogStyles.noteSummary}>{note.summary}</p>
              ) : null}
              {note.tags.length > 0 ? (
                <div className={blogStyles.noteTags}>
                  {note.tags.map((tag) => (
                    <span className={blogStyles.noteTag} key={tag}>
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
