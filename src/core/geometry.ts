import type { NormalizedLandmark } from '../types/gesture';

export const EXPECTED_LANDMARK_COUNT = 21;
export const GEOMETRY_EPSILON = 1e-6;

export const LANDMARK_INDEX = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) {
    return fallback;
  }
  if (Math.abs(denominator) <= GEOMETRY_EPSILON) {
    return fallback;
  }
  const result = numerator / denominator;
  return Number.isFinite(result) ? result : fallback;
}

function isFiniteLandmark(lm: NormalizedLandmark | undefined | null): lm is NormalizedLandmark {
  if (!lm) return false;
  return (
    Number.isFinite(lm.x) &&
    Number.isFinite(lm.y) &&
    (lm.z === undefined || Number.isFinite(lm.z))
  );
}

export function isValidLandmarks(landmarks: NormalizedLandmark[] | undefined | null): boolean {
  if (!Array.isArray(landmarks) || landmarks.length !== EXPECTED_LANDMARK_COUNT) {
    return false;
  }
  for (let i = 0; i < landmarks.length; i++) {
    if (!isFiniteLandmark(landmarks[i])) {
      return false;
    }
  }
  return true;
}

export function distance2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  if (!isFiniteLandmark(a) || !isFiniteLandmark(b)) return 0;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const d = Math.hypot(dx, dy);
  return Number.isFinite(d) ? d : 0;
}

export function distance3D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  if (!isFiniteLandmark(a) || !isFiniteLandmark(b)) return 0;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z ?? 0) - (b.z ?? 0);
  const d = Math.hypot(dx, dy, dz);
  return Number.isFinite(d) ? d : 0;
}

export function subtractVec(a: NormalizedLandmark, b: NormalizedLandmark): Vec3 {
  return {
    x: (Number.isFinite(a?.x) ? a.x : 0) - (Number.isFinite(b?.x) ? b.x : 0),
    y: (Number.isFinite(a?.y) ? a.y : 0) - (Number.isFinite(b?.y) ? b.y : 0),
    z: (Number.isFinite(a?.z) ? a.z : 0) - (Number.isFinite(b?.z) ? b.z : 0),
  };
}

/**
 * Computes the angle (in degrees, [0, 180]) at vertex `b` formed by segments `b -> a` and `b -> c`.
 * Returns 0 safely if either segment has near-zero length or inputs are invalid.
 */
export function calculateAngleDeg(
  a: NormalizedLandmark,
  b: NormalizedLandmark,
  c: NormalizedLandmark,
  use3D = false
): number {
  if (!isFiniteLandmark(a) || !isFiniteLandmark(b) || !isFiniteLandmark(c)) {
    return 0;
  }
  const v1 = subtractVec(a, b);
  const v2 = subtractVec(c, b);

  const mag1 = use3D ? Math.hypot(v1.x, v1.y, v1.z) : Math.hypot(v1.x, v1.y);
  const mag2 = use3D ? Math.hypot(v2.x, v2.y, v2.z) : Math.hypot(v2.x, v2.y);

  if (mag1 <= GEOMETRY_EPSILON || mag2 <= GEOMETRY_EPSILON) {
    return 0;
  }

  const dot = use3D
    ? v1.x * v2.x + v1.y * v2.y + v1.z * v2.z
    : v1.x * v2.x + v1.y * v2.y;

  const cosTheta = clamp(dot / (mag1 * mag2), -1, 1);
  const deg = (Math.acos(cosTheta) * 180) / Math.PI;
  return Number.isFinite(deg) ? deg : 0;
}

/**
 * Computes the angle (in degrees, [0, 180]) between two directional vectors (a1->a2) and (b1->b2).
 */
export function calculateVectorAngleDeg(
  a1: NormalizedLandmark,
  a2: NormalizedLandmark,
  b1: NormalizedLandmark,
  b2: NormalizedLandmark,
  use3D = false
): number {
  if (!isFiniteLandmark(a1) || !isFiniteLandmark(a2) || !isFiniteLandmark(b1) || !isFiniteLandmark(b2)) {
    return 0;
  }
  const v1 = subtractVec(a2, a1);
  const v2 = subtractVec(b2, b1);

  const mag1 = use3D ? Math.hypot(v1.x, v1.y, v1.z) : Math.hypot(v1.x, v1.y);
  const mag2 = use3D ? Math.hypot(v2.x, v2.y, v2.z) : Math.hypot(v2.x, v2.y);

  if (mag1 <= GEOMETRY_EPSILON || mag2 <= GEOMETRY_EPSILON) {
    return 0;
  }

  const dot = use3D
    ? v1.x * v2.x + v1.y * v2.y + v1.z * v2.z
    : v1.x * v2.x + v1.y * v2.y;

  const cosTheta = clamp(dot / (mag1 * mag2), -1, 1);
  const deg = (Math.acos(cosTheta) * 180) / Math.PI;
  return Number.isFinite(deg) ? deg : 0;
}

/**
 * Computes palm scale as the distance from WRIST (0) to MIDDLE_MCP (9).
 * Returns 0 safely if landmarks are invalid or degenerate.
 */
export function getPalmScale(landmarks: NormalizedLandmark[], use3D = false): number {
  if (!isValidLandmarks(landmarks)) {
    return 0;
  }
  const wrist = landmarks[LANDMARK_INDEX.WRIST];
  const middleMcp = landmarks[LANDMARK_INDEX.MIDDLE_MCP];
  return use3D ? distance3D(wrist, middleMcp) : distance2D(wrist, middleMcp);
}

/**
 * Computes normalized distance between two landmark indices divided by palm scale.
 * Returns 0 safely on degenerate / zero-scale inputs.
 */
export function getNormalizedDistance(
  landmarks: NormalizedLandmark[],
  idxA: number,
  idxB: number,
  use3D = false
): number {
  if (!isValidLandmarks(landmarks)) return 0;
  if (idxA < 0 || idxA >= EXPECTED_LANDMARK_COUNT || idxB < 0 || idxB >= EXPECTED_LANDMARK_COUNT) {
    return 0;
  }
  const scale = getPalmScale(landmarks, use3D);
  if (scale <= GEOMETRY_EPSILON) {
    return 0;
  }
  const dist = use3D
    ? distance3D(landmarks[idxA], landmarks[idxB])
    : distance2D(landmarks[idxA], landmarks[idxB]);
  return safeDivide(dist, scale, 0);
}

/**
 * Computes the thumb-tip (4) to index-tip (8) distance normalized by palm scale.
 */
export function getThumbIndexPinchRatio(landmarks: NormalizedLandmark[], use3D = false): number {
  return getNormalizedDistance(landmarks, LANDMARK_INDEX.THUMB_TIP, LANDMARK_INDEX.INDEX_TIP, use3D);
}

/**
 * Computes the geometric center of the palm using wrist and the four finger MCP joints.
 */
export function getPalmCenter(landmarks: NormalizedLandmark[]): NormalizedLandmark {
  if (!isValidLandmarks(landmarks)) {
    return { x: 0, y: 0, z: 0 };
  }
  const indices = [
    LANDMARK_INDEX.WRIST,
    LANDMARK_INDEX.INDEX_MCP,
    LANDMARK_INDEX.MIDDLE_MCP,
    LANDMARK_INDEX.RING_MCP,
    LANDMARK_INDEX.PINKY_MCP,
  ];
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  for (const idx of indices) {
    sumX += landmarks[idx].x;
    sumY += landmarks[idx].y;
    sumZ += landmarks[idx].z ?? 0;
  }
  const n = indices.length;
  return { x: sumX / n, y: sumY / n, z: sumZ / n };
}
