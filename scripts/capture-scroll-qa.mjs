import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const endpoint = "http://127.0.0.1:9223";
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
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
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

async function createPage(width, height, mobile = false) {
  const version = await fetch(`${endpoint}/json/version`).then((response) => response.json());
  const browser = await connect(version.webSocketDebuggerUrl);
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  let target;
  for (let tries = 0; tries < 20; tries += 1) {
    const targets = await fetch(`${endpoint}/json/list`).then((response) => response.json());
    target = targets.find((entry) => entry.id === targetId);
    if (target?.webSocketDebuggerUrl) break;
    await wait(100);
  }
  if (!target?.webSocketDebuggerUrl) throw new Error("Chrome target did not become available");
  const page = await connect(target.webSocketDebuggerUrl);
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Page.bringToFront");
  await page.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
    screenWidth: width,
    screenHeight: height,
  });
  return { browser, page, targetId };
}

async function evaluate(page, expression) {
  const result = await page.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function navigate(page, url) {
  await page.send("Page.navigate", { url });
  await wait(1500);
}

async function waitForExpression(page, expression, timeout = 20000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    if (await evaluate(page, expression)) return;
    await wait(250);
  }
  throw new Error(`Timed out waiting for: ${expression}`);
}

async function capture(page, name) {
  const result = await page.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
    fromSurface: true,
  });
  const path = join(outputDir, name);
  await writeFile(path, Buffer.from(result.data, "base64"));
  return path;
}

async function enterLocal(page) {
  await navigate(page, "http://localhost:3000/");
  await waitForExpression(page, `[...document.querySelectorAll('button')].some((item) => item.textContent.includes('without Sound') && !item.disabled)`, 30000);
  await evaluate(page, `(() => {
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('without Sound'));
    button?.click();
    return Boolean(button);
  })()`);
  await waitForExpression(page, `Boolean(document.querySelector('[aria-label="Enter inside homunculus"]'))`);
  await evaluate(page, `(() => {
    const button = document.querySelector('[aria-label="Enter inside homunculus"]');
    button?.click();
    return Boolean(button);
  })()`);
  await waitForExpression(page, `Boolean(document.querySelector('[class*=journeyScroller]'))`);
  await wait(1800);
}

async function enterSource(page) {
  await navigate(page, "https://homunculus.jp/");
  await wait(18000);
  const loadingClicked = await evaluate(page, `(() => {
    const button = document.querySelector('.loading-noSound');
    button?.click();
    return Boolean(button);
  })()`);
  await wait(5000);
  const insideClicked = await evaluate(page, `(() => {
    const button = document.querySelector('.head-btn');
    button?.click();
    return Boolean(button);
  })()`);
  await wait(5000);
  return { loadingClicked, insideClicked };
}

async function setScroll(page, selector, position) {
  await evaluate(page, `(() => {
    const target = document.querySelector(${JSON.stringify(selector)});
    if (!target) throw new Error('Scroll target missing: ${selector}');
    document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    target.scrollTop = ${position};
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    return { scrollTop: target.scrollTop, scrollHeight: target.scrollHeight, clientHeight: target.clientHeight };
  })()`);
  await wait(1800);
}

async function runCapture({ name, urlKind, width, height, mobile = false, scroll = 2400 }) {
  const session = await createPage(width, height, mobile);
  try {
    const enterState = urlKind === "source" ? await enterSource(session.page) : await enterLocal(session.page);
    await setScroll(session.page, urlKind === "source" ? ".wList-page" : "[class*=journeyScroller]", scroll);
    const imagePath = await capture(session.page, name);
    const errors = await evaluate(session.page, `window.__qaErrors || []`);
    const pageState = await evaluate(session.page, `({
      bodyText: document.body.innerText.slice(0, 300),
      scrollTop: document.querySelector(${JSON.stringify(urlKind === "source" ? ".wList-page" : "[class*=journeyScroller]")})?.scrollTop,
      sourceStatus: window._glMain?._sceneMng?._status || null
    })`);
    return { imagePath, errors, enterState, pageState };
  } finally {
    await session.browser.send("Target.closeTarget", { targetId: session.targetId });
    session.page.close();
    session.browser.close();
  }
}

