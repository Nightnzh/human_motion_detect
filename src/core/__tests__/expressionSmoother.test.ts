import { describe, expect, it } from 'vitest';
import type { ExpressionId, ExpressionPrediction } from '../../types/face';
import { EXPRESSION_CATALOG } from '../expressionCatalog';
import { ExpressionSmoother } from '../expressionSmoother';

function makeExpressionPrediction(
  expression: ExpressionId,
  confidence = 0.9
): ExpressionPrediction {
  return {
    expression,
    confidence,
    scores: {
      happy: expression === 'happy' ? confidence : 0.05,
      surprised: expression === 'surprised' ? confidence : 0.05,
      angry: expression === 'angry' ? confidence : 0.05,
      sad: expression === 'sad' ? confidence : 0.05,
      wink: expression === 'wink' ? confidence : 0.05,
      disgusted: expression === 'disgusted' ? confidence : 0.05,
      pout: expression === 'pout' ? confidence : 0.05,
      neutral: expression === 'neutral' ? confidence : 0.05,
    },
    metrics: {
      smile: 0,
      mouthOpen: 0,
      browRaise: 0,
      browFurrow: 0,
      leftEyeBlink: 0,
      rightEyeBlink: 0,
    },
    metadata: EXPRESSION_CATALOG[expression],
  };
}

describe('ExpressionSmoother', () => {
  it('debounces initial transition from neutral until minStableFrames', () => {
    const smoother = new ExpressionSmoother({
      windowSize: 5,
      minStableFrames: 3,
      confidenceAlpha: 0.5,
    });

    const r1 = smoother.update('face-0', makeExpressionPrediction('happy', 0.9));
    expect(r1.stableExpression).toBe('neutral');
    expect(r1.changed).toBe(false);

    const r2 = smoother.update('face-0', makeExpressionPrediction('happy', 0.9));
    expect(r2.stableExpression).toBe('neutral');
    expect(r2.changed).toBe(false);

    const r3 = smoother.update('face-0', makeExpressionPrediction('happy', 0.9));
    expect(r3.stableExpression).toBe('happy');
    expect(r3.changed).toBe(true);
    expect(r3.stableConfidence).toBeCloseTo(0.9, 3);
  });

  it('ignores single-frame expression noise spikes', () => {
    const smoother = new ExpressionSmoother({
      windowSize: 5,
      minStableFrames: 3,
      confidenceAlpha: 0.4,
    });

    for (let i = 0; i < 5; i++) {
      smoother.update('face-0', makeExpressionPrediction('surprised', 0.92));
    }

    const spike = smoother.update('face-0', makeExpressionPrediction('angry', 0.7));
    expect(spike.stableExpression).toBe('surprised');
    expect(spike.changed).toBe(false);

    const next = smoother.update('face-0', makeExpressionPrediction('surprised', 0.92));
    expect(next.stableExpression).toBe('surprised');
    expect(next.changed).toBe(false);
  });

  it('switches expression cleanly after majority + minStableFrames', () => {
    const smoother = new ExpressionSmoother({
      windowSize: 5,
      minStableFrames: 3,
      confidenceAlpha: 0.5,
    });

    for (let i = 0; i < 5; i++) {
      smoother.update('face-0', makeExpressionPrediction('happy', 0.9));
    }

    let switchedAt = -1;
    for (let i = 1; i <= 8; i++) {
      const res = smoother.update('face-0', makeExpressionPrediction('wink', 0.88));
      if (res.changed) {
        switchedAt = i;
        expect(res.stableExpression).toBe('wink');
        break;
      }
    }

    expect(switchedAt).toBe(5);
  });

  it('tracks multiple faces independently and supports updateOptions and reset', () => {
    const smoother = new ExpressionSmoother({
      windowSize: 5,
      minStableFrames: 2,
      confidenceAlpha: 0.5,
    });

    smoother.update('face-0', makeExpressionPrediction('happy', 0.9));
    const f0 = smoother.update('face-0', makeExpressionPrediction('happy', 0.9));
    expect(f0.stableExpression).toBe('happy');

    smoother.update('face-1', makeExpressionPrediction('sad', 0.86));
    const f1 = smoother.update('face-1', makeExpressionPrediction('sad', 0.86));
    expect(f1.stableExpression).toBe('sad');

    smoother.reset('face-0');
    const f0Reset = smoother.update('face-0', makeExpressionPrediction('pout', 0.88));
    expect(f0Reset.stableExpression).toBe('neutral');

    const f1Still = smoother.update('face-1', makeExpressionPrediction('sad', 0.86));
    expect(f1Still.stableExpression).toBe('sad');

    smoother.updateOptions({ windowSize: 3, minStableFrames: 1, confidenceAlpha: 0.8 });
    smoother.reset();
    const f1Immediate = smoother.update('face-1', makeExpressionPrediction('angry', 0.9));
    expect(f1Immediate.stableExpression).toBe('angry');
    expect(f1Immediate.changed).toBe(true);
  });
});
