# Design tokens — homunculus.jp

## Palette

- Canvas black: `#000000`; interface black: `#111111`.
- Primary copy: `#ffffff`; secondary copy: `rgba(255,255,255,.72)`; hairlines: `rgba(255,255,255,.28)`.
- Detail surface: `#e0e0e0`; detail copy: `#111111`.
- The inner-world imagery supplies restrained cyan, magenta, amber and violet accents. No synthetic brand accent is introduced.

## Type

- UI / English: Google Sans, 400–500; fallback `Arial, sans-serif`.
- Japanese body: Noto Sans JP, 400; fallback `Yu Gothic, sans-serif`.
- Japanese editorial copy: Zen Old Mincho, 600; fallback `Yu Mincho, serif`.
- Entry copy: 16px / 1.5; navigation: 15px / 1.15; mobile navigation: 14px / 1.15.
- Contact email: 70px / 1.15 desktop, 30px / 1.15 mobile.

## Geometry and motion

- Main action: 124px ring on desktop, 100px below 900px.
- Header inset: 24px desktop, 15px mobile.
- Contact close: 40px at 36px inset desktop; 32px at 20px inset mobile.
- Transitions use `cubic-bezier(.65,.03,.49,.95)` and 550–900ms durations.
- Fine monochrome film grain overlays the canvas at low opacity.
- Focus rings use a 1px white outline with 4px offset.

