import type {
  ExpressionId,
  ExpressionPrediction,
  FaceBlendshapeMap,
  FacialMetrics,
} from '../types/face';
import type { NormalizedLandmark } from '../types/gesture';
import { EXPRESSION_CATALOG, SUPPORTED_EXPRESSION_IDS } from './expressionCatalog';
import { clamp } from './geometry';

const NON_NEUTRAL_EXPRESSIONS: ReadonlyArray<Exclude<ExpressionId, 'neutral'>> = [
  'happy',
  'surprised',
  'angry',
  'sad',
  'wink',
  'disgusted',
  'pout',
];

const NEUTRAL_ACTIVATION_THRESHOLD = 0.32;

function readBlendshape(blendshapes: FaceBlendshapeMap | undefined | null, key: string): number {
  if (!blendshapes) return 0;
  const val = blendshapes[key];
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return clamp(val, 0, 1);
}

function avg2(a: number, b: number): number {
  return (a + b) * 0.5;
}

export function extractFacialMetrics(blendshapes: FaceBlendshapeMap): FacialMetrics {
  const smileLeft = readBlendshape(blendshapes, 'mouthSmileLeft');
  const smileRight = readBlendshape(blendshapes, 'mouthSmileRight');
  const jawOpen = readBlendshape(blendshapes, 'jawOpen');
  const browInnerUp = readBlendshape(blendshapes, 'browInnerUp');
  const browOuterUpLeft = readBlendshape(blendshapes, 'browOuterUpLeft');
  const browOuterUpRight = readBlendshape(blendshapes, 'browOuterUpRight');
  const browDownLeft = readBlendshape(blendshapes, 'browDownLeft');
  const browDownRight = readBlendshape(blendshapes, 'browDownRight');
  const leftEyeBlink = readBlendshape(blendshapes, 'eyeBlinkLeft');
  const rightEyeBlink = readBlendshape(blendshapes, 'eyeBlinkRight');

  return {
    smile: clamp(avg2(smileLeft, smileRight), 0, 1),
    mouthOpen: clamp(jawOpen, 0, 1),
    browRaise: clamp(0.45 * browInnerUp + 0.55 * avg2(browOuterUpLeft, browOuterUpRight), 0, 1),
    browFurrow: clamp(avg2(browDownLeft, browDownRight), 0, 1),
    leftEyeBlink: clamp(leftEyeBlink, 0, 1),
    rightEyeBlink: clamp(rightEyeBlink, 0, 1),
  };
}

function roundScore(value: number): number {
  return Number(clamp(value, 0, 1).toFixed(4));
}

