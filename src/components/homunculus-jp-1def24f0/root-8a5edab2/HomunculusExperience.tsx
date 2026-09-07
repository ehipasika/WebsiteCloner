"use client";

import { useEffect, useState } from "react";

import { ContactOverlay } from "./ContactOverlay";
import { DetailPanel } from "./DetailPanel";
import { EntryGate } from "./EntryGate";
import { InsideJourney } from "./InsideJourney";
import { SiteChrome } from "./SiteChrome";
import type { DetailKind } from "./types";
import { WorldStage } from "./WorldStage";
import styles from "./Homunculus.module.css";

type ExperienceMode = "gate" | "world" | "inside";

export function HomunculusExperience() {
  const [mode, setMode] = useState<ExperienceMode>("gate");
  const [detail, setDetail] = useState<DetailKind | null>(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      if (contactOpen) {
        setContactOpen(false);
      } else if (detail) {
        setDetail(null);
      } else if (mode === "inside") {
        setMode("world");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contactOpen, detail, mode]);

  const enterWorld = (withSound: boolean) => {
    setSoundEnabled(withSound);
    setMode("world");
  };

  return (
    <main className={`${styles.experience} homunculus-site`} data-mode={mode}>
      {mode === "gate" ? <EntryGate onEnter={enterWorld} /> : null}
      {mode === "world" ? <WorldStage onInside={() => setMode("inside")} /> : null}
      {mode === "inside" ? <InsideJourney onReturn={() => setMode("world")} onOpenDetail={setDetail} /> : null}

      {mode !== "gate" ? (
        <SiteChrome
          soundEnabled={soundEnabled}
          onContact={() => setContactOpen(true)}
          onToggleSound={() => setSoundEnabled((current) => !current)}
          hideSound={contactOpen}
        />
      ) : null}

      {detail ? <DetailPanel detail={detail} onClose={() => setDetail(null)} /> : null}
      {contactOpen ? <ContactOverlay onClose={() => setContactOpen(false)} /> : null}
    </main>
  );
}

