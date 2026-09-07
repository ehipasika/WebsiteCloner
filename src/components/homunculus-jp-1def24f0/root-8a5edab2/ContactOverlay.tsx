"use client";

import Image from "next/image";

import styles from "./Homunculus.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";

type ContactOverlayProps = {
  onClose: () => void;
};

const externalProps = { target: "_blank", rel: "noreferrer noopener" } as const;

export function ContactOverlay({ onClose }: ContactOverlayProps) {
  return (
    <section className={styles.contactOverlay} role="dialog" aria-modal="true" aria-labelledby="contact-title">
      <button className={styles.closeControl} type="button" onClick={onClose} aria-label="Close contact information">
        <Image src={`${ASSET_ROOT}/chrome/detail_close.webp`} alt="" fill sizes="40px" />
      </button>
      <div className={styles.contactSet}>
        <p id="contact-title" className={styles.contactPrompt}>下記のメールアドレスよりお問い合わせください</p>
        <a className={styles.contactEmail} href="mailto:info@homunculus.jp">info@homunculus.jp</a>
        <address className={styles.contactAddress}>
          <strong>株式会社ホムンクルス</strong>
          <br />
          〒151-0051 東京都渋谷区千駄ヶ谷5-4-9 第20スカイビル 401
        </address>
        <nav className={styles.contactLinks} aria-label="Company links">
          <a href="https://maps.google.com/?q=5-4-9+Sendagaya+Shibuya-ku+Tokyo" {...externalProps}>Map</a>
          <span>/</span>
          <a href="https://www.facebook.com/homunculus.jp/" {...externalProps}>Facebook</a>
          <span>/</span>
          <a href="https://x.com/homunculusjp" {...externalProps}>X</a>
          <span>/</span>
          <a href="https://note.com/homunculus_inc" {...externalProps}>note</a>
        </nav>
      </div>
    </section>
  );
}

