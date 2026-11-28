# Behaviors

## Entry

- The loader runs before a large, faint face-outline ring is revealed. The ring breathes, rotates a highlight and never becomes fully static.
- Both entry choices open the world stage. Entry is a long cinematic sequence: copy/ring fade, near-black hold, partial face reveal, then the stable world UI. The measured visual handoff takes about 7-9 seconds on a cold desktop load.
- With Sound enables the ambient loop; without Sound keeps audio muted. The silent choice remains at the lower edge of the large circle.

## World stage

- The portrait is continuously alive: slow breathing/micro-drift, intermittent blink/eye movement and moving background kana/noise.
- Pointer movement is a primary input. At desktop width, moving from x=160 to x=1280 rotates the head by roughly 25-35 degrees and the eyes follow the pointer; the response eases into the target instead of snapping.
- Moving the pointer also paints a temporary expanding trail into the final WebGL composite. The trail reveals a 28px-by-68px repeating block texture, produces different horizontal offsets for the RGB channels, and exposes the face shader's moving cyan/blue masked texture. It decays over about 1.5 seconds after movement stops.
- Because the source distortion pass is half-resolution, its visible page-space slices are roughly 56px wide by 136px tall.
- A separately skinned `outline8.glb` wireframe follows the head but is normally invisible. Recent mouse/touch stamps softly reveal it through the same expanding, 1.5-second fading trail used for distortion; a wide feather prevents a hard mask edge.
- Even without pointer input, sparse portions of the triangle shell emerge at randomized positions, expand softly and feather away; these ambient pulses stay substantially dimmer than the mouse-painted reveal.
- The background shuffles and cycles every 15 seconds among a slowly upward-flowing 32x32 small-glyph atlas, a sparse blurred 8x8 large-glyph atlas with two animated ring layers, and nine slowly scrolling rectangular light columns; states overlap only during the source's long 2.5-4 second fades.
- Once per second, a randomized subset of the visible background glyphs turns clockwise by 90 degrees over `.4s`; small glyph selection alternates every second between strides of two and three.
- The display pipeline uses a two-pass blur, vertical-distance sharp/blur mix, subtractive noise, and `face_shadow.webp` to merge the head/shoulders into a near-black background. The DOM sand layer uses multiply at `.1`, never screen blending.
- Four desktop prompts sit on the central hairline; mobile prompts move continuously in a bottom ticker. Each prompt's 25×14 wave marker continuously shifts its repeated texture 25px to the right over 2 seconds, matching the source CSS. Prompt content varies by current state (observed Attitude and Policy states).
- The four visible prompts play the local Chinese monologues `构景`, `制则`, `塑生`, and `成验`. During playback the prompt strip fades out, a centered caption appears, the existing mouth bones react to the analysed voice, the irises gain a frequency-driven red layer, and radial/center-line WebGL voice effects run until the clip ends.
- Selecting a prompt triggers an approximately 1.4-1.8 second face/material/lighting transition. The luminance peaks mid-transition and settles into a different pose; the labels update with the state.
- The pointer ring follows the cursor with eased lag. `Inside` and `Return` have independently rotating concentric rings plus hover scale/luminance feedback.
- `Inside` opens the scroll journey through a multi-stage transition rather than an immediate crossfade. Contact opens the contact overlay. Sound toggles the ambient audio and label.

## Inside journey

- The intro background is a continuously flowing organic/WebGL field; bright filaments drift and refract even when the user does not scroll.
- Wheel/touch scrolling continuously drives a virtual camera between four viewport-height chapters. It is not a click tab interface and should not hard-snap at the first wheel delta.
- Each numbered section contains a circular, autoplaying, muted source video (`1_video.mp4`, `2_video.mp4`, `3_video.mp4`), editorial title artwork and an arrow button. The ring, title, media and arrow enter on slightly staggered transforms.
- The media window has multiple concentric borders with slow counter-rotation. Video playback continues while the chapter is visible.
- Arrow buttons open the associated detail panel. `Return` returns to the world stage.

## Overlays

- Contact and details trap the visual focus and may be closed by their X control or Escape. Their content enters after the backdrop using staggered opacity/translate transforms; closing plays the reverse transition before unmounting.
- Page scrolling is disabled for the gate/world/contact states and enabled only for the inside journey.
- Reduced-motion users receive fades rather than continuous marquee, grain drift or large transforms.

## Motion QA evidence

- Desktop world loop: `docs/design-references/homunculus-jp-1def24f0/root-8a5edab2/motion-audit/desktop-main-loop-00.png` through `-07.png` at 450 ms intervals.
- Pointer extremes: `desktop-pointer-left.png` and `desktop-pointer-right.png` after 700 ms settling.
- Prompt transition: `desktop-policy-transition-00.png` through `-08.png` at 180 ms intervals.
- Inside transition: `desktop-inside-enter-00.png` through `-11.png` at 220 ms intervals.
- Inside scroll states: `desktop-inside-scroll-pagedown-01.png` through `-06.png`.
# 3D face and focus correction

- The hero portrait is a Three.js canvas using separate `face.glb`, `eye.glb`, and `tooth.glb` skinned meshes.
- Pointer/touch input is normalized around the viewport center. Eyes respond at a 20% nominal-frame smoothing rate; the neck follows at 10% input smoothing plus 4% rotation smoothing.
- Neck limits are 16deg yaw, 12deg pitch, and 4deg idle roll. Downward/positive pointer pitch is attenuated to 60%.
- Eyelids are bone-animated every 1-4s: full close moves upper lids about 28-29deg and lower lids 6deg; partial blinks use 6deg/3deg; every fourth cycle repeats rapidly.
- Source evidence: `source/main.pretty.js`, classes `nm`, `sm`, `om`, `lm`, and `cm` around lines 28494-29663.
