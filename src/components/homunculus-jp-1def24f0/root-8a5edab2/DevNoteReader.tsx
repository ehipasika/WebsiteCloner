"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import type { NoteDetail } from "@/lib/notes/types";

import blogStyles from "./BlogProse.module.css";
import styles from "./Homunculus.module.css";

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
  }, [note]);

  const handleProseClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const target = event.target as HTMLElement | null;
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
        </div>
        <Link
          className={blogStyles.permalink}
          href={`/notes/${encodeURIComponent(note.meta.slug)}`}
        >
          /notes/{note.meta.slug} ↗
        </Link>
      </div>

      <header className={blogStyles.readerHeader}>
        <span className={styles.detailRule} aria-hidden="true" />
        {note.meta.cover ? (
          <figure className={blogStyles.readerCover}>
            {/* eslint-disable-next-line @next/next/no-img-element -- external/proxied Notion cover asset */}
            <img src={note.meta.cover} alt={note.meta.title} loading="eager" />
          </figure>
        ) : null}
        <h1 className={blogStyles.readerTitle}>
          {note.meta.icon && !note.meta.icon.startsWith("http") && !note.meta.icon.startsWith("/") ? (
            <span className={blogStyles.noteIcon} aria-hidden="true">
              {note.meta.icon}
            </span>
          ) : null}
          {note.meta.title}
        </h1>
        <div className={blogStyles.readerMeta}>
          <time dateTime={note.meta.date}>{note.meta.date}</time>
          <span className={blogStyles.noteCategoryBadge}>{note.meta.category}</span>
          {note.meta.subCategory ? <span>{note.meta.subCategory}</span> : null}
          {note.meta.updated && note.meta.updated !== note.meta.date ? (
            <span>updated {note.meta.updated}</span>
          ) : null}
          <span>{note.meta.readingTime} min read</span>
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

      {note.toc.length >= 2 ? (
        <nav className={blogStyles.tocBox} aria-label="Table of contents">
          <p className={blogStyles.tocHeading}>Contents</p>
          <ul className={blogStyles.tocList}>
            {note.toc.map((item) => (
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
        dangerouslySetInnerHTML={{ __html: note.html }}
      />

      {note.backlinks.length > 0 || note.prev || note.next ? (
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
