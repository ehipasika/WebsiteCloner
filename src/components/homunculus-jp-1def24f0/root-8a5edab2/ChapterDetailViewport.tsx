"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

import type { ChapterDetailView, ChapterMediaField } from "./createChapterMediaField";
import styles from "./Homunculus.module.css";

type ChapterDetailViewportProps = {
  active: boolean;
  closing: boolean;
  detailKey: string;
  poster: string;
  src: string;
  view: Exclude<ChapterDetailView, null>;
};

export function ChapterDetailViewport({ active, closing, detailKey, poster, src, view }: ChapterDetailViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controllerRef = useRef<ChapterMediaField | null>(null);
  const activeRef = useRef(active);
  const closingRef = useRef(closing);
  const viewRef = useRef(view);

  activeRef.current = active;
  closingRef.current = closing;
  viewRef.current = view;

  const syncFromInlineVideo = useCallback(() => {
    const sourceVideo = document.querySelector<HTMLVideoElement>(
      `video[data-chapter-video="${detailKey}"]`,
    );
    const detailVideo = videoRef.current;
    if (!sourceVideo || !detailVideo || detailVideo.readyState < HTMLMediaElement.HAVE_METADATA) return;
    if (Number.isFinite(sourceVideo.currentTime)) detailVideo.currentTime = sourceVideo.currentTime;
  }, [detailKey]);

  useLayoutEffect(() => {
    controllerRef.current?.setDetailView(view);
  }, [view]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    let disposed = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void import("./createChapterMediaField")
      .then(({ createChapterMediaField }) => {
        if (disposed) return;
        syncFromInlineVideo();
        const controller = createChapterMediaField(canvas, {
          initialDetailView: viewRef.current,
          reducedMotion,
          video,
        });
        controllerRef.current = controller;
        // Compile shaders, allocate render targets and upload the current video
        // before the user clicks. One hidden frame removes the first-frame hitch
        // without keeping a second full-screen renderer running in the background.
        controller.setActive(true);
        if (activeRef.current) controller.showDetail();
        requestAnimationFrame(() => {
          if (!activeRef.current) controller.setActive(false);
        });
        if (activeRef.current && closingRef.current) controller.closeDetail();
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, [detailKey, syncFromInlineVideo]);

  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (active) syncFromInlineVideo();
    controller.setActive(active);
    if (active) controller.showDetail();
  }, [active, syncFromInlineVideo]);

  useEffect(() => {
    if (closing) controllerRef.current?.closeDetail();
  }, [closing]);

  return (
    <div
      className={`${styles.chapterDetailViewport} ${active ? styles.chapterDetailViewportActive : ""}`}
      aria-hidden="true"
    >
      <video
        ref={videoRef}
        className={styles.chapterDetailVideoSource}
        loop
        muted
        playsInline
        poster={poster}
        preload="auto"
        src={src}
      />
      <canvas ref={canvasRef} className={styles.chapterDetailViewportCanvas} />
    </div>
  );
}
