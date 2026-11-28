import * as THREE from "three";

const TEXTURE_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2/textures";
const SMALL_GLYPH_COUNT = 592 * 2;
const SMALL_ROTATIONS = [0, Math.PI * .5, Math.PI, Math.PI * 1.5, 0, 0] as const;
const COLUMN_X_AND_SCALE = [
  [-896, 1],
  [-640, 1],
  [-448, .5],
  [-192, 1.5],
  [153.6, 1.2],
  [409.6, .8],
  [576, .5],
  [672, .25],
  [864, 1.25],
] as const;
const COLUMN_UV_SPEEDS = [.001, .0016, .0009, .0012, .0008, .0018, .0006, .001, .0014] as const;

const ATLAS_VERTEX_SHADER = `
attribute vec3 instanceOffset;
attribute vec2 atlasCell;
attribute float instanceAlpha;
attribute float instanceRotation;
attribute float instanceSpeed;
attribute float instanceBlur;
uniform vec2 uAtlasGrid;
uniform float uTravel;
uniform float uVerticalSpan;
varying vec2 vAtlasUv;
varying vec2 vLocalUv;
varying float vInstanceAlpha;
varying float vInstanceBlur;

void main() {
  float cosine = cos(instanceRotation);
  float sine = sin(instanceRotation);
  vec2 rotated = mat2(cosine, -sine, sine, cosine) * position.xy;
  float wrappedY = mod(
    instanceOffset.y + uTravel * instanceSpeed + uVerticalSpan * 0.5,
    uVerticalSpan
  ) - uVerticalSpan * 0.5;
  vec3 transformed = vec3(
    rotated.x + instanceOffset.x,
    rotated.y + wrappedY,
    instanceOffset.z
  );
  vAtlasUv = (atlasCell + uv) / uAtlasGrid;
  vLocalUv = uv;
  vInstanceAlpha = instanceAlpha;
  vInstanceBlur = instanceBlur;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
}`;

const SMALL_ATLAS_FRAGMENT_SHADER = `
uniform sampler2D uAtlas;
uniform sampler2D uBlurAtlas;
uniform float uGroupOpacity;
varying vec2 vAtlasUv;
varying vec2 vLocalUv;
varying float vInstanceAlpha;
varying float vInstanceBlur;

void main() {
  vec4 crisp = texture2D(uAtlas, vAtlasUv);
  vec4 blurred = texture2D(uBlurAtlas, vAtlasUv);
  vec3 source = mix(crisp.rgb, blurred.rgb, vInstanceBlur);
  float alpha = mix(crisp.a, blurred.a, vInstanceBlur) * vInstanceAlpha * uGroupOpacity;
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(source, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const LARGE_ATLAS_FRAGMENT_SHADER = `
uniform sampler2D uAtlas;
uniform sampler2D uBlurAtlas;
uniform float uGroupOpacity;
uniform float uNoiseTime;
varying vec2 vAtlasUv;
varying vec2 vLocalUv;
varying float vInstanceAlpha;
varying float vInstanceBlur;

