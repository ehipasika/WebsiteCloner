"use client";

import Image from "next/image";

import type { DetailKind } from "./types";
import styles from "./Homunculus.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";
const externalProps = { target: "_blank", rel: "noreferrer noopener" } as const;

const detailTitles: Record<DetailKind, { asset: string; alt: string }> = {
  who: { asset: "title1.webp", alt: "Who We Are" },
  works: { asset: "title2.webp", alt: "What We Made" },
  company: { asset: "title3.webp", alt: "Company Profile" },
};

const works = [
  { title: "BRAVIS", image: "bravis.webp", href: "https://www.bravis.com/" },
  { title: "BiSH iS OVER!", image: "bish_is_over.webp", href: "https://homunculus.jp/works/bish_is_over" },
  { title: "Citizen / Light is Time", image: "light_is_time.webp", href: "https://homunculus.jp/works/light_is_time" },
  { title: "Ricoh Data Visualizer", image: "ricoh_data_visualizer.webp", href: "https://homunculus.jp/works/ricoh_data_visualizer" },
  { title: "雲海出現NAVI", image: "unkai_navi.webp", href: "https://homunculus.jp/works/unkai_navi" },
  { title: "Ricoh Digital Contents", image: "rdc.webp", href: "https://homunculus.jp/works/rdc" },
  { title: "Tao Tajima", image: "taotajima.webp", href: "https://homunculus.jp/works/taotajima" },
  { title: "LIBERTY LONDON", image: "liberty_japan.webp", href: "https://homunculus.jp/works/liberty_japan" },
  { title: "HEARTLAND / Journey Around", image: "hartland.webp", href: "https://homunculus.jp/works/hartland" },
  { title: "5572320 MASHUP MUSIC PLAYER", image: "5572320.webp", href: "https://homunculus.jp/works/5572320" },
];

type DetailPanelProps = {
  detail: DetailKind;
  onClose: () => void;
};

function CompanyLinks() {
  return (
    <nav className={styles.detailLinks} aria-label="Company links">
      <a href="https://maps.google.com/?q=5-4-9+Sendagaya+Shibuya-ku+Tokyo" {...externalProps}>Map</a>
      <span>/</span>
      <a href="https://www.facebook.com/homunculus.jp/" {...externalProps}>Facebook</a>
      <span>/</span>
      <a href="https://x.com/homunculusjp" {...externalProps}>X</a>
      <span>/</span>
      <a href="https://note.com/homunculus_inc" {...externalProps}>note</a>
    </nav>
  );
}

export function DetailPanel({ detail, onClose }: DetailPanelProps) {
  const title = detailTitles[detail];

  return (
    <section className={`${styles.detailOverlay} ${styles[`detail_${detail}`]}`} role="dialog" aria-modal="true" aria-label={title.alt}>
      <button className={styles.closeControl} type="button" onClick={onClose} aria-label={`Close ${title.alt}`}>
        <Image src={`${ASSET_ROOT}/chrome/detail_close.webp`} alt="" fill sizes="40px" />
      </button>
      <div className={styles.detailBackdrop} aria-hidden="true" />
      <div className={styles.detailDocument}>
        <Image className={styles.detailTitle} src={`${ASSET_ROOT}/details/${title.asset}`} alt={title.alt} width={1680} height={670} priority />
        <article className={styles.detailBody}>
          {detail === "who" ? (
            <div className={styles.proseBlock}>
              <span className={styles.detailRule} aria-hidden="true" />
              <h2>私たちについて</h2>
              <p className={styles.jpCopy}>
                私たちホムンクルスは、デジタルコンテンツを作る会社です。企画立案からインタラクションの実装、バックエンドの開発まで、デジタルコンテンツ制作全般を手掛けています。より深く、より広く伝達する表現を模索し、見た人、触れた人の心に残るような、新しいユーザー体験を提供できるよう、日々取り組んでいます。
              </p>
              <p>
                We are homunculus Inc, a digital production studio. From concept development and interactive implementation to backend engineering, we work across every aspect of digital content creation. We explore new forms of expression that communicate deeply and reach widely—creating user experiences that leave a lasting impression on everyone who sees and interacts with our work.
              </p>
            </div>
          ) : null}

          {detail === "works" ? (
            <div className={styles.worksBlock}>
              <span className={styles.detailRule} aria-hidden="true" />
              <h2>私たちがつくったもの</h2>
              <p className={styles.jpCopy}>ユーザー体験を重視したインタラクティブなコンテンツ制作を得意としています。</p>
              <p>We create interactive web experiences centered around user experience.</p>
              <div className={styles.worksGrid}>
                {works.map((work) => (
                  <a className={styles.workCard} href={work.href} key={work.title} {...externalProps}>
                    <span className={styles.workImage}>
                      <Image src={`${ASSET_ROOT}/works/${work.image}`} alt="" fill sizes="(max-width: 700px) 100vw, 300px" />
                    </span>
                    <span>{work.title}</span>
                  </a>
                ))}
              </div>
            </div>
          ) : null}

          {detail === "company" ? (
            <div className={styles.companyBlock}>
              <span className={styles.detailRule} aria-hidden="true" />
              <h2>homunculus Inc.</h2>
              <address className={styles.companyAddress}>
                <strong>株式会社ホムンクルス</strong>
                <br />
                〒151-0051 東京都渋谷区千駄ヶ谷5-4-9
                <br />
                第20スカイビル 401
              </address>
              <p>
                Room 401, Dai-20 Sky Building,
                <br />
                5-4-9 Sendagaya, Shibuya-ku,
                <br />
                Tokyo 151-0051, Japan
              </p>
              <CompanyLinks />
              <div className={styles.companyImage}>
                <Image src={`${ASSET_ROOT}/details/comp_img.webp`} alt="Microscopic organic structures" width={700} height={1200} />
              </div>
            </div>
          ) : null}
        </article>
      </div>
    </section>
  );
}

