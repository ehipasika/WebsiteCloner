# Technical stack analysis

## Source

- WebGL/canvas-led presentation with HTML control overlays.
- Responsive DOM branches for desktop and compact navigation.
- Google-hosted Google Sans, Noto Sans JP and Zen Old Mincho.
- Large WebP texture/title library and pointer/scroll-driven transitions.

## Clone

- Next.js 16 App Router, React 19 and repository Tailwind/CSS setup.
- A single client experience owns UI state; all editorial copy remains semantic HTML.
- Target WebP/PNG assets are stored locally. The non-portable WebGL head is represented by clean browser-captured responsive canvas plates.
- Motion is CSS-first with a small React state machine; no additional runtime dependency is required.

