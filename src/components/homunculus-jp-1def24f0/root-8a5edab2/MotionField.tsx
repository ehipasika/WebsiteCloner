"use client";

import { useEffect, useRef } from "react";

import styles from "./Motion.module.css";

type MotionFieldProps = {
  scrollProgress?: number;
};

export function MotionField({ scrollProgress = 0 }: MotionFieldProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const normalizedProgress = Math.min(1, Math.max(0, scrollProgress));
    const root = rootRef.current;
    root?.style.setProperty("--field-scroll-a", `${normalizedProgress * -7}vh`);
    root?.style.setProperty("--field-scroll-b", `${normalizedProgress * 10}vh`);
    root?.style.setProperty("--field-scroll-c", `${normalizedProgress * -13}vh`);
  }, [scrollProgress]);

  return (
    <div ref={rootRef} className={styles.fieldRoot} aria-hidden="true">
      <div className={`${styles.fieldLayer} ${styles.fieldLayerA}`} />
      <div className={`${styles.fieldLayer} ${styles.fieldLayerB}`} />
      <div className={`${styles.fieldLayer} ${styles.fieldLayerC}`} />
    </div>
  );
}
