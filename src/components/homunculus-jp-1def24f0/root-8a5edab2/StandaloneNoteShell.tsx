"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { getNoteShortPath } from "@/lib/notes/short-link";
import type { NoteCategory, NoteDetail, NotesSourceMode, NoteSummary } from "@/lib/notes/types";

import { ContactOverlay } from "./ContactOverlay";
import { DetailPanel } from "./DetailPanel";
import styles from "./Homunculus.module.css";
import { SiteChrome } from "./SiteChrome";

type StandaloneNoteShellProps = {
  notes: NoteSummary[];
  categories: NoteCategory[];
  initialNote: NoteDetail;
  sourceMode: NotesSourceMode;
};

export function StandaloneNoteShell({
  notes,
  categories,
  initialNote,
  sourceMode,
}: StandaloneNoteShellProps) {
  const router = useRouter();
  const [contactOpen, setContactOpen] = useState(false);
  const [contactClosing, setContactClosing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [activeSlug, setActiveSlug] = useState<string | null>(initialNote.meta.slug);
  const [activeTab, setActiveTab] = useState<string | null>(initialNote.meta.category);

  const closeContact = useCallback(() => {
    if (!contactOpen || contactClosing) return;
    setContactClosing(true);
    window.setTimeout(() => {
      setContactOpen(false);
      setContactClosing(false);
    }, 1250);
  }, [contactClosing, contactOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (contactOpen) {
        closeContact();
      } else if (activeSlug) {
        setActiveSlug(null);
      } else {
        router.push("/?detail=blog");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSlug, closeContact, contactOpen, router]);

  const handleSelectTab = (tab: string | null) => {
    setActiveTab(tab);
    if (!activeSlug) {
      const target = tab
        ? `/?detail=blog&tab=${encodeURIComponent(tab)}`
        : "/?detail=blog";
      window.history.replaceState(null, "", target);
    }
  };

  const handleSelectNote = (slug: string | null) => {
    setActiveSlug(slug);
    if (slug) {
      const matched = notes.find((item) => item.slug === slug);
      const targetPath = getNoteShortPath(matched ?? { slug });
      window.history.pushState(null, "", targetPath);
    } else {
      const target = activeTab
        ? `/?detail=blog&tab=${encodeURIComponent(activeTab)}`
        : "/?detail=blog";
      window.history.pushState(null, "", target);
    }
  };

  return (
    <main className={`${styles.experience} homunculus-site notranslate`} data-mode="inside" translate="no">
      <SiteChrome
        soundEnabled={soundEnabled}
        onContact={() => {
          setContactClosing(false);
          setContactOpen(true);
        }}
        onToggleSound={() => setSoundEnabled((current) => !current)}
        hideSound={contactOpen}
      />

      <DetailPanel
        detail="company"
        instant
        notes={notes}
        categories={categories}
        activeTab={activeTab}
        sourceMode={sourceMode}
        activeNoteSlug={activeSlug}
        initialNoteDetail={initialNote}
        onSelectTab={handleSelectTab}
        onSelectNoteSlug={handleSelectNote}
        onClose={() => router.push("/?detail=blog")}
      />

      {contactOpen ? <ContactOverlay closing={contactClosing} onClose={closeContact} /> : null}
    </main>
  );
}
