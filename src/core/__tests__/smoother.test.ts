import { describe, expect, it } from 'vitest';
import type { GestureId, GesturePrediction } from '../../types/gesture';
import { GESTURE_CATALOG } from '../gestureCatalog';
import { GestureSmoother } from '../smoother';

function makePrediction(gesture: GestureId, confidence = 0.9): GesturePrediction {
  return {
    gesture,
    confidence,
    fingerStates: {
      thumb: false,
      index: false,
      middle: false,
      ring: false,
      pinky: false,
    },
    metadata: GESTURE_CATALOG[gesture],
  };
}

describe('GestureSmoother', () => {
  it('debounces initial state until minStableFrames consecutive majority frames', () => {
    const smoother = new GestureSmoother({
      windowSize: 5,
      minStableFrames: 3,
      confidenceAlpha: 0.5,
    });

    const r1 = smoother.update('hand-0', makePrediction('open_palm', 0.9));
    expect(r1.stableGesture).toBe('unknown');
    expect(r1.changed).toBe(false);

    const r2 = smoother.update('hand-0', makePrediction('open_palm', 0.9));
    expect(r2.stableGesture).toBe('unknown');
    expect(r2.changed).toBe(false);

    const r3 = smoother.update('hand-0', makePrediction('open_palm', 0.9));
    expect(r3.stableGesture).toBe('open_palm');
    expect(r3.changed).toBe(true);
    expect(r3.stableConfidence).toBeCloseTo(0.9, 3);
  });

  it('rejects single-frame noise spikes without flickering', () => {
    const smoother = new GestureSmoother({
      windowSize: 5,
      minStableFrames: 3,
      confidenceAlpha: 0.4,
    });

    for (let i = 0; i < 5; i++) {
      smoother.update('hand-0', makePrediction('victory', 0.95));
    }

    // Inject 1 noisy frame
    const noisy = smoother.update('hand-0', makePrediction('closed_fist', 0.6));
    expect(noisy.stableGesture).toBe('victory');
    expect(noisy.changed).toBe(false);

    // Next normal frame remains victory
    const next = smoother.update('hand-0', makePrediction('victory', 0.95));
    expect(next.stableGesture).toBe('victory');
    expect(next.changed).toBe(false);
  });

  it('switches gesture smoothly once new gesture holds majority for minStableFrames', () => {
    const smoother = new GestureSmoother({
      windowSize: 5,
      minStableFrames: 3,
      confidenceAlpha: 0.5,
    });

    for (let i = 0; i < 5; i++) {
      smoother.update('hand-0', makePrediction('open_palm', 0.9));
    }

    let switchedAt = -1;
    for (let i = 1; i <= 8; i++) {
      const res = smoother.update('hand-0', makePrediction('thumbs_up', 0.88));
      if (res.changed) {
        switchedAt = i;
        expect(res.stableGesture).toBe('thumbs_up');
        break;
      }
    }

    expect(switchedAt).toBe(5); // 2 frames to take majority in size-5 window + 3 stable frames
  });

  it('applies EMA confidence smoothing', () => {
    const smoother = new GestureSmoother({
      windowSize: 3,
      minStableFrames: 1,
      confidenceAlpha: 0.5,
    });

    const r1 = smoother.update('hand-0', makePrediction('ok_sign', 0.8));
    expect(r1.stableConfidence).toBeCloseTo(0.8, 4);

    const r2 = smoother.update('hand-0', makePrediction('ok_sign', 1.0));
    expect(r2.stableConfidence).toBeCloseTo(0.9, 4);

    const r3 = smoother.update('hand-0', makePrediction('ok_sign', 0.6));
    expect(r3.stableConfidence).toBeCloseTo(0.75, 4);
  });

  it('tracks multiple hands independently and supports reset and updateOptions', () => {
    const smoother = new GestureSmoother({
      windowSize: 5,
      minStableFrames: 2,
      confidenceAlpha: 0.5,
    });

    smoother.update('Left', makePrediction('open_palm', 0.9));
    const left2 = smoother.update('Left', makePrediction('open_palm', 0.9));
    expect(left2.stableGesture).toBe('open_palm');

    smoother.update('Right', makePrediction('rock_on', 0.92));
    const right2 = smoother.update('Right', makePrediction('rock_on', 0.92));
    expect(right2.stableGesture).toBe('rock_on');

    // Reset only Left
    smoother.reset('Left');
    const leftAfterReset = smoother.update('Left', makePrediction('pinch', 0.85));
    expect(leftAfterReset.stableGesture).toBe('unknown');

    // Right remains intact
    const rightCheck = smoother.update('Right', makePrediction('rock_on', 0.92));
    expect(rightCheck.stableGesture).toBe('rock_on');

    // Update options & reset all
    smoother.updateOptions({ windowSize: 3, minStableFrames: 1, confidenceAlpha: 0.8 });
    smoother.reset();
    const afterFullReset = smoother.update('Right', makePrediction('thumbs_down', 0.9));
    expect(afterFullReset.stableGesture).toBe('thumbs_down');
    expect(afterFullReset.changed).toBe(true);
  });
});
