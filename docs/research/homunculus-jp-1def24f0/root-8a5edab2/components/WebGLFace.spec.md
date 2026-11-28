# WebGLFace Specification

## Overview
- **Target files:** `src/components/homunculus-jp-1def24f0/root-8a5edab2/WebGLFace.tsx` and a pure animation-math helper.
- **Reference:** live canvas at `https://homunculus.jp/`; original runtime source preserved in `source/main.pretty.js`.
- **Interaction model:** pointer/touch-driven head focus plus time-driven gaze, breathing, mouth drift, eyelid blinking, shader drift, and entrance animation.

## DOM Structure
- Absolute `.webglFace` wrapper filling the world stage.
- A background pattern/noise stack behind one `<canvas>`.
- The existing image portrait remains only as a loading/WebGL-failure fallback and is hidden after the first successful frame.

## Extracted Runtime Values

### Camera and model
- Perspective camera FOV: `36deg` desktop, `39deg` at `<=600px`.
- Camera Z after entrance: `790`; entrance begins at `2190` and eases over `3s`.
- Model group uniform scale: `22`; authored group Y: `-425`.
- Intro root starts at rotation X `-80deg`, Y `150` and eases to zero over `3s`.
- Lights: white `4` at `(1400,1000,2000)`; `#555555` `2.5` at `(-1000,-1000,1000)`; `#cccccc` `.8` at `(-900,500,-2000)`.
- Source renderer uses `antialias:false`, opaque clear color `0x111111`, and a large back-facing `0x333333` sphere behind the dummy scene. Apparent softness comes from the display pipeline, not crisp MSAA edges.
- Add the exact `face_shadow.webp` as a camera-facing `800x940` transparent plane at Z `-500`, scaled `1.4x1.2`, outside the rotating head group. This is required to feather the head/neck silhouette into the background.

### Source display post-process
- Reproduce the source two-pass separable blur: render at `.75x`, horizontal then vertical, with base step `.0015 * (1920 / viewportWidth)` and the source seven-tap weights/offsets from `blur_frg.js`.
- Final display mixes sharp and blurred scene using `blurAmount = clamp(abs(uv.y-.5)*2.5,0,1)`, so the face center remains detailed while forehead, shoulders, and outer silhouette merge softly.
- Use `sand.webp`/a low-frequency noise sample as a subtractive darkening term approximating source `display_frg.js` (`final = mixed + effect*.45 - noise.r*.16`). Do not brighten grain with screen blending.
- CSS `.sand` must match the live element: fixed/inset coverage, native texture size, `mix-blend-mode:multiply`, opacity `.1`. It must not use `screen` or enlarge the texture to `512px`, which creates bright noisy tiling.

### Head focus
- Pointer values are normalized from center to `[-1,1]` on each axis.
- Neck limits: X `12deg`, Y `16deg`, Z idle drift `4deg`.
- Positive pointer Y is attenuated to `60%` before neck X is computed.
- Pointer smoothing factor: `10%` per nominal frame; final neck rotation smoothing: `4%` per nominal frame.
- Idle Z tilt changes every `1-4s` with a `2-3s` ease and has a 30% chance to return to center.

### Eye focus
- Independent pupil/iris bones: `leftEyeCenter` and `rightEyeCenter` in the eye GLB skeleton.
- Source gaze range samples: Y `+24deg/-18deg`; X `+12deg`; diagonal X `+4deg`, Y `+/-8deg`.
- For direct focus, map pointer X to Y `[-18deg,+24deg]` and pointer Y to X about `[-10deg,+12deg]`.
- Eye smoothing factor: `20%` per nominal frame, noticeably faster than the head.
- Both eyes share target direction; touch focus remains at the last touched position and eases toward center when pointer leaves.

### Blink
- Bones: `lefftEye_top`, `lefftEye_under`, `rightEye_top`, `rightEye_under`.
- Default top offsets: left `-5deg`, right `-4deg` from authored rotations.
- Full close: top left `-28deg`, top right `-29deg`, lower lids `+6deg`.
- Partial close (30% chance): top `-6deg`, lower lids `+3deg`, duration multiplied by `1.3`.
- Blink half-cycle duration: `.28s`; every fourth blink performs a rapid repeated/triple sequence.
- Next blink delay: randomized about `1-4s`.

### Materials
- Use exact local models `models/face.glb`, `eye.glb`, `tooth.glb`.
- Face texture `textures/diffuse.webp`, roughness `.56`, metalness `.22`.
- Eye surface texture is composed from `eye_diffuse.jpg` plus `hitomi.png`; roughness `.2`, metalness `.1`.
- Tooth texture `tooth.webp`, roughness `1`, metalness `.6`.
- Preserve transparent/alpha behavior and the monochrome, high-contrast lighting from the source.

