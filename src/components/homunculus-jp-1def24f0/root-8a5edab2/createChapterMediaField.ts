import * as THREE from "three";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";
const VIEW_SIZE = 650;
const DETAIL_PIXEL_RATIO_CAP = 1.75;
const TRACE_SIZE = 512;
const TRACE_COUNT = 40;

export type ChapterDetailView = {
  scale: number;
  x: number;
  y: number;
} | null;

type TraceStamp = {
  active: boolean;
  startedAt: number;
  x: number;
  y: number;
};

export type ChapterMediaField = {
  clearPointer: () => void;
  closeDetail: () => void;
  dispose: () => void;
  setActive: (active: boolean) => void;
  setDetailView: (view: ChapterDetailView) => void;
  setPointer: (u: number, v: number) => void;
  showDetail: () => void;
};

type ChapterMediaFieldOptions = {
  initialDetailView?: ChapterDetailView;
  reducedMotion: boolean;
  video: HTMLVideoElement;
};

const planeVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Source s2thumBg_frg.js. The source's noise sampler is itself animated; the
// offset below advances the equivalent locally generated noise texture.
const ringFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tex;
  uniform sampler2D noise;
  uniform float alpha;
  uniform float time;
  varying vec2 vUv;

  void main() {
    vec4 baseCol = texture2D(tex, vUv);
    vec4 noiseCol = texture2D(
      noise,
      vUv * 0.6 + vec2(time * 0.012, -time * 0.008)
    );
    float movingAlpha = (baseCol.a * alpha) - pow(noiseCol.r, 2.0);
    gl_FragColor = vec4(baseCol.rgb, max(0.0, movingAlpha));
  }
`;

// Exact active path from the source s2thum_frg.js.
const mediaFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tex;
  uniform sampler2D waveTex;
  uniform sampler2D mask;
  uniform sampler2D noise;
  uniform float alpha;
  uniform float time;
  uniform float waveScale;
  uniform float wavePow;
  uniform float shiftRGB;
  uniform sampler2D greenTex;
  varying vec2 vUv;

  void main() {
    vec4 noiseCol = texture2D(
      noise,
      vUv * 0.5 + vec2(time * 0.011, -time * 0.007)
    );
    vec4 waveCol = texture2D(
      waveTex,
      vec2(vUv.x * waveScale + time * 0.5, vUv.y * waveScale + time)
    );
    vec4 greenCol = texture2D(greenTex, vUv);
    vec4 maskCol = texture2D(mask, vUv);

    float strength = waveCol.r * wavePow * greenCol.g;
    float size = 2.0;
    vec2 point = -1.0 + 2.0 * vUv;
    float dist = sin(-time + length(point * size));
    vec2 distortedUv = vec2(
      vUv.x + strength * 0.7 * dist,
      vUv.y + strength * 0.1 * dist
    );

    vec4 distColR = texture2D(tex, distortedUv);
    vec4 distColG = texture2D(tex, distortedUv + shiftRGB * strength);
    vec4 distColB = texture2D(tex, distortedUv + (shiftRGB * 2.0) * strength);
    vec3 distCol = vec3(distColR.r, distColG.g, distColB.b);

    if (maskCol.a < 0.0001) discard;
    gl_FragColor = vec4(
      distCol - noiseCol.r * 0.3 - greenCol.g * 0.1,
      maskCol.a * alpha
    );
  }
`;

