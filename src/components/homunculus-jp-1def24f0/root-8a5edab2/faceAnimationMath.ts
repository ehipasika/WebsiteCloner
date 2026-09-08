export const HEAD_YAW_LIMIT_DEG = 16;
export const HEAD_PITCH_LIMIT_DEG = 12;
export const POSITIVE_SCREEN_Y_ATTENUATION = .6;

export const FACE_SMOOTHING_60FPS = {
  headInput: .1,
  neckRotation: .04,
  eyes: .2,
} as const;

export type CenteredPointer = {
  /** Horizontal position: -1 is left, +1 is right. */
  screenX: number;
  /** Vertical position in screen coordinates: -1 is up, +1 is down. */
  screenYDown: number;
};

export type FaceTargets = {
  headYawDeg: number;
  /** Positive values pitch the head toward the bottom of the screen. */
  headPitchDownDeg: number;
  eyeYawDeg: number;
  /** Positive values aim the eyes toward the bottom of the screen. */
  eyePitchDownDeg: number;
};

export function clampFinite(value: number, minimum = -1, maximum = 1): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(maximum, Math.max(minimum, value));
}

export function normalizeCenteredPointer(screenX: number, screenYDown: number): CenteredPointer {
  return {
    screenX: clampFinite(screenX),
    screenYDown: clampFinite(screenYDown),
  };
}

export function mapPointerToFaceTargets(pointer: CenteredPointer): FaceTargets {
  const { screenX, screenYDown } = normalizeCenteredPointer(pointer.screenX, pointer.screenYDown);
  const attenuatedHeadY = screenYDown > 0
    ? screenYDown * POSITIVE_SCREEN_Y_ATTENUATION
    : screenYDown;

  return {
    headYawDeg: screenX * HEAD_YAW_LIMIT_DEG,
    headPitchDownDeg: attenuatedHeadY * HEAD_PITCH_LIMIT_DEG,
    eyeYawDeg: screenX < 0 ? screenX * 18 : screenX * 24,
    eyePitchDownDeg: screenYDown < 0 ? screenYDown * 10 : screenYDown * 12,
  };
}

/** Converts a nominal 60fps interpolation factor into a delta-time-independent alpha. */
export function exponentialSmoothingAlpha(factorAt60Fps: number, deltaSeconds: number): number {
  const factor = clampFinite(factorAt60Fps, 0, 1);
  const elapsed = clampFinite(deltaSeconds, 0, 1);
  return 1 - Math.pow(1 - factor, elapsed * 60);
}

export function smoothScalar(
  current: number,
  target: number,
  factorAt60Fps: number,
  deltaSeconds: number,
): number {
  const safeCurrent = Number.isFinite(current) ? current : 0;
  const safeTarget = Number.isFinite(target) ? target : safeCurrent;
  const alpha = exponentialSmoothingAlpha(factorAt60Fps, deltaSeconds);
  return safeCurrent + (safeTarget - safeCurrent) * alpha;
}

export function smoothHeadInput(current: number, target: number, deltaSeconds: number): number {
  return smoothScalar(current, target, FACE_SMOOTHING_60FPS.headInput, deltaSeconds);
}

export function smoothNeckRotation(current: number, target: number, deltaSeconds: number): number {
  return smoothScalar(current, target, FACE_SMOOTHING_60FPS.neckRotation, deltaSeconds);
}

export function smoothEyeRotation(current: number, target: number, deltaSeconds: number): number {
  return smoothScalar(current, target, FACE_SMOOTHING_60FPS.eyes, deltaSeconds);
}
