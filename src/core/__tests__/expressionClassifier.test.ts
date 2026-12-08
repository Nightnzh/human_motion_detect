import { describe, expect, it } from 'vitest';
import type { ExpressionId, FaceBlendshapeMap } from '../../types/face';
import {
  EXPRESSION_CATALOG,
  SUPPORTED_EXPRESSION_IDS,
  SUPPORTED_EXPRESSIONS,
  classifyExpression,
  extractFacialMetrics,
  getPresetFace,
} from '../index';

const REQUIRED_CONTOUR_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
  276, 283, 282, 295, 285,
  46, 53, 52, 65, 55,
  362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398,
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246,
  168, 6, 197, 195, 5, 4,
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

describe('expressionCatalog', () => {
  it('defines all 8 supported expressions with Traditional Chinese labels and emojis', () => {
    expect(SUPPORTED_EXPRESSIONS).toHaveLength(8);
    expect(SUPPORTED_EXPRESSION_IDS).toHaveLength(8);
    expect(EXPRESSION_CATALOG.happy.labelZh).toBe('開心微笑');
    expect(EXPRESSION_CATALOG.surprised.labelZh).toBe('驚訝');
    expect(EXPRESSION_CATALOG.angry.labelZh).toBe('生氣');
    expect(EXPRESSION_CATALOG.sad.labelZh).toBe('難過');
    expect(EXPRESSION_CATALOG.wink.labelZh).toBe('眨眼');
    expect(EXPRESSION_CATALOG.disgusted.labelZh).toBe('厭惡');
    expect(EXPRESSION_CATALOG.pout.labelZh).toBe('嘟嘴');
    expect(EXPRESSION_CATALOG.neutral.labelZh).toBe('平靜自然');
  });
});

describe('facePresets & classifyExpression round-trip', () => {
  const times = [0, 0.5, 1.4, 3.2, 7.0];

  it('generates 478-landmark presets and classifies all 8 back to themselves with confidence >= 0.80', () => {
    for (const expression of SUPPORTED_EXPRESSION_IDS) {
      for (const t of times) {
        const preset = getPresetFace(expression, t);
        expect(preset.landmarks).toHaveLength(478);

        for (const idx of REQUIRED_CONTOUR_INDICES) {
          const lm = preset.landmarks[idx];
          expect(lm).toBeDefined();
          expect(Number.isFinite(lm.x)).toBe(true);
          expect(Number.isFinite(lm.y)).toBe(true);
          expect(lm.x).toBeGreaterThan(0.1);
          expect(lm.x).toBeLessThan(0.9);
          expect(lm.y).toBeGreaterThan(0.1);
          expect(lm.y).toBeLessThan(0.9);
        }

        const pred = classifyExpression(preset.blendshapes, preset.landmarks);
        expect(pred.expression, `expression=${expression}, t=${t}`).toBe(expression);
        expect(pred.confidence, `confidence=${expression}, t=${t}`).toBeGreaterThanOrEqual(0.8);
        expect(pred.metadata.id).toBe(expression);
      }
    }
  });
});

describe('expression disambiguation & edge cases', () => {
  it('does NOT classify bilateral eye blink as wink', () => {
    const bilateralBlink: FaceBlendshapeMap = {
      eyeBlinkLeft: 0.92,
      eyeBlinkRight: 0.9,
    };
    const pred = classifyExpression(bilateralBlink);
    expect(pred.expression).not.toBe('wink');
    expect(pred.scores.wink).toBeLessThan(0.32);

    const unilateralWink: FaceBlendshapeMap = {
      eyeBlinkLeft: 0.05,
      eyeBlinkRight: 0.92,
    };
    const winkPred = classifyExpression(unilateralWink);
    expect(winkPred.expression).toBe('wink');
    expect(winkPred.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('distinguishes pout (low jawOpen) from surprised (high jawOpen)', () => {
    const poutPred = classifyExpression({
      mouthPucker: 0.9,
      mouthFunnel: 0.7,
      jawOpen: 0.05,
    });
    expect(poutPred.expression).toBe('pout');

    const surprisedWithFunnel = classifyExpression({
      jawOpen: 0.85,
      eyeWideLeft: 0.85,
      eyeWideRight: 0.85,
      browInnerUp: 0.8,
      browOuterUpLeft: 0.8,
      browOuterUpRight: 0.8,
      mouthPucker: 0.45,
      mouthFunnel: 0.6,
    });
    expect(surprisedWithFunnel.expression).toBe('surprised');
    expect(surprisedWithFunnel.scores.pout).toBeLessThan(0.3);
  });

  it('falls back to neutral when blendshapes are below activation threshold, empty, or NaN', () => {
    const emptyPred = classifyExpression({});
    expect(emptyPred.expression).toBe('neutral');
    expect(emptyPred.confidence).toBeCloseTo(1, 3);

    const mildNoisePred = classifyExpression({
      mouthSmileLeft: 0.18,
      mouthSmileRight: 0.16,
      jawOpen: 0.1,
      browInnerUp: 0.15,
    });
    expect(mildNoisePred.expression).toBe('neutral');

    const nanPred = classifyExpression({
      mouthSmileLeft: Number.NaN,
      jawOpen: Number.POSITIVE_INFINITY,
      browDownLeft: -0.5,
      eyeBlinkLeft: Number.NaN,
      eyeBlinkRight: -1,
    });
    const expectedNeutral: ExpressionId = 'neutral';
    expect(nanPred.expression).toBe(expectedNeutral);
    expect(Number.isNaN(nanPred.confidence)).toBe(false);

    const metrics = extractFacialMetrics({
      mouthSmileLeft: Number.NaN,
      mouthSmileRight: 2.0,
      jawOpen: -1.0,
      eyeBlinkLeft: 2.5,
      eyeBlinkRight: Number.NEGATIVE_INFINITY,
    });
    expect(metrics.smile).toBeCloseTo(0.5, 4);
    expect(metrics.mouthOpen).toBe(0);
    expect(metrics.leftEyeBlink).toBe(1);
    expect(metrics.rightEyeBlink).toBe(0);
  });

  it('does NOT classify eyebrow raising as sad and detects sad without eyebrow raising', () => {
    const fullBrowRaise = classifyExpression({
      browInnerUp: 0.95,
      browOuterUpLeft: 0.9,
      browOuterUpRight: 0.9,
    });
    expect(fullBrowRaise.expression).not.toBe('sad');
    expect(fullBrowRaise.scores.sad).toBe(0);

    const innerBrowRaiseOnly = classifyExpression({
      browInnerUp: 0.95,
    });
    expect(innerBrowRaiseOnly.expression).not.toBe('sad');
    expect(innerBrowRaiseOnly.scores.sad).toBe(0);

    const sadWithoutBrowRaise = classifyExpression({
      mouthFrownLeft: 0.7,
      mouthFrownRight: 0.7,
      mouthPressLeft: 0.35,
      mouthPressRight: 0.35,
    });
    expect(sadWithoutBrowRaise.expression).toBe('sad');
    expect(sadWithoutBrowRaise.metrics.browRaise).toBe(0);

    const angryWithFrown = classifyExpression({
      browDownLeft: 0.9,
      browDownRight: 0.9,
      eyeSquintLeft: 0.8,
      eyeSquintRight: 0.8,
      mouthPressLeft: 0.8,
      mouthPressRight: 0.8,
      mouthFrownLeft: 0.44,
      mouthFrownRight: 0.44,
    });
    expect(angryWithFrown.expression).toBe('angry');
  });
});
