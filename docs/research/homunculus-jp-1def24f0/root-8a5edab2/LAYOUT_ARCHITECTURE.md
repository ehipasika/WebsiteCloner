# Layout architecture

- Viewport root: fixed black stage, `100dvh`, clipped overflow.
- Portrait: edge-to-edge responsive `<picture>`. Desktop reference is 1440×900; mobile reference is 390×844. `object-fit: cover` protects intermediate widths.
- Header: fixed top-left. Desktop inset 24px; compact inset 15px.
- Desktop nav: fixed at 50% block axis with a full-width gradient hairline. Four items use absolute percentage anchors 12/24/76/88.
- Mobile nav: fixed 15px above the bottom edge; three duplicated lists create a seamless ticker.
- Inside action: desktop 124px at approximately `left: calc(50% + 256px); top: 73.7%`; compact 100px at right 20px, bottom 92px.
- Journey: four `min-height: 100svh` sections over layered organic textures; content stays within 1180px.
- Detail: fixed overlay. Desktop content column 680px with 52px top padding; compact fills the viewport with 24px side padding.
- Contact content: 662px centered desktop; 284px centered mobile.

