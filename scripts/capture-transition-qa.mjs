import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const endpoint = "http://127.0.0.1:9223";
const sourceTransition = "C:/Users/Administrator/AppData/Local/Temp/codex-clipboard-ba33ac8e-0517-41de-bbb2-2b2d6d4909f0.png";
const sourceExpanded = "C:/Users/Administrator/AppData/Local/Temp/codex-clipboard-d7f58366-b0f2-4159-bf75-ebebc5e63e4a.png";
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
    await wait(160);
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
    width: 1920,
    height: 920,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: 1920,
    screenHeight: 920,
  });
  await page.send("Page.navigate", { url: "http://localhost:3000/" });
  await waitFor(page, `[...document.querySelectorAll('button')].some((button) => button.textContent.includes('without Sound') && !button.disabled)`);
  await evaluate(page, `[...document.querySelectorAll('button')].find((button) => button.textContent.includes('without Sound'))?.click()`);
  await waitFor(page, `Boolean(document.querySelector('[aria-label="Enter inside homunculus"]'))`);
  await evaluate(page, `document.querySelector('[aria-label="Enter inside homunculus"]')?.click()`);
  await waitFor(page, `Boolean(document.querySelector('[class*=journeyScroller]'))`);
  await wait(900);
  await evaluate(page, `(() => {
    const scroller = document.querySelector('[class*=journeyScroller]');
    document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    scroller.scrollTop = 1200;
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    return scroller.scrollTop;
  })()`);
  await wait(1500);
  const rect = await evaluate(page, `(() => {
    const button = document.querySelector('[aria-label="Open WHO WE ARE"]');
    const box = button.getBoundingClientRect();
    return { left: box.left, top: box.top, width: box.width, height: box.height };
  })()`);
  for (let index = 0; index < 9; index += 1) {
    await page.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: rect.left + rect.width * (0.25 + index * 0.055),
      y: rect.top + rect.height * (0.45 + Math.sin(index) * 0.09),
      button: "none",
    });
    await wait(38);
  }
  await page.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: rect.left + rect.width * 0.55,
    y: rect.top + rect.height * 0.52,
    button: "left",
    clickCount: 1,
  });
  await page.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: rect.left + rect.width * 0.55,
    y: rect.top + rect.height * 0.52,
    button: "left",
    clickCount: 1,
  });
  await wait(800);
  const transitionPath = await capture(page, "implementation-chapter-detail-transition.png");
  await wait(1550);
  const detailPath = await capture(page, "implementation-chapter-detail-expanded.png");
  const comparisonPath = join(outputDir, "comparison-chapter-detail-transition.png");
  await sharp({ create: { width: 3840, height: 920, channels: 4, background: "#000" } })
    .composite([
      { input: sourceTransition, left: 0, top: 0 },
      { input: transitionPath, left: 1920, top: 0 },
    ])
    .png()
    .toFile(comparisonPath);
  const resolutionComparisonPath = join(outputDir, "comparison-chapter-detail-resolution.png");
  await sharp({ create: { width: 3840, height: 920, channels: 4, background: "#000" } })
    .composite([
      { input: sourceExpanded, left: 0, top: 0 },
      { input: detailPath, left: 1920, top: 0 },
    ])
    .png()
    .toFile(resolutionComparisonPath);
  const state = await evaluate(page, `({
    detailVisible: Boolean(document.querySelector('[role="dialog"]')),
    scrollTop: document.querySelector('[class*=journeyScroller]')?.scrollTop,
    videos: [...document.querySelectorAll('video')].map((video) => ({ currentTime: video.currentTime, paused: video.paused, readyState: video.readyState })),
    webglReady: [...document.querySelectorAll('[data-webgl-ready]')].map((element) => element.getAttribute('data-webgl-ready')),
    chapterCanvases: [...document.querySelectorAll('[class*=chapterMediaCanvas]')].map((canvas) => ({
      width: canvas.width,
      height: canvas.height,
      clientWidth: canvas.clientWidth,
      clientHeight: canvas.clientHeight
    }))
  })`);
  process.stdout.write(JSON.stringify({ transitionPath, detailPath, comparisonPath, resolutionComparisonPath, state }, null, 2));
} finally {
  await browser.send("Target.closeTarget", { targetId });
  page.close();
  browser.close();
}
