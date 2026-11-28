"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import {
  mapPointerToFaceTargets,
  normalizeCenteredPointer,
  smoothEyeRotation,
  smoothHeadInput,
  smoothNeckRotation,
  smoothScalar,
} from "./faceAnimationMath";
import { createHomunculusBackdrop } from "./createHomunculusBackdrop";
import type { VoiceRuntimeState } from "./voiceCues";
import styles from "./WebGLFace.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";
const DEG_TO_RAD = Math.PI / 180;
const TRAIL_POINT_COUNT = 24;
const AMBIENT_REVEAL_COUNT = 4;
const VOICE_LINE_POINT_COUNT = 67;

const POST_VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BLUR_FRAGMENT_SHADER = `
uniform sampler2D sceneTex;
uniform vec2 direction;
varying vec2 vUv;

void main() {
  vec4 sum = texture2D(sceneTex, vUv) * 0.1964825501511404;
  sum += texture2D(sceneTex, vUv + direction * 1.411764705882353) * 0.2969069646728344;
  sum += texture2D(sceneTex, vUv - direction * 1.411764705882353) * 0.2969069646728344;
  sum += texture2D(sceneTex, vUv + direction * 3.2941176470588234) * 0.09447039785044732;
  sum += texture2D(sceneTex, vUv - direction * 3.2941176470588234) * 0.09447039785044732;
  sum += texture2D(sceneTex, vUv + direction * 5.176470588235294) * 0.010381362401148057;
  sum += texture2D(sceneTex, vUv - direction * 5.176470588235294) * 0.010381362401148057;
  gl_FragColor = sum;
}`;

const VOICE_LINE_VERTEX_SHADER = `
varying vec2 vScreenUv;
varying float vLineX;
void main() {
  vec4 clipPosition = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clipPosition;
  vScreenUv = clipPosition.xy / max(clipPosition.w, 0.0001) * 0.5 + 0.5;
  vLineX = position.x;
}`;

const VOICE_LINE_FRAGMENT_SHADER = `
uniform float lineOpacity;
varying vec2 vScreenUv;
varying float vLineX;
void main() {
  vec2 portraitDelta = (vScreenUv - vec2(0.5, 0.51)) / vec2(0.22, 0.48);
  float portraitFade = smoothstep(0.76, 1.22, length(portraitDelta));
  float edgeFade = smoothstep(-1.0, -0.82, vLineX) * (1.0 - smoothstep(0.82, 1.0, vLineX));
  float alpha = lineOpacity * portraitFade * edgeFade;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(vec3(0.93), alpha);
}`;