await mkdir(outputDir, { recursive: true });
const captureMode = process.argv[2] || "all";
if (captureMode === "finale") {
  const localFinale = await runCapture({
    name: "implementation-chapter-finale.png",
    urlKind: "local",
    width: 1117,
    height: 917,
    scroll: 4800,
  });
  const finaleSession = await createPage(1117, 917);
  let cleanFinalePath;
  let animatedFinalePath;
  let finaleState;
  try {
    await enterLocal(finaleSession.page);
    await setScroll(finaleSession.page, "[class*=journeyScroller]", 4800);
    finaleState = await evaluate(finaleSession.page, `(() => {
      const selectors = [
        '[class*=journeyStage]',
        '[class*=journeyScroller]',
        '[class*=returnControl]',
        '[class*=brandControl]',
        '[class*=soundControl]',
        '#next-logo',
        'nextjs-portal'
      ];
      selectors.forEach((selector) => {
        document.querySelectorAll(selector).forEach((element) => {
          element.style.visibility = 'hidden';
        });
      });
      const canvas = document.querySelector('[class*=fieldCanvas]');
      return {
        canvasWidth: canvas?.width,
        canvasHeight: canvas?.height,
        cssWidth: canvas?.clientWidth,
        cssHeight: canvas?.clientHeight,
        scrollTop: document.querySelector('[class*=journeyScroller]')?.scrollTop,
        webglReady: document.querySelector('[class*=fieldRoot]')?.getAttribute('data-webgl-ready')
      };
    })()`);
    // The source-style inertial scroll eases the rendered world independently
    // from the native scroller. Wait for the visual camera, not only scrollTop.
    await wait(2400);
    // A first GPU readback wakes headless Chrome's background compositor.
    await capture(finaleSession.page, "implementation-chapter-finale-warmup.png");
    await wait(900);
    cleanFinalePath = await capture(finaleSession.page, "implementation-chapter-finale-canvas.png");
    await wait(900);
    animatedFinalePath = await capture(finaleSession.page, "implementation-chapter-finale-canvas-later.png");
  } finally {
    await finaleSession.browser.send("Target.closeTarget", { targetId: finaleSession.targetId });
    finaleSession.page.close();
    finaleSession.browser.close();
  }
  const sourceFinalePath = "C:/Users/Administrator/AppData/Local/Temp/codex-clipboard-2d431f01-caca-4fa2-9af6-a6adc4e53a2d.png";
  const comparisonPath = join(outputDir, "comparison-chapter-finale.png");
  await sharp({
    create: { width: 2234, height: 917, channels: 4, background: "#000000" },
  })
    .composite([
      { input: sourceFinalePath, left: 0, top: 0 },
      { input: animatedFinalePath, left: 1117, top: 0 },
    ])
    .png()
    .toFile(comparisonPath);
  process.stdout.write(JSON.stringify({ localFinale, cleanFinalePath, animatedFinalePath, comparisonPath, finaleState, outputDir }, null, 2));
  process.exit(0);
}
const sourceDesktop = captureMode === "local" ? null : await runCapture({
  name: "source-desktop-chapter-2.png",
  urlKind: "source",
  width: 1536,
  height: 682,
});
const sourceMobile = captureMode === "local" ? null : await runCapture({
  name: "source-mobile-chapter-2.png",
  urlKind: "source",
  width: 390,
  height: 844,
  mobile: true,
});
const localDesktop = captureMode === "source" ? null : await runCapture({
  name: "implementation-desktop-chapter-2.png",
  urlKind: "local",
  width: 1536,
  height: 682,
});
const localMobile = captureMode === "source" ? null : await runCapture({
  name: "implementation-mobile-chapter-2.png",
  urlKind: "local",
  width: 390,
  height: 844,
  mobile: true,
});

const sourceDesktopPath = sourceDesktop?.imagePath ?? join(outputDir, "source-desktop-chapter-2.png");
if (localDesktop) await sharp({
  create: {
    width: 3072,
    height: 682,
    channels: 4,
    background: "#000000",
  },
})
  .composite([
    { input: sourceDesktopPath, left: 0, top: 0 },
    { input: localDesktop.imagePath, left: 1536, top: 0 },
  ])
  .png()
  .toFile(join(outputDir, "comparison-desktop-chapter-2.png"));

const sourceMobilePath = sourceMobile?.imagePath ?? join(outputDir, "source-mobile-chapter-2.png");
if (localMobile) await sharp({
  create: {
    width: 780,
    height: 844,
    channels: 4,
    background: "#000000",
  },
})
  .composite([
    { input: sourceMobilePath, left: 0, top: 0 },
    { input: localMobile.imagePath, left: 390, top: 0 },
  ])
  .png()
  .toFile(join(outputDir, "comparison-mobile-chapter-2.png"));

process.stdout.write(JSON.stringify({ sourceDesktop, sourceMobile, localDesktop, localMobile, outputDir }, null, 2));
