"use client";

import { useEffect, useRef, useState } from "react";

import type { InsideWebGLField } from "./createInsideWebGLField";
import { siteCopy } from "@/content/siteCopy";

import styles from "./Motion.module.css";

type MotionFieldProps = {
  contactActive?: boolean;
  paused?: boolean;
  scrollPosition?: number;
  scrollProgress?: number;
  scrollVelocity?: number;
};

export function MotionField({
  contactActive = false,
  paused = false,
  scrollPosition = 0,
  scrollProgress = 0,
  scrollVelocity = 0,
}: MotionFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<InsideWebGLField | null>(null);
  const initialContactActiveRef = useRef(contactActive);
  const initialPausedRef = useRef(paused);
  const initialScrollPositionRef = useRef(scrollPosition);
  const initialScrollVelocityRef = useRef(scrollVelocity);
  const rootRef = useRef<HTMLDivElement>(null);
  const [webGLReady, setWebGLReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void import("./createInsideWebGLField")
      .then(({ createInsideWebGLField }) => {
        if (disposed) return;
        const controller = createInsideWebGLField(canvas, { reducedMotion });
        controllerRef.current = controller;
        controller.setContactActive(initialContactActiveRef.current);
        controller.setScrollState(initialScrollPositionRef.current, initialScrollVelocityRef.current);
        controller.setPaused(initialPausedRef.current);
        setWebGLReady(true);
      })
      .catch(() => {
        setWebGLReady(false);
      });

    return () => {
      disposed = true;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const normalizedProgress = Math.min(1, Math.max(0, scrollProgress));
    const root = rootRef.current;
    controllerRef.current?.setScrollState(scrollPosition, scrollVelocity);
    root?.style.setProperty("--field-scroll-a", `${normalizedProgress * -7}vh`);
    root?.style.setProperty("--field-scroll-b", `${normalizedProgress * 10}vh`);
    root?.style.setProperty("--field-scroll-c", `${normalizedProgress * -13}vh`);
    root?.style.setProperty("--field-intro-opacity", `${Math.max(0, 1 - normalizedProgress * 8)}`);
  }, [scrollPosition, scrollProgress, scrollVelocity]);

  useEffect(() => {
    controllerRef.current?.setContactActive(contactActive);
  }, [contactActive]);

  useEffect(() => {
    controllerRef.current?.setPaused(paused);
  }, [paused]);

  return (
    <div ref={rootRef} className={styles.fieldRoot} data-webgl-ready={webGLReady} aria-hidden="true">
      <canvas ref={canvasRef} className={styles.fieldCanvas} />
      <div className={styles.fieldTitleFallback}>
        <span className={styles.fieldTitleBrand}>{siteCopy.journey.introTitle}</span>
        <strong className={styles.fieldTitleHeadline}>
          {siteCopy.journey.introSubtitleLines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </strong>
      </div>
      <div className={`${styles.fieldLayer} ${styles.fieldLayerA}`} />
      <div className={`${styles.fieldLayer} ${styles.fieldLayerB}`} />
      <div className={`${styles.fieldLayer} ${styles.fieldLayerC}`} />
    </div>
  );
}
