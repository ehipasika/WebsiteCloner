import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";
import { siteCopy } from "@/content/siteCopy";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";
const TRACE_SIZE = 512;
const TRACE_COUNT = 40;
const TITLE_WORLD_WIDTH = 1312;
const TITLE_WORLD_HEIGHT = 544;
const TITLE_CAMERA_DISTANCE = 1500;
const TITLE_FOV = THREE.MathUtils.degToRad(40);
// Matches the original crio scene camera (40° perspective, z=1000).
const FISH_CAMERA_Z = 1000;
const WORLD_STEP = 1200;
const LINE_NODE_COUNT = 5;
const PARTICLE_COUNT = 340;
const BOTTOM_PARTICLE_COUNT = 300;
const BOTTOM_RING_SCALES = [0.96, 2.25, 4.5] as const;

type FishState = {
  x: number;
  y: number;
  z: number;
  oldX: number;
  oldY: number;
  oldZ: number;
  rotX: number;
  rotY: number;
  rotCount: number;
  alpha: number;
  isFar: boolean;
  lightPow: number;
  lightTimer: number;
  respawnTimer: number;
};

type TraceStamp = {
  x: number;
  y: number;
  aspect: number;
  startedAt: number;
  active: boolean;
};

export type InsideWebGLField = {
  setContactActive: (active: boolean) => void;
  setPaused: (paused: boolean) => void;
  setScrollState: (position: number, velocity: number) => void;
  dispose: () => void;
};

type InsideWebGLFieldOptions = {
  reducedMotion: boolean;
};

type BrandTitleTextures = {
  base: THREE.CanvasTexture;
  blur: THREE.CanvasTexture;
  color: THREE.CanvasTexture;
};

