"use client";

/* eslint-disable @next/next/no-img-element -- these immutable local assets sit in a 60fps motion subtree */
import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";

import { siteCopy } from "@/content/siteCopy";
import { ChapterDetailViewport } from "./ChapterDetailViewport";
import { ChapterMedia } from "./ChapterMedia";
import type { ChapterDetailView } from "./createChapterMediaField";
import styles from "./Homunculus.module.css";
import { MotionField } from "./MotionField";
import type { DetailKind } from "./types";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";
const WORLD_STEP = 1200;
const WORLD_SCROLL_MAX = WORLD_STEP * 5;
const CAMERA_DISTANCE = 1500;
const CAMERA_FOV = (40 * Math.PI) / 180;

const chapters = siteCopy.journey.chapters;

type InsideJourneyProps = {
  contactActive?: boolean;
  detail: DetailKind | null;
  detailClosing?: boolean;
  onContact: () => void;
  onContactHover?: (active: boolean) => void;
  onReturn: () => void;
  onOpenDetail: (detail: DetailKind) => void;
};

type JourneyMotion = {
  detailProgress: number;
  height: number;
  pointerX: number;
  pointerY: number;
  position: number;
  progress: number;
  velocity: number;
  width: number;
};

const initialMotion: JourneyMotion = {
  detailProgress: 0,
  height: 1,
  pointerX: 0,
  pointerY: 0,
  position: 0,
  progress: 0,
  velocity: 0,
  width: 1,
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function getChapterPresentation(id: number, motion: JourneyMotion, selected = false): {
  detailView: Exclude<ChapterDetailView, null>;
  style: CSSProperties;
} {
  const compact = motion.width <= 600;
  const tablet = motion.width > 600 && motion.width <= 1024;
  const heightScale = compact
    ? 0.85 * (668 / motion.height) * 1.13
    : tablet
      ? (668 / motion.height) * 1.13
      : 1.13;
  const pixelsPerWorld = motion.height / (2 * CAMERA_DISTANCE * Math.tan(CAMERA_FOV / 2));
  const baseY = -WORLD_STEP * id + motion.position;
  const groupY = baseY + motion.pointerY * 80;
  const groupX = Math.sin(baseY * 0.0013) * 240 - motion.pointerX * 120;
  const visible = Math.abs(groupY) < 800;
  // Source camera tween: z 1000 -> -260 while the thumbnail plane sits at
  // z -480. Perspective magnification is therefore 1480 / (1480 - 1260p),
  // not a linear CSS scale. Camera x/y converge on the selected group too.
  const cameraProgress = selected ? motion.detailProgress : 0;
  const perspectiveScale = 1480 / Math.max(220, 1480 - 1260 * cameraProgress);
  const projectedX = groupX * pixelsPerWorld * (1 - cameraProgress) * perspectiveScale;
  const projectedY = -groupY * pixelsPerWorld * (1 - cameraProgress) * perspectiveScale;

  const chapterScale = heightScale * pixelsPerWorld * perspectiveScale;
  return {
    detailView: { scale: chapterScale, x: projectedX, y: projectedY },
    style: {
      "--chapter-x": `${projectedX}px`,
      "--chapter-y": `${projectedY}px`,
      "--chapter-scale": `${chapterScale}`,
      "--chapter-media-size": "474px",
      opacity: visible ? 1 : 0,
      visibility: visible ? "visible" : "hidden",
    } as CSSProperties,
  };
}

function getWorldNodeStyle(id: number, motion: JourneyMotion): CSSProperties {
  const pixelsPerWorld = motion.height / (2 * CAMERA_DISTANCE * Math.tan(CAMERA_FOV / 2));
  const baseY = -WORLD_STEP * id + motion.position;
  const groupY = baseY + motion.pointerY * 50;
  const groupX = Math.sin(baseY * 0.0013) * 240 - motion.pointerX * 70;
  const visible = Math.abs(groupY) < 1800;
  return {
    "--chapter-x": `${groupX * pixelsPerWorld}px`,
    "--chapter-y": `${-groupY * pixelsPerWorld}px`,
    opacity: visible ? 1 : 0,
    visibility: visible ? "visible" : "hidden",
  } as CSSProperties;
}

export function InsideJourney({ contactActive = false, detail, detailClosing = false, onContact, onContactHover, onReturn, onOpenDetail }: InsideJourneyProps) {
  const rootRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState<JourneyMotion>(initialMotion);
  const detailActiveRef = useRef(detail !== null);
  const detailProgressRef = useRef(0);
  const detailTransitionRef = useRef({
    duration: 1,
    from: 0,
    kind: "power3" as "power2" | "power3",
    startedAt: 0,
    to: 0,
  });

  useEffect(() => {
    detailActiveRef.current = detail !== null;
  }, [detail]);

  useEffect(() => {
    const target = detail && !detailClosing ? 1 : 0;
    if (detailTransitionRef.current.to === target) return;
    detailTransitionRef.current = {
      duration: target === 1 ? 1500 : 1200,
      from: detailProgressRef.current,
      kind: target === 1 ? "power3" : "power2",
      startedAt: performance.now(),
      to: target,
    };
  }, [detail, detailClosing]);

  useEffect(() => {
    const root = rootRef.current;
    const scroller = scrollerRef.current;
    if (!root || !scroller) return;

    let animationFrame = 0;
    let previousTime = performance.now();
    let wheelTarget = scroller.scrollTop;
    let renderedScroll = scroller.scrollTop;
    let previousScroll = renderedScroll;
    let scrollVelocity = 0;
    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let pointerX = 0;
    let pointerY = 0;
    let frameScale = 1;
    let isMouseDown = false;
    let touchY: number | null = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;

    const onWheel = (event: WheelEvent) => {
      if (!finePointer) return;
      event.preventDefault();
      wheelTarget = clamp(wheelTarget + event.deltaY, 0, WORLD_SCROLL_MAX);
    };
    const onMouseDown = () => {
      isMouseDown = true;
    };
    const onMouseUp = () => {
      if (isMouseDown) wheelTarget = clamp(scroller.scrollTop, 0, WORLD_SCROLL_MAX);
      isMouseDown = false;
    };
    const onScroll = () => {
      if (!finePointer || isMouseDown) wheelTarget = clamp(scroller.scrollTop, 0, WORLD_SCROLL_MAX);
    };
    const onPointerMove = (event: PointerEvent) => {
      pointerTargetX = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      pointerTargetY = 1 - (event.clientY / Math.max(window.innerHeight, 1)) * 2;
    };
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 1) touchY = event.touches[0].clientY;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (touchY === null || event.touches.length !== 1) return;
      const nextY = event.touches[0].clientY;
      const nextScroll = clamp(scroller.scrollTop + touchY - nextY, 0, WORLD_SCROLL_MAX);
      if (nextScroll !== scroller.scrollTop) event.preventDefault();
      scroller.scrollTop = nextScroll;
      wheelTarget = nextScroll;
      touchY = nextY;
    };
    const onTouchEnd = () => {
      touchY = null;
    };

    // The visual stage is layered above the transparent native scroller. Listen
    // on their common parent so wheel events from chapter buttons are captured too.
    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", onTouchMove, { passive: false });
    root.addEventListener("touchend", onTouchEnd, { passive: true });
    root.addEventListener("touchcancel", onTouchEnd, { passive: true });
    scroller.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mouseup", onMouseUp);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const render = (now: number) => {
      const rawFrameScale = Math.min(20, Math.max(0.01, (now - previousTime) / 16));
      previousTime = now;
      frameScale = frameScale * 0.95 + rawFrameScale * 0.05;
      const s092b = clamp(0.08 * frameScale, 0, 1);
      const s099b = clamp(0.01 * frameScale, 0, 1);

      if (finePointer && !isMouseDown) scroller.scrollTop = wheelTarget;
      if (!finePointer) wheelTarget = clamp(scroller.scrollTop, 0, WORLD_SCROLL_MAX);

      renderedScroll = reducedMotion || !finePointer
        ? scroller.scrollTop
        : renderedScroll * (1 - s092b) + scroller.scrollTop * s092b;
      if (Math.abs(renderedScroll - scroller.scrollTop) < 0.01) renderedScroll = scroller.scrollTop;
      const frameTravel = renderedScroll - previousScroll;
      scrollVelocity = scrollVelocity * (1 - s099b) + frameTravel * s099b;
      if (Math.abs(scrollVelocity) < 0.001 && Math.abs(frameTravel) < 0.001) scrollVelocity = 0;
      previousScroll = renderedScroll;
      if (!detailActiveRef.current) {
        pointerX = pointerX * (1 - s099b) + pointerTargetX * s099b;
        pointerY = pointerY * (1 - s099b) + pointerTargetY * s099b;
        if (Math.abs(pointerX - pointerTargetX) < 0.0001) pointerX = pointerTargetX;
        if (Math.abs(pointerY - pointerTargetY) < 0.0001) pointerY = pointerTargetY;
      }

      const transition = detailTransitionRef.current;
      const rawDetailProgress = clamp((now - transition.startedAt) / transition.duration, 0, 1);
      const easedDetailProgress = transition.kind === "power3"
        ? rawDetailProgress < 0.5
          ? 4 * rawDetailProgress ** 3
          : 1 - ((-2 * rawDetailProgress + 2) ** 3) / 2
        : rawDetailProgress < 0.5
          ? 2 * rawDetailProgress ** 2
          : 1 - ((-2 * rawDetailProgress + 2) ** 2) / 2;
      detailProgressRef.current = transition.from + (transition.to - transition.from) * easedDetailProgress;

      const nextMotion = {
        detailProgress: detailProgressRef.current,
        height: Math.max(1, window.innerHeight),
        pointerX,
        pointerY,
        position: renderedScroll,
        progress: renderedScroll / WORLD_SCROLL_MAX,
        velocity: scrollVelocity,
        width: Math.max(1, window.innerWidth),
      };
      setMotion((previous) => {
        const unchanged =
          Math.abs(previous.detailProgress - nextMotion.detailProgress) < 0.00001
          && previous.height === nextMotion.height
          && Math.abs(previous.pointerX - nextMotion.pointerX) < 0.00001
          && Math.abs(previous.pointerY - nextMotion.pointerY) < 0.00001
          && Math.abs(previous.position - nextMotion.position) < 0.001
          && Math.abs(previous.progress - nextMotion.progress) < 0.000001
          && Math.abs(previous.velocity - nextMotion.velocity) < 0.001
          && previous.width === nextMotion.width;
        return unchanged ? previous : nextMotion;
      });
      animationFrame = requestAnimationFrame(render);
    };
    animationFrame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrame);
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", onTouchMove);
      root.removeEventListener("touchend", onTouchEnd);
      root.removeEventListener("touchcancel", onTouchEnd);
      scroller.removeEventListener("scroll", onScroll);
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  const footerActive = motion.progress > 0.95;
  const selectedChapter = detail ? chapters.find((chapter) => chapter.detail === detail) ?? null : null;
  const selectedChapterId = selectedChapter ? chapters.indexOf(selectedChapter) + 1 : 0;
  const selectedPresentation = selectedChapter
    ? getChapterPresentation(selectedChapterId, motion, true)
    : null;
  const focusedChapterId = clamp(Math.round(motion.position / WORLD_STEP), 1, chapters.length);
  const viewportChapter = selectedChapter ?? chapters[focusedChapterId - 1];
  const viewportChapterId = selectedChapter ? selectedChapterId : focusedChapterId;
  const viewportPresentation = selectedPresentation
    ?? getChapterPresentation(viewportChapterId, motion, false);

  return (
    <section
      ref={rootRef}
      className={`${styles.insideJourney} ${detail ? styles.insideJourneyDetail : ""}`}
      aria-label={siteCopy.journey.regionLabel}
    >
      <MotionField
        contactActive={contactActive}
        paused={detail !== null}
        scrollPosition={motion.position}
        scrollProgress={motion.progress}
        scrollVelocity={motion.velocity}
      />

      <div className={styles.journeyScroller} ref={scrollerRef}>
        <div className={styles.journeyScrollTrigger} aria-hidden="true" />
      </div>

      <div className={styles.journeyStage}>
        {chapters.map((chapter, index) => {
          const chapterId = index + 1;
          const groupY = -WORLD_STEP * chapterId + motion.position + motion.pointerY * 80;
          const active = Math.abs(groupY) < 800;
          const selected = detail === chapter.detail && !detailClosing;
          const returning = detail === chapter.detail && detailClosing;
          const suppressed = detail !== null && detail !== chapter.detail;
          const presentation = getChapterPresentation(chapterId, motion, detail === chapter.detail);
          return (
            <section
              className={`${styles.journeyFrame} ${selected ? styles.journeyFrameSelected : ""} ${returning ? styles.journeyFrameReturning : ""} ${suppressed ? styles.journeyFrameSuppressed : ""}`}
              key={chapter.detail}
              style={presentation.style}
              aria-label={chapter.title}
            >
              <div className={styles.chapterComposition}>
                <span className={styles.chapterNumber}>{chapter.number}</span>
                <ChapterMedia
                  active={active && detail === null}
                  detailKey={chapter.detail}
                  label={`${siteCopy.journey.openDetailPrefix} ${chapter.title}`}
                  onClick={() => onOpenDetail(chapter.detail)}
                  poster={`${ASSET_ROOT}/journey/${chapter.posterAsset}`}
                  src={`${ASSET_ROOT}/journey/${chapter.videoAsset}`}
                />
                <div className={styles.chapterTitle} aria-hidden="true">
                  <span className={styles.chapterTitleNumber}>{chapter.number}</span>
                  <span>{chapter.title}</span>
                </div>
                <button className={styles.chapterArrow} type="button" onClick={() => onOpenDetail(chapter.detail)} aria-label={`${siteCopy.journey.openDetailPrefix} ${chapter.title}`}>
                  <span className={styles.chapterArrowFallback} aria-hidden="true" />
                </button>
              </div>
            </section>
          );
        })}

        <button
          className={`${styles.journeyContact} ${footerActive ? styles.journeyContactActive : ""}`}
          style={getWorldNodeStyle(5, motion)}
          type="button"
          onPointerEnter={() => onContactHover?.(true)}
          onPointerLeave={() => onContactHover?.(false)}
          onClick={onContact}
          aria-label={siteCopy.journey.contactAriaLabel}
        >
          <span className={styles.journeyContactBrand}>ehipasika</span>
          <span className={styles.journeyContactLabel}>{siteCopy.journey.contactLabel}</span>
        </button>
      </div>

      <ChapterDetailViewport
        active={selectedChapter !== null}
        closing={detailClosing}
        detailKey={viewportChapter.detail}
        poster={`${ASSET_ROOT}/journey/${viewportChapter.posterAsset}`}
        src={`${ASSET_ROOT}/journey/${viewportChapter.videoAsset}`}
        view={viewportPresentation.detailView}
      />

      <button className={styles.returnControl} type="button" onClick={onReturn}>
        <img src={`${ASSET_ROOT}/chrome/top_go_ring.png`} alt="" width={112} height={112} />
        <span>{siteCopy.journey.returnLabel}</span>
        <span className={styles.returnHoverRing} aria-hidden="true" />
      </button>
    </section>
  );
}
