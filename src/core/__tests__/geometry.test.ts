import { describe, expect, it } from 'vitest';
import type { NormalizedLandmark } from '../../types/gesture';
import {
  LANDMARK_INDEX,
  calculateAngleDeg,
  calculateVectorAngleDeg,
  distance2D,
  distance3D,
  getNormalizedDistance,
  getPalmCenter,
  getPalmScale,
  getThumbIndexPinchRatio,
  isValidLandmarks,
  safeDivide,
} from '../geometry';

function makeUniformLandmarks(x = 0.5, y = 0.5, z = 0): NormalizedLandmark[] {
  return Array.from({ length: 21 }, () => ({ x, y, z }));
}

describe('geometry helpers', () => {
  it('computes 2D and 3D distances accurately', () => {
    const a: NormalizedLandmark = { x: 0, y: 0, z: 0 };
    const b: NormalizedLandmark = { x: 0.3, y: 0.4, z: 0 };
    const c: NormalizedLandmark = { x: 0.3, y: 0.4, z: 1.2 };

    expect(distance2D(a, b)).toBeCloseTo(0.5, 6);
    expect(distance3D(a, b)).toBeCloseTo(0.5, 6);
    expect(distance3D(a, c)).toBeCloseTo(1.3, 6);
  });

  it('computes joint angles in degrees accurately', () => {
    const a: NormalizedLandmark = { x: 0, y: 1, z: 0 };
    const b: NormalizedLandmark = { x: 0, y: 0, z: 0 };
    const cRight: NormalizedLandmark = { x: 1, y: 0, z: 0 };
    const cStraight: NormalizedLandmark = { x: 0, y: -1, z: 0 };
    const cZero: NormalizedLandmark = { x: 0, y: 1, z: 0 };

    expect(calculateAngleDeg(a, b, cRight)).toBeCloseTo(90, 5);
    expect(calculateAngleDeg(a, b, cStraight)).toBeCloseTo(180, 5);
    expect(calculateAngleDeg(a, b, cZero)).toBeCloseTo(0, 5);
  });

  it('computes 3D vector angles accurately', () => {
    const o: NormalizedLandmark = { x: 0, y: 0, z: 0 };
    const vx: NormalizedLandmark = { x: 1, y: 0, z: 0 };
    const vz: NormalizedLandmark = { x: 0, y: 0, z: 1 };
    expect(calculateVectorAngleDeg(o, vx, o, vz, true)).toBeCloseTo(90, 5);
  });

  it('computes palm scale, normalized distance, pinch ratio, and palm center', () => {
    const lms = makeUniformLandmarks(0.5, 0.5, 0);
    lms[LANDMARK_INDEX.WRIST] = { x: 0.5, y: 0.7, z: 0 };
    lms[LANDMARK_INDEX.INDEX_MCP] = { x: 0.4, y: 0.5, z: 0 };
    lms[LANDMARK_INDEX.MIDDLE_MCP] = { x: 0.5, y: 0.5, z: 0 };
    lms[LANDMARK_INDEX.RING_MCP] = { x: 0.6, y: 0.5, z: 0 };
    lms[LANDMARK_INDEX.PINKY_MCP] = { x: 0.7, y: 0.55, z: 0 };
    lms[LANDMARK_INDEX.THUMB_TIP] = { x: 0.35, y: 0.4, z: 0 };
    lms[LANDMARK_INDEX.INDEX_TIP] = { x: 0.45, y: 0.4, z: 0 };

    expect(getPalmScale(lms)).toBeCloseTo(0.2, 6);
    expect(getThumbIndexPinchRatio(lms)).toBeCloseTo(0.5, 6);
    expect(getNormalizedDistance(lms, LANDMARK_INDEX.WRIST, LANDMARK_INDEX.THUMB_TIP)).toBeCloseTo(
      Math.hypot(0.15, 0.3) / 0.2,
      5
    );

    const center = getPalmCenter(lms);
    expect(center.x).toBeCloseTo((0.5 + 0.4 + 0.5 + 0.6 + 0.7) / 5, 6);
    expect(center.y).toBeCloseTo((0.7 + 0.5 + 0.5 + 0.5 + 0.55) / 5, 6);
  });

  it('handles degenerate, zero-scale, wrong-length, and NaN inputs safely without NaN', () => {
    const zeroLms = makeUniformLandmarks(0.5, 0.5, 0);
    expect(getPalmScale(zeroLms)).toBe(0);
    expect(getNormalizedDistance(zeroLms, 4, 8)).toBe(0);
    expect(getThumbIndexPinchRatio(zeroLms)).toBe(0);
    expect(calculateAngleDeg(zeroLms[0], zeroLms[1], zeroLms[2])).toBe(0);

    expect(safeDivide(1, 0, 0)).toBe(0);
    expect(safeDivide(Number.NaN, 2, 0)).toBe(0);

    expect(isValidLandmarks([])).toBe(false);
    expect(isValidLandmarks(zeroLms.slice(0, 20))).toBe(false);

    const nanLms = makeUniformLandmarks(0.5, 0.5, 0);
    nanLms[4] = { x: Number.NaN, y: 0.2, z: 0 };
    expect(isValidLandmarks(nanLms)).toBe(false);
    expect(getPalmScale(nanLms)).toBe(0);
    expect(getThumbIndexPinchRatio(nanLms)).toBe(0);
    expect(Number.isNaN(calculateAngleDeg(nanLms[4], nanLms[3], nanLms[2]))).toBe(false);
  });
});