function createBrandTitleTextures(compact: boolean): BrandTitleTextures {
  const createTexture = (layer: "base" | "blur" | "color") => {
    const canvas = document.createElement("canvas");
    canvas.width = TITLE_WORLD_WIDTH;
    canvas.height = TITLE_WORLD_HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Unable to create the ehipasika title texture");

    const fill = context.createLinearGradient(0, 70, 0, 520);
    if (layer === "color") {
      fill.addColorStop(0, "#dbe9ed");
      fill.addColorStop(0.46, "#f6f2f0");
      fill.addColorStop(1, "#bba6a2");
    } else {
      fill.addColorStop(0, "#f8f8f5");
      fill.addColorStop(0.52, "#d8d6d2");
      fill.addColorStop(1, "#faf9f7");
    }
    context.fillStyle = fill;
    context.textBaseline = "alphabetic";
    context.filter = layer === "blur" ? "blur(17px)" : "none";
    context.textAlign = "left";

    const fontFamily = '"Bodoni MT", Didot, "Times New Roman", serif';
    context.font = `400 ${compact ? 78 : 82}px ${fontFamily}`;
    context.fillText(siteCopy.journey.introTitle, 76, 122);

    context.textAlign = "right";
    siteCopy.journey.introSubtitleLines.forEach((line, index) => {
      let fontSize = compact ? 174 : 184;
      context.font = `400 ${fontSize}px ${fontFamily}`;
      while (context.measureText(line).width > 1130 && fontSize > 120) {
        fontSize -= 2;
        context.font = `400 ${fontSize}px ${fontFamily}`;
      }
      context.fillText(line, 1240, 302 + index * 172);
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    return texture;
  };

  return {
    base: createTexture("base"),
    blur: createTexture("blur"),
    color: createTexture("color"),
  };
}

function createBrandFooterTexture(mark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = mark ? 128 : 512;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create the ehipasika footer texture");

  context.fillStyle = "#f3f2ef";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = mark ? "80px Georgia, serif" : "76px Georgia, serif";
  context.fillText(mark ? "e." : siteCopy.entry.brand, canvas.width / 2, 64, canvas.width - 12);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const planeVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Exact s2cylinderP_frg.js field from the source site, with the same 19
// iterations and the same scale/phase/brightness controls.
const causticFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uTex;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uSpeed;
  uniform float uPhase;
  uniform float uScale;
  uniform float uBrightness;
  uniform float uAlpha;
  uniform float uShiftX;
  uniform int uRepeat;
  uniform float uPowNum;
  varying vec2 vUv;

  vec2 rotateField(vec2 uv, float angle) {
    return mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * uv;
  }

  float neuroShape(vec2 uv, float time) {
    vec2 sineAccumulator = vec2(0.0);
    vec2 result = vec2(0.0);
    float scale = 8.0;

    for (int index = 0; index < 19; index++) {
      if (index >= uRepeat) break;
      uv = rotateField(uv, 1.0);
      sineAccumulator = rotateField(sineAccumulator, 1.0);
      vec2 layer = uv * scale + float(index) + sineAccumulator - time;
      layer.y *= 0.95;
      sineAccumulator += sin(layer);
      result += (0.5 + 0.5 * cos(layer)) / scale;
      scale *= 1.2;
    }
    return result.x + result.y;
  }

  void main() {
    vec4 textureColor = texture2D(uTex, vUv);
    vec2 uv = vUv - 0.5;
    float scale = 0.75 * uScale + 0.0001;
    uv *= 0.001 * (1.0 - step(1.0 - scale, 1.0) / scale);
    uv *= uResolution;
    uv += 0.5;

    float time = uTime * (uSpeed * 3.0) + (uPhase * 10.0);
    float noise = neuroShape(vec2(uv.x + uShiftX, uv.y + uTime * 0.1), time);
    noise = uBrightness * pow(noise, 2.0);
    noise += pow(noise, uPowNum);
    noise = max(0.0, noise - 0.5);

    vec3 color = mix(vec3(0.0), vec3(1.0), noise);
    gl_FragColor = vec4(textureColor.rgb + color.r * 0.2, uAlpha * color.r);
  }
`;

// Keep the source title's trace distortion, with separate glow and color
// textures for the rebranded lettering.
const titleFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tex;
  uniform sampler2D texBlur;
  uniform sampler2D texColor;
  uniform sampler2D traceT;
  uniform float time;
  varying vec2 vUv;

  void main() {
    vec4 traceColor = texture2D(traceT, vUv);
    float size = 4.0;
    vec2 point = -1.0 + 2.0 * vUv;
    float radialWave = sin(length(point * size));
    vec2 distortedUv = vUv + traceColor.r * 0.018 * vec2(radialWave);

    vec4 baseColor = texture2D(tex, distortedUv);
    vec4 blurColor = texture2D(texBlur, distortedUv);
    vec2 split = vec2(0.0012 + traceColor.r * 0.0018, 0.00035);
    float warmEdge = max(texture2D(tex, distortedUv + split).a - baseColor.a, 0.0) * 0.27;
    float coolEdge = max(texture2D(tex, distortedUv - split).a - baseColor.a, 0.0) * 0.27;
    vec2 colorUv = distortedUv + vec2(sin(time * 0.16) * 0.0015, 0.0);
    vec3 shimmer = texture2D(texColor, colorUv).rgb;
    vec3 ink = mix(baseColor.rgb, shimmer, min(traceColor.r * 0.42, 0.42));
    float glow = blurColor.a * 0.52;
    float alpha = clamp(max(baseColor.a, glow) + warmEdge + coolEdge, 0.0, 1.0);
    vec3 premultiplied = ink * baseColor.a
      + blurColor.rgb * glow
      + vec3(0.95, 0.40, 0.35) * warmEdge
      + vec3(0.35, 0.72, 0.95) * coolEdge;

    gl_FragColor = vec4(premultiplied / max(alpha, 0.001), alpha);
  }
`;

// Source s2particle shaders, retaining the original 340 sprites, 8.5 size,
// radial 500..1500 distribution, vertical wrap, and additive light blend.
const particleVertexShader = /* glsl */ `
  precision highp float;

  attribute float ks;
  attribute float rs;
  attribute float rnd;
  attribute float noiseSeed;
  uniform float size;
  uniform float rotSpeed;
  uniform float rise;
  varying float vAlpha;

  float hash(float value) {
    return fract(sin(value * 91.3458) * 47453.5453);
  }

  void main() {
    float kk = ks - rotSpeed * rnd;
    float xx = cos(kk) * rs;
    float zz = sin(kk) * rs;
    float wrappedY = mod(position.y + rise + 1000.0, 2000.0) - 1000.0;
    float noiseValue = 0.5 + 0.5 * sin(
      noiseSeed * 17.0 + rotSpeed * (0.7 + rnd) + wrappedY * 0.004
    );
    float yy = wrappedY + sin(noiseValue) * 100.0;
    vec4 mvPosition = modelViewMatrix * vec4(xx, yy, zz, 1.0);
    gl_PointSize = size * rnd;
    vAlpha = pow(clamp(noiseValue + hash(noiseSeed) * 0.14, 0.0, 1.0), 3.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const particleFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tex;
  uniform float alpha;
  varying float vAlpha;

  void main() {
    vec4 baseCol = texture2D(tex, gl_PointCoord);
    float radial = 1.0 - smoothstep(0.08, 0.5, length(gl_PointCoord - 0.5));
    float spriteAlpha = max(baseCol.a, radial * 0.82);
    gl_FragColor = vec4(vec3(1.0), spriteAlpha * alpha * vAlpha);
  }
`;

// Source s2thumBg_frg.js, used by all three concentric bottom-logo rings.
const bottomRingFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tex;
  uniform sampler2D noise;
  uniform float alpha;
  uniform float time;
  uniform float thicknessPx;
  varying vec2 vUv;

  void main() {
    vec2 pixelStep = fwidth(vUv) * thicknessPx;
    vec2 diagonalStep = pixelStep * 0.70710678;
    vec4 baseCol = texture2D(tex, vUv);
    vec4 ringCol = baseCol;
    vec4 sampleCol = texture2D(tex, vUv + vec2(pixelStep.x, 0.0));
    ringCol = mix(ringCol, sampleCol, step(ringCol.a, sampleCol.a));
    sampleCol = texture2D(tex, vUv - vec2(pixelStep.x, 0.0));
    ringCol = mix(ringCol, sampleCol, step(ringCol.a, sampleCol.a));
    sampleCol = texture2D(tex, vUv + vec2(0.0, pixelStep.y));
    ringCol = mix(ringCol, sampleCol, step(ringCol.a, sampleCol.a));
    sampleCol = texture2D(tex, vUv - vec2(0.0, pixelStep.y));
    ringCol = mix(ringCol, sampleCol, step(ringCol.a, sampleCol.a));
    sampleCol = texture2D(tex, vUv + diagonalStep);
    ringCol = mix(ringCol, sampleCol, step(ringCol.a, sampleCol.a));
    sampleCol = texture2D(tex, vUv - diagonalStep);
    ringCol = mix(ringCol, sampleCol, step(ringCol.a, sampleCol.a));
    sampleCol = texture2D(tex, vUv + vec2(diagonalStep.x, -diagonalStep.y));
    ringCol = mix(ringCol, sampleCol, step(ringCol.a, sampleCol.a));
    sampleCol = texture2D(tex, vUv + vec2(-diagonalStep.x, diagonalStep.y));
    ringCol = mix(ringCol, sampleCol, step(ringCol.a, sampleCol.a));
    vec4 noiseCol = texture2D(
      noise,
      vUv * 0.6 + vec2(time * 0.006, -time * 0.004)
    );
    gl_FragColor = vec4(
      ringCol.rgb,
      max(0.0, ringCol.a * alpha - pow(noiseCol.r, 2.0))
    );
  }
`;

// Source s2thumLogo_frg.js for the authored center-ring texture.
const bottomMarkFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tex;
  uniform sampler2D noise;
  uniform float noisePow;
  uniform float alpha;
  uniform float time;
  varying vec2 vUv;

  void main() {
    vec4 baseCol = texture2D(tex, vUv);
    vec4 noiseCol = texture2D(
      noise,
      vUv * 0.2 + vec2(time * 0.004, time * -0.003)
    );
    gl_FragColor = vec4(baseCol.rgb - noiseCol.r * noisePow, baseCol.a * alpha);
  }
`;

// Source s2Logoparticle shaders. All points share the bottom mark's center;
// their authored radius attribute creates three genuinely concentric paths.
const bottomParticleVertexShader = /* glsl */ `
  precision highp float;

  attribute float ks;
  attribute float rs;
  attribute float rnd;
  attribute vec2 noiseUvs;
  uniform sampler2D noise;
  uniform float size;
  uniform float rotSpeed;
  varying vec4 vNoiseCol;

  void main() {
    vec4 noiseCol = texture2D(
      noise,
      noiseUvs + vec2(rotSpeed * 0.0007, rotSpeed * -0.0005)
    );
    float kk = ks - rotSpeed * rnd - noiseCol.r * 0.04;
    float xx = cos(kk) * rs;
    float yy = sin(kk) * rs;
    vec4 mvPosition = modelViewMatrix * vec4(position.x + xx, position.y + yy, position.z, 1.0);
    gl_PointSize = size * rnd;
    vNoiseCol = noiseCol;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const bottomParticleFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tex;
  uniform float alpha;
  varying vec4 vNoiseCol;

  void main() {
    vec4 baseCol = texture2D(tex, gl_PointCoord);
    gl_FragColor = vec4(vec3(1.0), baseCol.a * alpha * pow(vNoiseCol.r, 3.0));
  }
`;

function power2InOut(value: number) {
  return value < 0.5
    ? 2 * value * value
    : 1 - Math.pow(-2 * value + 2, 2) / 2;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function seededRandom(seed: number) {
  const value = Math.sin(seed * 78.233) * 43758.5453;
  return value - Math.floor(value);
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

const fishVertexShader = /* glsl */ `
  precision highp float;

  attribute float instanceDepth;
  attribute float instanceMix;
  attribute float instanceAlpha;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDirection;
  varying float vDepth;
  varying float vMix;
  varying float vInstanceAlpha;

  void main() {
    vec4 instancePosition = instanceMatrix * vec4(position, 1.0);
    vec4 viewPosition = modelViewMatrix * instancePosition;
    vUv = uv;
    vNormal = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
    vViewDirection = normalize(-viewPosition.xyz);
    vDepth = instanceDepth;
    vMix = instanceMix;
    vInstanceAlpha = instanceAlpha;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const fishFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D texA;
  uniform sampler2D texB;
  uniform float opacity;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDirection;
  varying float vDepth;
  varying float vMix;
  varying float vInstanceAlpha;

  void main() {
    vec4 textureA = texture2D(texA, vUv);
    vec4 textureB = texture2D(texB, vUv);
    // The source's mixNum is a short-lived highlight pulse.  Keeping the
    // base albedo dominant preserves the near-black silhouettes between
    // pulses instead of turning the whole school red.
    vec4 textureColor = mix(textureA, textureB, vMix * 0.58);
    vec3 normal = normalize(vNormal);
    float keyLight = max(dot(normal, normalize(vec3(-0.28, 0.48, 0.84))), 0.0);
    float rim = pow(1.0 - abs(dot(normal, normalize(vViewDirection))), 2.0);
    float depthLight = mix(0.24, 1.0, pow(vDepth, 1.35));
    vec3 color = pow(max(textureColor.rgb, vec3(0.0)), vec3(0.72));
    color *= (0.72 + keyLight * 0.56) * depthLight;
    // Keep the dark crio albedo readable against the black caustic field.
    color += vec3(0.035, 0.04, 0.045) * depthLight;
    color += vec3(0.20, 0.23, 0.26) * rim * (0.22 + vDepth * 0.26);
    float alpha = textureColor.a * opacity * vInstanceAlpha * mix(0.06, 1.0, pow(vDepth, 1.7));
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

export function createInsideWebGLField(
  canvas: HTMLCanvasElement,
  { reducedMotion }: InsideWebGLFieldOptions,
): InsideWebGLField {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "high-performance",
    premultipliedAlpha: false,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100000);
  camera.position.set(0, 0, 1000);
  const fishScene = new THREE.Scene();
  // The source crio scene uses the same 40° perspective camera as the main
  // world.  Keeping the 900-unit depth range is what creates the looping,
  // tunnel-like scale change instead of a flat 2D school.
  const fishCamera = new THREE.PerspectiveCamera(40, 1, 0.1, 100000);
  fishCamera.position.set(0, 0, FISH_CAMERA_Z);
  const textureLoader = new THREE.TextureLoader();
  const backgroundTexture = textureLoader.load(ASSET_ROOT + "/textures/bgTest.webp");
  const titleDesktopTextures = createBrandTitleTextures(false);
  const titleMobileTextures = createBrandTitleTextures(true);
  const brushTexture = textureLoader.load(ASSET_ROOT + "/textures/s2burash.webp");
  const particleTexture = textureLoader.load(ASSET_ROOT + "/textures/particle.png");
  const lineDotTexture = textureLoader.load(ASSET_ROOT + "/journey/s2lineDot.webp");
  const bottomMarkTexture = createBrandFooterTexture(true);
  const bottomLogoTexture = createBrandFooterTexture(false);
  const bottomRingTexture = textureLoader.load(ASSET_ROOT + "/journey/s2thumRing.webp");
  const fishTextureA = textureLoader.load(ASSET_ROOT + "/fish/crioTex_a.webp");
  const fishTextureB = textureLoader.load(ASSET_ROOT + "/fish/crioTex_b.webp");
  const noiseTexture = createNoiseTexture();

  brushTexture.minFilter = THREE.LinearFilter;
  brushTexture.magFilter = THREE.LinearFilter;
  particleTexture.colorSpace = THREE.NoColorSpace;
  lineDotTexture.colorSpace = THREE.NoColorSpace;
  bottomMarkTexture.colorSpace = THREE.SRGBColorSpace;
  bottomLogoTexture.colorSpace = THREE.SRGBColorSpace;
  bottomRingTexture.colorSpace = THREE.SRGBColorSpace;
  fishTextureA.colorSpace = THREE.SRGBColorSpace;
  fishTextureB.colorSpace = THREE.SRGBColorSpace;

  const backgroundUniforms = {
    uTex: { value: backgroundTexture },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1400, 800) },
    uSpeed: { value: 0.5 },
    uPhase: { value: 0.2 },
    uScale: { value: 0.15 },
    uBrightness: { value: 1 },
    uAlpha: { value: 0.3 },
    uShiftX: { value: 0 },
    uRepeat: { value: 19 },
    uPowNum: { value: 3.5 },
  };
  const backgroundMaterial = new THREE.ShaderMaterial({
    uniforms: backgroundUniforms,
    vertexShader: planeVertexShader,
    fragmentShader: causticFragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const background = new THREE.Mesh(
    new THREE.CylinderGeometry(1075, 1075, 1875, 10, 2, true, Math.PI / 2, Math.PI),
    backgroundMaterial,
  );
  background.position.z = -500;
  background.scale.set(1.22, 1.22, 1.5);
  background.renderOrder = -20;
  scene.add(background);

  const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
  const particleAngles = new Float32Array(PARTICLE_COUNT);
  const particleRadii = new Float32Array(PARTICLE_COUNT);
  const particleSizes = new Float32Array(PARTICLE_COUNT);
  const particleNoiseSeeds = new Float32Array(PARTICLE_COUNT);
  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    particlePositions[index * 3 + 1] = seededRandom(index + 401) * 2000 - 1000;
    particleAngles[index] = seededRandom(index + 479) * Math.PI * 2;
    particleRadii[index] = 500 + seededRandom(index + 557) * 1000;
    particleSizes[index] = 0.2 + seededRandom(index + 631) * 0.8;
    particleNoiseSeeds[index] = seededRandom(index + 719);
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
  particleGeometry.setAttribute("ks", new THREE.BufferAttribute(particleAngles, 1));
  particleGeometry.setAttribute("rs", new THREE.BufferAttribute(particleRadii, 1));
  particleGeometry.setAttribute("rnd", new THREE.BufferAttribute(particleSizes, 1));
  particleGeometry.setAttribute("noiseSeed", new THREE.BufferAttribute(particleNoiseSeeds, 1));
  const particleUniforms = {
    alpha: { value: 0.9 },
    rise: { value: 0 },
    rotSpeed: { value: 0 },
    size: { value: 8.5 },
    tex: { value: particleTexture },
  };
  const particleMaterial = new THREE.ShaderMaterial({
    uniforms: particleUniforms,
    vertexShader: particleVertexShader,
    fragmentShader: particleFragmentShader,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  particles.position.z = -520;
  particles.renderOrder = -11;
  particles.frustumCulled = false;
  scene.add(particles);

  const linePositions = new Float32Array(LINE_NODE_COUNT * 3);
  const lineGeometry = new THREE.BufferGeometry();
  const linePositionAttribute = new THREE.BufferAttribute(linePositions, 3);
  linePositionAttribute.setUsage(THREE.DynamicDrawUsage);
  lineGeometry.setAttribute("position", linePositionAttribute);
  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0xffffff,
    opacity: 0.5,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const worldLine = new THREE.Line(lineGeometry, lineMaterial);
  worldLine.position.z = -510;
  worldLine.renderOrder = -11;
  worldLine.frustumCulled = false;
  scene.add(worldLine);

  const bottomGroup = new THREE.Group();
  bottomGroup.visible = false;
  scene.add(bottomGroup);

  const bottomMarkUniforms = {
    alpha: { value: 1 },
    noise: { value: noiseTexture },
    noisePow: { value: 0.3 },
    tex: { value: bottomMarkTexture },
    time: { value: 0 },
  };
  const bottomMarkMaterial = new THREE.ShaderMaterial({
    uniforms: bottomMarkUniforms,
    vertexShader: planeVertexShader,
    fragmentShader: bottomMarkFragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const bottomMarkGeometry = new THREE.PlaneGeometry(44.1, 44.1);
  const bottomMark = new THREE.Mesh(bottomMarkGeometry, bottomMarkMaterial);
  bottomMark.position.z = -500;
  bottomMark.renderOrder = -10;
  bottomGroup.add(bottomMark);

  const bottomLogoMaterial = new THREE.MeshBasicMaterial({
    map: bottomLogoTexture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const bottomLogoGeometry = new THREE.PlaneGeometry(150, 25);
  const bottomLogo = new THREE.Mesh(bottomLogoGeometry, bottomLogoMaterial);
  bottomLogo.position.set(105, 2, -500);
  bottomLogo.renderOrder = -10;
  bottomGroup.add(bottomLogo);

  const bottomRingGeometry = new THREE.PlaneGeometry(260, 260);
  const bottomRingMaterials: THREE.ShaderMaterial[] = [];
  const bottomRings: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  BOTTOM_RING_SCALES.forEach((ringScale, index) => {
    const uniforms = {
      alpha: { value: 0 },
      noise: { value: noiseTexture },
      tex: { value: bottomRingTexture },
      thicknessPx: { value: 1 },
      time: { value: seededRandom(index + 1101) * 20 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: planeVertexShader,
      fragmentShader: bottomRingFragmentShader,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(bottomRingGeometry, material);
    ring.position.z = -500;
    ring.rotation.z = seededRandom(index + 1201) * Math.PI * 2;
    ring.scale.setScalar(ringScale - 0.2);
    ring.renderOrder = -10;
    bottomRingMaterials.push(material);
    bottomRings.push(ring);
    bottomGroup.add(ring);
  });

  const bottomParticlePositions = new Float32Array(BOTTOM_PARTICLE_COUNT * 3);
  const bottomParticleAngles = new Float32Array(BOTTOM_PARTICLE_COUNT);
  const bottomParticleRadii = new Float32Array(BOTTOM_PARTICLE_COUNT);
  const bottomParticleSizes = new Float32Array(BOTTOM_PARTICLE_COUNT);
  const bottomParticleNoiseUvs = new Float32Array(BOTTOM_PARTICLE_COUNT * 2);
  for (let index = 0; index < BOTTOM_PARTICLE_COUNT; index += 1) {
    bottomParticleAngles[index] = seededRandom(index + 1301) * Math.PI * 2;
    bottomParticleRadii[index] = index <= 40 ? 115 : index < 160 ? 271.8 : 545.4;
    bottomParticleSizes[index] = 0.2 + seededRandom(index + 1401);
    bottomParticleNoiseUvs[index * 2] = seededRandom(index + 1501);
    bottomParticleNoiseUvs[index * 2 + 1] = seededRandom(index + 1601);
  }
  const bottomParticleGeometry = new THREE.BufferGeometry();
  bottomParticleGeometry.setAttribute("position", new THREE.BufferAttribute(bottomParticlePositions, 3));
  bottomParticleGeometry.setAttribute("ks", new THREE.BufferAttribute(bottomParticleAngles, 1));
  bottomParticleGeometry.setAttribute("rs", new THREE.BufferAttribute(bottomParticleRadii, 1));
  bottomParticleGeometry.setAttribute("rnd", new THREE.BufferAttribute(bottomParticleSizes, 1));
  bottomParticleGeometry.setAttribute("noiseUvs", new THREE.BufferAttribute(bottomParticleNoiseUvs, 2));
  const bottomParticleUniforms = {
    alpha: { value: 0 },
    noise: { value: noiseTexture },
    rotSpeed: { value: 0 },
    size: { value: 5 },
    tex: { value: particleTexture },
  };
  const bottomParticleMaterial = new THREE.ShaderMaterial({
    uniforms: bottomParticleUniforms,
    vertexShader: bottomParticleVertexShader,
    fragmentShader: bottomParticleFragmentShader,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const bottomParticles = new THREE.Points(bottomParticleGeometry, bottomParticleMaterial);
  bottomParticles.position.z = -520;
  bottomParticles.renderOrder = -11;
  bottomParticles.frustumCulled = false;
  bottomGroup.add(bottomParticles);

  const lineDotGeometry = new THREE.PlaneGeometry(8, 100);
  const lineDotGlowGeometry = new THREE.PlaneGeometry(28, 180);
  const lineDotMaterials: THREE.MeshBasicMaterial[] = [];
  const lineDotGlowMaterials: THREE.MeshBasicMaterial[] = [];
  const lineDots: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  const lineDotGlows: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  for (let index = 0; index < LINE_NODE_COUNT - 1; index += 1) {
    const material = new THREE.MeshBasicMaterial({
      map: lineDotTexture,
      opacity: 0.85,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const glowMaterial = material.clone();
    glowMaterial.opacity = 0.32;
    const dot = new THREE.Mesh(lineDotGeometry, material);
    const glow = new THREE.Mesh(lineDotGlowGeometry, glowMaterial);
    dot.position.z = -509;
    glow.position.z = -509.5;
    dot.renderOrder = -10;
    glow.renderOrder = -10;
    dot.frustumCulled = false;
    glow.frustumCulled = false;
    lineDotMaterials.push(material);
    lineDotGlowMaterials.push(glowMaterial);
    lineDots.push(dot);
    lineDotGlows.push(glow);
    scene.add(glow);
    scene.add(dot);
  }

  const traceTarget = new THREE.WebGLRenderTarget(TRACE_SIZE, TRACE_SIZE, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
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
    10000,
  );
  traceCamera.position.set(0, 0, 100);

  const traceGeometry = new THREE.PlaneGeometry(64, 64);
  const traceMaterials: THREE.MeshBasicMaterial[] = [];
  const traceMeshes: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  for (let index = 0; index < TRACE_COUNT; index++) {
    const traceMaterial = new THREE.MeshBasicMaterial({
      map: brushTexture,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    const traceMesh = new THREE.Mesh(traceGeometry, traceMaterial);
    traceMesh.position.set(-1000, -1000, 0);
    traceMesh.scale.set(0, 0, 1);
    traceMesh.frustumCulled = false;
    traceMaterials.push(traceMaterial);
    traceMeshes.push(traceMesh);
    traceScene.add(traceMesh);
  }

  const titleUniforms = {
    tex: { value: titleDesktopTextures.base },
    texBlur: { value: titleDesktopTextures.blur },
    texColor: { value: titleDesktopTextures.color },
    traceT: { value: traceTarget.texture },
    time: { value: 0 },
  };
  const titleMaterial = new THREE.ShaderMaterial({
    uniforms: titleUniforms,
    vertexShader: planeVertexShader,
    fragmentShader: titleFragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    alphaTest: 0.005,
  });
  const titleMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(TITLE_WORLD_WIDTH, TITLE_WORLD_HEIGHT),
    titleMaterial,
  );
  titleMesh.position.z = -500;
  titleMesh.renderOrder = -10;
  scene.add(titleMesh);

  let compact = window.innerWidth <= 600;
  const fishCount = compact ? 180 : 420;
  let fishGeometry = new THREE.BufferGeometry();
  let fishReady = false;
  const fishDepths = new Float32Array(fishCount);
  const fishMixes = new Float32Array(fishCount);
  for (let index = 0; index < fishCount; index++) {
    fishDepths[index] = 0.08 + Math.pow(seededRandom(index + 229), 1.45) * 0.92;
    fishMixes[index] = seededRandom(index + 283) > 0.58 ? 1 : 0;
  }
  const fishMaterial = new THREE.ShaderMaterial({
    uniforms: {
      texA: { value: fishTextureA },
      texB: { value: fishTextureB },
      opacity: { value: 0 },
    },
    vertexShader: fishVertexShader,
    fragmentShader: fishFragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const fishMesh = new THREE.InstancedMesh(fishGeometry, fishMaterial, fishCount);
  fishMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fishMesh.renderOrder = 30;
  fishMesh.frustumCulled = false;
  fishMesh.visible = false;
  fishScene.add(fishMesh);
  let disposed = false;

  new GLTFLoader().load(ASSET_ROOT + "/fish/crio.glb", (gltf) => {
    const sourceMesh = gltf.scene.getObjectByProperty("isMesh", true) as THREE.Mesh | undefined;
    if (!sourceMesh || disposed) return;
    // crio.glb is authored in the source's small model units.  The original
    // manager multiplies every vertex by 12; normalising to a unit cube makes
    // the fish appear huge and destroys the perspective depth falloff.
    const loadedGeometry = sourceMesh.geometry.clone();
    loadedGeometry.scale(12, 12, 12);
    loadedGeometry.computeVertexNormals();
    loadedGeometry.setAttribute(
      "instanceDepth",
      new THREE.InstancedBufferAttribute(fishZDist, 1),
    );
    loadedGeometry.setAttribute(
      "instanceMix",
      new THREE.InstancedBufferAttribute(fishMixes, 1),
    );
    loadedGeometry.setAttribute(
      "instanceAlpha",
      new THREE.InstancedBufferAttribute(fishAlphas, 1),
    );
    fishGeometry.dispose();
    fishGeometry = loadedGeometry;
    fishMesh.geometry = fishGeometry;
    fishReady = true;
  });

  const fishStates: FishState[] = Array.from({ length: fishCount }, (_, index) => ({
    x: (seededRandom(index + 2) + seededRandom(index + 402) - 1) * 260,
    y: (seededRandom(index + 31) + seededRandom(index + 431) - 1) * 260,
    z: (seededRandom(index + 67) + seededRandom(index + 467) - 1) * 340,
    oldX: 0,
    oldY: 0,
    oldZ: 0,
    rotX: 0,
    rotY: 0,
    rotCount: 0,
    alpha: 1,
    isFar: false,
    lightPow: 1,
    lightTimer: seededRandom(index + 103) * 2,
    respawnTimer: 0,
  }));
  const fishZDist = new Float32Array(fishCount);
  const fishAlphas = new Float32Array(fishCount).fill(1);
  const fishMix = new Float32Array(fishCount);
  let fishNoiseSeed = 9001;
  const fishNoise = new SimplexNoise({ random: () => seededRandom(fishNoiseSeed++) });
  let fishStarted = false;
  let fishScale = 0.8;
  let fishFlowBase = 0.385;
  let fishFlow = 0.385;
  let fishHoverRemaining = 0;
  let fishRotationY = 0;
  const fishObject = new THREE.Object3D();
  const traceStamps: TraceStamp[] = Array.from({ length: TRACE_COUNT }, () => ({
    x: -1000,
    y: -1000,
    aspect: TITLE_WORLD_HEIGHT / TITLE_WORLD_WIDTH,
    startedAt: -10,
    active: false,
  }));
  const pointer = new THREE.Vector2(0, 0);
  const pointerTarget = new THREE.Vector2(0, 0);
  const pointerMotion = new THREE.Vector2(0, 0);
  let traceIndex = 0;
  let lastTraceTime = -1000;
  let lastTraceX = -1000;
  let lastTraceY = -1000;
  let scrollCurrent = 0;
  let scrollVelocity = 0;
  let contactTarget = 0;
  let contactCurrent = 0;
  let width = 1;
  let height = 1;
  let titleWidth = 1;
  let titleHeight = 1;
  let titleCenterX = 0;
  let titleCenterY = 0;
  let titleTime = 0;
  let causticTime = 0;
  let particleRise = 0;
  let particleRotation = 0;
  let bottomVisibility = 0;
  let bottomRotation = 0;
  let animationFrame = 0;
  let paused = false;
  let previousTime = performance.now();
  const startedAt = previousTime;

  const updateTitleLayout = () => {
    compact = width <= 600;
    const tablet = width > 600 && width <= 1024;
    const visibleWorldHeight = 2 * TITLE_CAMERA_DISTANCE * Math.tan(TITLE_FOV / 2);
    const pixelsPerWorldUnit = height / visibleWorldHeight;
    const desiredScale = compact
      ? (668 / height) * 0.55
      : tablet
        ? (668 / height) * 0.7
        : 1.65;
    const responsiveScale = Math.min(
      desiredScale,
      (width * (compact ? 0.92 : 0.94)) / (TITLE_WORLD_WIDTH * pixelsPerWorldUnit),
    );
    const groupY = -160 + scrollCurrent;
    const meshX = compact ? 80 : tablet ? 50 : 0;
    const horizontalWorld =
      Math.sin(groupY * 0.0013) * 240 - pointer.x * 70 + meshX;
    // The source uses screen-space mouse Y (positive downward), while our
    // normalized pointer is positive upward.
    const verticalWorld = groupY + 200 - pointer.y * 50;

    titleWidth = TITLE_WORLD_WIDTH * responsiveScale * pixelsPerWorldUnit;
    titleHeight = TITLE_WORLD_HEIGHT * responsiveScale * pixelsPerWorldUnit;
    titleCenterX = width * 0.5 + horizontalWorld * pixelsPerWorldUnit;
    titleCenterY = height * 0.5 - verticalWorld * pixelsPerWorldUnit;
    titleMesh.scale.set(responsiveScale, responsiveScale, 1);
    titleMesh.position.set(horizontalWorld, verticalWorld, -500);
    titleMesh.visible = Math.abs(groupY) < 800;
    const titleTextures = compact ? titleMobileTextures : titleDesktopTextures;
    titleUniforms.tex.value = titleTextures.base;
    titleUniforms.texBlur.value = titleTextures.blur;
    titleUniforms.texColor.value = titleTextures.color;
  };

  const updateWorldLine = (elapsed: number) => {
    for (let id = 0; id < LINE_NODE_COUNT; id += 1) {
      const isChapter = id > 0 && id < 4;
      const baseY = id === 0 ? scrollCurrent - 160 : -WORLD_STEP * id + scrollCurrent;
      const moveX = isChapter ? 120 : 70;
      const moveY = isChapter ? 80 : 50;
      let x = Math.sin(baseY * 0.0013) * 240 - pointer.x * moveX;
      let y = baseY + pointer.y * moveY;
      if (compact && id === 0) {
        x += 50;
        y += 90;
      }
      linePositions[id * 3] = x;
      linePositions[id * 3 + 1] = y;
      linePositions[id * 3 + 2] = 0;
    }
    linePositionAttribute.needsUpdate = true;
    lineGeometry.computeBoundingSphere();

    const cycle = Math.max(0, elapsed - 0.5) % 4;
    const progress = power2InOut(cycle / 4);
    lineDots.forEach((dot, index) => {
      const startX = linePositions[index * 3];
      const startY = linePositions[index * 3 + 1];
      const endX = linePositions[(index + 1) * 3];
      const endY = linePositions[(index + 1) * 3 + 1];
      const deltaX = endX - startX;
      const deltaY = endY - startY;
      const distance = Math.hypot(deltaX, deltaY);
      const angle = Math.atan2(deltaY, deltaX);
      const travel = Math.max(0, distance - 30) * progress;
      dot.position.x = startX + Math.cos(angle) * travel;
      dot.position.y = startY + Math.sin(angle) * travel;
      dot.rotation.z = angle + Math.PI / 2;
      dot.visible = elapsed >= 0.5;
      const glow = lineDotGlows[index];
      glow.position.x = dot.position.x;
      glow.position.y = dot.position.y;
      glow.rotation.z = dot.rotation.z;
      glow.visible = dot.visible;
    });
  };

  const updateBottomMark = (frameDelta: number) => {
    const baseY = -WORLD_STEP * 4 + scrollCurrent;
    const x = Math.sin(baseY * 0.0013) * 240 - pointer.x * 70;
    const y = baseY + pointer.y * 50;
    const inRange = Math.abs(y) < 1800;
    const visibilityEase = reducedMotion ? 1 : 1 - Math.pow(0.92, frameDelta);
    bottomVisibility = THREE.MathUtils.lerp(bottomVisibility, inRange ? 1 : 0, visibilityEase);
    bottomGroup.visible = inRange || bottomVisibility > 0.002;
    bottomGroup.position.set(x, y, 0);

    bottomMarkUniforms.alpha.value = bottomVisibility;
    bottomLogoMaterial.opacity = bottomVisibility;
    bottomMarkUniforms.time.value += reducedMotion ? 0 : 0.004 * frameDelta;

    bottomRingMaterials.forEach((material, index) => {
      const staggered = clamp((bottomVisibility - index * 0.08) / (1 - index * 0.08), 0, 1);
      const eased = 1 - (1 - staggered) * (1 - staggered);
      material.uniforms.alpha.value = eased * 0.4;
      material.uniforms.time.value += reducedMotion ? 0 : (0.0035 + index * 0.0007) * frameDelta;
      bottomRings[index].scale.setScalar(BOTTOM_RING_SCALES[index] - 0.2 + eased * 0.2);
      if (!reducedMotion) bottomRings[index].rotation.z += (0.00045 + index * 0.00022) * frameDelta;
    });

    if (!reducedMotion) {
      bottomRotation += (0.004 + 0.0005 * scrollVelocity) * frameDelta;
    }
    bottomParticleUniforms.rotSpeed.value = reducedMotion ? 0.7 : bottomRotation;
    bottomParticleUniforms.alpha.value = clamp((bottomVisibility - 0.1) / 0.9, 0, 1) * 0.9;
  };

  const addTrace = (clientX: number, clientY: number, now: number) => {
    if (reducedMotion || !titleMesh.visible) return;
    const uvX = (clientX - (titleCenterX - titleWidth / 2)) / titleWidth;
    const uvY = 1 - (clientY - (titleCenterY - titleHeight / 2)) / titleHeight;
    if (uvX < 0 || uvX > 1 || uvY < 0 || uvY > 1) return;

    const maskX = TRACE_SIZE * uvX - TRACE_SIZE / 2;
    const maskY = TRACE_SIZE * uvY - TRACE_SIZE / 2;
    const moved = Math.abs(maskX - lastTraceX) >= 1 || Math.abs(maskY - lastTraceY) >= 1;
    if (!moved || now - lastTraceTime < 32) return;

    traceStamps[traceIndex] = {
      x: maskX,
      y: maskY,
      aspect: titleHeight / titleWidth,
      startedAt: now,
      active: true,
    };
    traceIndex = (traceIndex + 1) % TRACE_COUNT;
    lastTraceTime = now;
    lastTraceX = maskX;
    lastTraceY = maskY;
  };

  const onPointerMove = (event: PointerEvent | MouseEvent) => {
    const nextX = (event.clientX / Math.max(width, 1)) * 2 - 1;
    const nextY = 1 - (event.clientY / Math.max(height, 1)) * 2;
    pointerMotion.x = THREE.MathUtils.lerp(pointerMotion.x, nextX - pointerTarget.x, 0.72);
    pointerMotion.y = THREE.MathUtils.lerp(pointerMotion.y, nextY - pointerTarget.y, 0.72);
    pointerTarget.set(nextX, nextY);
    addTrace(event.clientX, event.clientY, performance.now());
  };

  const resize = () => {
    width = Math.max(1, canvas.clientWidth || window.innerWidth);
    height = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const fishAspect = width / height;
    fishCamera.aspect = fishAspect;
    fishCamera.updateProjectionMatrix();
    updateTitleLayout();
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  const updateTraceMask = (now: number) => {
    traceStamps.forEach((stamp, index) => {
      const traceMesh = traceMeshes[index];
      const traceMaterial = traceMaterials[index];
      if (!stamp.active) {
        traceMaterial.opacity = 0;
        return;
      }
      const progress = clamp((now - stamp.startedAt) / 1500, 0, 1);
      const eased = 1 - (1 - progress) * (1 - progress);
      const scale = THREE.MathUtils.lerp(0.7, 7, eased);
      const alpha = 0.9 * (1 - eased);
      traceMesh.position.set(stamp.x, stamp.y, 0);
      traceMesh.scale.set(scale * stamp.aspect, scale, 1);
      traceMaterial.opacity = alpha;
      if (progress >= 1) stamp.active = false;
    });
    renderer.setRenderTarget(traceTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    renderer.render(traceScene, traceCamera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 0);
  };

  const noiseSample = (noise: SimplexNoise, x: number, y: number, z: number, out: THREE.Vector3) => {
    out.set(noise.noise3d(y, z, x), noise.noise3d(z, x, y), noise.noise3d(x, y, z));
    return out;
  };
  const curlA = new THREE.Vector3();
  const curlB = new THREE.Vector3();
  const curlC = new THREE.Vector3();
  const curlD = new THREE.Vector3();
  const curlE = new THREE.Vector3();
  const curlF = new THREE.Vector3();
  const curlVector = new THREE.Vector3();
  const curlNoise = (noise: SimplexNoise, x: number, y: number, z: number) => {
    const n = 0.00009;
    noiseSample(noise, x + n, y, z, curlA);
    noiseSample(noise, x - n, y, z, curlB);
    noiseSample(noise, x, y + n, z, curlC);
    noiseSample(noise, x, y - n, z, curlD);
    noiseSample(noise, x, y, z + n, curlE);
    noiseSample(noise, x, y, z - n, curlF);
    return curlVector.set(
      (curlC.z - curlD.z - (curlE.y - curlF.y)) / (2 * n),
      (curlE.x - curlF.x - (curlA.z - curlB.z)) / (2 * n),
      (curlA.y - curlB.y - (curlC.x - curlD.x)) / (2 * n),
    );
  };
  const fishRotTarget = new THREE.Object3D();
  const updateFish = (elapsed: number, delta: number) => {
    // The original keeps crio hidden through the chapters and reveals it on
    // the terminal/contact screen.  Contact can be entered as an overlay,
    // so include that state as an explicit end-of-journey signal as well.
    const journeyEnd = Math.max(scrollCurrent / 6000, contactCurrent);
    const visibility = THREE.MathUtils.smoothstep(journeyEnd, 0.78, 0.94) * 0.62;
    fishMaterial.uniforms.opacity.value = visibility;
    fishMesh.visible = fishReady && visibility > 0.002;
    if (!fishMesh.visible) return;
    if (!fishStarted) {
      fishStarted = true;
      fishScale = 0.8;
    }
    fishScale = THREE.MathUtils.lerp(fishScale, 1, 1 - Math.pow(0.92, delta * 60));
    fishMesh.scale.setScalar(fishScale);

    // Original Em.hover(): footer mouseenter jumps the global field to 7×,
    // then eases back to 0.385 over three seconds (Power2.easeOut). No
    // cursor-local force is applied to individual fish.
    if (fishHoverRemaining > 0) {
      const t = 1 - fishHoverRemaining / 3;
      const easeOut = 1 - (1 - Math.min(1, Math.max(0, t))) ** 2;
      fishFlowBase = THREE.MathUtils.lerp(2.695, 0.385, easeOut);
      fishHoverRemaining = Math.max(0, fishHoverRemaining - delta);
    } else {
      fishFlowBase = 0.385;
    }
    fishFlow = fishFlowBase;
    fishRotationY = 0.0027;
    const farRange = 900;

    fishStates.forEach((fish, index) => {
      if (fish.respawnTimer > 0) {
        fish.respawnTimer -= delta;
        fish.alpha = Math.min(1, fish.alpha + delta / 0.5);
      }
      // Source's independent lightPow pulse gives the school its intermittent
      // glints without synchronising every instance.
      fish.lightTimer -= delta;
      if (fish.lightTimer <= 0) {
        fish.lightPow = 0;
        fish.lightTimer = 0.4 + seededRandom(index * 17 + Math.floor(elapsed * 0.3)) * 1.6;
      } else if (fish.lightPow < 1) {
        fish.lightPow = Math.min(1, fish.lightPow + delta / 0.4);
      }

      const radius = Math.hypot(fish.x, fish.y, fish.z);
      const flow = curlNoise(
        fishNoise,
        fish.x * 0.00165 + 0.2,
        fish.y * 0.00165 + 0.2,
        fish.z * 0.00165 + 0.2,
      );
      fish.x += flow.x * fishFlow;
      fish.y += flow.y * fishFlow;
      fish.z += flow.z * fishFlow;

      if (radius > farRange && !fish.isFar) {
        fish.isFar = true;
        fish.alpha = 0;
        fish.respawnTimer = 0.7;
        fish.oldX = 0;
        fish.oldY = 0;
        fish.oldZ = 0;
        const recycleSeed = Math.floor(elapsed * 11);
        fish.x = (seededRandom(index + recycleSeed) + seededRandom(index + recycleSeed + 600) - 1) * 150;
        fish.y = (seededRandom(index + 1000 + recycleSeed) + seededRandom(index + 1600 + recycleSeed) - 1) * 150;
        fish.z = (seededRandom(index + 2000 + recycleSeed) + seededRandom(index + 2600 + recycleSeed) - 1) * 150;
        fish.isFar = false;
      }

      // The source rotates the whole volume a tiny amount every frame, then
      // uses lookAt every fifth frame and eases only X/Y rotation.
      let angle = Math.atan2(fish.z, fish.x) - fishRotationY;
      let radial = Math.hypot(fish.x, fish.z);
      fish.x = Math.cos(angle) * radial;
      fish.z = Math.sin(angle) * radial;
      angle = Math.atan2(fish.y, fish.x) - 1.5 * fishRotationY;
      radial = Math.hypot(fish.x, fish.y);
      fish.x = Math.cos(angle) * radial;
      fish.y = Math.sin(angle) * radial;

      fish.rotCount += 1;
      if (fish.rotCount > 4) {
        fish.rotCount = 0;
        fishRotTarget.position.set(fish.oldX, fish.oldY, fish.oldZ);
        fishRotTarget.lookAt(fish.x, fish.y, fish.z);
        fish.rotX = 0.95 * fish.rotX + 0.05 * fishRotTarget.rotation.x;
        fish.rotY = 0.95 * fish.rotY + 0.05 * fishRotTarget.rotation.y;
        fish.oldX = fish.x;
        fish.oldY = fish.y;
        fish.oldZ = fish.z;
      }

      fishObject.position.set(fish.x, fish.y, fish.z);
      fishObject.rotation.set(fish.rotX, fish.rotY, 0);
      fishObject.scale.setScalar(1);
      fishObject.updateMatrix();
      fishMesh.setMatrixAt(index, fishObject.matrix);
      const zDist = fish.z < 0 ? 1 - Math.min(Math.abs(fish.z / farRange), 0.8) : 1;
      fishZDist[index] = zDist;
      fishAlphas[index] = fish.alpha;
      fishMix[index] = fish.lightPow;
    });
    fishMesh.instanceMatrix.needsUpdate = true;
    const depthAttribute = fishGeometry.getAttribute("instanceDepth") as THREE.InstancedBufferAttribute | undefined;
    const mixAttribute = fishGeometry.getAttribute("instanceMix") as THREE.InstancedBufferAttribute | undefined;
    const alphaAttribute = fishGeometry.getAttribute("instanceAlpha") as THREE.InstancedBufferAttribute | undefined;
    if (depthAttribute) depthAttribute.needsUpdate = true;
    if (mixAttribute) mixAttribute.needsUpdate = true;
    if (alphaAttribute) alphaAttribute.needsUpdate = true;
  };

  const render = (now: number) => {
    if (disposed || paused) return;
    const delta = Math.min(0.05, Math.max(0.001, (now - previousTime) / 1000));
    previousTime = now;
    const elapsed = now / 1000;
    const sceneElapsed = (now - startedAt) / 1000;
    const frameDelta = delta * 60;

    const pointerEase = reducedMotion ? 1 : 1 - Math.pow(0.88, frameDelta);
    pointer.lerp(pointerTarget, pointerEase);
    pointerMotion.multiplyScalar(reducedMotion ? 0 : Math.pow(0.84, frameDelta));
    contactCurrent = THREE.MathUtils.lerp(contactCurrent, contactTarget, reducedMotion ? 1 : 0.055);

    let scrollTimeOffset = scrollVelocity;
    scrollTimeOffset = scrollTimeOffset > 0
      ? Math.min(scrollTimeOffset * 0.0015, 0.02)
      : Math.max(scrollTimeOffset * 0.006, -0.03);
    if (!reducedMotion) {
      causticTime += (0.02 + scrollTimeOffset) * frameDelta;
      titleTime += 0.007 * frameDelta;
      const particleBoost = scrollVelocity > 0 ? 0.1 * scrollVelocity : 0;
      particleRise += (1.5 + particleBoost) * frameDelta;
      particleRotation += (0.0015 + 0.0005 * scrollVelocity) * frameDelta;
    }
    backgroundUniforms.uTime.value = reducedMotion ? 3.2 : causticTime;
    backgroundUniforms.uPhase.value += 0.14 * scrollTimeOffset * frameDelta;
    backgroundUniforms.uShiftX.value = -0.22 * pointer.x;
    const footerAlphaTarget = scrollCurrent / 6000 > 0.95 ? 0.1 : 0.3;
    backgroundUniforms.uAlpha.value = THREE.MathUtils.lerp(
      backgroundUniforms.uAlpha.value,
      footerAlphaTarget,
      1 - Math.pow(0.95, frameDelta),
    );
    const scaleTween = clamp((now - startedAt - 1000) / 1800, 0, 1);
    const easeOut = 1 - (1 - scaleTween) * (1 - scaleTween);
    backgroundUniforms.uScale.value = THREE.MathUtils.lerp(0.15, 0.34, easeOut);
    titleUniforms.time.value = reducedMotion ? 1.8 : titleTime;
    particleUniforms.rise.value = reducedMotion ? 240 : particleRise;
    particleUniforms.rotSpeed.value = reducedMotion ? 0.3 : particleRotation;

    updateTitleLayout();
    updateWorldLine(sceneElapsed);
    updateBottomMark(frameDelta);
    updateTraceMask(now);
    updateFish(elapsed, reducedMotion ? 0 : delta);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    renderer.render(fishScene, fishCamera);
    animationFrame = requestAnimationFrame(render);
  };
  animationFrame = requestAnimationFrame(render);

  return {
    setContactActive(active) {
      const wasActive = contactTarget > 0.5;
      contactTarget = active ? 1 : 0;
      if (active && !wasActive) {
        fishFlowBase = 2.695;
        fishHoverRemaining = 3;
      }
    },
    setPaused(nextPaused) {
      if (disposed || paused === nextPaused) return;
      paused = nextPaused;
      if (paused) {
        cancelAnimationFrame(animationFrame);
        return;
      }
      previousTime = performance.now();
      animationFrame = requestAnimationFrame(render);
    },
    setScrollState(position, velocity) {
      scrollCurrent = clamp(position, 0, 6000);
      scrollVelocity = velocity;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      background.geometry.dispose();
      backgroundMaterial.dispose();
      particleGeometry.dispose();
      particleMaterial.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      bottomMarkGeometry.dispose();
      bottomMarkMaterial.dispose();
      bottomLogoGeometry.dispose();
      bottomLogoMaterial.dispose();
      bottomRingGeometry.dispose();
      bottomRingMaterials.forEach((material) => material.dispose());
      bottomParticleGeometry.dispose();
      bottomParticleMaterial.dispose();
      lineDotGeometry.dispose();
      lineDotGlowGeometry.dispose();
      lineDotMaterials.forEach((material) => material.dispose());
      lineDotGlowMaterials.forEach((material) => material.dispose());
      traceGeometry.dispose();
      traceMaterials.forEach((material) => material.dispose());
      traceTarget.dispose();
      titleMesh.geometry.dispose();
      titleMaterial.dispose();
      fishGeometry.dispose();
      fishMaterial.dispose();
      backgroundTexture.dispose();
      Object.values(titleDesktopTextures).forEach((texture) => texture.dispose());
      Object.values(titleMobileTextures).forEach((texture) => texture.dispose());
      brushTexture.dispose();
      particleTexture.dispose();
      lineDotTexture.dispose();
      bottomMarkTexture.dispose();
      bottomLogoTexture.dispose();
      bottomRingTexture.dispose();
      fishTextureA.dispose();
      fishTextureB.dispose();
      noiseTexture.dispose();
      renderer.dispose();
    },
  };
}