export function classifyExpression(
  blendshapes: FaceBlendshapeMap,
  _landmarks?: NormalizedLandmark[]
): ExpressionPrediction {
  const metrics = extractFacialMetrics(blendshapes);

  const smile = metrics.smile;
  const cheekSquint = avg2(
    readBlendshape(blendshapes, 'cheekSquintLeft'),
    readBlendshape(blendshapes, 'cheekSquintRight')
  );
  const jawOpen = metrics.mouthOpen;
  const eyeWide = avg2(
    readBlendshape(blendshapes, 'eyeWideLeft'),
    readBlendshape(blendshapes, 'eyeWideRight')
  );
  const browInnerUp = readBlendshape(blendshapes, 'browInnerUp');
  const browOuterUp = avg2(
    readBlendshape(blendshapes, 'browOuterUpLeft'),
    readBlendshape(blendshapes, 'browOuterUpRight')
  );
  const browDown = metrics.browFurrow;
  const eyeSquint = avg2(
    readBlendshape(blendshapes, 'eyeSquintLeft'),
    readBlendshape(blendshapes, 'eyeSquintRight')
  );
  const frown = avg2(
    readBlendshape(blendshapes, 'mouthFrownLeft'),
    readBlendshape(blendshapes, 'mouthFrownRight')
  );
  const mouthPress = avg2(
    readBlendshape(blendshapes, 'mouthPressLeft'),
    readBlendshape(blendshapes, 'mouthPressRight')
  );
  const blinkL = metrics.leftEyeBlink;
  const blinkR = metrics.rightEyeBlink;
  const sneer = avg2(
    readBlendshape(blendshapes, 'noseSneerLeft'),
    readBlendshape(blendshapes, 'noseSneerRight')
  );
  const mouthUpperUp = avg2(
    readBlendshape(blendshapes, 'mouthUpperUpLeft'),
    readBlendshape(blendshapes, 'mouthUpperUpRight')
  );
  const mouthPucker = readBlendshape(blendshapes, 'mouthPucker');
  const mouthFunnel = readBlendshape(blendshapes, 'mouthFunnel');

  // 1. Happy: mouth smile + cheek squint, suppressed by frown/sneer
  const happyRaw =
    0.72 * smile +
    0.28 * Math.max(cheekSquint, smile * 0.85) -
    0.25 * frown -
    0.2 * sneer;

  // 2. Surprised: jaw open + wide eyes + raised brows, suppressed by browDown or low-jaw pucker
  const browUp = 0.5 * browInnerUp + 0.5 * browOuterUp;
  const surprisedRaw =
    0.42 * jawOpen +
    0.31 * eyeWide +
    0.27 * browUp -
    0.3 * browDown -
    0.35 * Math.max(0, mouthPucker - jawOpen);

  // 3. Angry: furrowed brows + eye squint + mouth press/frown, suppressed by smile/sneer
  const mouthTension = Math.max(mouthPress, 0.7 * frown);
  const angryRaw =
    0.5 * browDown +
    0.25 * eyeSquint +
    0.25 * mouthTension -
    0.25 * smile -
    0.2 * sneer;

  // 4. Sad: driven by mouth frown & pressed lips; eyebrow raising (browInnerUp/browOuterUp)
  // suppresses sad so plain eyebrow raises never misclassify as sad.
  const sadRaw =
    frown >= 0.25
      ? 0.82 * frown +
        0.18 * mouthPress -
        0.45 * browOuterUp -
        0.25 * browInnerUp -
        0.25 * smile -
        0.25 * jawOpen -
        0.35 * Math.max(0, browDown - frown * 0.5)
      : 0.45 * frown - 0.45 * browOuterUp - 0.25 * browInnerUp - 0.25 * smile - 0.25 * jawOpen;

  // 5. Wink: strong blink asymmetry (one eye closed, other open; bilateral blink must NOT win)
  const maxBlink = Math.max(blinkL, blinkR);
  const minBlink = Math.min(blinkL, blinkR);
  const blinkAsym = maxBlink - minBlink;
  const winkRaw =
    blinkAsym >= 0.35 && minBlink <= 0.45
      ? 0.65 * blinkAsym + 0.35 * maxBlink - 0.4 * minBlink
      : 0.1 * blinkAsym;

  // 6. Disgusted: nose sneer + upper lip raise + brow/eye squeeze
  const disgustedRaw =
    0.52 * sneer +
    0.3 * mouthUpperUp +
    0.1 * browDown +
    0.08 * eyeSquint -
    0.25 * smile;

  // 7. Pout: mouth pucker/funnel with LOW jawOpen so it does not collide with surprised
  const jawPenalty = jawOpen > 0.25 ? Math.min(1, (jawOpen - 0.25) * 1.45) : 0;
  const poutRaw =
    0.72 * mouthPucker +
    0.28 * mouthFunnel -
    0.75 * jawPenalty -
    0.25 * smile;

  const rawNonNeutral: Record<Exclude<ExpressionId, 'neutral'>, number> = {
    happy: clamp(happyRaw, 0, 1),
    surprised: clamp(surprisedRaw, 0, 1),
    angry: clamp(angryRaw, 0, 1),
    sad: clamp(sadRaw, 0, 1),
    wink: clamp(winkRaw, 0, 1),
    disgusted: clamp(disgustedRaw, 0, 1),
    pout: clamp(poutRaw, 0, 1),
  };

  let bestNonNeutral: Exclude<ExpressionId, 'neutral'> = 'happy';
  let maxNonNeutralScore = -1;
  for (const id of NON_NEUTRAL_EXPRESSIONS) {
    if (rawNonNeutral[id] > maxNonNeutralScore) {
      maxNonNeutralScore = rawNonNeutral[id];
      bestNonNeutral = id;
    }
  }

  const neutralScore = clamp(1 - maxNonNeutralScore, 0, 1);

  const scores: Record<ExpressionId, number> = {
    happy: roundScore(rawNonNeutral.happy),
    surprised: roundScore(rawNonNeutral.surprised),
    angry: roundScore(rawNonNeutral.angry),
    sad: roundScore(rawNonNeutral.sad),
    wink: roundScore(rawNonNeutral.wink),
    disgusted: roundScore(rawNonNeutral.disgusted),
    pout: roundScore(rawNonNeutral.pout),
    neutral: roundScore(neutralScore),
  };

  let expression: ExpressionId;
  let confidence: number;

  if (maxNonNeutralScore < NEUTRAL_ACTIVATION_THRESHOLD) {
    expression = 'neutral';
    confidence = scores.neutral;
  } else {
    expression = bestNonNeutral;
    confidence = scores[bestNonNeutral];
  }

  // Ensure all keys exist in scores
  for (const id of SUPPORTED_EXPRESSION_IDS) {
    if (!Number.isFinite(scores[id])) {
      scores[id] = 0;
    }
  }

  return {
    expression,
    confidence: roundScore(confidence),
    scores,
    metrics,
    metadata: EXPRESSION_CATALOG[expression],
  };
}
