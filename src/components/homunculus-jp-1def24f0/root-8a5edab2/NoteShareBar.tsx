"use client";

import "social-share.js/dist/css/share.min.css";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import blogStyles from "./BlogProse.module.css";

declare global {
  interface Window {
    socialShare?: (
      elem: HTMLElement | NodeListOf<Element> | string,
      options?: {
        url?: string;
        origin?: string;
        source?: string;
        title?: string;
        description?: string;
        image?: string;
        sites?: string[];
        mobileSites?: string[];
        disabled?: string[];
        wechatQrcodeTitle?: string;
        wechatQrcodeHelper?: string;
        wechatQrcodeSize?: number;
        initialized?: boolean;
      },
    ) => void;
  }
}

type NoteShareBarProps = {
  title: string;
  summary: string;
  shortPath: string;
  cover?: string;
};

const subscribeNoop = () => () => {};

export function NoteShareBar({ title, summary, shortPath, cover }: NoteShareBarProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const origin = useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => "",
  );
  const canNativeShare = useSyncExternalStore(
    subscribeNoop,
    () => typeof navigator.share === "function",
    () => false,
  );
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(
    () => (origin ? `${origin}${shortPath}` : shortPath),
    [origin, shortPath],
  );

  const shareImage = useMemo(() => {
    if (!origin) return "";
    if (cover) {
      return /^https?:\/\//i.test(cover) ? cover : `${origin}${cover.startsWith("/") ? cover : `/${cover}`}`;
    }
    return `${origin}/api/og?title=${encodeURIComponent(title)}`;
  }, [cover, origin, title]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !origin) return;

    let cancelled = false;

    async function initShareJs() {
      await import("social-share.js/dist/js/social-share.min.js");
      if (cancelled || !container || typeof window.socialShare !== "function") return;

      container.innerHTML = "";
      (container as HTMLDivElement & { initialized?: boolean }).initialized = false;
      window.socialShare(container, {
        url: shareUrl,
        origin,
        source: "#003 我的博客 — ehipasika",
        title,
        description: summary || title,
        image: shareImage,
        sites: ["wechat", "weibo", "qq", "qzone", "twitter", "linkedin", "facebook", "douban"],
        mobileSites: ["wechat", "weibo", "qq", "qzone", "twitter", "linkedin"],
        wechatQrcodeTitle: "微信扫一扫：分享",
        wechatQrcodeHelper: "<p>微信里点「发现」，扫一下</p><p>二维码便可将本文分享至朋友圈。</p>",
        wechatQrcodeSize: 120,
      });
    }

    void initShareJs();

    return () => {
      cancelled = true;
    };
  }, [origin, shareImage, shareUrl, summary, title]);

  const handleCopy = () => {
    if (typeof window === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const handleNativeShare = () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
    void navigator
      .share({
        title,
        text: summary || title,
        url: shareUrl,
      })
      .catch(() => {});
  };

  return (
    <section className={blogStyles.shareSection} aria-label="分享文章">
      <div className={blogStyles.shareHeader}>
        <span className={blogStyles.shareLabel}>SHARE // 分享短链</span>
        <code className={blogStyles.shareShortUrl}>{shortPath}</code>
      </div>

      <div className={blogStyles.shareBarRow}>
        <div
          ref={containerRef}
          className={blogStyles.shareJsContainer}
        />

        <div className={blogStyles.shareUtilityActions}>
          <button
            type="button"
            className={blogStyles.shareButton}
            onClick={handleCopy}
          >
            {copied ? "已复制短链" : "复制短链"}
          </button>

          {canNativeShare ? (
            <button
              type="button"
              className={blogStyles.shareButton}
              onClick={handleNativeShare}
            >
              系统分享
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