// Source s2thumArrow_frg.js material path. The moving noise texture used by
// the original scene is represented by the same animated local noise field as
// the chapter rings. The radial-gated alpha taps reproduce the source bloom
// pass around the separate outer ring without lighting the whole disk.
const arrowFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tex;
  uniform sampler2D waveT;
  uniform sampler2D noise;
  uniform float noisePow;
  uniform float alpha;
  uniform float time;
  uniform vec2 texel;
  varying vec2 vUv;

  void main() {
    vec4 baseCol = texture2D(tex, vUv);
    vec4 waveCol = texture2D(waveT, vUv);
    vec4 noiseCol = texture2D(
      noise,
      vUv * 0.2 + vec2(time * 0.013, -time * 0.009)
    );
    float spreadAlpha = max(
      max(texture2D(tex, vUv + vec2(texel.x * 3.4, 0.0)).a,
          texture2D(tex, vUv - vec2(texel.x * 3.4, 0.0)).a),
      max(texture2D(tex, vUv + vec2(0.0, texel.y * 3.4)).a,
          texture2D(tex, vUv - vec2(0.0, texel.y * 3.4)).a)
    );
    float ringGate = smoothstep(0.40, 0.47, length(vUv - 0.5));
    float halo = max(0.0, spreadAlpha - baseCol.a) * ringGate;
    float glowPulse = 0.72 + 0.28 * sin(time * 1.35 + noiseCol.r * 6.28318);
    vec3 materialCol = clamp(
      (waveCol.rgb * 0.3 + baseCol.rgb) - noiseCol.r * noisePow,
      0.0,
      1.0
    );

    gl_FragColor = vec4(
      materialCol + vec3(baseCol.a * ringGate * 0.1 + halo * glowPulse * 1.1),
      baseCol.a * alpha + halo * glowPulse * 0.95
    );
  }
