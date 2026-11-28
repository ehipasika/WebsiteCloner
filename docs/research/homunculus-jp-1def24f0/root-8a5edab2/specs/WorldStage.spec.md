# WorldStage

- Black fixed viewport and responsive canvas plates `target-desktop-canvas.png` / `target-mobile-canvas.png`.
- Add subtle local `sand.webp` grain over the plate.
- Desktop nav: centered full-width gradient line, four buttons at 12/24/76/88%; each 25×14 `top_navi_wave.webp` marker is a repeating texture whose background position moves from 0 to +25px on X every 2s with linear infinite timing.
- Compact nav: duplicated flex strip at the bottom, font 14px, slow leftward loop; its wave markers use the same 2s horizontal texture shift. Freeze both animations for reduced motion.
- Inside button: 124px desktop, 100px compact, translucent black fill, white 28% borders, local ring image rotating slowly.
- Prompt clicks rotate the text order and run a 500ms contrast pulse. Inside callback changes parent mode.
