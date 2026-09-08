"use client";

import Image from "next/image";
import type { RefObject } from "react";
import { useEffect, useRef } from "react";

import styles from "./Motion.module.css";
import { useMotionPreferences } from "./useMotionPreferences";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";

type MotionPortraitProps = {
  variant: number | string;
  morphing: boolean;
  containerRef?: RefObject<HTMLElement | null>;
};

type MotionPoint = {
  x: number;
  y: number;
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function MotionPortrait({ variant, morphing, containerRef }: MotionPortraitProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { finePointer, reducedMotion } = useMotionPreferences();

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reducedMotion) return;

    const suppliedContainer = containerRef?.current;
    const eventTarget: HTMLElement | Window = suppliedContainer ?? root.parentElement ?? window;
    const target: MotionPoint = { x: 0, y: 0 };
    const current: MotionPoint = { x: 0, y: 0 };
    const cursorTarget: MotionPoint = { x: -40, y: -40 };
    const cursorCurrent: MotionPoint = { x: -40, y: -40 };
    let animationFrame = 0;

    const getBounds = () => {
      if (eventTarget instanceof HTMLElement) return eventTarget.getBoundingClientRect();
      return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    };

    const handlePointerMove = (event: PointerEvent) => {
      const bounds = getBounds();
      if (!bounds.width || !bounds.height) return;

      target.x = clamp(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -1, 1);
      target.y = clamp(((event.clientY - bounds.top) / bounds.height) * 2 - 1, -1, 1);
      cursorTarget.x = event.clientX - bounds.left;
      cursorTarget.y = event.clientY - bounds.top;
    };

    const handlePointerLeave = () => {
      target.x = 0;
      target.y = 0;
      cursorTarget.x = -40;
      cursorTarget.y = -40;
    };

    const renderFrame = () => {
      current.x += (target.x - current.x) * .075;
      current.y += (target.y - current.y) * .075;
      cursorCurrent.x += (cursorTarget.x - cursorCurrent.x) * .12;
      cursorCurrent.y += (cursorTarget.y - cursorCurrent.y) * .12;

      const horizontal = clamp(current.x, -1, 1);
      const vertical = clamp(current.y, -1, 1);
      const motionRange = window.innerWidth < 1200 ? .6 : 1;
      root.style.setProperty("--front-x", `${horizontal * -12 * motionRange}px`);
      root.style.setProperty("--front-y", `${vertical * -4.5 * motionRange}px`);
      root.style.setProperty("--front-rx", `${vertical * -1.1 * motionRange}deg`);
      root.style.setProperty("--front-ry", `${horizontal * 2.75 * motionRange}deg`);
      root.style.setProperty("--left-x", `${horizontal * 19.68 * motionRange}px`);
      root.style.setProperty("--right-x", `${horizontal * -19.68 * motionRange}px`);
      root.style.setProperty("--side-y", `${vertical * -7.2 * motionRange}px`);
      root.style.setProperty("--side-rx", `${vertical * -2 * motionRange}deg`);
      root.style.setProperty("--side-ry", `${horizontal * 5 * motionRange}deg`);
      root.style.setProperty("--portrait-front-opacity", `${1 - Math.abs(horizontal) * .22}`);
      root.style.setProperty("--portrait-left-opacity", `${clamp(-horizontal, 0, 1) * .92}`);
      root.style.setProperty("--portrait-right-opacity", `${clamp(horizontal, 0, 1) * .92}`);
      root.style.setProperty("--cursor-x", `${cursorCurrent.x}px`);
      root.style.setProperty("--cursor-y", `${cursorCurrent.y}px`);
      animationFrame = requestAnimationFrame(renderFrame);
    };

    eventTarget.addEventListener("pointermove", handlePointerMove as EventListener, { passive: true });
    eventTarget.addEventListener("pointerleave", handlePointerLeave as EventListener);
    animationFrame = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animationFrame);
      eventTarget.removeEventListener("pointermove", handlePointerMove as EventListener);
      eventTarget.removeEventListener("pointerleave", handlePointerLeave as EventListener);
    };
  }, [containerRef, reducedMotion]);

  return (
    <div
      ref={rootRef}
      className={styles.portraitRoot}
      data-fine-pointer={finePointer}
      data-morphing={morphing}
      data-variant={String(variant)}
      aria-hidden="true"
    >
      <div className={styles.portraitBreath}>
        <div className={styles.portraitStack}>
          <div className={`${styles.plate} ${styles.leftPlate}`}>
            <Image src={`${ASSET_ROOT}/motion/portrait-left.png`} alt="" fill priority sizes="100vw" />
          </div>
          <div className={`${styles.plate} ${styles.rightPlate}`}>
            <Image src={`${ASSET_ROOT}/motion/portrait-right.png`} alt="" fill priority sizes="100vw" />
          </div>
          <div className={`${styles.plate} ${styles.frontPlate} ${styles.desktopFront}`}>
            <Image src={`${ASSET_ROOT}/captures/target-desktop-canvas.png`} alt="" fill priority sizes="100vw" />
          </div>
          <div className={`${styles.plate} ${styles.frontPlate} ${styles.mobileFront}`}>
            <Image src={`${ASSET_ROOT}/captures/target-mobile-canvas.png`} alt="" fill priority sizes="100vw" />
          </div>
        </div>
      </div>
      <div className={styles.blinkSweep} />
      <div className={styles.kanaDrift} />
      <div className={styles.noiseDrift} />
      <div className={styles.grainDrift} />
      <div className={styles.cursorRing} />
    </div>
  );
}
