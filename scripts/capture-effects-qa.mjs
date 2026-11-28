import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const endpoint = "http://127.0.0.1:9223";
const sourceHover = "C:/Users/Administrator/AppData/Local/Temp/codex-clipboard-111e13fc-8001-49b4-a834-83c2ee35fd50.png";
const sourceBetween = "C:/Users/Administrator/AppData/Local/Temp/codex-clipboard-51c5dd19-5d00-4f19-9b8c-a864387d4996.png";
const sourceArrow = "C:/Users/Administrator/AppData/Local/Temp/codex-clipboard-96b24336-88f1-464d-90bb-97dfd8696df4.png";
const outputDir = join(process.cwd(), "docs", "design-references", "homunculus-jp-1def24f0", "root-8a5edab2", "qa");
const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const request = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });
  return {
    close: () => socket.close(),
    send(method, params = {}) {
      id += 1;
      socket.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
  };
}

async function evaluate(page, expression) {
  const result = await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function waitFor(page, expression, timeout = 30000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    if (await evaluate(page, expression)) return;
    await wait(200);
  }
  throw new Error(`Timed out waiting for ${expression}`);
}

async function capture(page, name) {
  const result = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  const path = join(outputDir, name);
  await writeFile(path, Buffer.from(result.data, "base64"));
  return path;
}

await mkdir(outputDir, { recursive: true });
const version = await fetch(`${endpoint}/json/version`).then((response) => response.json());
const browser = await connect(version.webSocketDebuggerUrl);
const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
let target;
for (let attempt = 0; attempt < 30; attempt += 1) {
  const targets = await fetch(`${endpoint}/json/list`).then((response) => response.json());
  target = targets.find((candidate) => candidate.id === targetId);
  if (target?.webSocketDebuggerUrl) break;
  await wait(100);
}
if (!target?.webSocketDebuggerUrl) throw new Error("QA target was not created");

const page = await connect(target.webSocketDebuggerUrl);
try {
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Emulation.setDeviceMetricsOverride", {
    width: 800,
    height: 620,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: 800,
    screenHeight: 620,
  });
  await page.send("Page.navigate", { url: "http://localhost:3000/" });
  await waitFor(page, `[...document.querySelectorAll('button')].some((button) => button.textContent.includes('without Sound') && !button.disabled)`);
  await evaluate(page, `[...document.querySelectorAll('button')].find((button) => button.textContent.includes('without Sound'))?.click()`);
  await waitFor(page, `Boolean(document.querySelector('[aria-label="Enter inside homunculus"]'))`);
  await evaluate(page, `document.querySelector('[aria-label="Enter inside homunculus"]')?.click()`);
  await waitFor(page, `Boolean(document.querySelector('[class*=journeyScroller]'))`);
  await wait(1200);
  await evaluate(page, `(() => {
    const scroller = document.querySelector('[class*=journeyScroller]');
    document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    scroller.scrollTop = 3600;
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    return scroller.scrollTop;
  })()`);
  await wait(1800);
  const rect = await evaluate(page, `(() => {
    const button = document.querySelector('[aria-label="Open COMPANY PROFILE"]');
    const box = button.getBoundingClientRect();
    return { left: box.left, top: box.top, width: box.width, height: box.height };
  })()`);
  for (let index = 0; index < 11; index += 1) {
    await page.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: rect.left + rect.width * (0.16 + index * 0.065),
      y: rect.top + rect.height * (0.48 + Math.sin(index * 0.9) * 0.12),
      button: "none",
    });
    await wait(38);
  }
  const implementationPath = await capture(page, "implementation-desktop-chapter-3-hover.png");
  const arrowRect = await evaluate(page, `(() => {
    const button = [...document.querySelectorAll('button[class*=chapterArrow]')]
      .find((candidate) => getComputedStyle(candidate).visibility === 'visible');
    const box = button.getBoundingClientRect();
    return { left: box.left, top: box.top, width: box.width, height: box.height };
  })()`);
  const arrowCropPath = join(outputDir, "implementation-chapter-arrow-focused.png");
  const cropWidth = Math.max(1, Math.min(800, Math.round(arrowRect.width + 18)));
  const cropHeight = Math.max(1, Math.min(620, Math.round(arrowRect.height + 30)));
  const cropLeft = Math.max(0, Math.min(800 - cropWidth, Math.round(arrowRect.left + arrowRect.width / 2 - cropWidth / 2)));
  const cropTop = Math.max(0, Math.min(620 - cropHeight, Math.round(arrowRect.top + arrowRect.height / 2 - cropHeight / 2)));
  await sharp(implementationPath)
    .extract({ left: cropLeft, top: cropTop, width: cropWidth, height: cropHeight })
    .resize(100, 100, { fit: "fill" })
    .png()
    .toFile(arrowCropPath);
  const arrowComparisonPath = join(outputDir, "comparison-chapter-arrow-focused.png");
  await sharp({ create: { width: 200, height: 100, channels: 4, background: "#000" } })
    .composite([
      { input: sourceArrow, left: 0, top: 0 },
      { input: arrowCropPath, left: 100, top: 0 },
    ])
    .png()
    .toFile(arrowComparisonPath);
  const state = await evaluate(page, `({
    scrollTop: document.querySelector('[class*=journeyScroller]')?.scrollTop,
    webglReady: [...document.querySelectorAll('[data-webgl-ready]')].map((element) => element.getAttribute('data-webgl-ready')),
    videos: [...document.querySelectorAll('video')].map((video) => ({ currentTime: video.currentTime, paused: video.paused, readyState: video.readyState }))
  })`);
  const comparisonPath = join(outputDir, "comparison-desktop-chapter-3-hover.png");
  await sharp({ create: { width: 1600, height: 620, channels: 4, background: "#000" } })
    .composite([
      { input: sourceHover, left: 0, top: 0 },
      { input: implementationPath, left: 800, top: 0 },
    ])
    .png()
    .toFile(comparisonPath);
  await page.send("Emulation.setDeviceMetricsOverride", {
    width: 1920,
    height: 920,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: 1920,
    screenHeight: 920,
  });
  await evaluate(page, `(() => {
    const scroller = document.querySelector('[class*=journeyScroller]');
    document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    scroller.scrollTop = 3000;
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    return scroller.scrollTop;
  })()`);
  await wait(1800);
  const betweenPath = await capture(page, "implementation-desktop-between-chapters.png");
  const betweenComparisonPath = join(outputDir, "comparison-desktop-between-chapters.png");
  await sharp({ create: { width: 3840, height: 920, channels: 4, background: "#000" } })
    .composite([
      { input: sourceBetween, left: 0, top: 0 },
      { input: betweenPath, left: 1920, top: 0 },
    ])
    .png()
    .toFile(betweenComparisonPath);
  process.stdout.write(JSON.stringify({ implementationPath, comparisonPath, arrowCropPath, arrowComparisonPath, betweenPath, betweenComparisonPath, state }, null, 2));
} finally {
  await browser.send("Target.closeTarget", { targetId });
  page.close();
  browser.close();
}