`;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function createNoiseTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      const wave =
        0.5 +
        Math.sin(x * 0.41 + y * 0.17) * 0.21 +
        Math.cos(x * 0.13 - y * 0.37) * 0.17 +
        Math.sin((x + y) * 0.07) * 0.12;
      const value = Math.round(clamp(wave, 0, 1) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createChapterMediaField(
  canvas: HTMLCanvasElement,
  { initialDetailView = null, reducedMotion, video }: ChapterMediaFieldOptions,
): ChapterMediaField {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "high-performance",
    premultipliedAlpha: false,
  });
  renderer.setClearColor(0x000000, 0);
  const normalPixelRatio = Math.min(window.devicePixelRatio, 1.5);
  const gl = renderer.getContext();
  const maxRenderbufferSize = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
  renderer.setPixelRatio(normalPixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    -VIEW_SIZE / 2,
    VIEW_SIZE / 2,
    VIEW_SIZE / 2,
    -VIEW_SIZE / 2,
    0,
    100,
  );
  camera.position.z = 10;

  const contentGroup = new THREE.Group();
  scene.add(contentGroup);

  const textureLoader = new THREE.TextureLoader();
  const ringTexture = textureLoader.load(`${ASSET_ROOT}/journey/s2thumRing.webp`);
  const waveTexture = textureLoader.load(`${ASSET_ROOT}/journey/s2thumWave.webp`);
  const maskTexture = textureLoader.load(`${ASSET_ROOT}/journey/thumMask.webp`);
  const brushTexture = textureLoader.load(`${ASSET_ROOT}/journey/s2burash_green.webp`);
  const arrowTexture = textureLoader.load(`${ASSET_ROOT}/journey/thumArrow.webp`);
  const arrowRibbonTexture = textureLoader.load(`${ASSET_ROOT}/journey/s2ribbon_sSize.webp`);
  const noiseTexture = createNoiseTexture();
  waveTexture.wrapS = THREE.RepeatWrapping;
  waveTexture.wrapT = THREE.RepeatWrapping;
  waveTexture.colorSpace = THREE.NoColorSpace;
  maskTexture.colorSpace = THREE.NoColorSpace;
  brushTexture.colorSpace = THREE.NoColorSpace;
  arrowRibbonTexture.wrapS = THREE.RepeatWrapping;
  arrowRibbonTexture.wrapT = THREE.RepeatWrapping;
  arrowRibbonTexture.colorSpace = THREE.SRGBColorSpace;

  const ringUniforms = {
    alpha: { value: 0.6 },
    noise: { value: noiseTexture },
    tex: { value: ringTexture },
    time: { value: 0 },
  };
  const ringMaterial = new THREE.ShaderMaterial({
    uniforms: ringUniforms,
    vertexShader: planeVertexShader,
    fragmentShader: ringFragmentShader,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const ringGeometry = new THREE.PlaneGeometry(510, 510);
  const ring = new THREE.Mesh(ringGeometry, ringMaterial);
  ring.position.z = -2;
  ring.renderOrder = -10;
  contentGroup.add(ring);
  const outerRing = new THREE.Mesh(ringGeometry, ringMaterial);
  outerRing.position.z = -2;
  outerRing.scale.setScalar(1.22);
  outerRing.renderOrder = -10;
  contentGroup.add(outerRing);

  const traceTarget = new THREE.WebGLRenderTarget(TRACE_SIZE, TRACE_SIZE, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
  });
  traceTarget.texture.colorSpace = THREE.NoColorSpace;
  const traceScene = new THREE.Scene();
  const traceCamera = new THREE.OrthographicCamera(
    -TRACE_SIZE / 2,
    TRACE_SIZE / 2,
    TRACE_SIZE / 2,
    -TRACE_SIZE / 2,
    0,
    100,
  );
  traceCamera.position.z = 10;
  const traceGeometry = new THREE.PlaneGeometry(64, 64);
  const traceMaterials: THREE.MeshBasicMaterial[] = [];
  const traceMeshes: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  const traceStamps: TraceStamp[] = [];
  for (let index = 0; index < TRACE_COUNT; index += 1) {
    const material = new THREE.MeshBasicMaterial({
      map: brushTexture,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(traceGeometry, material);
    mesh.position.set(-1000, -1000, 0);
    mesh.scale.setScalar(0);
    mesh.frustumCulled = false;
    traceMaterials.push(material);
    traceMeshes.push(mesh);
    traceStamps.push({ active: false, startedAt: -10, x: -1000, y: -1000 });
    traceScene.add(mesh);
  }

  // Source zm.showDetail(): this green brush expands across the render target
  // and becomes the rounded-square distortion sampled by s2thum_frg.js.
  const detailGreenMaterial = new THREE.MeshBasicMaterial({
    map: brushTexture,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
  const detailGreenGeometry = new THREE.PlaneGeometry(TRACE_SIZE, TRACE_SIZE);
  const detailGreen = new THREE.Mesh(detailGreenGeometry, detailGreenMaterial);
  detailGreen.position.z = 1;
  detailGreen.scale.setScalar(0.2);
  detailGreen.visible = false;
  traceScene.add(detailGreen);

  const videoTexture = new THREE.VideoTexture(video);
  videoTexture.minFilter = THREE.LinearFilter;
  videoTexture.magFilter = THREE.LinearFilter;
  videoTexture.colorSpace = THREE.SRGBColorSpace;
  const mediaUniforms = {
    alpha: { value: 1 },
    greenTex: { value: traceTarget.texture },
    mask: { value: maskTexture },
    noise: { value: noiseTexture },
    shiftRGB: { value: 0.14 },
    tex: { value: videoTexture },
    time: { value: 0 },
    wavePow: { value: 0.2 },
    waveScale: { value: 4 },
    waveTex: { value: waveTexture },
  };
  const mediaMaterial = new THREE.ShaderMaterial({
    uniforms: mediaUniforms,
    vertexShader: planeVertexShader,
    fragmentShader: mediaFragmentShader,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const mediaGeometry = new THREE.PlaneGeometry(474, 474);
  const media = new THREE.Mesh(mediaGeometry, mediaMaterial);
  media.position.z = 0;
  media.renderOrder = -9;
  contentGroup.add(media);

  const arrowUniforms = {
    alpha: { value: 0.95 },
    noise: { value: noiseTexture },
    noisePow: { value: 0.55 },
    tex: { value: arrowTexture },
    texel: { value: new THREE.Vector2(1 / 171, 1 / 174) },
    time: { value: 0 },
    waveT: { value: arrowRibbonTexture },
  };
  const arrowMaterial = new THREE.ShaderMaterial({
    uniforms: arrowUniforms,
    vertexShader: planeVertexShader,
    fragmentShader: arrowFragmentShader,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const arrowGeometry = new THREE.PlaneGeometry(90, 90);
  const arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
  arrow.position.set(216, -186, 1);
  arrow.renderOrder = -8;
  contentGroup.add(arrow);

  let active = false;
  let animationFrame = 0;
  let disposed = false;
  let previousTime = performance.now();
  let traceIndex = 0;
  let lastTraceAt = -1000;
  let lastTraceX = -1000;
  let lastTraceY = -1000;
  let detailMode = false;
  let detailStartedAt = -1000;
  let detailClosingAt = -1000;
  let detailFromWaveScale = 4;
  let detailFromWavePow = 0.2;
  let detailFromShiftRGB = 0.14;
  let detailFromGreenScale = 0.2;
  let detailFromGreenOpacity = 0;
  let detailView: ChapterDetailView = initialDetailView;

  const applyDetailView = () => {
    if (detailView) {
      contentGroup.position.set(detailView.x, -detailView.y, 0);
      contentGroup.scale.setScalar(detailView.scale);
      return;
    }
    contentGroup.position.set(0, 0, 0);
    contentGroup.scale.setScalar(1);
  };

  const resize = () => {
    const width = Math.max(1, canvas.clientWidth || VIEW_SIZE);
    const height = Math.max(1, canvas.clientHeight || VIEW_SIZE);
    const viewportMode = detailView !== null;
    const longestEdge = Math.max(width, height);
    const detailPixelRatio = Math.min(
      window.devicePixelRatio,
      DETAIL_PIXEL_RATIO_CAP,
      maxRenderbufferSize / longestEdge,
    );
    renderer.setPixelRatio(viewportMode ? detailPixelRatio : normalPixelRatio);
    renderer.setSize(width, height, false);
    if (viewportMode) {
      camera.left = -width / 2;
      camera.right = width / 2;
      camera.top = height / 2;
      camera.bottom = -height / 2;
    } else {
      camera.left = -VIEW_SIZE / 2;
      camera.right = VIEW_SIZE / 2;
      camera.top = VIEW_SIZE / 2;
      camera.bottom = -VIEW_SIZE / 2;
    }
    camera.updateProjectionMatrix();
    applyDetailView();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  const updateTrace = (now: number) => {
    traceStamps.forEach((stamp, index) => {
      const material = traceMaterials[index];
      const mesh = traceMeshes[index];
      if (!stamp.active) {
        material.opacity = 0;
        return;
      }
      const progress = clamp((now - stamp.startedAt) / 1500, 0, 1);
      const eased = 1 - (1 - progress) * (1 - progress);
      const scale = THREE.MathUtils.lerp(0.6, 7, eased);
      material.opacity = 0.9 * (1 - eased);
      mesh.position.set(stamp.x, stamp.y, 0);
      mesh.scale.setScalar(scale);
      if (progress >= 1) stamp.active = false;
    });

    if (detailMode) {
      const raw = clamp((now - detailStartedAt - 400) / 1400, 0, 1);
      const eased = 1 - (1 - raw) * (1 - raw);
      detailGreen.visible = true;
      detailGreen.scale.setScalar(THREE.MathUtils.lerp(0.2, 1, eased));
      detailGreenMaterial.opacity = eased;
    } else if (detailClosingAt > 0) {
      const raw = clamp((now - detailClosingAt) / 1400, 0, 1);
      const eased = 1 - (1 - raw) * (1 - raw);
      detailGreen.scale.setScalar(THREE.MathUtils.lerp(detailFromGreenScale, 0.2, eased));
      detailGreenMaterial.opacity = THREE.MathUtils.lerp(detailFromGreenOpacity, 0, eased);
      if (raw >= 1) {
        detailGreen.visible = false;
        detailClosingAt = -1000;
      }
    }
    renderer.setRenderTarget(traceTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    renderer.render(traceScene, traceCamera);
    renderer.setRenderTarget(null);
  };

  const render = (now: number) => {
    if (disposed || !active) return;
    const delta = Math.min(3, Math.max(0.05, (now - previousTime) / 16));
    previousTime = now;
    if (!reducedMotion) {
      mediaUniforms.time.value -= 0.002 * delta;
      ringUniforms.time.value += 0.004 * delta;
      arrowUniforms.time.value += 0.004 * delta;
      ring.rotation.z += 0.004 * delta;
    }
    if (detailMode) {
      const raw = clamp((now - detailStartedAt - 200) / 1800, 0, 1);
      const eased = 1 - (1 - raw) * (1 - raw);
      mediaUniforms.waveScale.value = THREE.MathUtils.lerp(detailFromWaveScale, 15.5, eased);
      mediaUniforms.wavePow.value = THREE.MathUtils.lerp(detailFromWavePow, 0.8, eased);
      mediaUniforms.shiftRGB.value = THREE.MathUtils.lerp(detailFromShiftRGB, 0.02, eased);
    } else if (detailClosingAt > 0) {
      const raw = clamp((now - detailClosingAt) / 1400, 0, 1);
      const eased = 1 - (1 - raw) * (1 - raw);
      mediaUniforms.waveScale.value = THREE.MathUtils.lerp(detailFromWaveScale, 4, eased);
      mediaUniforms.wavePow.value = THREE.MathUtils.lerp(detailFromWavePow, 0.2, eased);
      mediaUniforms.shiftRGB.value = THREE.MathUtils.lerp(detailFromShiftRGB, 0.14, eased);
    }
    updateTrace(now);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    animationFrame = requestAnimationFrame(render);
  };

  const start = () => {
    cancelAnimationFrame(animationFrame);
    previousTime = performance.now();
    animationFrame = requestAnimationFrame(render);
  };

  return {
    clearPointer() {
      lastTraceX = -1000;
      lastTraceY = -1000;
    },
    closeDetail() {
      if (!detailMode) return;
      detailMode = false;
      detailClosingAt = performance.now();
      detailFromWaveScale = mediaUniforms.waveScale.value;
      detailFromWavePow = mediaUniforms.wavePow.value;
      detailFromShiftRGB = mediaUniforms.shiftRGB.value;
      detailFromGreenScale = detailGreen.scale.x;
      detailFromGreenOpacity = detailGreenMaterial.opacity;
      if (!reducedMotion) void video.play().catch(() => undefined);
      start();
    },
    setActive(nextActive) {
      if (active === nextActive) return;
      active = nextActive;
      if (active) {
        video.playbackRate = 1.2;
        if (!reducedMotion) void video.play().catch(() => undefined);
        start();
      } else {
        video.pause();
        cancelAnimationFrame(animationFrame);
      }
    },
    setPointer(u, v) {
      if (!active || reducedMotion) return;
      const now = performance.now();
      const x = TRACE_SIZE * clamp(u, 0, 1) - TRACE_SIZE / 2;
      const y = TRACE_SIZE * clamp(v, 0, 1) - TRACE_SIZE / 2;
      const moved = Math.abs(x - lastTraceX) >= 1 || Math.abs(y - lastTraceY) >= 1;
      if (!moved || now - lastTraceAt < 32) return;
      traceStamps[traceIndex] = { active: true, startedAt: now, x, y };
      traceIndex = (traceIndex + 1) % TRACE_COUNT;
      lastTraceAt = now;
      lastTraceX = x;
      lastTraceY = y;
    },
    dispose() {
      disposed = true;
      active = false;
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      video.pause();
      ringGeometry.dispose();
      ringMaterial.dispose();
      traceGeometry.dispose();
      traceMaterials.forEach((material) => material.dispose());
      traceTarget.dispose();
      mediaGeometry.dispose();
      mediaMaterial.dispose();
      arrowGeometry.dispose();
      arrowMaterial.dispose();
      detailGreenGeometry.dispose();
      detailGreenMaterial.dispose();
      videoTexture.dispose();
      ringTexture.dispose();
      waveTexture.dispose();
      maskTexture.dispose();
      brushTexture.dispose();
      arrowTexture.dispose();
      arrowRibbonTexture.dispose();
      noiseTexture.dispose();
      renderer.dispose();
    },
    setDetailView(nextView) {
      const viewportModeChanged = (detailView === null) !== (nextView === null);
      detailView = nextView;
      if (viewportModeChanged) resize();
      else applyDetailView();
    },
    showDetail() {
      if (detailMode) return;
      detailMode = true;
      resize();
      detailStartedAt = performance.now();
      detailClosingAt = -1000;
      detailFromWaveScale = mediaUniforms.waveScale.value;
      detailFromWavePow = mediaUniforms.wavePow.value;
      detailFromShiftRGB = mediaUniforms.shiftRGB.value;
      detailGreen.scale.setScalar(0.2);
      detailGreenMaterial.opacity = 0;
      detailGreen.visible = true;
      if (video.currentTime > 0) video.pause();
      start();
    },
  };
}