const POST_FRAGMENT_SHADER = `
uniform sampler2D sceneTex;
uniform sampler2D blurTex;
uniform sampler2D blockTex;
uniform sampler2D brushTex;
uniform sampler2D noiseTex;
uniform sampler2D voiceTex;
uniform sampler2D voiceMaskTex;
uniform vec2 patternRepeats;
uniform vec4 trail[${TRAIL_POINT_COUNT}];
uniform float trailEnabled;
uniform float time;
uniform float voiceAlpha;
uniform float voiceTime;
uniform float voiceStrength;
varying vec2 vUv;

void main() {
  float trailMask = 0.0;
  for (int i = 0; i < ${TRAIL_POINT_COUNT}; i++) {
    vec4 point = trail[i];
    float radius = 0.0625 * point.w;
    vec2 brushUv = (vUv - point.xy) / max(radius * 2.0, 0.0001) + 0.5;
    float inside = step(0.0, brushUv.x) * step(brushUv.x, 1.0) * step(0.0, brushUv.y) * step(brushUv.y, 1.0);
    float stamp = texture2D(brushTex, clamp(brushUv, 0.0, 1.0)).a * inside;
    trailMask = max(trailMask, stamp * point.z);
  }

  vec3 block = texture2D(blockTex, vUv * patternRepeats).rgb;
  vec2 voicePoint = -1.0 + 2.0 * vUv;
  float voiceDistance = sin(-voiceTime + length(voicePoint * 15.0));
  vec2 voiceUv = clamp(vUv + voiceStrength * vec2(voiceDistance), vec2(0.001), vec2(0.999));
  vec3 voiceWave = texture2D(voiceTex, voiceUv).rgb;
  float voiceMask = 1.0 - texture2D(voiceMaskTex, vUv).a;
  vec2 portraitDelta = (vUv - vec2(0.5, 0.51)) / vec2(0.22, 0.48);
  float portraitGuard = smoothstep(0.72, 1.18, length(portraitDelta));
  float portraitFeather = portraitGuard;
  vec3 pointerEffect = block * trailMask * 0.4 * trailEnabled;
  vec3 voiceEffect = voiceWave * voiceMask * voiceAlpha * portraitFeather * 0.30;
  vec3 effect = pointerEffect + voiceEffect;
  float redShift = effect.r * 0.016;
  float greenShift = effect.r * 0.0096;
  float blueShift = effect.r * 0.0048;
  vec2 wave = vec2(sin((effect.r + effect.b) * 0.004), 0.0);
  vec2 sampleUv = clamp(vUv + wave, vec2(0.001), vec2(0.999));
  float red = texture2D(sceneTex, clamp(sampleUv + vec2(redShift, 0.0), vec2(0.001), vec2(0.999))).r;
  float green = texture2D(sceneTex, clamp(sampleUv + vec2(greenShift, 0.0), vec2(0.001), vec2(0.999))).g;
  float blue = texture2D(sceneTex, clamp(sampleUv + vec2(blueShift, 0.0), vec2(0.001), vec2(0.999))).b;
  vec3 sharpColor = vec3(red, green, blue);
  vec3 blurColor = texture2D(blurTex, sampleUv + vec2(redShift, 0.0)).rgb;
  float blurAmount = clamp(abs(vUv.y - 0.5) * 2.5, 0.0, 1.0);
  vec3 displayColor = mix(sharpColor, blurColor, blurAmount);
  vec2 noiseUv = fract(vUv * vec2(2.0, 1.35) + vec2(fract(time * 0.013), fract(time * 0.009)));
  vec2 noiseStep = vec2(0.0035, 0.005);
  float noiseValue = texture2D(noiseTex, noiseUv + noiseStep * vec2(-1.0, -1.0)).r;
  noiseValue += texture2D(noiseTex, noiseUv + noiseStep * vec2(1.0, -1.0)).r;
  noiseValue += texture2D(noiseTex, noiseUv + noiseStep * vec2(-1.0, 1.0)).r;
  noiseValue += texture2D(noiseTex, noiseUv + noiseStep * vec2(1.0, 1.0)).r;
  displayColor = max(displayColor + effect * 0.45 - vec3(noiseValue * 0.00625), vec3(0.0));
  gl_FragColor = vec4(displayColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

type TrailStamp = {
  x: number;
  y: number;
  bornAt: number;
};

type AmbientReveal = {
  x: number;
  y: number;
  bornAt: number;
  duration: number;
  radius: number;
  strength: number;
};

type WebGLFaceProps = {
  containerRef: RefObject<HTMLElement | null>;
  morphing: boolean;
  voiceRuntimeRef: RefObject<VoiceRuntimeState>;
};

type EyeTextureController = {
  texture: THREE.CanvasTexture;
  draw: (redAlpha: number, rotation: number) => void;
};

type MouthRig = {
  lower: THREE.Object3D;
  upper: THREE.Object3D;
  left: THREE.Object3D | null;
  right: THREE.Object3D | null;
  cheekLeft: THREE.Object3D | null;
  cheekRight: THREE.Object3D | null;
};

type MouthPose = {
  lowerX: number;
  upperX: number;
  cornerX: number;
  cornerY: number;
  cornerZ: number;
  cheekY: number;
};

const MOUTH_POSES: MouthPose[] = [
  { lowerX: -2.7, upperX: 1.5, cornerX: .1, cornerY: -.1, cornerZ: -.1, cheekY: -.1 },
  { lowerX: -1.5, upperX: 1.5, cornerX: .15, cornerY: -.3, cornerZ: -.1, cheekY: -.1 },
  { lowerX: -2.6, upperX: 1.5, cornerX: .3, cornerY: -.1, cornerZ: -.1, cheekY: 0 },
  { lowerX: -1.6, upperX: 1.2, cornerX: .3, cornerY: -.1, cornerZ: -.1, cheekY: 0 },
];

const MOUTH_NEUTRAL: MouthPose = {
  lowerX: .2,
  upperX: -.2,
  cornerX: 0,
  cornerY: -.2,
  cornerZ: -.1,
  cheekY: 0,
};

type Rig = {
  neck: THREE.Object3D;
  eyeLeft: THREE.Object3D;
  eyeRight: THREE.Object3D;
  eyelidLeftTop: THREE.Object3D;
  eyelidLeftUnder: THREE.Object3D;
  eyelidRightTop: THREE.Object3D;
  eyelidRightUnder: THREE.Object3D;
  socketLeft: THREE.Object3D | null;
  socketRight: THREE.Object3D | null;
  browLeft: THREE.Object3D | null;
  browRight: THREE.Object3D | null;
};

type BlinkBasis = {
  leftTop: number;
  leftUnder: number;
  rightTop: number;
  rightUnder: number;
  socketLeftZ: number;
  socketRightZ: number;
  browLeftZ: number;
  browRightZ: number;
};

function requireNode(root: THREE.Object3D, name: string): THREE.Object3D {
  const node = root.getObjectByName(name);
  if (!node) throw new Error(`Homunculus rig node is missing: ${name}`);
  return node;
}

function getRig(root: THREE.Object3D): Rig {
  return {
    neck: requireNode(root, "neck_top"),
    eyeLeft: requireNode(root, "leftEyeCenter"),
    eyeRight: requireNode(root, "rightEyeCenter"),
    eyelidLeftTop: requireNode(root, "lefftEye_top"),
    eyelidLeftUnder: requireNode(root, "lefftEye_under"),
    eyelidRightTop: requireNode(root, "rightEye_top"),
    eyelidRightUnder: requireNode(root, "rightEye_under"),
    socketLeft: root.getObjectByName("leftEye_ganka") ?? null,
    socketRight: root.getObjectByName("rightEye_ganka") ?? null,
    browLeft: root.getObjectByName("leftEye_mayu") ?? null,
    browRight: root.getObjectByName("rightEye_mayu") ?? null,
  };
}

function getMouthRig(root: THREE.Object3D): MouthRig {
  return {
    lower: requireNode(root, "mouth2"),
    upper: requireNode(root, "mouth3"),
    left: root.getObjectByName("mouth1_left") ?? null,
    right: root.getObjectByName("mouth1_right") ?? null,
    cheekLeft: root.getObjectByName("leftHoho") ?? null,
    cheekRight: root.getObjectByName("rightHoho") ?? null,
  };
}

function setTextureDefaults(texture: THREE.Texture): void {
  // These are external TextureLoader assets in the source site, not GLTF-embedded
  // textures. Keep Three's default vertical flip so their authored UVs line up.
  texture.flipY = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load ${source}`));
    image.src = source;
  });
}

async function createEyeTexture(): Promise<EyeTextureController> {
  const [sclera, iris, redIris] = await Promise.all([
    loadImage(`${ASSET_ROOT}/textures/eye_diffuse.jpg`),
    loadImage(`${ASSET_ROOT}/textures/hitomi.png`),
    loadImage(`${ASSET_ROOT}/textures/hitomi_red.png`),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 400;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create the Homunculus eye texture");
  const texture = new THREE.CanvasTexture(canvas);
  setTextureDefaults(texture);
  const draw = (redAlpha: number, rotation: number) => {
    context.clearRect(0, 0, 400, 400);
    context.drawImage(sclera, 0, 0, 400, 400);
    context.save();
    context.translate(200, 200);
    context.rotate(Math.PI);
    context.drawImage(iris, -56.25, -56.25, 112.5, 112.5);
    if (redAlpha > .001) {
      context.globalAlpha = redAlpha;
      context.rotate(rotation);
      context.drawImage(redIris, -56.25, -56.25, 112.5, 112.5);
    }
    context.restore();
    texture.needsUpdate = true;
  };
  draw(0, 0);
  return { texture, draw };
}

function replaceMaterial(root: THREE.Object3D, material: THREE.Material): void {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.material = material;
      object.frustumCulled = false;
      object.castShadow = false;
      object.receiveShadow = false;
    }
  });
}

