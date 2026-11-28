# VoiceInteraction Specification

## Overview
- **Target files:** `WorldStage.tsx`, `WebGLFace.tsx`, `voiceCues.ts`, and `Homunculus.module.css`.
- **Source evidence:** `source/main.pretty.js` classes `am`, `Pm`, `Om`, `Ym`, `$m`, and `Qm`; `motion-audit/desktop-policy-transition-00.png` through `-08.png`.
- **Interaction model:** click-driven voice playback plus audio-frequency-driven WebGL and bone animation.

## Audio assets
- `01-goujing.mp3`: source `01 构景.mp3`, 13.464s, 48kHz mono, 192kbps.
- `02-zhize.mp3`: source `02 制则.mp3`, 12.672s, 48kHz mono, 192kbps.
- `03-susheng.mp3`: source `03 塑生.mp3`, 12.840s, 48kHz mono, 192kbps.
- `04-chengyan.mp3`: source `04 成验.mp3`, 15.720s, 48kHz mono, 192kbps.
- Map the four files in numeric order to `Attitude #3`, `Attitude #2`, `Policy #2`, and `Policy #1`.
- Route the media element through an `AnalyserNode` before a gain node. Muting sets gain to zero after analysis so voice-driven animation continues while sound is disabled.

## Button states
- Only one voice may play at a time.
- Use the fixed Chinese labels `01 构境`, `02 制则`, `03 塑生`, and `04 成验`.
- On click, disable all prompt buttons and fade desktop navigation out after 0.2s over 0.4s. Mobile navigation fades over 0.4s.
- At audio end, error, or component cleanup, return the face to neutral and fade navigation back over 0.4s after a 0.4s delay.
- Keep the selected four labels stable; do not rotate their audio mapping.
- Keep `worldPlate`, `MotionPortrait`, `WebGLFace`, their renderer and loaded GLB scenes continuously mounted. Speaking state must not toggle the `worldPlate` entrance animation class; ending a clip must never replay `portraitArrival` or show a black loading frame.
- The desktop navigation's 1px horizontal baseline is split visually into left and right segments. Fade it to transparent from 34% to 42% and from 58% to 66%, leaving the portrait area clear.

## Captions
- Desktop caption: fixed above the bottom edge, centered, maximum width 500px, 15px, line-height 1.5, color `#ddd`.
- Compact caption: 13px at mobile width.
- Fade in over 0.4s after a 0.3s delay and fade out over 0.3s.
- Show the active Chinese cue title above its full supplied copy:
  - `01 构境`: `以光影写山河，以声息造万象。世界虽出于虚构，众缘和合，便足以使人信其为真。`
  - `02 制则`: `为天地立法，为众生定序。规则彼此相依，牵一而动全局，正如诸法缘起，无一孤生。`
  - `03 塑生`: `赋角色以形貌、欲念与命途，使玩家借他身历百世。身份皆是暂名，聚散之间，本无定我。`
  - `04 成验`: `游戏之成，不止于胜负，贵在使人经幻见真。入局而不迷，出局而有悟，乃于万象流转中，照见空性。`

## Procedural lip sync
- The source `face.glb` has no animation clips. Drive the existing six mouth/cheek bones directly.
- Bones: `mouth2`, `mouth3`, `mouth1_left`, `mouth1_right`, `leftHoho`, `rightHoho`.
- Alternate every 0.1-0.3 seconds between neutral/N and A/I/U/O target poses, matching the source controller.
- Use analyser bin 20 as the main mouth-strength signal and smoothly interpolate every frame.
- Copy the driven mouth pose into the eye and tooth model skeletons where matching bones exist.
- On stop, interpolate all six bones back to their captured bind/rest transforms.

## Voice WebGL effects
- Full-screen radial effect uses the original local `wave.webp` and `wave_mask.png` textures.
- Keep wave distortion strength at 0.04. Advance phase at `0.035 + analyserBin20 * 0.0012` per nominal 60Hz frame.
- Fade effect alpha to 1 over approximately 1.2s and back to 0 over approximately 1.5s.
- Feed the radial effect into the final post-process UV/RGB separation and additive color, matching `display_frg.js`.
- The source first renders the transparent wave plane into a separate effect target, so its RGB reaches the display pass already alpha-premultiplied. The clone's combined pass compensates with a `0.30` wave gain instead of adding the raw texture at full strength.
- Apply a soft portrait ellipse to the voice contribution. The contribution is exactly zero at the face center, feathers smoothly around the head/shoulder silhouette, and reaches full strength only outside it. The waveform must never alter the portrait's scene sampling.
- Replace the static center rule with four independent 67-point audio wave lines. Each layer samples shifted FFT bins and uses a different harmonic, amplitude, baseline and opacity.
- Mask every line with the same portrait ellipse so it disappears over the head and shoulders, with a soft fade on both sides of the silhouette and at the viewport edges.
- Fade the voice line in over 0.7s after a 0.3s delay and out over 1s.
- Overlay `hitomi_red.png` on the iris while speaking. Opacity follows `min(bin20 * 0.017, 1)` with smoothing and the red iris rotates continuously.

## Responsive behavior
- Desktop: caption at 30px from bottom; voice line crosses the viewport center.
- Tablet/mobile: keep the same audio and facial behavior, use the compact caption font and the existing mobile prompt fade.
- Voice playback remains functional with reduced-motion enabled; reduce nonessential waveform displacement rather than disabling communication.

## Acceptance checks
- Every button plays its own local MP3 and cannot be retriggered during playback.
- Audible and muted modes both animate the mouth and WebGL effects.
- Mouth returns to neutral after all four clips.
- Existing pointer eye focus, head tracking, blinking, UVs, mesh trail, backdrop, and entry flow remain unchanged.
- No remote/hotlinked voice or texture assets at runtime.
