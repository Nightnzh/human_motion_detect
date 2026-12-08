import { describe, expect, it } from 'vitest';
import type { GestureId, Handedness, NormalizedLandmark } from '../../types/gesture';
import {
  GESTURE_CATALOG,
  SUPPORTED_GESTURE_IDS,
  SUPPORTED_GESTURES,
  analyzeFingerStates,
  classifyHand,
  getPresetLandmarks,
} from '../index';

function transformLandmarks(
  landmarks: NormalizedLandmark[],
  scale: number,
  dx: number,
  dy: number
): NormalizedLandmark[] {
  return landmarks.map((lm) => ({
    x: (lm.x - 0.5) * scale + 0.5 + dx,
    y: (lm.y - 0.5) * scale + 0.5 + dy,
    z: lm.z * scale,
  }));
}

function rotateLandmarks(
  landmarks: NormalizedLandmark[],
  angleDeg: number
): NormalizedLandmark[] {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = landmarks[0].x;
  const cy = landmarks[0].y;
  return landmarks.map((lm) => {
    const dx = lm.x - cx;
    const dy = lm.y - cy;
    return {
      x: cx + dx * cos - dy * sin,
      y: cy + dx * sin + dy * cos,
      z: lm.z,
    };
  });
}

describe('gestureCatalog', () => {
  it('defines all 12 supported gestures plus unknown with Traditional Chinese labels', () => {
    expect(SUPPORTED_GESTURES).toHaveLength(12);
    expect(SUPPORTED_GESTURE_IDS).toHaveLength(12);
    expect(GESTURE_CATALOG.unknown.labelZh).toBe('偵測中');
    expect(GESTURE_CATALOG.open_palm.labelZh).toBe('張開手掌');
    expect(GESTURE_CATALOG.closed_fist.labelZh).toBe('握拳');
    expect(GESTURE_CATALOG.thumbs_up.labelZh).toBe('比讚');
    expect(GESTURE_CATALOG.thumbs_down.labelZh).toBe('倒讚');
    expect(GESTURE_CATALOG.victory.labelZh).toBe('剪刀手');
    expect(GESTURE_CATALOG.pointing_up.labelZh).toBe('食指指上');
    expect(GESTURE_CATALOG.ok_sign.labelZh).toBe('OK 手勢');
    expect(GESTURE_CATALOG.rock_on.labelZh).toBe('搖滾手勢');
    expect(GESTURE_CATALOG.i_love_you.labelZh).toBe('愛你手勢');
    expect(GESTURE_CATALOG.three_fingers.labelZh).toBe('數字 3');
    expect(GESTURE_CATALOG.four_fingers.labelZh).toBe('數字 4');
    expect(GESTURE_CATALOG.pinch.labelZh).toBe('捏合手勢');
  });
});

describe('presets & classifier round-trip', () => {
  const handednesses: Handedness[] = ['Right', 'Left', 'Unknown'];
  const times = [0, 0.4, 1.25, 2.8, 6.0];

  it('classifies all 12 presets back to themselves with confidence >= 0.80 across Left/Right/timeSec', () => {
    for (const gesture of SUPPORTED_GESTURE_IDS) {
      for (const handedness of handednesses) {
        for (const t of times) {
          const landmarks = getPresetLandmarks(gesture, handedness, t);
          expect(landmarks).toHaveLength(21);

          for (const lm of landmarks) {
            expect(lm.x).toBeGreaterThanOrEqual(0.15);
            expect(lm.x).toBeLessThanOrEqual(0.85);
            expect(lm.y).toBeGreaterThanOrEqual(0.15);
            expect(lm.y).toBeLessThanOrEqual(0.85);
          }

          const prediction = classifyHand(landmarks, handedness);
          expect(prediction.gesture, `gesture=${gesture}, hand=${handedness}, t=${t}`).toBe(
            gesture
          );
          expect(
            prediction.confidence,
            `confidence for gesture=${gesture}, hand=${handedness}, t=${t}`
          ).toBeGreaterThanOrEqual(0.8);
          expect(prediction.metadata.id).toBe(gesture);
        }
      }
    }
  });

  it('is scale- and translation-invariant across all 12 gestures', () => {
    const transforms = [
      { scale: 0.55, dx: -0.2, dy: 0.15 },
      { scale: 1.45, dx: 0.12, dy: -0.1 },
    ];

    for (const gesture of SUPPORTED_GESTURE_IDS) {
      const base = getPresetLandmarks(gesture, 'Right', 0);
      for (const { scale, dx, dy } of transforms) {
        const transformed = transformLandmarks(base, scale, dx, dy);
        const pred = classifyHand(transformed, 'Right');
        expect(pred.gesture, `scaled/shifted ${gesture}`).toBe(gesture);
        expect(pred.confidence).toBeGreaterThanOrEqual(0.8);
      }
    }
  });

  it('remains accurate under +/- 35 degree hand tilt for upright gestures', () => {
    const uprightGestures = SUPPORTED_GESTURE_IDS.filter(
      (g) => g !== 'thumbs_up' && g !== 'thumbs_down'
    );
    for (const gesture of uprightGestures) {
      const base = getPresetLandmarks(gesture, 'Right', 0);
      for (const deg of [-35, 35]) {
        const rotated = rotateLandmarks(base, deg);
        const pred = classifyHand(rotated, 'Right');
        expect(pred.gesture, `rotated ${deg}deg ${gesture}`).toBe(gesture);
        expect(pred.confidence).toBeGreaterThanOrEqual(0.75);
      }
    }
  });

  it('mirrors Left vs Right preset X coordinates cleanly', () => {
    const right = getPresetLandmarks('open_palm', 'Right', 0);
    const left = getPresetLandmarks('open_palm', 'Left', 0);
    // Right hand thumb tip is on left of wrist; Left hand thumb tip is on right of wrist
    expect(right[4].x).toBeLessThan(right[0].x);
    expect(left[4].x).toBeGreaterThan(left[0].x);
  });
});