function easeOutCubic(value: number): number {
  return 1 - Math.pow(1 - THREE.MathUtils.clamp(value, 0, 1), 3);
}

function disposeScene(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => material.dispose());
  });
}

export function WebGLFace({ containerRef, morphing, voiceRuntimeRef }: WebGLFaceProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const morphingRef = useRef(morphing);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    morphingRef.current = morphing;
  }, [morphing]);

  useEffect(() => {
    const mount = mountRef.current;
    const container = containerRef.current;
    if (!mount || !container) return;

    let disposed = false;
    let animationFrame = 0;
    let frameCount = 0;
    const pointer = { x: 0, y: 0 };
    const trailStamps: TrailStamp[] = [];
    const trailUniforms = Array.from({ length: TRAIL_POINT_COUNT }, () => new THREE.Vector4(-10, -10, 0, 0));
    const ambientReveals: AmbientReveal[] = [];
    const ambientRevealUniforms = Array.from({ length: AMBIENT_REVEAL_COUNT }, () => new THREE.Vector4(-10, -10, 0, 0));
    let lastTrailX = Number.NaN;
    let lastTrailY = Number.NaN;
    let lastTrailTime = 0;
    const loader = new GLTFLoader();
    const textureLoader = new THREE.TextureLoader();
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.setClearColor(0x111111, 1);
    renderer.domElement.className = styles.canvas;
    renderer.domElement.setAttribute("aria-hidden", "true");
    mount.prepend(renderer.domElement);

    const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
      depthBuffer: true,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const blurTargetA = new THREE.WebGLRenderTarget(1, 1, {
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const blurTargetB = new THREE.WebGLRenderTarget(1, 1, {
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const postScene = new THREE.Scene();
    const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const blurMaterial = new THREE.ShaderMaterial({
      vertexShader: POST_VERTEX_SHADER,
      fragmentShader: BLUR_FRAGMENT_SHADER,
      uniforms: {
        sceneTex: { value: renderTarget.texture },
        direction: { value: new THREE.Vector2(.0015, 0) },
      },
      depthTest: false,
      depthWrite: false,
    });
    const blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMaterial);
    const blurScene = new THREE.Scene();
    blurScene.add(blurQuad);
    const postMaterial = new THREE.ShaderMaterial({
      vertexShader: POST_VERTEX_SHADER,
      fragmentShader: POST_FRAGMENT_SHADER,
      uniforms: {
        sceneTex: { value: renderTarget.texture },
        blurTex: { value: blurTargetB.texture },
        blockTex: { value: null },
        brushTex: { value: null },
        noiseTex: { value: null },
        voiceTex: { value: null },
        voiceMaskTex: { value: null },
        patternRepeats: { value: new THREE.Vector2(1, 1) },
        trail: { value: trailUniforms },
        trailEnabled: { value: 1 },
        time: { value: 0 },
        voiceAlpha: { value: 0 },
        voiceTime: { value: 0 },
        voiceStrength: { value: .04 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMaterial);
    postScene.add(postQuad);
    const voiceLineDefinitions = [
      { amplitude: .050, baseline: -.012, frequency: .56, speed: 1.15, opacity: .72, binOffset: 0 },
      { amplitude: .034, baseline: -.004, frequency: .81, speed: -.82, opacity: .48, binOffset: 9 },
      { amplitude: .024, baseline: .007, frequency: 1.13, speed: .61, opacity: .34, binOffset: 17 },
      { amplitude: .016, baseline: .016, frequency: 1.52, speed: -1.36, opacity: .24, binOffset: 27 },
    ];
    const voiceLineLayers = voiceLineDefinitions.map((definition, layerIndex) => {
      const positions = new Float32Array(VOICE_LINE_POINT_COUNT * 3);
      for (let index = 0; index < VOICE_LINE_POINT_COUNT; index += 1) {
        positions[index * 3] = -1 + (index / (VOICE_LINE_POINT_COUNT - 1)) * 2;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
      const material = new THREE.ShaderMaterial({
        vertexShader: VOICE_LINE_VERTEX_SHADER,
        fragmentShader: VOICE_LINE_FRAGMENT_SHADER,
        uniforms: { lineOpacity: { value: 0 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const line = new THREE.Line(geometry, material);
      line.renderOrder = 20 + layerIndex;
      postScene.add(line);
      return { definition, geometry, material, positions };
    });

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111111);
    const camera = new THREE.PerspectiveCamera(36, 1, .1, 30000);
    camera.position.set(0, 0, 2190);

    const backdrop = createHomunculusBackdrop(textureLoader);
    backdrop.group.position.z = -600;
    scene.add(backdrop.group);

    const backgroundSphere = new THREE.Mesh(
      new THREE.SphereGeometry(4000, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x181818, side: THREE.BackSide, depthTest: false }),
    );
    backgroundSphere.renderOrder = -100;
    scene.add(backgroundSphere);

    const entranceRoot = new THREE.Group();
    entranceRoot.rotation.x = -80 * DEG_TO_RAD;
    entranceRoot.position.y = 150;
    scene.add(entranceRoot);

    const modelGroup = new THREE.Group();
    modelGroup.scale.setScalar(22);
    modelGroup.position.y = -425;
    entranceRoot.add(modelGroup);

    const keyLight = new THREE.DirectionalLight(0xffffff, 4);
    keyLight.position.set(1400, 1000, 2000);
    entranceRoot.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x555555, 2.5);
    fillLight.position.set(-1000, -1000, 1000);
    entranceRoot.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xcccccc, .8);
    rimLight.position.set(-900, 500, -2000);
    entranceRoot.add(rimLight);

    const onFocusMove = (clientX: number, clientY: number) => {
      const bounds = container.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1;
      pointer.y = ((clientY - bounds.top) / bounds.height) * 2 - 1;
      const now = performance.now() / 1000;
      const moved = Number.isNaN(lastTrailX) || Math.hypot(clientX - lastTrailX, clientY - lastTrailY) >= 3;
      if (moved && now - lastTrailTime >= .028) {
        trailStamps.push({
          x: THREE.MathUtils.clamp((clientX - bounds.left) / bounds.width, 0, 1),
          y: THREE.MathUtils.clamp(1 - (clientY - bounds.top) / bounds.height, 0, 1),
          bornAt: now,
        });
        if (trailStamps.length > TRAIL_POINT_COUNT) trailStamps.shift();
        lastTrailX = clientX;
        lastTrailY = clientY;
        lastTrailTime = now;
      }
    };
    const onPointerMove = (event: PointerEvent) => onFocusMove(event.clientX, event.clientY);
    const onMouseMove = (event: MouseEvent) => onFocusMove(event.clientX, event.clientY);
    const onPointerLeave = () => {
      pointer.x = 0;
      pointer.y = 0;
    };
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) onFocusMove(touch.clientX, touch.clientY);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onPointerLeave);
    container.addEventListener("touchstart", onTouchMove, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: true });

    const onResize = () => {
      const width = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      renderer.setSize(width, height, false);
      const drawingBufferSize = renderer.getDrawingBufferSize(new THREE.Vector2());
      renderTarget.setSize(drawingBufferSize.x, drawingBufferSize.y);
      blurTargetA.setSize(Math.max(1, Math.round(drawingBufferSize.x * .75)), Math.max(1, Math.round(drawingBufferSize.y * .75)));
      blurTargetB.setSize(Math.max(1, Math.round(drawingBufferSize.x * .75)), Math.max(1, Math.round(drawingBufferSize.y * .75)));
      const blurStep = .0015 * (1920 / width);
      blurMaterial.uniforms.direction.value.set(blurStep, 0);
      // The original block pass renders at half viewport resolution.
      postMaterial.uniforms.patternRepeats.value.set(width / 56, height / 136);
      camera.aspect = width / height;
      camera.fov = width <= 600 ? 39 : 36;
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);
    onResize();

    const clock = new THREE.Clock();
    const startTime = performance.now() / 1000;

    Promise.all([
      loader.loadAsync(`${ASSET_ROOT}/models/face.glb`),
      loader.loadAsync(`${ASSET_ROOT}/models/eye.glb`),
      loader.loadAsync(`${ASSET_ROOT}/models/tooth.glb`),
      loader.loadAsync(`${ASSET_ROOT}/models/outline8.glb`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/diffuse.webp`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/diffuseCol.webp`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/face_mask.png`),
      createEyeTexture(),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/tooth.webp`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/face_shadow.webp`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/top_block.webp`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/s2burash.webp`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/outline.png`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/sand.webp`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/wave.webp`),
      textureLoader.loadAsync(`${ASSET_ROOT}/textures/wave_mask.png`),
    ]).then(([faceGltf, eyeGltf, toothGltf, outlineGltf, faceTexture, faceColorTexture, faceMaskTexture, eyeTextureController, toothTexture, shadowTexture, blockTexture, brushTexture, outlineTexture, noiseTexture, voiceTexture, voiceMaskTexture]) => {
      if (disposed) return;
      setTextureDefaults(faceTexture);
      setTextureDefaults(faceColorTexture);
      setTextureDefaults(faceMaskTexture);
      faceMaskTexture.colorSpace = THREE.NoColorSpace;
      setTextureDefaults(toothTexture);
      setTextureDefaults(shadowTexture);
      setTextureDefaults(blockTexture);
      blockTexture.colorSpace = THREE.NoColorSpace;
      blockTexture.minFilter = THREE.LinearFilter;
      blockTexture.magFilter = THREE.LinearFilter;
      postMaterial.uniforms.blockTex.value = blockTexture;
      setTextureDefaults(brushTexture);
      brushTexture.colorSpace = THREE.NoColorSpace;
      postMaterial.uniforms.brushTex.value = brushTexture;
      setTextureDefaults(outlineTexture);
      outlineTexture.colorSpace = THREE.NoColorSpace;
      setTextureDefaults(noiseTexture);
      noiseTexture.colorSpace = THREE.NoColorSpace;
      postMaterial.uniforms.noiseTex.value = noiseTexture;
      setTextureDefaults(voiceTexture);
      voiceTexture.colorSpace = THREE.NoColorSpace;
      postMaterial.uniforms.voiceTex.value = voiceTexture;
      setTextureDefaults(voiceMaskTexture);
      voiceMaskTexture.colorSpace = THREE.NoColorSpace;
      postMaterial.uniforms.voiceMaskTex.value = voiceMaskTexture;

      const faceEffectUniforms = {
        uTexCol: { value: faceColorTexture },
        uMaskTex: { value: faceMaskTexture },
        uTime: { value: 0 },
        uStrength: { value: .04 },
        uShift: { value: new THREE.Vector2(0, 0) },
      };

      const faceMaterial = new THREE.MeshStandardMaterial({
        map: faceTexture,
        color: 0xffffff,
        roughness: .56,
        metalness: .22,
        transparent: true,
        alphaTest: .001,
      });
      faceMaterial.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, faceEffectUniforms);
        shader.fragmentShader = `
uniform sampler2D uTexCol;
uniform sampler2D uMaskTex;
uniform float uTime;
uniform float uStrength;
uniform vec2 uShift;
${shader.fragmentShader}`;
        shader.fragmentShader = shader.fragmentShader.replace(
          "void main() {",
          `void main() {
  vec4 homunculusColor = texture2D(uTexCol, vMapUv);
  vec2 homunculusWaveUv = vMapUv + uShift;
  vec2 homunculusPoint = -1.0 + 2.0 * vMapUv;
  float homunculusDistance = sin(-uTime + length(homunculusPoint * 20.0));
  vec2 homunculusMaskUv = homunculusWaveUv + uStrength * vec2(homunculusDistance, homunculusDistance * 0.2);
  float homunculusMask = texture2D(uMaskTex, homunculusMaskUv).r;`,
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `outgoingLight = mix(outgoingLight, outgoingLight * 0.80 + homunculusColor.rgb, homunculusMask * 0.88);
  #include <opaque_fragment>`,
        );
      };
      faceMaterial.customProgramCacheKey = () => "homunculus-face-mask-v1";
      const eyeMaterial = new THREE.MeshStandardMaterial({
        map: eyeTextureController.texture,
        color: 0xffffff,
        roughness: .2,
        metalness: .1,
      });
      const toothMaterial = new THREE.MeshStandardMaterial({
        map: toothTexture,
        color: 0xffffff,
        roughness: 1,
        metalness: .6,
        transparent: true,
      });
      const outlineTrailEnabled = { value: 1 };
      const outlineMaterial = new THREE.MeshBasicMaterial({
        alphaMap: outlineTexture,
        color: 0xc7cbcf,
        wireframe: true,
        transparent: true,
        opacity: .38,
        depthTest: false,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      outlineMaterial.onBeforeCompile = (shader) => {
        shader.uniforms.outlineTrail = { value: trailUniforms };
        shader.uniforms.outlineAmbient = { value: ambientRevealUniforms };
        shader.uniforms.outlineBrushTexture = { value: brushTexture };
        shader.uniforms.outlineTrailEnabled = outlineTrailEnabled;
        shader.vertexShader = `varying vec2 vOutlineScreenUv;\n${shader.vertexShader}`;
        shader.vertexShader = shader.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
  vOutlineScreenUv = gl_Position.xy / max(gl_Position.w, 0.0001) * 0.5 + 0.5;`,
        );
        shader.fragmentShader = `
uniform vec4 outlineTrail[${TRAIL_POINT_COUNT}];
uniform vec4 outlineAmbient[${AMBIENT_REVEAL_COUNT}];
uniform sampler2D outlineBrushTexture;
uniform float outlineTrailEnabled;
varying vec2 vOutlineScreenUv;
${shader.fragmentShader}`;
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <alphamap_fragment>",
          `#ifdef USE_ALPHAMAP
  float outlineTrailMask = 0.0;
  for (int i = 0; i < ${TRAIL_POINT_COUNT}; i++) {
    vec4 point = outlineTrail[i];
    float radius = 0.0625 * point.w;
    vec2 stampDelta = vOutlineScreenUv - point.xy;
    float normalizedRadius = length(stampDelta) / max(radius, 0.0001);
    vec2 brushUv = stampDelta / max(radius * 2.0, 0.0001) + 0.5;
    float inside = step(0.0, brushUv.x) * step(brushUv.x, 1.0)
      * step(0.0, brushUv.y) * step(brushUv.y, 1.0);
    float brushAlpha = texture2D(outlineBrushTexture, clamp(brushUv, 0.0, 1.0)).a;
    float radialFeather = 1.0 - smoothstep(0.60, 1.0, normalizedRadius);
    outlineTrailMask = max(outlineTrailMask, brushAlpha * radialFeather * inside * point.z);
  }
  for (int i = 0; i < ${AMBIENT_REVEAL_COUNT}; i++) {
    vec4 pulse = outlineAmbient[i];
    vec2 pulseDelta = vOutlineScreenUv - pulse.xy;
    float normalizedRadius = length(pulseDelta) / max(pulse.w, 0.0001);
    vec2 brushUv = pulseDelta / max(pulse.w * 2.0, 0.0001) + 0.5;
    float inside = step(0.0, brushUv.x) * step(brushUv.x, 1.0)
      * step(0.0, brushUv.y) * step(brushUv.y, 1.0);
    float brushAlpha = texture2D(outlineBrushTexture, clamp(brushUv, 0.0, 1.0)).a;
    float radialFeather = 1.0 - smoothstep(0.52, 1.0, normalizedRadius);
    outlineTrailMask = max(outlineTrailMask, brushAlpha * radialFeather * inside * pulse.z);
  }
  float authoredVariation = smoothstep(0.004, 0.12, texture2D(alphaMap, vAlphaMapUv).g);
  diffuseColor.a *= outlineTrailMask * authoredVariation * outlineTrailEnabled;
#endif`,
        );
      };
      outlineMaterial.customProgramCacheKey = () => "homunculus-outline-trail-reveal-v3";
      replaceMaterial(faceGltf.scene, faceMaterial);
      replaceMaterial(eyeGltf.scene, eyeMaterial);
      replaceMaterial(toothGltf.scene, toothMaterial);
      replaceMaterial(outlineGltf.scene, outlineMaterial);
      outlineGltf.scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.renderOrder = 15;
        const index = object.geometry.getIndex();
        if (!index || index.count < 6) return;
        const sparseIndex: number[] = [];
        for (let offset = 0; offset + 2 < index.count; offset += 6) {
          sparseIndex.push(index.getX(offset), index.getX(offset + 1), index.getX(offset + 2));
        }
        object.geometry.setIndex(sparseIndex);
      });
      modelGroup.add(faceGltf.scene, eyeGltf.scene, toothGltf.scene, outlineGltf.scene);

      const shadowMaterial = new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
      });
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(800, 940), shadowMaterial);
      shadow.position.z = -500;
      shadow.scale.set(1.4, 1.2, 1);
      scene.add(shadow);

      const faceRig = getRig(faceGltf.scene);
      const eyeRig = getRig(eyeGltf.scene);
      const mouthRig = getMouthRig(faceGltf.scene);
      const toothNeck = requireNode(toothGltf.scene, "neck_top");
      const outlineNeck = requireNode(outlineGltf.scene, "neck_top");
      const neckBase = faceRig.neck.rotation.clone();
      const eyeLeftBase = eyeRig.eyeLeft.rotation.clone();
      const eyeRightBase = eyeRig.eyeRight.rotation.clone();
      const blinkBasis: BlinkBasis = {
        leftTop: faceRig.eyelidLeftTop.rotation.x - 5 * DEG_TO_RAD,
        leftUnder: faceRig.eyelidLeftUnder.rotation.x,
        rightTop: faceRig.eyelidRightTop.rotation.x - 4 * DEG_TO_RAD,
        rightUnder: faceRig.eyelidRightUnder.rotation.x,
        socketLeftZ: faceRig.socketLeft?.position.z ?? 0,
        socketRightZ: faceRig.socketRight?.position.z ?? 0,
        browLeftZ: faceRig.browLeft?.position.z ?? 0,
        browRightZ: faceRig.browRight?.position.z ?? 0,
      };
      faceRig.eyelidLeftTop.rotation.x = blinkBasis.leftTop;
      faceRig.eyelidRightTop.rotation.x = blinkBasis.rightTop;
      const mouthBasis = {
        lowerX: mouthRig.lower.rotation.x,
        upperX: mouthRig.upper.rotation.x,
        left: mouthRig.left?.position.clone() ?? null,
        right: mouthRig.right?.position.clone() ?? null,
        cheekLeftY: mouthRig.cheekLeft?.position.y ?? 0,
        cheekRightY: mouthRig.cheekRight?.position.y ?? 0,
      };
      const followerRoots = [eyeGltf.scene, toothGltf.scene, outlineGltf.scene];
      const mouthNodeNames = ["mouth2", "mouth3", "mouth1_left", "mouth1_right", "leftHoho", "rightHoho"];
      const syncMouthFollowers = () => {
        for (const name of mouthNodeNames) {
          const source = faceGltf.scene.getObjectByName(name);
          if (!source) continue;
          for (const root of followerRoots) {
            const target = root.getObjectByName(name);
            if (!target) continue;
            target.position.copy(source.position);
            target.rotation.copy(source.rotation);
            target.scale.copy(source.scale);
          }
        }
      };

      let neckInputX = 0;
      let neckInputY = 0;
      let neckYaw = neckBase.y;
      let neckPitch = neckBase.x;
      let neckRoll = neckBase.z;
      let targetRoll = neckBase.z;
      let eyeYaw = eyeLeftBase.y;
      let eyePitch = eyeLeftBase.x;
      let nextRoll = 1.5;
      let nextBlink = 1.2 + Math.random() * 2.2;
      let blinkStart = -1;
      let blinkCount = 1;
      let blinkIndex = 0;
      let partialBlink = false;
      let nextAmbientReveal = 2.15;
      const currentMouthPose: MouthPose = { ...MOUTH_NEUTRAL };
      let targetMouthPose: MouthPose = { ...MOUTH_NEUTRAL };
      let nextMouthChange = 0;
      let mouthOpen = false;
      let voiceWasActive = false;
      let voiceStartedAt = 0;
      let voiceAlpha = 0;
      let voiceTime = 0;
      let voiceLineOpacity = 0;
      let redIrisAlpha = 0;
      let redIrisRotation = 0;

      const animate = () => {
        if (disposed) return;
        const delta = Math.min(clock.getDelta(), .05);
        const elapsed = performance.now() / 1000 - startTime;
        const entrance = easeOutCubic(elapsed / 3);
        camera.position.z = THREE.MathUtils.lerp(2190, 790, entrance);
        entranceRoot.rotation.x = THREE.MathUtils.lerp(-80 * DEG_TO_RAD, 0, entrance);
        entranceRoot.position.y = THREE.MathUtils.lerp(150, 0, entrance);

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        backdrop.update(delta, elapsed, reducedMotion);
        const normalized = normalizeCenteredPointer(pointer.x, pointer.y);
        neckInputX = smoothHeadInput(neckInputX, normalized.screenX, delta);
        neckInputY = smoothHeadInput(neckInputY, normalized.screenYDown, delta);
        const targets = mapPointerToFaceTargets({ screenX: neckInputX, screenYDown: neckInputY });
        const eyeTargets = mapPointerToFaceTargets(normalized);

        neckYaw = smoothNeckRotation(neckYaw, neckBase.y + targets.headYawDeg * DEG_TO_RAD, delta);
        neckPitch = smoothNeckRotation(neckPitch, neckBase.x + targets.headPitchDownDeg * DEG_TO_RAD, delta);
        if (!reducedMotion && elapsed >= nextRoll) {
          targetRoll = neckBase.z + (Math.random() < .3 ? 0 : (Math.random() * 2 - 1) * 4 * DEG_TO_RAD);
          nextRoll = elapsed + 1 + Math.random() * 3;
        }
        neckRoll = smoothScalar(neckRoll, reducedMotion ? neckBase.z : targetRoll, .012, delta);
        faceRig.neck.rotation.set(neckPitch, neckYaw, neckRoll);
        eyeRig.neck.rotation.copy(faceRig.neck.rotation);
        toothNeck.rotation.copy(faceRig.neck.rotation);
        outlineNeck.rotation.copy(faceRig.neck.rotation);

        eyeYaw = smoothEyeRotation(eyeYaw, eyeLeftBase.y + eyeTargets.eyeYawDeg * DEG_TO_RAD, delta);
        eyePitch = smoothEyeRotation(eyePitch, eyeLeftBase.x + eyeTargets.eyePitchDownDeg * DEG_TO_RAD, delta);
        eyeRig.eyeLeft.rotation.set(eyePitch, eyeYaw, eyeLeftBase.z);
        eyeRig.eyeRight.rotation.set(
          eyeRightBase.x + (eyePitch - eyeLeftBase.x),
          eyeRightBase.y + (eyeYaw - eyeLeftBase.y),
          eyeRightBase.z,
        );

        if (!reducedMotion && blinkStart < 0 && elapsed >= nextBlink) {
          blinkStart = elapsed;
          blinkIndex += 1;
          blinkCount = blinkIndex % 4 === 0 ? 3 : 1;
          partialBlink = Math.random() < .3;
        }
        let closure = 0;
        if (blinkStart >= 0) {
          const halfCycle = .28 * (partialBlink ? 1.3 : 1);
          const blinkDuration = halfCycle * 2;
          const gap = .065;
          const blinkElapsed = elapsed - blinkStart;
          const currentBlink = Math.floor(blinkElapsed / (blinkDuration + gap));
          const localTime = blinkElapsed - currentBlink * (blinkDuration + gap);
          if (currentBlink < blinkCount && localTime <= blinkDuration) closure = Math.sin(Math.PI * localTime / blinkDuration);
          if (currentBlink >= blinkCount) {
            blinkStart = -1;
            nextBlink = elapsed + 1 + Math.random() * 3;
          }
        }
        const topLeftClose = (partialBlink ? 6 : 28) * DEG_TO_RAD * closure;
        const topRightClose = (partialBlink ? 6 : 29) * DEG_TO_RAD * closure;
        const lowerClose = (partialBlink ? 3 : 6) * DEG_TO_RAD * closure;
        faceRig.eyelidLeftTop.rotation.x = blinkBasis.leftTop - topLeftClose;
        faceRig.eyelidRightTop.rotation.x = blinkBasis.rightTop - topRightClose;
        faceRig.eyelidLeftUnder.rotation.x = blinkBasis.leftUnder + lowerClose;
        faceRig.eyelidRightUnder.rotation.x = blinkBasis.rightUnder + lowerClose;
        if (faceRig.socketLeft) faceRig.socketLeft.position.z = blinkBasis.socketLeftZ + .06 * closure;
        if (faceRig.socketRight) faceRig.socketRight.position.z = blinkBasis.socketRightZ + .06 * closure;
        if (faceRig.browLeft) faceRig.browLeft.position.z = blinkBasis.browLeftZ - .06 * closure;
        if (faceRig.browRight) faceRig.browRight.position.z = blinkBasis.browRightZ - .06 * closure;

        const voiceRuntime = voiceRuntimeRef.current;
        const voiceActive = voiceRuntime?.active ?? false;
        const spectrum = voiceRuntime?.spectrum;
        if (voiceActive && voiceRuntime?.analyser && spectrum) {
          voiceRuntime.analyser.getByteFrequencyData(spectrum);
        } else if (spectrum) {
          spectrum.fill(0);
        }
        const voiceBin = spectrum?.[Math.min(20, Math.max(0, (spectrum.length ?? 1) - 1))] ?? 0;
        if (voiceActive && !voiceWasActive) {
          voiceStartedAt = elapsed;
          nextMouthChange = elapsed;
          mouthOpen = false;
        }
        voiceWasActive = voiceActive;

        if (voiceActive && elapsed >= nextMouthChange) {
          mouthOpen = !mouthOpen;
          targetMouthPose = mouthOpen
            ? MOUTH_POSES[Math.floor(Math.random() * MOUTH_POSES.length)]
            : MOUTH_NEUTRAL;
          nextMouthChange = elapsed + THREE.MathUtils.lerp(.1, .3, Math.random());
        } else if (!voiceActive) {
          targetMouthPose = MOUTH_NEUTRAL;
        }

        const mouthAmplitude = voiceBin > 30 ? 1.3 : voiceBin <= 0 ? .9 : 1;
        const mouthTargetScale = voiceActive ? mouthAmplitude : 0;
        currentMouthPose.lowerX = smoothScalar(currentMouthPose.lowerX, targetMouthPose.lowerX * mouthTargetScale, .065, delta);
        currentMouthPose.upperX = smoothScalar(currentMouthPose.upperX, targetMouthPose.upperX * mouthTargetScale, .065, delta);
        currentMouthPose.cornerX = smoothScalar(currentMouthPose.cornerX, targetMouthPose.cornerX * mouthTargetScale, .065, delta);
        currentMouthPose.cornerY = smoothScalar(currentMouthPose.cornerY, targetMouthPose.cornerY * mouthTargetScale, .065, delta);
        currentMouthPose.cornerZ = smoothScalar(currentMouthPose.cornerZ, targetMouthPose.cornerZ * mouthTargetScale, .065, delta);
        currentMouthPose.cheekY = smoothScalar(currentMouthPose.cheekY, targetMouthPose.cheekY * mouthTargetScale, .065, delta);
        mouthRig.lower.rotation.x = mouthBasis.lowerX + currentMouthPose.lowerX * DEG_TO_RAD;
        mouthRig.upper.rotation.x = mouthBasis.upperX + currentMouthPose.upperX * DEG_TO_RAD;
        if (mouthRig.left && mouthBasis.left) {
          mouthRig.left.position.set(
            mouthBasis.left.x + currentMouthPose.cornerX,
            mouthBasis.left.y + currentMouthPose.cornerY,
            mouthBasis.left.z + currentMouthPose.cornerZ,
          );
        }
        if (mouthRig.right && mouthBasis.right) {
          mouthRig.right.position.set(
            mouthBasis.right.x - currentMouthPose.cornerX,
            mouthBasis.right.y + currentMouthPose.cornerY,
            mouthBasis.right.z + currentMouthPose.cornerZ,
          );
        }
        if (mouthRig.cheekLeft) mouthRig.cheekLeft.position.y = mouthBasis.cheekLeftY + currentMouthPose.cheekY;
        if (mouthRig.cheekRight) mouthRig.cheekRight.position.y = mouthBasis.cheekRightY + currentMouthPose.cheekY;
        syncMouthFollowers();

        const voiceAlphaStep = delta / (voiceActive ? 1.2 : 1.5);
        voiceAlpha = THREE.MathUtils.clamp(voiceAlpha + (voiceActive ? voiceAlphaStep : -voiceAlphaStep), 0, 1);
        if (voiceActive) voiceTime += (.035 + voiceBin * .0012) * delta * 60;
        postMaterial.uniforms.voiceAlpha.value = voiceAlpha;
        postMaterial.uniforms.voiceTime.value = voiceTime;

        const lineTarget = voiceActive && elapsed - voiceStartedAt >= .3 ? (mount.clientWidth <= 1024 ? .46 : .36) : 0;
        voiceLineOpacity = THREE.MathUtils.clamp(
          voiceLineOpacity + (lineTarget > voiceLineOpacity ? delta / .7 : -delta),
          0,
          lineTarget || 1,
        );
        if (lineTarget > 0 && voiceLineOpacity > lineTarget) voiceLineOpacity = lineTarget;
        const lineBaseY = mount.clientWidth <= 800 ? -.86 : 0;
        voiceLineLayers.forEach(({ definition, geometry, material, positions }, layerIndex) => {
          material.uniforms.lineOpacity.value = voiceLineOpacity * definition.opacity;
          for (let index = 0; index < VOICE_LINE_POINT_COUNT; index += 1) {
            const spectrumLength = Math.max(1, spectrum?.length ?? 1);
            const binIndex = Math.min(
              spectrumLength - 1,
              (index * 5 + definition.binOffset) % spectrumLength,
            );
            const nextBinIndex = Math.min(spectrumLength - 1, binIndex + 3);
            const energy = (((spectrum?.[binIndex] ?? 0) * .72) + ((spectrum?.[nextBinIndex] ?? 0) * .28)) / 255;
            const carrier = Math.sin(index * definition.frequency + elapsed * definition.speed * 3.2 + layerIndex * 1.7);
            const detail = Math.sin(index * (definition.frequency * 2.37) - elapsed * definition.speed * 1.4) * .32;
            positions[index * 3 + 1] = lineBaseY
              + definition.baseline
              + (carrier + detail) * energy * definition.amplitude * voiceAlpha;
          }
          geometry.attributes.position.needsUpdate = true;
        });

        const redTarget = voiceActive ? Math.min(voiceBin * .017, 1) : 0;
        redIrisAlpha = smoothScalar(redIrisAlpha, redTarget, .07, delta);
        if (voiceActive) redIrisRotation += .08 * delta * 60;
        if (frameCount % 2 === 0) eyeTextureController.draw(redIrisAlpha, redIrisRotation);

        const breath = reducedMotion ? 0 : Math.sin(elapsed * .92) * .0025;
        modelGroup.scale.setScalar(22 * (1 + breath + (morphingRef.current ? .006 : 0)));
        keyLight.intensity = smoothScalar(keyLight.intensity, morphingRef.current ? 5.2 : 4, .08, delta);
        faceEffectUniforms.uTime.value += .03 * delta * 60;
        faceEffectUniforms.uShift.value.y += .005 * delta * 60;
        if (faceEffectUniforms.uShift.value.y > 1) faceEffectUniforms.uShift.value.y -= 2;
        outlineTexture.offset.x = (outlineTexture.offset.x + .0004 * delta * 60) % 1;
        outlineTexture.offset.y = (outlineTexture.offset.y + .0022 * delta * 60) % 1;

        const now = performance.now() / 1000;
        for (let index = trailStamps.length - 1; index >= 0; index -= 1) {
          if (now - trailStamps[index].bornAt > 1.5) trailStamps.splice(index, 1);
        }
        trailUniforms.forEach((uniform, index) => {
          const stamp = trailStamps[index];
          if (!stamp) {
            uniform.set(-10, -10, 0, 0);
            return;
          }
          const progress = THREE.MathUtils.clamp((now - stamp.bornAt) / 1.5, 0, 1);
          uniform.set(stamp.x, stamp.y, Math.pow(1 - progress, 1.35) * .9, THREE.MathUtils.lerp(.3, 2.1, easeOutCubic(progress)));
        });
        if (!reducedMotion && elapsed >= nextAmbientReveal) {
          ambientReveals.push({
            x: THREE.MathUtils.lerp(.34, .66, Math.random()),
            y: THREE.MathUtils.lerp(.2, .78, Math.random()),
            bornAt: elapsed,
            duration: THREE.MathUtils.lerp(1.8, 3, Math.random()),
            radius: THREE.MathUtils.lerp(.16, .27, Math.random()),
            strength: THREE.MathUtils.lerp(.62, .78, Math.random()),
          });
          if (ambientReveals.length > AMBIENT_REVEAL_COUNT) ambientReveals.shift();
          nextAmbientReveal = elapsed + THREE.MathUtils.lerp(.55, .95, Math.random());
        }
        for (let index = ambientReveals.length - 1; index >= 0; index -= 1) {
          if (elapsed - ambientReveals[index].bornAt > ambientReveals[index].duration) ambientReveals.splice(index, 1);
        }
        ambientRevealUniforms.forEach((uniform, index) => {
          const pulse = ambientReveals[index];
          if (!pulse || reducedMotion) {
            uniform.set(-10, -10, 0, 0);
            return;
          }
          const progress = THREE.MathUtils.clamp((elapsed - pulse.bornAt) / pulse.duration, 0, 1);
          const envelope = Math.pow(Math.sin(Math.PI * progress), 1.35) * pulse.strength;
          uniform.set(pulse.x, pulse.y, envelope, pulse.radius * THREE.MathUtils.lerp(.72, 1.18, easeOutCubic(progress)));
        });
        postMaterial.uniforms.trailEnabled.value = reducedMotion ? 0 : 1;
        postMaterial.uniforms.time.value = elapsed;
        outlineTrailEnabled.value = reducedMotion ? 0 : 1;

        renderer.setRenderTarget(renderTarget);
        renderer.render(scene, camera);
        const blurStep = .0015 * (1920 / Math.max(1, mount.clientWidth));
        blurMaterial.uniforms.sceneTex.value = renderTarget.texture;
        blurMaterial.uniforms.direction.value.set(blurStep, 0);
        renderer.setRenderTarget(blurTargetA);
        renderer.render(blurScene, postCamera);
        blurMaterial.uniforms.sceneTex.value = blurTargetA.texture;
        blurMaterial.uniforms.direction.value.set(0, blurStep * (mount.clientWidth / Math.max(1, mount.clientHeight)));
        renderer.setRenderTarget(blurTargetB);
        renderer.render(blurScene, postCamera);
        renderer.setRenderTarget(null);
        renderer.render(postScene, postCamera);
        frameCount += 1;
        if (frameCount % 8 === 0) {
          mount.dataset.eyeYaw = (eyeTargets.eyeYawDeg).toFixed(2);
          mount.dataset.eyePitch = (eyeTargets.eyePitchDownDeg).toFixed(2);
          mount.dataset.headYaw = (targets.headYawDeg).toFixed(2);
          mount.dataset.blink = closure > .45 ? "closed" : "open";
          mount.dataset.ambientMesh = String(ambientReveals.length);
          mount.dataset.glyphRotationTick = String(backdrop.group.userData.rotationTick ?? -1);
          mount.dataset.voiceActive = voiceActive ? "true" : "false";
          mount.dataset.voiceBin = String(voiceBin);
          mount.dataset.mouthPose = mouthOpen ? "vowel" : "neutral";
        }
        if (frameCount === 1) setIsReady(true);
        animationFrame = requestAnimationFrame(animate);
      };
      clock.start();
      animate();
    }).catch((error: unknown) => {
      if (!disposed) console.error("Homunculus WebGL face failed to load", error);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("mousemove", onMouseMove);
      document.documentElement.removeEventListener("mouseleave", onPointerLeave);
      container.removeEventListener("touchstart", onTouchMove);
      container.removeEventListener("touchmove", onTouchMove);
      backdrop.dispose();
      disposeScene(scene);
      postQuad.geometry.dispose();
      voiceLineLayers.forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
      blurQuad.geometry.dispose();
      postMaterial.dispose();
      blurMaterial.dispose();
      renderTarget.dispose();
      blurTargetA.dispose();
      blurTargetB.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [containerRef, voiceRuntimeRef]);

  return (
    <div className={styles.webglFace} data-ready={isReady} ref={mountRef} aria-hidden="true">
      <div className={styles.grain} />
      <div className={styles.vignette} />
    </div>
  );
}