### Pointer trail and UV interference
- The colored facial detail is not part of the grayscale diffuse map. Reproduce the source face shader using `diffuseCol.webp` and the animated red channel of `face_mask.png` (`uStrength=.04`, vertical shift `.005/frame`, radial phase `.03/frame`).
- Pointer movement stamps the source `s2burash.webp` trail mask, expanding from roughly `.3x` to `2.1x` while fading over `1.5s`; stationary input must not keep producing stamps.
- The trail reveals the repeating `top_block.webp` pattern at source pitches of about `28px x 68px`.
- The source block pass is rendered at `0.5x` viewport dimensions, so the final on-screen slice pitch is approximately `56px x 136px`; calculate repeats from the half-resolution pass rather than the final framebuffer.
- Composite the rendered face through per-channel horizontal offsets derived from that block texture: red `.016`, green `.0096`, blue `.0048` at full strength. The distortion follows the recent pointer path and disappears smoothly after movement stops.
- Touch dragging uses the same trail mechanism. Reduced-motion keeps eye/head focus but suppresses the block displacement trail.

### Exterior triangle mesh
- Load the exact `outline8.glb` shell and `outline.png` texture as a separate skinned, transparent wireframe layer above the face (`renderOrder: 15`).
- Render the masked wireframe without depth testing so the sparse revealed triangles can cross the skin surface as on the source; visibility must still come exclusively from the authored texture and feathered pointer/ambient masks.
- Copy the face neck rotation to the outline neck every frame so the triangle topology stays registered during pointer turns.
- Animate the outline texture offsets at source rates `shiftX += .0004/frame`, `shiftY += .0022/frame`; lines are thin, pale gray/white and most apparent outside the skin silhouette and across shadowed regions.
- **Default state:** fully hidden; the complete wireframe must never remain constantly visible.
- **Trigger:** reuse the recent pointer/touch stamps that drive the block distortion. Only triangles inside the painted screen-space trail are revealed.
- **Reveal shape:** sample the original `s2burash.webp` stamp and multiply it by a broad radial feather (`smoothstep` over approximately the outer 30-40% of the radius) so the perimeter cannot read as a hard circle.
- **Lifetime:** reveal immediately under a moving pointer, expand with the trail and decay to zero over the same approximately `1.5s` lifetime. Stopping the pointer leaves no persistent mesh.
- **Intensity:** peak lines remain subtle (`~.20-.30` effective opacity before the authored `outline.png` modulation); the reveal should feel embedded in the glitch rather than drawn over the face.
- **Density:** the source shader lights only a sparse subset of the wireframe. Gate line alpha with a high-threshold sample of the scrolling `outline.png` (rather than an `.18` alpha floor) and lower peak opacity as needed. A pointer stamp should reveal several long triangles, not a dense net of every edge.
- **Ambient reveal:** in addition to the pointer trail, keep three to four independently timed soft screen-space pulses available. Spawn a pulse every `.55-.95s`, constrain its center to the projected face region, let it expand/fade for `1.8-3s`, use radii in the `.16-.27` viewport range, and cap it below pointer strength. Combine it with the pointer mask by maximum so idle triangles are clearly perceptible without turning the shell into a continuously visible cage.
- Reduced-motion suppresses the outline reveal along with the block displacement.

## States and Behaviors
- **Loading:** fallback image is visible; WebGL wrapper fades in only after all three GLBs and textures are ready.
- **Entrance:** camera/model settle over approximately `3s` using a power-out equivalent.
- **Pointer focus:** eye response begins immediately; head follows with slower inertia. The response must be visible at left, center, right, top, and bottom focus positions.
- **Idle:** micro breathing, slow Z tilt, small gaze correction, occasional blink, and subtle texture/light drift continue without input.
- **Prompt click:** retains the existing world pulse while the real model remains live.
- **Reduced motion:** show the 3D face but disable idle oscillation and repeated blink; pointer focus remains available.
- **Failure:** keep the existing `MotionPortrait` visible, log one concise error, and do not block navigation.

## Responsive Behavior
- **Desktop 1440px:** head occupies nearly the full viewport height; eyes are near the horizontal center line; prompt rule crosses the face.
- **Tablet 768px:** retain full WebGL interaction; slightly wider FOV.
- **Mobile 390px:** FOV `39deg`, face remains centered and fills the vertical crop; touchmove/touchstart drive focus, no custom cursor requirement.

## QA Acceptance
- A visual blink must deform the real eyelid geometry, not overlay a CSS shadow.
- Moving focus between the left and right viewport edges must visibly rotate both irises before the head settles.
- Moving focus vertically must visibly change iris pitch with the source's smaller vertical range.
- A quick pointer sweep across the face must leave a visible, short-lived train of rectangular RGB-split slices and reveal cyan/blue cellular texture under the face mask.
- Before pointer movement and 1.5-2 seconds after it stops, no triangle wireframe remains visible. During a sweep, its edge fades gradually rather than forming a hard circular boundary.
- After the pointer stops, the block trail must fully fade without leaving the face permanently displaced.
- The real face, eye whites/irises, and teeth must remain spatially aligned during head turns.
- Desktop and mobile screenshots must show no blank canvas, doubled fallback face, clipping seam, or hydration/runtime error.
- At 1440px, compare against the live site: background black level is near true black, rectangles have no hard mask edge, large glyphs have rings, and the head/neck silhouette fades into the background instead of reading as a cutout.
