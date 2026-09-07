"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import styles from "./Homunculus.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";
const INITIAL_PROMPTS = ["Policy #3", "Feature #1", "Origin #1", "Attitude #1"];

type WorldStageProps = {
  onInside: () => void;
};

export function WorldStage({ onInside }: WorldStageProps) {
  const [prompts, setPrompts] = useState(INITIAL_PROMPTS);
  const [isPulsing, setIsPulsing] = useState(false);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
  }, []);

  const rotatePrompts = (index: number) => {
    setPrompts((current) => current.map((_, itemIndex) => current[(itemIndex + index + 1) % current.length]));
    setIsPulsing(false);
    requestAnimationFrame(() => setIsPulsing(true));
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setIsPulsing(false), 500);
  };

  return (
    <section className={styles.worldStage} aria-label="Interactive portrait world">
      <picture className={`${styles.worldPlate} ${isPulsing ? styles.worldPulse : ""}`}>
        <source media="(max-width: 899px)" srcSet={`${ASSET_ROOT}/captures/target-mobile-canvas.png`} />
        <img src={`${ASSET_ROOT}/captures/target-desktop-canvas.png`} alt="A monochrome digital human portrait" />
      </picture>
      <div className={styles.sand} aria-hidden="true" />

      <nav className={styles.desktopPrompts} aria-label="Portrait prompts">
        {prompts.map((prompt, index) => (
          <button key={`${prompt}-${index}`} type="button" onClick={() => rotatePrompts(index)}>
            <Image src={`${ASSET_ROOT}/chrome/top_navi_wave.webp`} alt="" width={25} height={14} />
            <span>{prompt}</span>
          </button>
        ))}
      </nav>

      <nav className={styles.compactPrompts} aria-label="Portrait prompts">
        <div className={styles.promptMarquee}>
          {[0, 1, 2].map((setIndex) => (
            <div className={styles.promptSet} key={setIndex} aria-hidden={setIndex > 0}>
              {prompts.map((prompt, index) => (
                <button key={`${setIndex}-${prompt}-${index}`} type="button" onClick={() => rotatePrompts(index)} tabIndex={setIndex > 0 ? -1 : 0}>
                  <Image src={`${ASSET_ROOT}/chrome/top_navi_wave.webp`} alt="" width={25} height={14} />
                  <span>{prompt}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </nav>

      <button className={styles.insideControl} type="button" onClick={onInside} aria-label="Enter inside homunculus">
        <Image className={styles.insideRingImage} src={`${ASSET_ROOT}/chrome/top_go_ring.png`} alt="" fill sizes="124px" />
        <span>Inside</span>
      </button>
    </section>
  );
}

