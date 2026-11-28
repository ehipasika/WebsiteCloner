# EntryGate

- Full viewport near-black animated WebGL atmosphere. Broad, low-contrast grey fields drift slowly across the background without hard boundaries or visible tiling.
- The central ring is about `min(76vh, 72vw, 700px)` on desktop and is not a complete static outline. Render three independently moving feathered arc highlights: a medium upper-left arc, a shorter/fainter upper-right arc, and a long brighter lower arc. Each arc has a hairline core plus a soft halo and continuously travels around the full circumference at a different slow clockwise speed; breathing is secondary and must never replace the rotation.
- Start with an opaque `#111` loading cover above the ring and haze. The loader is exactly `100px × 14px`, has a `#333` track and a white fill growing from the left.
- Fade the loading bar in over `0.3s`; preload the face, eye, tooth and outline GLBs plus critical face textures while its fill advances. Keep the loading state visible for at least `1.35s` so the motion is readable.
- When preloading completes, fade the bar out over `0.3s`, fade the opaque loading cover out over `1.5s` with `Power2.easeInOut`-equivalent easing, and reveal the entry controls over `1s` after a `0.3s` delay.
- Centered copy: `homunculus Inc.` and two underlined choices, 16px Google Sans. The content and ring share the exact viewport center; never position the content from the circle's top-left corner.
- Both buttons must be keyboard operable. Sound choice passes `true` or `false` to parent.
- Mobile preserves centered layout and shrinks the circular field without reducing touch targets below 44px.
