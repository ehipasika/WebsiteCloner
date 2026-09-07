"use client";

import Image from "next/image";

import styles from "./Homunculus.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";

type SiteChromeProps = {
  soundEnabled: boolean;
  onContact: () => void;
  onToggleSound: () => void;
  hideSound?: boolean;
};

export function SiteChrome({
  soundEnabled,
  onContact,
  onToggleSound,
  hideSound = false,
}: SiteChromeProps) {
  return (
    <div className={styles.siteChrome}>
      <button className={styles.brandControl} type="button" onClick={onContact} aria-label="Open contact information">
        <Image
          className={styles.logo}
          src={`${ASSET_ROOT}/chrome/head_logo.webp`}
          alt="homunculus"
          width={57}
          height={51}
          priority
        />
        <span className={styles.contactLabel}>
          <span aria-hidden="true">/</span>
          Contact
        </span>
      </button>
      {!hideSound ? (
        <button className={styles.soundControl} type="button" onClick={onToggleSound} aria-pressed={soundEnabled}>
          {soundEnabled ? "Sound On" : "Sound"}
        </button>
      ) : null}
    </div>
  );
}