void main() {
  vec4 crisp = texture2D(uAtlas, vAtlasUv);
  vec4 blurred = texture2D(uBlurAtlas, vAtlasUv);
  float noiseA = sin(vLocalUv.x * 5.1 + vLocalUv.y * 3.7 + vInstanceBlur * 6.2831 + uNoiseTime * 0.11);
  float noiseB = sin(vLocalUv.x * 2.3 - vLocalUv.y * 4.9 - vInstanceBlur * 4.1 - uNoiseTime * 0.07);
  float blurMix = smoothstep(-0.75, 0.75, noiseA * 0.65 + noiseB * 0.35);
  vec3 source = mix(crisp.rgb, blurred.rgb, blurMix);
  float alpha = mix(crisp.a, blurred.a, blurMix) * vInstanceAlpha * uGroupOpacity;
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(source, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const COLUMN_VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const COLUMN_FRAGMENT_SHADER = `
uniform sampler2D tex;
uniform sampler2D mask;
uniform float shiftY;
uniform float maskShiftY;
uniform float groupAlpha;
varying vec2 vUv;

void main() {
  vec4 tile = texture2D(tex, vec2(vUv.x, vUv.y + shiftY));
  vec4 maskSample = texture2D(mask, vec2(vUv.x, vUv.y + maskShiftY));
  float stateWeight = clamp(groupAlpha / 0.07, 0.0, 1.0);
  float alpha = min(tile.a * groupAlpha + maskSample.r * 0.16 * tile.a * stateWeight, 1.0);
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(tile.rgb, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RING_VERTEX_SHADER = `
attribute vec3 instanceOffset;
attribute float instanceRotation;
uniform float uTravel;
uniform float uVerticalSpan;
varying vec2 vUv;

void main() {
  float cosine = cos(instanceRotation);
  float sine = sin(instanceRotation);
  vec2 rotated = mat2(cosine, -sine, sine, cosine) * position.xy;
  float wrappedY = mod(instanceOffset.y + uTravel + uVerticalSpan * 0.5, uVerticalSpan) - uVerticalSpan * 0.5;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(rotated.x + instanceOffset.x, rotated.y + wrappedY, instanceOffset.z, 1.0);
}`;

const RING_FRAGMENT_SHADER = `
uniform sampler2D uRing;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec4 ring = texture2D(uRing, vUv);
  float alpha = ring.a * uOpacity;
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(ring.rgb, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

type NumericUniform = { value: number };

type GlyphRotationState = {
  attribute: THREE.InstancedBufferAttribute;
  from: Float32Array;
  to: Float32Array;
  startedAt: Float32Array;
};

type AtlasField = {
  group: THREE.Group;
  geometry: THREE.InstancedBufferGeometry;
  material: THREE.ShaderMaterial;
  travel: NumericUniform;
  opacity: NumericUniform;
  noiseTime: NumericUniform;
  rotation: GlyphRotationState;
};

type RingField = {
  mesh: THREE.Mesh;
  geometry: THREE.InstancedBufferGeometry;
  material: THREE.ShaderMaterial;
  rotations: THREE.InstancedBufferAttribute;
  rotationSpeeds: Float32Array;
  travel: NumericUniform;
  opacity: NumericUniform;
};

type ColumnField = {
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.ShaderMaterial[];
  uvOffsets: NumericUniform[];
  maskSweeps: NumericUniform[];
  opacities: NumericUniform[];
};

export type HomunculusBackdrop = {
  group: THREE.Group;
  update: (deltaSeconds: number, elapsedSeconds: number, reducedMotion: boolean) => void;
  dispose: () => void;
};

function finite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function hash(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function smootherStep(value: number): number {
  const clamped = THREE.MathUtils.clamp(value, 0, 1);
  return clamped * clamped * clamped * (clamped * (clamped * 6 - 15) + 10);
}

function createGlyphRotationState(values: Float32Array): GlyphRotationState {
  const startedAt = new Float32Array(values.length);
  startedAt.fill(-1000);
  return {
    attribute: new THREE.InstancedBufferAttribute(values, 1),
    from: values.slice(),
    to: values.slice(),
    startedAt,
  };
}

function updateGlyphRotations(rotation: GlyphRotationState, elapsed: number): void {
  const values = rotation.attribute.array as Float32Array;
  let changed = false;
  for (let index = 0; index < values.length; index += 1) {
    const progress = THREE.MathUtils.clamp((elapsed - rotation.startedAt[index]) / .4, 0, 1);
    if (progress >= 1 && values[index] === rotation.to[index]) continue;
    const eased = 1 - Math.pow(1 - progress, 3);
    values[index] = THREE.MathUtils.lerp(rotation.from[index], rotation.to[index], eased);
    changed = true;
  }
  if (changed) rotation.attribute.needsUpdate = true;
}

function scheduleQuarterTurns(
  rotation: GlyphRotationState,
  elapsed: number,
  tick: number,
  stride = 1,
): void {
  const values = rotation.attribute.array as Float32Array;
  for (let index = 0; index < values.length; index += stride) {
    if (hash(index + tick * 4093, 41 + stride) >= .8) continue;
    rotation.from[index] = values[index];
    rotation.to[index] = values[index] - Math.PI * .5;
    rotation.startedAt[index] = elapsed;
  }
}

function configureTexture(texture: THREE.Texture): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createInstancedPlane(width: number, height: number): THREE.InstancedBufferGeometry {
  const plane = new THREE.PlaneGeometry(width, height, 1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  const index = plane.getIndex();
  if (index) geometry.setIndex(index.clone());
  geometry.setAttribute("position", plane.getAttribute("position").clone());
  geometry.setAttribute("uv", plane.getAttribute("uv").clone());
  plane.dispose();
  return geometry;
}

function createAtlasMaterial(
  atlas: THREE.Texture,
  blurAtlas: THREE.Texture,
  grid: THREE.Vector2,
  verticalSpan: number,
  large: boolean,
): { material: THREE.ShaderMaterial; travel: NumericUniform; opacity: NumericUniform; noiseTime: NumericUniform } {
  const travel: NumericUniform = { value: 0 };
  const opacity: NumericUniform = { value: 0 };
  const noiseTime: NumericUniform = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uBlurAtlas: { value: blurAtlas },
      uAtlasGrid: { value: grid },
      uTravel: travel,
      uVerticalSpan: { value: verticalSpan },
      uGroupOpacity: opacity,
      uNoiseTime: noiseTime,
    },
    vertexShader: ATLAS_VERTEX_SHADER,
    fragmentShader: large ? LARGE_ATLAS_FRAGMENT_SHADER : SMALL_ATLAS_FRAGMENT_SHADER,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    toneMapped: true,
  });
  return { material, travel, opacity, noiseTime };
}

function createSmallWordField(atlas: THREE.Texture): AtlasField {
  const geometry = createInstancedPlane(64, 64);
  const offsets = new Float32Array(SMALL_GLYPH_COUNT * 3);
  const atlasCells = new Float32Array(SMALL_GLYPH_COUNT * 2);
  const alphas = new Float32Array(SMALL_GLYPH_COUNT);
  const rotations = new Float32Array(SMALL_GLYPH_COUNT);
  const speeds = new Float32Array(SMALL_GLYPH_COUNT);
  const blur = new Float32Array(SMALL_GLYPH_COUNT);
  for (let index = 0; index < SMALL_GLYPH_COUNT; index += 1) {
    const layoutColumn = index % 64;
    const layoutRow = Math.floor(index / 64);
    const atlasIndex = index % 592;
    offsets[index * 3] = layoutColumn * 64 - 2048;
    offsets[index * 3 + 1] = layoutRow * 64 - 576;
    offsets[index * 3 + 2] = hash(index, 9) * -24;
    atlasCells[index * 2] = atlasIndex % 32;
    atlasCells[index * 2 + 1] = 31 - Math.floor(atlasIndex / 32);
    alphas[index] = hash(index, 2);
    rotations[index] = SMALL_ROTATIONS[Math.floor(hash(index, 5) * SMALL_ROTATIONS.length)];
    speeds[index] = 1;
    blur[index] = 0;
  }
  const rotation = createGlyphRotationState(rotations);

  geometry.setAttribute("instanceOffset", new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute("atlasCell", new THREE.InstancedBufferAttribute(atlasCells, 2));
  geometry.setAttribute("instanceAlpha", new THREE.InstancedBufferAttribute(alphas, 1));
  geometry.setAttribute("instanceRotation", rotation.attribute);
  geometry.setAttribute("instanceSpeed", new THREE.InstancedBufferAttribute(speeds, 1));
  geometry.setAttribute("instanceBlur", new THREE.InstancedBufferAttribute(blur, 1));
  geometry.instanceCount = SMALL_GLYPH_COUNT;

  const { material, travel, opacity, noiseTime } = createAtlasMaterial(atlas, atlas, new THREE.Vector2(32, 32), 1216, false);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -30;
  const group = new THREE.Group();
  group.add(mesh);
  return { group, geometry, material, travel, opacity, noiseTime, rotation };
}

function createLargeWordField(atlas: THREE.Texture, blurAtlas: THREE.Texture): AtlasField {
  const instanceCount = 14 * 8;
  const cellStride = 117.76 + 38;
  const geometry = createInstancedPlane(117.76, 117.76);
  const offsets = new Float32Array(instanceCount * 3);
  const atlasCells = new Float32Array(instanceCount * 2);
  const alphas = new Float32Array(instanceCount);
  const rotations = new Float32Array(instanceCount);
  const speeds = new Float32Array(instanceCount);
  const blur = new Float32Array(instanceCount);
  for (let index = 0; index < instanceCount; index += 1) {
    const column = index % 14;
    const row = Math.floor(index / 14);
    const atlasIndex = index % 64;
    offsets[index * 3] = (column - 6.5) * cellStride;
    offsets[index * 3 + 1] = (row - 3.5) * cellStride;
    offsets[index * 3 + 2] = -12 - hash(index, 14) * 32;
    atlasCells[index * 2] = atlasIndex % 8;
    atlasCells[index * 2 + 1] = Math.floor(atlasIndex / 8);
    alphas[index] = .3 + hash(index, 11) * .6;
    rotations[index] = hash(index, 12) > .9 ? Math.floor(hash(index, 13) * 4) * Math.PI * .5 : 0;
    speeds[index] = 1;
    blur[index] = .36 + hash(index, 15) * .52;
  }
  const rotation = createGlyphRotationState(rotations);

  geometry.setAttribute("instanceOffset", new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute("atlasCell", new THREE.InstancedBufferAttribute(atlasCells, 2));
  geometry.setAttribute("instanceAlpha", new THREE.InstancedBufferAttribute(alphas, 1));
  geometry.setAttribute("instanceRotation", rotation.attribute);
  geometry.setAttribute("instanceSpeed", new THREE.InstancedBufferAttribute(speeds, 1));
  geometry.setAttribute("instanceBlur", new THREE.InstancedBufferAttribute(blur, 1));
  geometry.instanceCount = instanceCount;

  const { material, travel, opacity, noiseTime } = createAtlasMaterial(atlas, blurAtlas, new THREE.Vector2(8, 8), cellStride * 8, true);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -29;
  const group = new THREE.Group();
  group.add(mesh);
  return { group, geometry, material, travel, opacity, noiseTime, rotation };
}

function createLargeRingField(texture: THREE.Texture, outer: boolean): RingField {
  const instanceCount = 14 * 8;
  const cellStride = 117.76 + 38;
  const geometry = createInstancedPlane(117.76, 117.76);
  const offsets = new Float32Array(instanceCount * 3);
  const rotationValues = new Float32Array(instanceCount);
  const rotationSpeeds = new Float32Array(instanceCount);
  for (let index = 0; index < instanceCount; index += 1) {
    const column = index % 14;
    const row = Math.floor(index / 14);
    offsets[index * 3] = (column - 6.5) * cellStride;
    offsets[index * 3 + 1] = (row - 3.5) * cellStride;
    offsets[index * 3 + 2] = outer ? -34 : -32;
    rotationValues[index] = outer ? hash(index, 31) * Math.PI * 2 : 0;
    rotationSpeeds[index] = outer ? .005 + hash(index, 32) * .05 : 0;
  }
  const rotations = new THREE.InstancedBufferAttribute(rotationValues, 1);
  geometry.setAttribute("instanceOffset", new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute("instanceRotation", rotations);
  geometry.instanceCount = instanceCount;
  const travel: NumericUniform = { value: 0 };
  const opacity: NumericUniform = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uRing: { value: texture },
      uTravel: travel,
      uVerticalSpan: { value: cellStride * 8 },
      uOpacity: opacity,
    },
    vertexShader: RING_VERTEX_SHADER,
    fragmentShader: RING_FRAGMENT_SHADER,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = outer ? -27 : -28;
  return { mesh, geometry, material, rotations, rotationSpeeds, travel, opacity };
}

function createColumnField(tileTextures: THREE.Texture[], maskTexture: THREE.Texture): ColumnField {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.ShaderMaterial[] = [];
  const uvOffsets: NumericUniform[] = [];
  const maskSweeps: NumericUniform[] = [];
  const opacities: NumericUniform[] = [];

  COLUMN_X_AND_SCALE.forEach(([x, scaleX], index) => {
    const uvOffset: NumericUniform = { value: hash(index, 20) };
    const maskSweep: NumericUniform = { value: 1 };
    const opacity: NumericUniform = { value: 0 };
    const material = new THREE.ShaderMaterial({
      uniforms: {
        tex: { value: tileTextures[index % tileTextures.length] },
        mask: { value: maskTexture },
        shiftY: uvOffset,
        maskShiftY: maskSweep,
        groupAlpha: opacity,
      },
      vertexShader: COLUMN_VERTEX_SHADER,
      fragmentShader: COLUMN_FRAGMENT_SHADER,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      toneMapped: true,
    });
    const geometry = new THREE.PlaneGeometry(256, 1024, 1, 1);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, 0, -24 - index);
    mesh.scale.set(scaleX, 1.25, 1);
    mesh.frustumCulled = false;
    mesh.renderOrder = -28;
    group.add(mesh);
    geometries.push(geometry);
    materials.push(material);
    uvOffsets.push(uvOffset);
    maskSweeps.push(maskSweep);
    opacities.push(opacity);
  });

  return { group, geometries, materials, uvOffsets, maskSweeps, opacities };
}

function crossfadeWeights(elapsedSeconds: number, order: readonly number[]): [number, number, number] {
  const elapsed = Math.max(0, elapsedSeconds - .2);
  const cycleIndex = Math.floor(elapsed / 15);
  const localTime = elapsed % 15;
  const current = order[cycleIndex % order.length];
  const previous = order[(cycleIndex + order.length - 1) % order.length];
  const weights: [number, number, number] = [0, 0, 0];
  const showDuration = current === 2 ? 4 : 3;
  weights[current] = smootherStep((localTime - 1) / showDuration);
  if (cycleIndex > 0 && localTime < 2.5) weights[previous] = 1 - smootherStep(localTime / 2.5);
  return weights;
}

export function createHomunculusBackdrop(textureLoader: THREE.TextureLoader): HomunculusBackdrop {
  const ownedTextures = new Set<THREE.Texture>();
  const loadTexture = (name: string) => {
    const texture = configureTexture(textureLoader.load(`${TEXTURE_ROOT}/${name}`));
    ownedTextures.add(texture);
    return texture;
  };

  const smallAtlas = loadTexture("sutra-word-small-f20.webp");
  const largeAtlas = loadTexture("sutra-word-large-f15-v5.webp");
  const largeBlurAtlas = loadTexture("sutra-word-large-f15-v5-blur.webp");
  const innerRingTexture = loadTexture("word_l_ring1.webp");
  const outerRingTexture = loadTexture("word_l_ring2.webp");
  const tileTextures = [0, 1, 2, 3].map((index) => loadTexture(`bgTile${index}.webp`));
  tileTextures.forEach((texture) => {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  });
  const maskTexture = loadTexture("bgTileMask.webp");
  maskTexture.colorSpace = THREE.NoColorSpace;
  maskTexture.wrapS = THREE.RepeatWrapping;
  maskTexture.wrapT = THREE.RepeatWrapping;

  const smallField = createSmallWordField(smallAtlas);
  const largeField = createLargeWordField(largeAtlas, largeBlurAtlas);
  const innerRing = createLargeRingField(innerRingTexture, false);
  const outerRing = createLargeRingField(outerRingTexture, true);
  largeField.group.add(innerRing.mesh, outerRing.mesh);
  const columnField = createColumnField(tileTextures, maskTexture);
  const group = new THREE.Group();
  group.name = "homunculus-backdrop";
  group.position.z = -600;
  group.add(smallField.group, largeField.group, columnField.group);

  let smallTravel = 0;
  let largeTravel = 0;
  let lastRotationTick = -1;
  let disposed = false;
  // The source shuffles this order. Start with its large-word/ring state so
  // the initial visual read matches the most characteristic live composition.
  const stateOrder = [1, 0, 2];

  const update = (deltaSeconds: number, elapsedSeconds: number, reducedMotion: boolean) => {
    if (disposed) return;
    const delta = THREE.MathUtils.clamp(finite(deltaSeconds), 0, .1);
    const elapsed = Math.max(0, finite(elapsedSeconds));

    if (reducedMotion) {
      smallField.opacity.value = .08;
      largeField.opacity.value = .07;
      innerRing.opacity.value = .035;
      outerRing.opacity.value = .055;
      columnField.opacities.forEach((opacity) => { opacity.value = .07; });
      return;
    }

    const cycleTime = Math.max(0, elapsed - .2) % 15;
    const speedEase = smootherStep((cycleTime - 1) / 4);
    smallTravel += delta * 60 * THREE.MathUtils.lerp(1.6, .5, speedEase);
    largeTravel += delta * 60 * THREE.MathUtils.lerp(1.6, .4, speedEase);
    smallField.travel.value = smallTravel;
    largeField.travel.value = largeTravel;
    largeField.noiseTime.value = elapsed;
    innerRing.travel.value = largeTravel;
    outerRing.travel.value = largeTravel;
    const outerRotationArray = outerRing.rotations.array as Float32Array;
    for (let index = 0; index < outerRotationArray.length; index += 1) {
      outerRotationArray[index] -= outerRing.rotationSpeeds[index] * delta * 60;
    }
    outerRing.rotations.needsUpdate = true;

    updateGlyphRotations(smallField.rotation, elapsed);
    updateGlyphRotations(largeField.rotation, elapsed);
    const rotationTick = Math.floor(elapsed);
    if (rotationTick !== lastRotationTick) {
      const activeState = stateOrder[Math.floor(Math.max(0, elapsed - .2) / 15) % stateOrder.length];
      if (activeState === 0) {
        scheduleQuarterTurns(smallField.rotation, elapsed, rotationTick, rotationTick % 2 === 0 ? 3 : 2);
      } else if (activeState === 1) {
        scheduleQuarterTurns(largeField.rotation, elapsed, rotationTick);
      }
      lastRotationTick = rotationTick;
      group.userData.rotationTick = rotationTick;
    }

    const [smallWeight, largeWeight, columnWeight] = crossfadeWeights(elapsed, stateOrder);
    smallField.opacity.value = .11 * smallWeight;
    largeField.opacity.value = .11 * largeWeight;
    innerRing.opacity.value = .05 * largeWeight;
    outerRing.opacity.value = .12 * largeWeight;
    columnField.opacities.forEach((opacity, index) => {
      columnField.uvOffsets[index].value = (columnField.uvOffsets[index].value + COLUMN_UV_SPEEDS[index] * delta * 60) % 1;
      const sweepTime = Math.max(0, cycleTime - 1);
      columnField.maskSweeps[index].value = 1 - THREE.MathUtils.clamp(sweepTime / 1.5, 0, 1) * 1.25;
      opacity.value = .07 * columnWeight;
    });
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    group.clear();
    smallField.geometry.dispose();
    largeField.geometry.dispose();
    innerRing.geometry.dispose();
    outerRing.geometry.dispose();
    columnField.geometries.forEach((geometry) => geometry.dispose());
    smallField.material.dispose();
    largeField.material.dispose();
    innerRing.material.dispose();
    outerRing.material.dispose();
    columnField.materials.forEach((material) => material.dispose());
    ownedTextures.forEach((texture) => texture.dispose());
    ownedTextures.clear();
  };

  return { group, update, dispose };
}
