"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { siteCopy } from "@/content/siteCopy";
import type { NoteCategory, NoteDetail, NotesSourceMode, NoteSummary } from "@/lib/notes/types";

import { DevNoteReader } from "./DevNoteReader";
import { DevNotesIndex } from "./DevNotesIndex";
import styles from "./Homunculus.module.css";
import type { DetailKind } from "./types";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";

type DetailPanelProps = {
  closing?: boolean;
  instant?: boolean;
  detail: DetailKind;
  onClose: () => void;
  notes?: NoteSummary[];
  categories?: NoteCategory[];
  activeTab?: string | null;
  sourceMode?: NotesSourceMode;
  activeNoteSlug?: string | null;
  initialNoteDetail?: NoteDetail | null;
  onSelectTab?: (tab: string | null) => void;
  onSelectNoteSlug?: (slug: string | null) => void;
};

export function DetailPanel({
  closing = false,
  instant = false,
  detail,
  onClose,
  notes = [],
  categories = [],
  activeTab = null,
  sourceMode = "fallback",
  activeNoteSlug = null,
  initialNoteDetail = null,
  onSelectTab,
  onSelectNoteSlug,
}: DetailPanelProps) {
  const title = siteCopy.details.titles[detail];
  const copy = siteCopy.details;
  const overlayRef = useRef<HTMLElement | null>(null);
  const [notesBySlug, setNotesBySlug] = useState<Record<string, NoteDetail>>(() =>
    initialNoteDetail ? { [initialNoteDetail.meta.slug]: initialNoteDetail } : {},
  );
  const [errorsBySlug, setErrorsBySlug] = useState<Record<string, string>>({});

  const fetchNote = useCallback(async (slug: string): Promise<NoteDetail> => {
    const response = await fetch(`/api/notes/${encodeURIComponent(slug)}`);
    if (!response.ok) {
      throw new Error(response.status === 404 ? "未找到该篇开发笔记。" : "加载笔记失败，请稍后重试。");
    }
    return (await response.json()) as NoteDetail;
  }, []);

  const prefetchNote = useCallback(
    (slug: string) => {
      if (notesBySlug[slug]) return;
      void fetchNote(slug)
        .then((loaded) => {
          setNotesBySlug((prev) => (prev[slug] ? prev : { ...prev, [slug]: loaded }));
        })
        .catch(() => {});
    },
    [fetchNote, notesBySlug],
  );

  const currentNote = activeNoteSlug ? (notesBySlug[activeNoteSlug] ?? null) : null;
  const noteError = activeNoteSlug ? (errorsBySlug[activeNoteSlug] ?? null) : null;
  const loadingNote = Boolean(detail === "company" && activeNoteSlug && !currentNote && !noteError);

  useEffect(() => {
    if (detail !== "company" || !activeNoteSlug) return;
    overlayRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    if (notesBySlug[activeNoteSlug] || errorsBySlug[activeNoteSlug]) return;

    let cancelled = false;
    void fetchNote(activeNoteSlug)
      .then((loaded) => {
        if (cancelled) return;
        setNotesBySlug((prev) => ({ ...prev, [activeNoteSlug]: loaded }));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "加载笔记失败。";
        setErrorsBySlug((prev) => ({ ...prev, [activeNoteSlug]: message }));
      });

    return () => {
      cancelled = true;
    };
  }, [activeNoteSlug, detail, errorsBySlug, fetchNote, notesBySlug]);

  const handleSelectSlug = (slug: string | null) => {
    onSelectNoteSlug?.(slug);
    if (!slug) {
      overlayRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <section
      ref={overlayRef}
      className={`${styles.detailOverlay} ${styles[`detail_${detail}`]} ${
        instant ? styles.detailOverlayInstant : ""
      } ${closing ? styles.overlayLeaving : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title.display}
    >
      <button
        className={styles.closeControl}
        type="button"
        onClick={onClose}
        aria-label={`${copy.closePrefix} ${title.display}`}
      >
        <Image src={`${ASSET_ROOT}/chrome/detail_close.webp`} alt="" fill sizes="40px" />
      </button>
      <div className={styles.detailBackdrop} aria-hidden="true" />
      <div className={styles.detailDocument}>
        <h1 className={styles.detailTitle}>{title.display}</h1>
        <article className={styles.detailBody}>
          {detail === "who" ? (
            <div className={styles.proseBlock}>
              <span className={styles.detailRule} aria-hidden="true" />
              <h2>{copy.who.heading}</h2>
              <p className={styles.jpCopy}>{copy.who.primaryCopy}</p>
              <p>{copy.who.secondaryCopy}</p>
            </div>
          ) : null}

          {detail === "works" ? (
            <div className={styles.worksBlock}>
              <span className={styles.detailRule} aria-hidden="true" />
              <h2>{copy.works.heading}</h2>
              <p className={styles.jpCopy}>{copy.works.primaryCopy}</p>
              <p>{copy.works.secondaryCopy}</p>
              <div className={styles.worksGrid}>
                {copy.works.items.map((work) => (
                  <a className={styles.workCard} href={work.href} key={work.title}>
                    <span className={styles.workImage} aria-hidden="true">
                      <span className={styles.workImageBrand}>{siteCopy.entry.brand}</span>
                    </span>
                    <span>{work.title}</span>
                    <small>{work.description}</small>
                  </a>
                ))}
              </div>
            </div>
          ) : null}

          {detail === "company" ? (
            activeNoteSlug ? (
              <DevNoteReader
                note={currentNote}
                loading={loadingNote}
                error={noteError}
                onBackToList={(targetTab) => {
                  if (targetTab !== undefined) {
                    onSelectTab?.(targetTab);
                  }
                  handleSelectSlug(null);
                }}
                onSelectNote={(slug) => handleSelectSlug(slug)}
              />
            ) : (
              <DevNotesIndex
                notes={notes}
                categories={categories}
                activeTab={activeTab}
                sourceMode={sourceMode}
                onSelectTab={(tab) => onSelectTab?.(tab)}
                onSelectNote={(slug) => handleSelectSlug(slug)}
                onPrefetchNote={prefetchNote}
              />
            )
          ) : null}
        </article>
      </div>
    </section>
  );
}
