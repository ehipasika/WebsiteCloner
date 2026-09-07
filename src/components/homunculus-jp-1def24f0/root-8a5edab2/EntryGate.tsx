"use client";

import { useEffect, useState } from "react";

import styles from "./Homunculus.module.css";

type EntryGateProps = {
  onEnter: (soundEnabled: boolean) => void;
};

export function EntryGate({ onEnter }: EntryGateProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const startedAt = performance.now();
    let animationFrame = 0;

    const advance = (now: number) => {
      const nextProgress = Math.min(100, Math.round(((now - startedAt) / 650) * 100));
      setProgress(nextProgress);

      if (nextProgress < 100) {
        animationFrame = requestAnimationFrame(advance);
      }
    };

    animationFrame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(animationFrame);
  }, []);

  return (
    <section className={styles.entryGate} aria-label="Enter homunculus">
      <div className={styles.entryHaze} aria-hidden="true" />
      <div className={styles.entryRing} aria-hidden="true" />
      {progress < 100 ? (
        <div className={styles.loader} aria-live="polite">
          <span>{progress.toString().padStart(3, "0")}</span>
          <span className={styles.loaderTrack}>
            <span className={styles.loaderFill} data-progress={Math.floor(progress / 10)} />
          </span>
        </div>
      ) : (
        <div className={styles.entryContent}>
          <p className={styles.entryBrand}>homunculus Inc.</p>
          <button className={styles.soundEntry} type="button" onClick={() => onEnter(true)}>
            <span className={styles.enterLabel}>Enter</span>
            <span className={styles.soundChoice}>with Sound</span>
          </button>
          <button className={styles.silentEntry} type="button" onClick={() => onEnter(false)}>
            without Sound
          </button>
        </div>
      )}
    </section>
  );
}

