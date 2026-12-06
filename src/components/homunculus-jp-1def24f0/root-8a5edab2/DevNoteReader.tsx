"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getNoteShortCode, getNoteShortPath } from "@/lib/notes/short-link";
import type { NoteDetail, RenderedWikiSubPage } from "@/lib/notes/types";

import blogStyles from "./BlogProse.module.css";
import styles from "./Homunculus.module.css";
import { NoteShareBar } from "./NoteShareBar";

type DevNoteReaderProps = {
  note: NoteDetail | null;
  loading: boolean;
  error: string | null;
  onBackToList: (targetTab?: string | null) => void;
  onSelectNote: (slug: string) => void;
};

let mermaidInitialized = false;

export function DevNoteReader({
  note,
  loading,
  error,
  onBackToList,
  onSelectNote,
}: DevNoteReaderProps) {
  const proseRef = useRef<HTMLDivElement | null>(null);
  const [copiedShortUrl, setCopiedShortUrl] = useState(false);
  const [wikiPageState, setWikiPageState] = useState<{
    noteSlug: string;
    pageSlug: string | null;
  }>(() => ({
    noteSlug: note?.meta.slug ?? "",
    pageSlug:
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("page")
        : null,
  }));

  const activeWikiPageSlug =
    note && wikiPageState.noteSlug === note.meta.slug ? wikiPageState.pageSlug : null;

  const flatWikiPages = useMemo<RenderedWikiSubPage[]>(() => {
    if (!note?.wiki?.sections) return [];
    return note.wiki.sections.flatMap((section) => section.pages);
  }, [note]);

  const activeWikiPage = useMemo<RenderedWikiSubPage | null>(() => {
    if (!activeWikiPageSlug || flatWikiPages.length === 0) return null;
    return (
      flatWikiPages.find(
        (page) => page.slug.toLowerCase() === activeWikiPageSlug.toLowerCase(),
      ) ?? null
    );
  }, [activeWikiPageSlug, flatWikiPages]);

  const selectWikiPage = useCallback(
    (pageSlug: string | null) => {
      if (!note) return;
      setWikiPageState({ noteSlug: note.meta.slug, pageSlug });
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (pageSlug) {
          url.searchParams.set("page", pageSlug);
        } else {
          url.searchParams.delete("page");
        }
        window.history.replaceState(null, "", `${url.pathname}${url.search}`);
      }
      proseRef.current?.closest("section[role='dialog']")?.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    },
    [note],
  );

  const displayedHtml = activeWikiPage ? activeWikiPage.html : (note?.html ?? "");
  const displayedToc = activeWikiPage ? activeWikiPage.toc : (note?.toc ?? []);

  useEffect(() => {
    if (typeof document === "undefined" || !note) return;
    const title = activeWikiPage ? activeWikiPage.title : note.meta.title;
    document.title = `${title} — #003 我的博客`;
  }, [activeWikiPage, note]);

  useEffect(() => {
    const container = proseRef.current;
    if (!container || !note) return;

    const mermaidNodes = Array.from(
      container.querySelectorAll<HTMLElement>(".obsidian-mermaid[data-mermaid-code]"),
    );
    if (mermaidNodes.length === 0) return;

    let cancelled = false;

    async function renderDiagrams() {
      const { default: mermaid } = await import("mermaid");
      if (cancelled) return;

      if (!mermaidInitialized) {
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "neutral",
          fontFamily: "var(--jp-font), sans-serif",
          themeVariables: {
            primaryColor: "#d4d4d4",
            primaryTextColor: "#111111",
            primaryBorderColor: "#111111",
            lineColor: "#222222",
            secondaryColor: "#e6e6e6",
            tertiaryColor: "#ececec",
          },
        });
        mermaidInitialized = true;
      }

      for (let index = 0; index < mermaidNodes.length; index += 1) {
        if (cancelled) return;
        const element = mermaidNodes[index];
        const source = element?.getAttribute("data-mermaid-code");
        if (!element || !source) continue;

        try {
          const uniqueId = `mermaid-${Date.now()}-${index}`;
          const { svg } = await mermaid.render(uniqueId, source);
          if (!cancelled) {
            element.innerHTML = svg;
          }
        } catch {
          // Keep raw code fallback if Mermaid syntax in a note is invalid
        }
      }
    }

    void renderDiagrams();

    return () => {
      cancelled = true;
    };
  }, [note, displayedHtml]);

  const handleProseClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const target = event.target as HTMLElement | null;

    const wikiAnchor = target?.closest<HTMLAnchorElement>("a[data-wiki-page]");
    if (wikiAnchor) {
      const wikiPageSlug = wikiAnchor.getAttribute("data-wiki-page");
      if (wikiPageSlug) {
        event.preventDefault();
        selectWikiPage(wikiPageSlug);
        return;
      }
    }

    const anchor = target?.closest<HTMLAnchorElement>("a[data-note-slug]");
    if (!anchor) return;

    const slug = anchor.getAttribute("data-note-slug");
    if (!slug) return;

    event.preventDefault();
    onSelectNote(slug);
  };

  if (loading && !note) {
    return (
      <div className={blogStyles.notesBlock}>
        <div className={blogStyles.readerToolbar}>
          <button type="button" className={blogStyles.backButton} onClick={() => onBackToList()}>
            ← 返回我的博客
          </button>
        </div>
        <div className={blogStyles.loadingState}>LOADING NOTE...</div>
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className={blogStyles.notesBlock}>
        <div className={blogStyles.readerToolbar}>
          <button type="button" className={blogStyles.backButton} onClick={() => onBackToList()}>
            ← 返回我的博客
          </button>
        </div>
        <p className={blogStyles.emptyState}>{error ?? "未找到该篇文章。"}</p>
      </div>
    );
  }

  const wikiSections = note.wiki?.sections ?? [];
  const isWiki = wikiSections.length > 0;
  const activeWikiIndex = activeWikiPage
    ? flatWikiPages.findIndex((p) => p.slug === activeWikiPage.slug)
    : -1;
  const prevWikiPage = activeWikiIndex > 0 ? flatWikiPages[activeWikiIndex - 1] : null;
  const nextWikiPage =
    activeWikiIndex >= 0 && activeWikiIndex < flatWikiPages.length - 1
      ? flatWikiPages[activeWikiIndex + 1]
      : null;

  const displayTitle = activeWikiPage ? activeWikiPage.title : note.meta.title;
  const displayIcon = activeWikiPage ? activeWikiPage.icon : note.meta.icon;
  const displayReadingTime = activeWikiPage ? activeWikiPage.readingTime : note.meta.readingTime;
  const shortCode = getNoteShortCode(note.meta);
  const shortPath = getNoteShortPath(note.meta, activeWikiPage?.slug);

  const handleCopyShortLink = () => {
    if (typeof window === "undefined" || !navigator.clipboard) return;
    const fullUrl = `${window.location.origin}${shortPath}`;
    void navigator.clipboard.writeText(fullUrl).then(() => {
      setCopiedShortUrl(true);
      window.setTimeout(() => setCopiedShortUrl(false), 1800);
    });
  };

  return (
    <div className={blogStyles.notesBlock}>
      <div className={blogStyles.readerToolbar}>
        <div className={blogStyles.readerBreadcrumbs}>
          <button type="button" className={blogStyles.backButton} onClick={() => onBackToList()}>
            ← 我的博客
          </button>
          <span className={blogStyles.breadcrumbSlash} aria-hidden="true">
            /
          </span>
          <button
            type="button"
            className={blogStyles.backButton}
            onClick={() => onBackToList(note.meta.category)}
          >
            {note.meta.category}
          </button>
          {activeWikiPage ? (
            <>
              <span className={blogStyles.breadcrumbSlash} aria-hidden="true">
                /
              </span>
              <button
                type="button"
                className={blogStyles.backButton}
                onClick={() => selectWikiPage(null)}
              >
                {note.meta.title}
              </button>
            </>
          ) : null}
        </div>
        <div className={blogStyles.permalinkGroup}>
          <Link className={blogStyles.permalink} href={shortPath}>
            /p/{shortCode}
            {activeWikiPage ? `?page=${activeWikiPage.slug}` : ""} ↗
          </Link>
          <button
            type="button"
            className={blogStyles.copyPermalinkButton}
            onClick={handleCopyShortLink}
            aria-label="复制短链接"
          >
            {copiedShortUrl ? "已复制" : "复制"}
          </button>
        </div>
      </div>

      <header className={blogStyles.readerHeader}>
        <span className={styles.detailRule} aria-hidden="true" />
        {!activeWikiPage && note.meta.cover ? (
          <figure className={blogStyles.readerCover}>
            {/* eslint-disable-next-line @next/next/no-img-element -- external/proxied Notion cover asset */}
            <img src={note.meta.cover} alt={note.meta.title} loading="eager" />
          </figure>
        ) : null}
        <h1 className={blogStyles.readerTitle}>
          {displayIcon && !displayIcon.startsWith("http") && !displayIcon.startsWith("/") ? (
            <span className={blogStyles.noteIcon} aria-hidden="true">
              {displayIcon}
            </span>
          ) : null}
          {displayTitle}
        </h1>
        <div className={blogStyles.readerMeta}>
          <time dateTime={note.meta.date}>{note.meta.date}</time>
          <span className={blogStyles.noteCategoryBadge}>{note.meta.category}</span>
          {isWiki ? (
            <span className={blogStyles.wikiBadge}>WIKI · {flatWikiPages.length} 篇</span>
          ) : null}
          {note.meta.subCategory ? <span>{note.meta.subCategory}</span> : null}
          {note.meta.updated && note.meta.updated !== note.meta.date ? (
            <span>updated {note.meta.updated}</span>
          ) : null}
          <span>{displayReadingTime} min read</span>
        </div>
        {note.meta.tags.length > 0 ? (
          <div className={blogStyles.noteTags}>
            {note.meta.tags.map((tag) => (
              <span className={blogStyles.noteTag} key={tag}>
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
      </header>

      {isWiki ? (
        <details className={blogStyles.wikiDrawer} open={Boolean(activeWikiPage)}>
          <summary className={blogStyles.wikiDrawerSummary}>
            <span className={blogStyles.wikiDrawerLabel}>
              WIKI 专题目录 · 共 {flatWikiPages.length} 篇
            </span>
            <span className={blogStyles.wikiDrawerCurrent}>
              当前：{activeWikiPage ? activeWikiPage.title : "总览"}
            </span>
          </summary>
          <div className={blogStyles.wikiDrawerBody}>
            <div className={blogStyles.wikiDrawerOverviewRow}>
              <button
                type="button"
                className={`${blogStyles.wikiDrawerItem} ${
                  !activeWikiPage ? blogStyles.wikiDrawerItemActive : ""
                }`}
                onClick={() => selectWikiPage(null)}
              >
                {note.meta.icon && !note.meta.icon.startsWith("http") ? `${note.meta.icon} ` : ""}
                总览 · {note.meta.title}
              </button>
            </div>
            {wikiSections.map((section) => (
              <div key={section.id} className={blogStyles.wikiDrawerSection}>
                <p className={blogStyles.wikiDrawerSectionTitle}>
                  {section.title} ({section.pages.length})
                </p>
                <div className={blogStyles.wikiDrawerGrid}>
                  {section.pages.map((sub) => {
                    const isCurrent = activeWikiPage?.slug === sub.slug;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        className={`${blogStyles.wikiDrawerItem} ${
                          isCurrent ? blogStyles.wikiDrawerItemActive : ""
                        }`}
                        onClick={() => selectWikiPage(sub.slug)}
                      >
                        {sub.icon ? `${sub.icon} ` : ""}
                        {sub.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      {displayedToc.length >= 2 ? (
        <nav className={blogStyles.tocBox} aria-label="Table of contents">
          <p className={blogStyles.tocHeading}>Contents</p>
          <ul className={blogStyles.tocList}>
            {displayedToc.map((item) => (
              <li
                key={item.id}
                className={`${blogStyles.tocItem} ${
                  item.level === 3 ? blogStyles.tocItemLevel3 : ""
                }`}
              >
                <a href={`#${item.id}`}>{item.text}</a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <div
        ref={proseRef}
        className={blogStyles.blogProse}
        onClick={handleProseClick}
        dangerouslySetInnerHTML={{ __html: displayedHtml }}
      />

      <NoteShareBar
        title={displayTitle}
        summary={activeWikiPage?.summary || note.meta.summary}
        shortPath={shortPath}
        cover={note.meta.cover}
      />

      {activeWikiPage ? (
        <footer className={blogStyles.readerFooter}>
          <nav className={blogStyles.adjacentNav} aria-label="Wiki chapter navigation">
            {prevWikiPage ? (
              <button
                type="button"
                className={blogStyles.adjacentButton}
                onClick={() => selectWikiPage(prevWikiPage.slug)}
              >
                <span className={blogStyles.adjacentLabel}>← 上一节</span>
                <span className={blogStyles.adjacentTitle}>{prevWikiPage.title}</span>
              </button>
            ) : (
              <button
                type="button"
                className={blogStyles.adjacentButton}
                onClick={() => selectWikiPage(null)}
              >
                <span className={blogStyles.adjacentLabel}>← 返回专题总览</span>
                <span className={blogStyles.adjacentTitle}>{note.meta.title}</span>
              </button>
            )}
            {nextWikiPage ? (
              <button
                type="button"
                className={`${blogStyles.adjacentButton} ${blogStyles.adjacentButtonNext}`}
                onClick={() => selectWikiPage(nextWikiPage.slug)}
              >
                <span className={blogStyles.adjacentLabel}>下一节 →</span>
                <span className={blogStyles.adjacentTitle}>{nextWikiPage.title}</span>
              </button>
            ) : (
              <button
                type="button"
                className={`${blogStyles.adjacentButton} ${blogStyles.adjacentButtonNext}`}
                onClick={() => selectWikiPage(null)}
              >
                <span className={blogStyles.adjacentLabel}>专题总览 ↗</span>
                <span className={blogStyles.adjacentTitle}>{note.meta.title}</span>
              </button>
            )}
          </nav>
        </footer>
      ) : note.backlinks.length > 0 || note.prev || note.next ? (
        <footer className={blogStyles.readerFooter}>
          {note.backlinks.length > 0 ? (
            <section className={blogStyles.backlinksSection} aria-label="Backlinks">
              <p className={blogStyles.backlinksHeading}>Referenced By</p>
              <div className={blogStyles.backlinksList}>
                {note.backlinks.map((backlink) => (
                  <button
                    key={backlink.slug}
                    type="button"
                    className={blogStyles.backlinkButton}
                    onClick={() => onSelectNote(backlink.slug)}
                  >
                    <span>{backlink.title}</span>
                    <span className={blogStyles.backlinkDate}>{backlink.date}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {note.prev || note.next ? (
            <nav className={blogStyles.adjacentNav} aria-label="Adjacent notes">
              {note.prev ? (
                <button
                  type="button"
                  className={blogStyles.adjacentButton}
                  onClick={() => onSelectNote(note.prev!.slug)}
                >
                  <span className={blogStyles.adjacentLabel}>← PREV</span>
                  <span className={blogStyles.adjacentTitle}>{note.prev.title}</span>
                </button>
              ) : (
                <div />
              )}
              {note.next ? (
                <button
                  type="button"
                  className={`${blogStyles.adjacentButton} ${blogStyles.adjacentButtonNext}`}
                  onClick={() => onSelectNote(note.next!.slug)}
                >
                  <span className={blogStyles.adjacentLabel}>NEXT →</span>
                  <span className={blogStyles.adjacentTitle}>{note.next.title}</span>
                </button>
              ) : null}
            </nav>
          ) : null}
        </footer>
      ) : null}
    </div>
  );
}
