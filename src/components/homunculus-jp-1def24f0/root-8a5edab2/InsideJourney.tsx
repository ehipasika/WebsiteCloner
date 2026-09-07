"use client";

import Image from "next/image";

import type { DetailKind } from "./types";
import styles from "./Homunculus.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";

const chapters: Array<{
  number: string;
  title: string;
  titleAsset: string;
  mediaAsset: string;
  detail: DetailKind;
}> = [
  { number: "#001", title: "WHO WE ARE", titleAsset: "1_title.webp", mediaAsset: "1_video.webp", detail: "who" },
  { number: "#002", title: "WHAT WE MADE", titleAsset: "2_title.webp", mediaAsset: "2_video.webp", detail: "works" },
  { number: "#003", title: "COMPANY PROFILE", titleAsset: "3_title.webp", mediaAsset: "3_video.webp", detail: "company" },
];

type InsideJourneyProps = {
  onReturn: () => void;
  onOpenDetail: (detail: DetailKind) => void;
};

export function InsideJourney({ onReturn, onOpenDetail }: InsideJourneyProps) {
  return (
    <section className={styles.insideJourney} aria-label="Inside homunculus">
      <div className={styles.journeyScroller}>
        <section className={`${styles.journeyFrame} ${styles.journeyIntro}`} aria-label="Digital design and development">
          <div className={styles.organicTexture} aria-hidden="true" />
          <picture className={styles.journeyIntroTitle}>
            <source media="(max-width: 700px)" srcSet={`${ASSET_ROOT}/journey/title_sp.webp`} />
            <img src={`${ASSET_ROOT}/journey/title.webp`} alt="homunculus Inc. Digital Design and Development" />
          </picture>
        </section>

        {chapters.map((chapter, index) => (
          <section className={styles.journeyFrame} key={chapter.detail} aria-label={chapter.title}>
            <div className={`${styles.organicTexture} ${styles[`textureShift${index + 1}`]}`} aria-hidden="true" />
            <div className={styles.chapterComposition}>
              <span className={styles.chapterNumber}>{chapter.number}</span>
              <div className={styles.chapterMedia}>
                <Image src={`${ASSET_ROOT}/journey/${chapter.mediaAsset}`} alt="" fill sizes="(max-width: 700px) 72vw, 430px" />
              </div>
              <Image
                className={styles.chapterTitle}
                src={`${ASSET_ROOT}/journey/${chapter.titleAsset}`}
                alt={chapter.title}
                width={640}
                height={360}
              />
              <button className={styles.chapterArrow} type="button" onClick={() => onOpenDetail(chapter.detail)} aria-label={`Open ${chapter.title}`}>
                <Image src={`${ASSET_ROOT}/journey/thumArrow.webp`} alt="" fill sizes="82px" />
              </button>
            </div>
          </section>
        ))}
      </div>

      <button className={styles.returnControl} type="button" onClick={onReturn}>
        <Image src={`${ASSET_ROOT}/chrome/top_go_ring.png`} alt="" fill sizes="112px" />
        <span>Return</span>
      </button>
    </section>
  );
}

