# Clone Output Plan

- Source URL: `https://homunculus.jp/`
- Normalized origin: `https://homunculus.jp`
- Normalized pathname: `/`
- App root: `.`
- Site key: `homunculus-jp-1def24f0`
- Page key: `root-8a5edab2`
- Destination route: `/` via `src/app/page.tsx`
- Artifact root: `docs/research/homunculus-jp-1def24f0/root-8a5edab2/`
- Screenshot root: `docs/design-references/homunculus-jp-1def24f0/root-8a5edab2/`
- Component root: `src/components/sites/homunculus-jp-1def24f0/root-8a5edab2/`
- Asset root: `public/sites/homunculus-jp-1def24f0/root-8a5edab2/`
- Asset downloader: `scripts/download-assets-homunculus-jp-1def24f0-root-8a5edab2.mjs`

## Existing-state decision

The only existing route is the untouched template placeholder at `/`. Per the repository skill's first-clone rule and the user's prior baseline confirmation, it will be replaced by this clone. No existing cloned or user-authored route, site namespace, research namespace, or asset namespace is present.

## Shared foundation changes

- `src/app/layout.tsx`: update document language and route-wide metadata only because this repository currently contains the single placeholder route.
- `src/app/globals.css`: preserve the existing Tailwind/shadcn foundation and append target-specific styles scoped below the `.homunculus-site` wrapper.
- Original target assets and fonts will be saved only inside the namespaced asset root.
