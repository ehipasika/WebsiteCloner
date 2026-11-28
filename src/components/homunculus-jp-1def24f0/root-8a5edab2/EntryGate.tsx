"use client";

import { useEffect, useState } from "react";

import { siteCopy } from "@/content/siteCopy";
import { EntryAtmosphere } from "./EntryAtmosphere";
import styles from "./Homunculus.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";
const CRITICAL_ASSETS = [
  `${ASSET_ROOT}/models/face.glb`,
  `${ASSET_ROOT}/models/eye.glb`,
  `${ASSET_ROOT}/models/tooth.glb`,
  `${ASSET_ROOT}/models/outline8.glb`,
  `${ASSET_ROOT}/textures/diffuse.webp`,
  `${ASSET_ROOT}/textures/diffuseCol.webp`,
  `${ASSET_ROOT}/textures/face_mask.png`,
  `${ASSET_ROOT}/textures/eye_diffuse.jpg`,
  `${ASSET_ROOT}/textures/hitomi.png`,
  `${ASSET_ROOT}/textures/tooth.webp`,
] as const;

type EntryPhase = "loading" | "revealing" | "ready";

type EntryGateProps = {
  onBeginSound: (soundEnabled: boolean) => void;
  onEnter: (soundEnabled: boolean) => void;
};

export function EntryGate({ onBeginSound, onEnter }: EntryGateProps) {
  const [phase, setPhase] = useState<EntryPhase>("loading");
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let readyTimer = 0;
    let maxWaitTimer = 0;
    const minimumDisplay = new Promise<void>((resolve) => {
      readyTimer = window.setTimeout(resolve, 650);
    });
    const maxPreloadWait = new Promise<void>((resolve) => {
      maxWaitTimer = window.setTimeout(resolve, 3500);
    });
    const preload = Promise.allSettled(
      CRITICAL_ASSETS.map(async (source) => {
        const response = await fetch(source, { cache: "force-cache", signal: controller.signal });
        if (!response.ok) throw new Error(`Unable to preload ${source}`);
        await response.arrayBuffer();
      }),
    );

    void Promise.all([minimumDisplay, Promise.race([preload, maxPreloadWait])]).then(() => {
      if (controller.signal.aborted) return;
      setPhase("revealing");
      readyTimer = window.setTimeout(() => setPhase("ready"), 750);
    });

    return () => {
      controller.abort();
      window.clearTimeout(readyTimer);
      window.clearTimeout(maxWaitTimer);
    };
  }, []);

  const enter = (soundEnabled: boolean) => {
    if (isLeaving || phase !== "ready") return;
    onBeginSound(soundEnabled);
    setIsLeaving(true);
    window.setTimeout(() => onEnter(soundEnabled), 720);
  };

  return (
    <section
      className={`${styles.entryGate} ${styles[`entryGate_${phase}`]} ${isLeaving ? styles.entryGateLeaving : ""}`}
      aria-label={siteCopy.entry.regionLabel}
      aria-busy={phase !== "ready"}
    >
      <EntryAtmosphere />

      <div className={styles.entryLoadingCover} aria-hidden={phase === "ready"}>
        <span className={styles.loaderTrack}>
          <span className={styles.loaderFill} />
        </span>
      </div>

      <div className={styles.entryContent}>
        <p className={styles.entryBrand}>{siteCopy.entry.brand}</p>
        <button className={styles.soundEntry} type="button" onClick={() => enter(true)} disabled={phase !== "ready" || isLeaving}>
          <span className={styles.enterLabel}>{siteCopy.entry.enterLabel}</span>
          <span className={styles.soundChoice}>{siteCopy.entry.withSoundLabel}</span>
        </button>
        <button className={styles.silentEntry} type="button" onClick={() => enter(false)} disabled={phase !== "ready" || isLeaving}>
          {siteCopy.entry.withoutSoundLabel}
        </button>
      </div>
    </section>
  );
}
