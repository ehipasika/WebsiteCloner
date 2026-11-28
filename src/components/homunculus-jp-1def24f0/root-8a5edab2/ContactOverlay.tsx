"use client";

import { Fragment } from "react";
import Image from "next/image";

import { siteCopy } from "@/content/siteCopy";
import styles from "./Homunculus.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";

type ContactOverlayProps = {
  closing?: boolean;
  onClose: () => void;
};

const externalProps = { target: "_blank", rel: "noreferrer noopener" } as const;

export function ContactOverlay({ closing = false, onClose }: ContactOverlayProps) {
  const copy = siteCopy.contact;

  return (
    <section className={`${styles.contactOverlay} ${closing ? styles.overlayLeaving : ""}`} role="dialog" aria-modal="true" aria-labelledby="contact-title">
      <button className={styles.closeControl} type="button" onClick={onClose} aria-label={copy.closeAriaLabel}>
        <Image src={`${ASSET_ROOT}/chrome/detail_close.webp`} alt="" fill sizes="40px" />
      </button>
      <div className={styles.contactSet}>
        <p id="contact-title" className={styles.contactPrompt}>{copy.prompt}</p>
        <a className={styles.contactEmail} href={`mailto:${copy.email}`}>{copy.email}</a>
        <address className={styles.contactAddress}>
          <strong>{copy.companyName}</strong>
          <br />
          {copy.addressLines.map((line, index) => (
            <Fragment key={line}>
              <span className={styles.contactAddressLine}>{line}</span>
              {index < copy.addressLines.length - 1 ? " " : null}
            </Fragment>
          ))}
        </address>
        {copy.links.length > 0 ? (
          <nav className={styles.contactLinks} aria-label={copy.linksLabel}>
            {copy.links.map((link, index) => (
              <Fragment key={link.href}>
                {index > 0 ? <span>/</span> : null}
                <a href={link.href} {...externalProps}>{link.label}</a>
              </Fragment>
            ))}
          </nav>
        ) : null}
      </div>
    </section>
  );
}

