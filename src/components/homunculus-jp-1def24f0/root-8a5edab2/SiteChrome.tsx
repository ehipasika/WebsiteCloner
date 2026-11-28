"use client";

import { siteCopy } from "@/content/siteCopy";
import styles from "./Homunculus.module.css";

type SiteChromeProps = {
  soundEnabled: boolean;
  onContact: () => void;
  onContactFocusChange?: (active: boolean) => void;
  onToggleSound: () => void;
  hideSound?: boolean;
};

export function SiteChrome({
  soundEnabled,
  onContact,
  onContactFocusChange,
  onToggleSound,
  hideSound = false,
}: SiteChromeProps) {
  return (
    <div className={styles.siteChrome}>
      <button
        className={styles.brandControl}
        type="button"
        onClick={onContact}
        onFocus={() => onContactFocusChange?.(true)}
        onBlur={() => onContactFocusChange?.(false)}
        onPointerEnter={() => onContactFocusChange?.(true)}
        onPointerLeave={() => onContactFocusChange?.(false)}
        aria-label={siteCopy.chrome.contactAriaLabel}
      >
        <span className={styles.logo} aria-hidden="true">e.</span>
        <span className={styles.contactLabel}>
          <span aria-hidden="true">/</span>
          {siteCopy.chrome.contactLabel}
        </span>
      </button>
      {!hideSound ? (
        <button className={styles.soundControl} type="button" onClick={onToggleSound} aria-pressed={soundEnabled}>
          {soundEnabled ? siteCopy.chrome.soundOnLabel : siteCopy.chrome.soundOffLabel}
        </button>
      ) : null}
    </div>
  );
}

