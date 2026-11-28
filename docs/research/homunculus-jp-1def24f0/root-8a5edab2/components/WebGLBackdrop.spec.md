# WebGLBackdrop Specification

## Overview
- **Target file:** `src/components/homunculus-jp-1def24f0/root-8a5edab2/createHomunculusBackdrop.ts`
- **Screenshot:** `docs/design-references/homunculus-jp-1def24f0/root-8a5edab2/target-pointer-outline-background.png`
- **Reference:** live top scene and `source/main.pretty.js` classes `t_`, `r_`, `a_`, and `o_` around lines 25590-26175.
- **Interaction model:** time-driven ambient animation behind the face.

## Component Contract
- Export a named `createHomunculusBackdrop(textureLoader)` function.
- Return `{ group, update(deltaSeconds, elapsedSeconds), dispose() }` with strict TypeScript types and no `any`.
- The caller adds `group` behind the face inside the same Three.js scene.

## Small floating word field
- Use exact atlas `textures/word0.webp`, authored as `2048x2048`, `32x32` cells of `64x64` pixels.
- Source renders 592 selected glyphs twice over 19 horizontal rows; each glyph plane is `64x64` world units, 64 columns wide, with x positions `(column * 64) - 2048`.
- Rows move upward continuously at one shared source speed: `.5 world units/frame`, briefly starting at `1.6` and easing back over `4s`. The source stores row metadata, but its live `Qp.enterFrame()` uses the shared parent speed; do not multiply individual rows by `1-4`.
- Per-glyph alpha spans the full random `0-1` range and glyph orientation is selected from `[0,90,180,270,0,0]deg`. Source alpha approaches `.8`; the clone uses an effective `.11` after Chrome visual calibration because its consolidated display pass otherwise makes the atlas substantially brighter than the source multi-target pipeline.
- **Quarter-turn behavior:** the source `o_.seRot()` pulse runs once per second. Small glyphs alternate a stride of two and three; each selected glyph has an 80% chance to rotate clockwise by exactly `-90deg` over `.4s`, accumulating from its current orientation. Large glyphs use the same randomized clockwise quarter-turn. Suppress these recurring turns under `prefers-reduced-motion`.

## Large floating word field
- Use `textures/word_l0.webp`, an `8x8` atlas, with optional blur texture `word_l0Blur.webp`.
- Layout is `14x8`; authored glyph plane size is `117.76x117.76` world units (`256 * .46`) with `38` world-unit gaps.
- Base upward speed settles at `.4 world units/frame`; individual alpha is `.3-.9`. Source group alpha is `.7`; the consolidated clone pass uses effective `.11` plus ring opacities `.05/.12` to match the live composite black level.
- This field should feel sparse, softly blurred, and lower-frequency than the small glyph grid.
- Add the two source ring layers using `word_l_ring1.webp` and `word_l_ring2.webp`, registered to every large glyph. Their target opacities are `.35` and `.75`; the second ring rotates slowly and independently. The live desktop reference clearly shows these circular rings.
- Match `wordL_frg.js`: mix crisp and blurred atlases using low-frequency noise. Do not apply an invented hard UV crop to each cell.

## Rectangular light columns
- Use the exact `bgTile0.webp` through `bgTile3.webp` textures and `bgTileMask.webp`.
- Render nine vertical planes, each authored as `256x1024`, at x positions and x-scales:
  `[-896/1, -640/1, -448/.5, -192/1.5, 153.6/1.2, 409.6/.8, 576/.5, 672/.25, 864/1.25]`.
- Column UV speeds per source frame: `[.001,.0016,.0009,.0012,.0008,.0018,.0006,.001,.0014]` upward; opacity is about `.15`.
- Match the source shader exactly enough to avoid hard boundaries: sample tile at `(uv.x, uv.y + shiftY)`, sample the two-dimensional mask at `(uv.x, uv.y + maskShiftY)`, and compute alpha as `min(tile.a * alpha + mask.r * .40 * tile.a, 1)`. Do not sample the mask at fixed `x=.5`, and do not add a synthetic `smoothstep` band.
- Set tile textures to repeat wrapping. The mask periodically moves from `maskShiftY=1` to `-.25` over `1.5s`, but only on the source's rotation tick rather than restarting every frame/second.

## Cycling and layering
- Match source class `o_` timing: show the first after `.2s`, then advance every `15s`. The clone starts deterministically with the characteristic large-word/ring state, followed by small words and tiles, so visual QA is repeatable. Small/large show over `3s` after a `1s` delay, tile show over `4s` after a `1s` delay; outgoing state fades for `2.5s`.
- Position the backdrop behind the face near source Z `-600`; preserve a dark background and low contrast so navigation and face remain dominant.
- The final display pass darkens this scene further. Avoid compensating by over-brightening the backdrop; rectangular bars must remain dim and their mask boundary imperceptible.
- Use original assets only; do not draw replacement text with DOM fonts.

## Responsive Behavior
- Desktop: cover at least 2200x1200 world units so glyphs/columns fill the viewport around the face.
- Mobile: retain the same world scale/crop; fewer elements may be visible naturally, but animation remains active.
- Respect `prefers-reduced-motion`: keep a low-opacity static frame and suppress continuous UV/vertical motion.

## QA Acceptance
- At least one background state visibly contains upward-floating Japanese glyphs from the supplied atlas.
- User customization replaces both glyph atlases with transparent, locally generated Chinese Buddhist scripture calligraphy based on the Heart Sutra. Small glyphs use the installed `20 演示佛系体.ttf`; large glyphs use `15 Liu Jian Mao Cao 钟齐流江毛草.ttf` (registered as 钟齐流江毛笔草体). Retain the source motion, blur, ring and quarter-turn behavior.
- The rejected glyph is the original `槃` at atlas index `55` (row 7, column 8), not `般` at index `0` or `婆` at index `63`. Preserve `般` and `婆`; replace only `槃` with `道`, confirmed present in the selected font as glyph index `5886`.
- Another state visibly contains vertically drifting rectangular light bars from the supplied tile assets.
- No opaque white atlas background, texture seam, doubled canvas, or foreground overlap.
- Large-word state includes the source circular rings; tile state has no obvious horizontal mask seam; small glyphs drift slowly rather than racing in alternating rows.
- `npm.cmd run typecheck` passes.
