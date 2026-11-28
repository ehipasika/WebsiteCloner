"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { NoteCategory, NotesSourceMode, NoteSummary } from "@/lib/notes/types";

import { ContactOverlay } from "./ContactOverlay";
import { DetailPanel } from "./DetailPanel";
import { EntryGate } from "./EntryGate";
import styles from "./Homunculus.module.css";
import { InsideJourney } from "./InsideJourney";
import { SiteChrome } from "./SiteChrome";
import type { DetailKind } from "./types";
import { WorldStage } from "./WorldStage";

type ExperienceMode = "gate" | "world" | "inside";

const BGM_SOURCE = "/sites/homunculus-jp-1def24f0/root-8a5edab2/motion/bgm2.mp3";

type HomunculusExperienceProps = {
  notes?: NoteSummary[];
  categories?: NoteCategory[];
  sourceMode?: NotesSourceMode;
  initialDetail?: DetailKind | null;
  initialNoteSlug?: string | null;
  initialTab?: string | null;
};

export function HomunculusExperience({
  notes = [],
  categories = [],
  sourceMode = "fallback",
  initialDetail = null,
  initialNoteSlug = null,
  initialTab = null,
}: HomunculusExperienceProps) {
  const [mode, setMode] = useState<ExperienceMode>(initialDetail ? "inside" : "gate");
  const [detail, setDetail] = useState<DetailKind | null>(initialDetail);
  const [activeNoteSlug, setActiveNoteSlug] = useState<string | null>(initialNoteSlug);
  const [activeTab, setActiveTab] = useState<string | null>(initialTab);
  const [detailClosing, setDetailClosing] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactClosing, setContactClosing] = useState(false);
  const [contactReactive, setContactReactive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  const syncUrl = useCallback(
    (nextDetail: DetailKind | null, nextSlug: string | null, nextTab: string | null) => {
      if (typeof window === "undefined") return;
      const url = new URL(window.location.href);
      if (nextDetail) {
        url.searchParams.set("detail", nextDetail === "company" ? "blog" : nextDetail);
      } else {
        url.searchParams.delete("detail");
      }
      if (nextDetail === "company" && nextTab) {
        url.searchParams.set("tab", nextTab);
      } else {
        url.searchParams.delete("tab");
      }
      if (nextDetail === "company" && nextSlug) {
        url.searchParams.set("slug", nextSlug);
      } else {
        url.searchParams.delete("slug");
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    },
    [],
  );

  const openDetail = useCallback(
    (nextDetail: DetailKind) => {
      setDetail(nextDetail);
      if (nextDetail !== "company") {
        setActiveNoteSlug(null);
        syncUrl(nextDetail, null, null);
      } else {
        syncUrl("company", activeNoteSlug, activeTab);
      }
    },
    [activeNoteSlug, activeTab, syncUrl],
  );

  const selectTab = useCallback(
    (tab: string | null) => {
      setActiveTab(tab);
      syncUrl("company", activeNoteSlug, tab);
    },
    [activeNoteSlug, syncUrl],
  );

  const selectNoteSlug = useCallback(
    (slug: string | null) => {
      setActiveNoteSlug(slug);
      syncUrl("company", slug, activeTab);
    },
    [activeTab, syncUrl],
  );

  const closeContact = useCallback(() => {
    if (!contactOpen || contactClosing) return;
    setContactClosing(true);
    window.setTimeout(() => {
      setContactOpen(false);
      setContactClosing(false);
    }, 1250);
  }, [contactClosing, contactOpen]);

  const closeDetail = useCallback(() => {
    if (!detail || detailClosing) return;
    setDetailClosing(true);
    syncUrl(null, null, null);
    window.setTimeout(() => {
      setDetail(null);
      setActiveNoteSlug(null);
      setDetailClosing(false);
    }, 1200);
  }, [detail, detailClosing, syncUrl]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      if (contactOpen) {
        closeContact();
      } else if (detail === "company" && activeNoteSlug) {
        selectNoteSlug(null);
      } else if (detail) {
        closeDetail();
      } else if (mode === "inside") {
        setMode("world");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeNoteSlug, closeContact, closeDetail, contactOpen, detail, mode, selectNoteSlug]);

  const enterWorld = () => {
    setMode("world");
  };

  const beginSound = (enabled: boolean) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (enabled) {
      void audio.play().then(() => setSoundEnabled(true)).catch(() => setSoundEnabled(false));
    } else {
      audio.pause();
      setSoundEnabled(false);
    }
  };

  const toggleSound = () => {
    beginSound(!soundEnabled);
  };

  return (
    <main
      className={`${styles.experience} homunculus-site notranslate`}
      data-mode={mode}
      translate="no"
    >
      <audio ref={audioRef} src={BGM_SOURCE} loop preload="none" aria-hidden="true" />
      {mode === "gate" ? <EntryGate onBeginSound={beginSound} onEnter={enterWorld} /> : null}
      {mode === "world" ? <WorldStage onInside={() => setMode("inside")} soundEnabled={soundEnabled} /> : null}
      {mode === "inside" ? (
        <InsideJourney
          contactActive={contactReactive}
          detail={detail}
          detailClosing={detailClosing}
          onContact={() => {
            setContactClosing(false);
            setContactOpen(true);
          }}
          onContactHover={setContactReactive}
          onReturn={() => setMode("world")}
          onOpenDetail={openDetail}
        />
      ) : null}

      {mode !== "gate" ? (
        <SiteChrome
          soundEnabled={soundEnabled}
          onContact={() => {
            setContactClosing(false);
            setContactOpen(true);
          }}
          onToggleSound={toggleSound}
          hideSound={contactOpen}
        />
      ) : null}

      {detail ? (
        <DetailPanel
          detail={detail}
          closing={detailClosing}
          notes={notes}
          categories={categories}
          activeTab={activeTab}
          sourceMode={sourceMode}
          activeNoteSlug={activeNoteSlug}
          onSelectTab={selectTab}
          onSelectNoteSlug={selectNoteSlug}
          onClose={closeDetail}
        />
      ) : null}
      {contactOpen ? <ContactOverlay closing={contactClosing} onClose={closeContact} /> : null}
    </main>
  );
}
