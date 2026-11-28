# Homunculus controls QA

**Comparison target**

- Source of truth: `https://homunculus.jp/`, inspected in the browser at desktop size, including both default and pointer-hover states.
- Implementation: `http://127.0.0.1:3000/`, inspected at 1440 × 900 CSS px with the same pointer states.

**Verified fidelity**

- `Inside`: 124 × 124px black 20% translucent circular control; 3px 25%-white outer edge, 90% inner 2px 15%-white edge, and the 98% translucent `top_go_ring.png` texture rotating linearly every four seconds.
- `Inside` hover: only the outer edge reaches 40%-white over 0.3s. The measured rectangle remains 124 × 124px and its transform is `none`.
- `Return`: 86% of the source wrapper (106.64px at this preview scale), black 25% translucent fill, 2px 30%-white base edge, the same inner ring and four-second rotating texture.
- `Return` hover: base edge reaches 40%-white and a separate 1.5px 40%-white outer ring fades in and scales to 1.4 over 0.3s. Browser measurement: 106.64px base to 144.81px hover ring. Leaving restores opacity `0` and transform `none`.
- Click behavior: `Inside` opens the inside journey; `Return` returns to the main world.

**Checks completed**

- `npm run typecheck` passed.
- In-app browser pointer tests passed for Inside hover, Return hover, pointer leave, and Return click.

final result: passed
