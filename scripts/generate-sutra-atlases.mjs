import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const outputDirectory = path.resolve("public/sites/homunculus-jp-1def24f0/root-8a5edab2/textures");
const smallFontPath = "C:/Users/Administrator/AppData/Local/Microsoft/Windows/Fonts/20 演示佛系体.ttf";
const largeFontPath = "C:/Users/Administrator/AppData/Local/Microsoft/Windows/Fonts/15 Liu Jian Mao Cao 钟齐流江毛草.ttf";
const sutra = "观自在菩萨行深般若波罗蜜多时照见五蕴皆空度一切苦厄舍利子色不异空空不异色色即是空空即是色受想行识亦复如是舍利子是诸法空相不生不灭不垢不净不增不减是故空中无色无受想行识无眼耳鼻舌身意无色声香味触法无眼界乃至无意识界无无明亦无无明尽乃至无老死亦无老死尽无苦集灭道无智亦无得以无所得故菩提萨埵依般若波罗蜜多故心无挂碍无挂碍故无有恐怖远离颠倒梦想究竟涅槃三世诸佛依般若波罗蜜多故得阿耨多罗三藐三菩提故知般若波罗蜜多是大神咒是大明咒是无上咒是无等等咒能除一切苦真实不虚故说般若波罗蜜多咒即说咒曰揭谛揭谛波罗揭谛波罗僧揭谛菩提萨婆诃";

function xml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function atlasImage(grid, characters, font, fontfile, inset) {
  const cell = 2048 / grid;
  const glyphs = new Array(grid * grid);
  for (let batchStart = 0; batchStart < grid * grid; batchStart += 64) {
    const batchEnd = Math.min(batchStart + 64, grid * grid);
    const batch = await Promise.all(Array.from({ length: batchEnd - batchStart }, async (_, offset) => {
      const index = batchStart + offset;
      const input = await sharp({
        text: {
          text: `<span foreground="#ffffff">${xml(characters[index % characters.length])}</span>`,
          font,
          fontfile,
          width: cell - inset * 2,
          height: cell - inset * 2,
          align: "center",
          rgba: true,
          wrap: "none",
        },
      }).png().toBuffer();
      return {
        input,
        left: (index % grid) * cell + inset,
        top: Math.floor(index / grid) * cell + inset,
      };
    }));
    batch.forEach((glyph, offset) => { glyphs[batchStart + offset] = glyph; });
  }
  return sharp({
    create: { width: 2048, height: 2048, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).composite(glyphs).webp({ quality: 96, alphaQuality: 100 }).toBuffer();
}

await mkdir(outputDirectory, { recursive: true });
await Promise.all([readFile(smallFontPath), readFile(largeFontPath)]);
const largeOnly = process.argv.includes("--large-only");
const small = largeOnly ? null : await atlasImage(32, sutra, "Slidefu", smallFontPath, 7);
const largeCharacters = "般若波罗蜜多心经观自在菩萨行深照见五蕴皆空度一切苦厄色即是空受想行识不生不灭不垢不净心无挂碍远离颠倒梦想究竟涅道三世诸佛菩提萨婆诃";
const large = await atlasImage(8, largeCharacters, "Liu Jian Mao Cao", largeFontPath, 22);
const outputs = [
  sharp(large).toFile(path.join(outputDirectory, "sutra-word-large-f15-v5.webp")),
  sharp(large).blur(9).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(outputDirectory, "sutra-word-large-f15-v5-blur.webp")),
];
if (small) outputs.push(sharp(small).toFile(path.join(outputDirectory, "sutra-word-small-f20.webp")));
await Promise.all(outputs);
