# MotionSystem Specification

## Overview

- **Target files:** `src/components/homunculus-jp-1def24f0/root-8a5edab2/MotionPortrait.tsx`, `MotionField.tsx`, `useMotionPreferences.ts`
- **Screenshots:** `docs/design-references/homunculus-jp-1def24f0/root-8a5edab2/motion-audit/`
- **Interaction model:** combined time-, pointer-, click- and scroll-driven motion

## DOM Structure

- `MotionPortrait` is an absolute, full-viewport visual layer below the world navigation.
  - Three stacked portrait plates: centered/front, left-facing and right-facing.
  - A procedural kana/noise layer above the plates.
  - A lagged cursor ring on fine-pointer devices.
- `MotionField` is an absolute background for Inside.
  - Three copies of the extracted organic texture use different size, opacity, blend mode and transform loops.
  - A low-opacity moving highlight/noise layer prevents any static frame.
- `useMotionPreferences` exposes fine-pointer state and reduced-motion state without reading browser globals during render.

## Computed Styles

### MotionPortrait container

- position: absolute; inset: 0; overflow: hidden; background: #000
- transform origin: 50% 50%
- desktop plates: width/height 100%; object-fit cover; object-position center; transition/crossfade driven by CSS custom properties
- portrait contrast/brightness: approximately contrast(1.02) brightness(.93)
- sand/noise blend: screen at 0.06-0.09 opacity

### Pointer response

- normalized x/y range: -1 to 1
- visual translation target: x +/-24px, y +/-10px
- visual rotation target: y-axis +/-5deg, x-axis +/-2deg
- easing: requestAnimationFrame interpolation, factor about .075 per frame
- left/right plates crossfade from centered plate as the smoothed x value approaches either extreme
- cursor ring: 20px diameter, 1px rgba(255,255,255,.48), lagging the raw pointer by a second interpolation step

### MotionField

- full-bleed `bgTest.webp`, background-size cover
- base filter: saturate(.72) contrast(1.34) brightness(.32)
- layer A: 18s alternate scale/translate
- layer B: 24s alternate-reverse scale/rotate/translate, screen blend, opacity .28
- layer C: 12s ease-in-out highlight drift, opacity .18

## States & Behaviors

### World idle loop

- **Trigger:** time, starts after world mount
- **State A:** centered plate at scale(1.01), neutral filter
- **State B:** scale(1.025), translateY(4px), subtle luminance rise
- **Transition:** 5.8-7.2 second alternating organic easing; add a blink-like shadow sweep at irregular-looking 4.6s cadence
- **Implementation:** CSS keyframes layered with pointer transform, never a single static image

### Pointer tracking

- **Trigger:** `pointermove` on world stage (fine pointer only)
- **State A:** pointer x=-1 shows the left-facing reference plate and moves the portrait toward the left response pose
- **State B:** pointer x=1 shows the right-facing reference plate and moves the portrait toward the right response pose
- **Transition:** rAF interpolation; do not bind raw pointer coordinates directly to React state on every event
- **References:** `desktop-pointer-left.png`, `desktop-pointer-right.png`

### Prompt morph

- **Trigger:** click a desktop prompt or mobile ticker item
- **State A:** current plate/filter
- **State B:** selected pose with a changed plate emphasis and content order
- **Transition:** 0-260ms darken/contrast, 260-720ms bloom + scale, 720-1600ms settle; button text briefly translates 8px and fades
- **Reference:** `desktop-policy-transition-00.png` through `-08.png`

### Inside field

- **Trigger:** time continuously; scroll progress additionally offsets field layers
- **State A/B:** multi-layer textures translate/scale/rotate at different rates
- **Transition:** continuous, with scroll progress mapped to background-position and composition transforms

## Assets

- Front plate: `public/sites/homunculus-jp-1def24f0/root-8a5edab2/captures/target-desktop-canvas.png`
- Mobile plate: `public/sites/homunculus-jp-1def24f0/root-8a5edab2/captures/target-mobile-canvas.png`
- Pointer plates: `public/sites/homunculus-jp-1def24f0/root-8a5edab2/motion/portrait-left.png`, `portrait-right.png`
- Texture: `public/sites/homunculus-jp-1def24f0/root-8a5edab2/textures/bgTest.webp`
- Grain: `public/sites/homunculus-jp-1def24f0/root-8a5edab2/textures/sand.webp`
- Inside videos: `journey/1_video.mp4`, `2_video.mp4`, `3_video.mp4`

## Text Content

- No new visible copy. Motion components are decorative and must be `aria-hidden`.

## Responsive Behavior

- **Desktop 1440x900:** full pointer tracking and cursor ring; use desktop left/right plates.
- **Tablet 768px:** keep breathing, drift, prompt morph and field animation; reduce pointer transform by 40%.
- **Mobile 390px:** use mobile front plate, disable desktop left/right crossfade and cursor ring, retain touch parallax from device pointer position when present; autoplay muted inline chapter videos.
- **Breakpoint:** main interaction switches at 900px.
- **Reduced motion:** freeze the expensive transform loops, hide the lagged cursor, preserve only a 250ms opacity state change.

## Builder Verification

- `npm.cmd run typecheck` must pass.
- Components must not own navigation/content state; expose callbacks/custom properties so the existing WorldStage and InsideJourney can integrate them.
