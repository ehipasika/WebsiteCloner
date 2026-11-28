"use client";

import { useEffect, useRef, useState } from "react";

import type { ChapterMediaField } from "./createChapterMediaField";
import styles from "./Homunculus.module.css";

type ChapterMediaProps = {
  active: boolean;
  detailKey: string;
  label: string;
  onClick: () => void;
  poster: string;
  src: string;
};

export function ChapterMedia({ active, detailKey, label, onClick, poster, src }: ChapterMediaProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controllerRef = useRef<ChapterMediaField | null>(null);
  const initialActiveRef = useRef(active);
  const [webGLReady, setWebGLReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    let disposed = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void import("./createChapterMediaField")
      .then(({ createChapterMediaField }) => {
        if (disposed) return;
        const controller = createChapterMediaField(canvas, { reducedMotion, video });
        controllerRef.current = controller;
        controller.setActive(initialActiveRef.current);
        setWebGLReady(true);
      })
      .catch(() => {
        setWebGLReady(false);
        if (initialActiveRef.current && !reducedMotion) void video.play().catch(() => undefined);
      });

    return () => {
      disposed = true;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setActive(active);
    const video = videoRef.current;
    if (!controllerRef.current && video) {
      video.playbackRate = 1.2;
      if (active) void video.play().catch(() => undefined);
      else video.pause();
    }
  }, [active]);

  const updatePointer = (clientX: number, clientY: number) => {
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const u = (clientX - rect.left) / Math.max(rect.width, 1);
    const v = 1 - (clientY - rect.top) / Math.max(rect.height, 1);
    controllerRef.current?.setPointer(u, v);
  };

  return (
    <button
      ref={buttonRef}
      className={styles.chapterMedia}
      data-webgl-ready={webGLReady}
      type="button"
      onClick={onClick}
      onPointerEnter={(event) => updatePointer(event.clientX, event.clientY)}
      onPointerMove={(event) => updatePointer(event.clientX, event.clientY)}
      onPointerLeave={() => controllerRef.current?.clearPointer()}
      aria-label={label}
    >
      <video
        ref={videoRef}
        autoPlay={active}
        data-chapter-video={detailKey}
        loop
        muted
        playsInline
        poster={poster}
        preload="auto"
        src={src}
        onLoadedMetadata={(event) => {
          event.currentTarget.playbackRate = 1.2;
        }}
      />
      <canvas ref={canvasRef} className={styles.chapterMediaCanvas} aria-hidden="true" />
    </button>
  );
}
