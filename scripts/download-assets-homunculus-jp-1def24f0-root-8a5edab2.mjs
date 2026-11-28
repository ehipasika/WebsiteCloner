import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const root = join(
  process.cwd(),
  "public",
  "sites",
  "homunculus-jp-1def24f0",
  "root-8a5edab2",
);

const assets = [
  ["textures/diffuse.webp", "https://homunculus.jp/assets/image/diffuse.webp"],
  ["textures/diffuseCol.webp", "https://homunculus.jp/assets/image/diffuseCol.webp"],
  ["textures/eye_diffuse.jpg", "https://homunculus.jp/assets/image/eye_diffuse.jpg"],
  ["textures/hitomi.png", "https://homunculus.jp/assets/image/hitomi.png"],
  ["textures/hitomi_red.png", "https://homunculus.jp/assets/image/hitomi_red.png"],
  ["textures/tooth.webp", "https://homunculus.jp/assets/image/tooth.webp"],
  ["textures/face_mask.png", "https://homunculus.jp/assets/image/face_mask.png"],
  ["textures/face_shadow.webp", "https://homunculus.jp/assets/image/face_shadow.webp"],
  ["textures/word0.webp", "https://homunculus.jp/assets/image/word0.webp"],
  ["textures/word_l0.webp", "https://homunculus.jp/assets/image/word_l0.webp"],
  ["textures/word_l0Blur.webp", "https://homunculus.jp/assets/image/word_l0Blur.webp"],
  ["textures/word_l_ring1.webp", "https://homunculus.jp/assets/image/word_l_ring1.webp"],
  ["textures/word_l_ring2.webp", "https://homunculus.jp/assets/image/word_l_ring2.webp"],
  ["textures/bgTileMask.webp", "https://homunculus.jp/assets/image/bgTileMask.webp"],
  ["chrome/head_logo.webp", "https://homunculus.jp/assets/image/head_logo.webp"],
  ["chrome/top_navi_wave.webp", "https://homunculus.jp/assets/image/dom/top_navi_wave.webp"],
  ["chrome/top_go_ring.png", "https://homunculus.jp/assets/image/dom/top_go_ring.png"],
  ["chrome/detail_close.webp", "https://homunculus.jp/assets/image/dom/detail_close.webp"],
  ["textures/sand.webp", "https://homunculus.jp/assets/image/sand.webp"],
  ["textures/menu_bg.webp", "https://homunculus.jp/assets/image/dom/menu_bg.webp"],
  ["textures/bgTest.webp", "https://homunculus.jp/assets/image/bgTest.webp"],
  ["textures/bgTile0.webp", "https://homunculus.jp/assets/image/bgTile0.webp"],
  ["textures/bgTile1.webp", "https://homunculus.jp/assets/image/bgTile1.webp"],
  ["textures/bgTile2.webp", "https://homunculus.jp/assets/image/bgTile2.webp"],
  ["textures/bgTile3.webp", "https://homunculus.jp/assets/image/bgTile3.webp"],
  ["textures/particle.png", "https://homunculus.jp/assets/image/particle.png"],
  ["textures/outline.png", "https://homunculus.jp/assets/image/outline.png"],
  ["textures/wave.webp", "https://homunculus.jp/assets/image/wave.webp"],
  ["textures/wave_mask.png", "https://homunculus.jp/assets/image/wave_mask.png"],
  ["journey/title.webp", "https://homunculus.jp/assets/image/title.webp"],
  ["journey/title_sp.webp", "https://homunculus.jp/assets/image/title_sp.webp"],
  ["journey/title_blur.webp", "https://homunculus.jp/assets/image/title_blur.webp"],
  ["journey/title_color.webp", "https://homunculus.jp/assets/image/title_color.webp"],
  ["journey/thumArrow.webp", "https://homunculus.jp/assets/image/thumArrow.webp"],
  ["journey/s2thumRing.webp", "https://homunculus.jp/assets/image/s2thumRing.webp"],
  ["journey/s2lineBottom.webp", "https://homunculus.jp/assets/image/s2lineBottom.webp"],
  ["journey/s2lineBottomLogo.webp", "https://homunculus.jp/assets/image/s2lineBottomLogo.webp"],
  ["journey/1_title.webp", "https://homunculus.jp/data/1_title.webp"],
  ["journey/1_video.webp", "https://homunculus.jp/data/1_video.webp"],
  ["journey/2_title.webp", "https://homunculus.jp/data/2_title.webp"],
  ["journey/2_video.webp", "https://homunculus.jp/data/2_video.webp"],
  ["journey/3_title.webp", "https://homunculus.jp/data/3_title.webp"],
  ["journey/3_video.webp", "https://homunculus.jp/data/3_video.webp"],
  ["details/title1.webp", "https://homunculus.jp/assets/image/dom/title1.webp"],
  ["details/title2.webp", "https://homunculus.jp/assets/image/dom/title2.webp"],
  ["details/title3.webp", "https://homunculus.jp/assets/image/dom/title3.webp"],
  ["details/comp_img.webp", "https://homunculus.jp/assets/image/dom/comp_img.webp"],
  ["details/detailMask.webp", "https://homunculus.jp/assets/image/dom/detailMask.webp"],
  ["details/footer_contact.webp", "https://homunculus.jp/assets/image/footer_contact.webp"],
  ["works/bravis.webp", "https://homunculus.jp/works/bravis.webp"],
  ["works/bish_is_over.webp", "https://homunculus.jp/works/bish_is_over.webp"],
  ["works/light_is_time.webp", "https://homunculus.jp/works/light_is_time.webp"],
  ["works/ricoh_data_visualizer.webp", "https://homunculus.jp/works/ricoh_data_visualizer.webp"],
  ["works/unkai_navi.webp", "https://homunculus.jp/works/unkai_navi.webp"],
  ["works/rdc.webp", "https://homunculus.jp/works/rdc.webp"],
  ["works/taotajima.webp", "https://homunculus.jp/works/taotajima.webp"],
  ["works/liberty_japan.webp", "https://homunculus.jp/works/liberty_japan.webp"],
  ["works/hartland.webp", "https://homunculus.jp/works/hartland.webp"],
  ["works/5572320.webp", "https://homunculus.jp/works/5572320.webp"],
];

async function download([relativePath, url]) {
  const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const destination = join(root, relativePath);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, Buffer.from(await response.arrayBuffer()));
  process.stdout.write(`downloaded ${relativePath}\n`);
}

await mkdir(root, { recursive: true });
const requested = new Set(process.argv.slice(2));
const selectedAssets = requested.size > 0
  ? assets.filter(([relativePath]) => requested.has(relativePath))
  : assets;
for (let index = 0; index < selectedAssets.length; index += 4) {
  await Promise.all(selectedAssets.slice(index, index + 4).map(download));
}