describe('gesture disambiguation & edge cases', () => {
  it('clearly distinguishes ok_sign, pinch, and closed_fist', () => {
    const ok = classifyHand(getPresetLandmarks('ok_sign', 'Right'), 'Right');
    const pinch = classifyHand(getPresetLandmarks('pinch', 'Right'), 'Right');
    const fist = classifyHand(getPresetLandmarks('closed_fist', 'Right'), 'Right');

    expect(ok.gesture).toBe('ok_sign');
    expect(ok.fingerStates.middle).toBe(true);
    expect(ok.fingerStates.ring).toBe(true);
    expect(ok.fingerStates.pinky).toBe(true);

    expect(pinch.gesture).toBe('pinch');
    expect(pinch.fingerStates.middle).toBe(false);
    expect(pinch.fingerStates.ring).toBe(false);
    expect(pinch.fingerStates.pinky).toBe(false);

    expect(fist.gesture).toBe('closed_fist');
    expect(fist.fingerStates).toEqual({
      thumb: false,
      index: false,
      middle: false,
      ring: false,
      pinky: false,
    });
  });

  it('clearly distinguishes thumbs_up, thumbs_down, and closed_fist', () => {
    const up = classifyHand(getPresetLandmarks('thumbs_up', 'Left'), 'Left');
    const down = classifyHand(getPresetLandmarks('thumbs_down', 'Left'), 'Left');
    const fist = classifyHand(getPresetLandmarks('closed_fist', 'Left'), 'Left');

    expect(up.gesture).toBe('thumbs_up');
    expect(up.fingerStates.thumb).toBe(true);
    expect(up.fingerStates.index).toBe(false);

    expect(down.gesture).toBe('thumbs_down');
    expect(down.fingerStates.thumb).toBe(true);
    expect(down.fingerStates.index).toBe(false);

    expect(fist.gesture).toBe('closed_fist');
    expect(fist.fingerStates.thumb).toBe(false);
  });

  it('clearly distinguishes rock_on vs i_love_you', () => {
    const rock = classifyHand(getPresetLandmarks('rock_on', 'Right'), 'Right');
    const ily = classifyHand(getPresetLandmarks('i_love_you', 'Right'), 'Right');

    expect(rock.gesture).toBe('rock_on');
    expect(rock.fingerStates).toEqual({
      thumb: false,
      index: true,
      middle: false,
      ring: false,
      pinky: true,
    });

    expect(ily.gesture).toBe('i_love_you');
    expect(ily.fingerStates).toEqual({
      thumb: true,
      index: true,
      middle: false,
      ring: false,
      pinky: true,
    });
  });

  it('falls back to unknown on invalid landmark counts, degenerate hands, or unsupported poses', () => {
    expect(classifyHand([])).toMatchObject({ gesture: 'unknown', confidence: 0 });
    expect(classifyHand(getPresetLandmarks('open_palm').slice(0, 10))).toMatchObject({
      gesture: 'unknown',
      confidence: 0,
    });

    const zeroHand: NormalizedLandmark[] = Array.from({ length: 21 }, () => ({
      x: 0.5,
      y: 0.5,
      z: 0,
    }));
    const zeroPred = classifyHand(zeroHand);
    expect(zeroPred.gesture).toBe('unknown');
    expect(zeroPred.confidence).toBe(0);
    expect(analyzeFingerStates(zeroHand)).toEqual({
      thumb: false,
      index: false,
      middle: false,
      ring: false,
      pinky: false,
    });

    // Unsupported pose: start from closed_fist and extend ONLY the ring finger
    const ambiguous = getPresetLandmarks('closed_fist', 'Right');
    ambiguous[14] = { x: 0.56, y: 0.42, z: 0 };
    ambiguous[15] = { x: 0.56, y: 0.35, z: 0 };
    ambiguous[16] = { x: 0.56, y: 0.29, z: 0 };
    const ambPred = classifyHand(ambiguous, 'Right');
    const expectedUnknown: GestureId = 'unknown';
    expect(ambPred.gesture).toBe(expectedUnknown);
  });
});
