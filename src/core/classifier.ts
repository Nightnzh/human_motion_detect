import type {
  GestureId,
  GesturePrediction,
  Handedness,
  NormalizedLandmark,
} from '../types/gesture';
import { GESTURE_CATALOG } from './gestureCatalog';
import {
  LANDMARK_INDEX,
  calculateVectorAngleDeg,
  clamp,
  getNormalizedDistance,
  getThumbIndexPinchRatio,
  safeDivide,
} from './geometry';
import { analyzeHandMetrics, type HandMetrics } from './fingerState';

interface CandidateScore {
  gesture: Exclude<GestureId, 'unknown'>;
  confidence: number;
}

const MIN_CLASSIFICATION_CONFIDENCE = 0.5;

function makePrediction(
  gesture: GestureId,
  confidence: number,
  metrics: HandMetrics
): GesturePrediction {
  const clampedConfidence = gesture === 'unknown' ? clamp(confidence, 0, 0.49) : clamp(confidence, 0, 1);
  return {
    gesture,
    confidence: Number(clampedConfidence.toFixed(4)),
    fingerStates: metrics.states,
    metadata: GESTURE_CATALOG[gesture],
  };
}

function avgScore(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function evaluateCandidates(
  landmarks: NormalizedLandmark[],
  metrics: HandMetrics
): CandidateScore[] {
  const { thumb, index, middle, ring, pinky, palmScale } = metrics;
  const candidates: CandidateScore[] = [];

  const pinchRatio = getThumbIndexPinchRatio(landmarks);
  const indexMiddleSpread = getNormalizedDistance(
    landmarks,
    LANDMARK_INDEX.INDEX_TIP,
    LANDMARK_INDEX.MIDDLE_TIP
  );
  const middleRingSpread = getNormalizedDistance(
    landmarks,
    LANDMARK_INDEX.MIDDLE_TIP,
    LANDMARK_INDEX.RING_TIP
  );
  const ringPinkySpread = getNormalizedDistance(
    landmarks,
    LANDMARK_INDEX.RING_TIP,
    LANDMARK_INDEX.PINKY_TIP
  );
  const indexMiddleAngle = calculateVectorAngleDeg(
    landmarks[LANDMARK_INDEX.INDEX_MCP],
    landmarks[LANDMARK_INDEX.INDEX_TIP],
    landmarks[LANDMARK_INDEX.MIDDLE_MCP],
    landmarks[LANDMARK_INDEX.MIDDLE_TIP]
  );

  const thumbTip = landmarks[LANDMARK_INDEX.THUMB_TIP];
  const thumbMcp = landmarks[LANDMARK_INDEX.THUMB_MCP];
  const wrist = landmarks[LANDMARK_INDEX.WRIST];

  const thumbDy = safeDivide(thumbTip.y - thumbMcp.y, palmScale, 0);
  const thumbDx = safeDivide(Math.abs(thumbTip.x - thumbMcp.x), palmScale, 0);
  const thumbWristDy = safeDivide(thumbTip.y - wrist.y, palmScale, 0);

  const ext = {
    thumb: thumb.score,
    index: index.score,
    middle: middle.score,
    ring: ring.score,
    pinky: pinky.score,
  };
  const curl = {
    thumb: 1 - thumb.score,
    index: 1 - index.score,
    middle: 1 - middle.score,
    ring: 1 - ring.score,
    pinky: 1 - pinky.score,
  };

  // 1. OK Sign: thumb & index tips touching/close, middle/ring/pinky extended
  if (pinchRatio < 0.38 && middle.extended && ring.extended && pinky.extended) {
    const pinchQuality = clamp((0.38 - pinchRatio) / 0.25, 0, 1);
    const fingersQuality = avgScore([ext.middle, ext.ring, ext.pinky]);
    const conf = 0.55 + 0.25 * pinchQuality + 0.2 * fingersQuality;
    candidates.push({ gesture: 'ok_sign', confidence: conf });
  }

  // 2. Pinch: thumb & index tips close & projected outward, middle/ring/pinky curled
  const isPinchLoop =
    pinchRatio < 0.36 &&
    index.tipToMcpRatio >= 0.48 &&
    index.tipToWristRatio > index.mcpToWristRatio * 1.04 &&
    index.pipAngle >= 80;
  if (isPinchLoop && !middle.extended && !ring.extended && !pinky.extended) {
    const pinchQuality = clamp((0.36 - pinchRatio) / 0.25, 0, 1);
    const loopQuality = clamp((index.tipToMcpRatio - 0.48) / 0.4, 0, 1);
    const curledOthers = avgScore([curl.middle, curl.ring, curl.pinky]);
    const conf = 0.54 + 0.22 * pinchQuality + 0.12 * loopQuality + 0.12 * curledOthers;
    candidates.push({ gesture: 'pinch', confidence: conf });
  }

  // 3. Thumbs Up: thumb extended upward, other 4 fingers curled
  if (
    thumb.extended &&
    !index.extended &&
    !middle.extended &&
    !ring.extended &&
    !pinky.extended &&
    thumbDy < -0.3 &&
    thumbWristDy < -0.15 &&
    Math.abs(thumbDy) > thumbDx * 0.72
  ) {
    const verticality = clamp((-thumbDy - 0.3) / 0.45, 0, 1);
    const fingerMatch = avgScore([ext.thumb, curl.index, curl.middle, curl.ring, curl.pinky]);
    const conf = 0.56 + 0.22 * verticality + 0.22 * fingerMatch;
    candidates.push({ gesture: 'thumbs_up', confidence: conf });
  }

  // 4. Thumbs Down: thumb extended downward, other 4 fingers curled
  if (
    thumb.extended &&
    !index.extended &&
    !middle.extended &&
    !ring.extended &&
    !pinky.extended &&
    thumbDy > 0.3 &&
    thumbWristDy > 0.15 &&
    thumbDy > thumbDx * 0.72
  ) {
    const verticality = clamp((thumbDy - 0.3) / 0.45, 0, 1);
    const fingerMatch = avgScore([ext.thumb, curl.index, curl.middle, curl.ring, curl.pinky]);
    const conf = 0.56 + 0.22 * verticality + 0.22 * fingerMatch;
    candidates.push({ gesture: 'thumbs_down', confidence: conf });
  }

  // 5. Closed Fist: all 5 fingers curled and not an outward pinch loop
  if (
    !thumb.extended &&
    !index.extended &&
    !middle.extended &&
    !ring.extended &&
    !pinky.extended &&
    (!isPinchLoop || pinchRatio >= 0.3)
  ) {
    const curlMatch = avgScore([curl.thumb, curl.index, curl.middle, curl.ring, curl.pinky]);
    const tightness = clamp((0.8 - index.tipToMcpRatio) / 0.45, 0, 1);
    const conf = 0.56 + 0.28 * curlMatch + 0.16 * tightness;
    candidates.push({ gesture: 'closed_fist', confidence: conf });
  }

  // 6. Open Palm: all 5 fingers extended & spread (pinchRatio well separated)
  if (
    thumb.extended &&
    index.extended &&
    middle.extended &&
    ring.extended &&
    pinky.extended &&
    pinchRatio >= 0.4
  ) {
    const extMatch = avgScore([ext.thumb, ext.index, ext.middle, ext.ring, ext.pinky]);
    const avgSpread = (indexMiddleSpread + middleRingSpread + ringPinkySpread) / 3;
    const spreadQuality = clamp((avgSpread - 0.14) / 0.2, 0, 1);
    const conf = 0.56 + 0.3 * extMatch + 0.14 * spreadQuality;
    candidates.push({ gesture: 'open_palm', confidence: conf });
  }

  // 7. Four Fingers: index, middle, ring, pinky extended; thumb curled
  if (
    !thumb.extended &&
    index.extended &&
    middle.extended &&
    ring.extended &&
    pinky.extended
  ) {
    const match = avgScore([curl.thumb, ext.index, ext.middle, ext.ring, ext.pinky]);
    const conf = 0.58 + 0.42 * match;
    candidates.push({ gesture: 'four_fingers', confidence: conf });
  }

  // 8. Three Fingers: index, middle, ring extended; thumb & pinky curled
  if (
    !thumb.extended &&
    index.extended &&
    middle.extended &&
    ring.extended &&
    !pinky.extended
  ) {
    const match = avgScore([curl.thumb, ext.index, ext.middle, ext.ring, curl.pinky]);
    const conf = 0.58 + 0.42 * match;
    candidates.push({ gesture: 'three_fingers', confidence: conf });
  }

  // 9. Victory: index & middle extended and separated; thumb, ring, pinky curled
  if (
    !thumb.extended &&
    index.extended &&
    middle.extended &&
    !ring.extended &&
    !pinky.extended &&
    (indexMiddleSpread >= 0.18 || indexMiddleAngle >= 9)
  ) {
    const match = avgScore([curl.thumb, ext.index, ext.middle, curl.ring, curl.pinky]);
    const vSpread = Math.max(
      clamp((indexMiddleSpread - 0.18) / 0.28, 0, 1),
      clamp((indexMiddleAngle - 9) / 18, 0, 1)
    );
    const conf = 0.56 + 0.3 * match + 0.14 * vSpread;
    candidates.push({ gesture: 'victory', confidence: conf });
  }

  // 10. Pointing Up: only index extended
  if (
    !thumb.extended &&
    index.extended &&
    !middle.extended &&
    !ring.extended &&
    !pinky.extended
  ) {
    const match = avgScore([curl.thumb, ext.index, curl.middle, curl.ring, curl.pinky]);
    const conf = 0.58 + 0.42 * match;
    candidates.push({ gesture: 'pointing_up', confidence: conf });
  }

  // 11. Rock On: index & pinky extended; thumb, middle, ring curled
  if (
    !thumb.extended &&
    index.extended &&
    !middle.extended &&
    !ring.extended &&
    pinky.extended
  ) {
    const match = avgScore([curl.thumb, ext.index, curl.middle, curl.ring, ext.pinky]);
    const conf = 0.58 + 0.42 * match;
    candidates.push({ gesture: 'rock_on', confidence: conf });
  }

  // 12. I Love You: thumb, index, pinky extended; middle & ring curled
  if (
    thumb.extended &&
    index.extended &&
    !middle.extended &&
    !ring.extended &&
    pinky.extended
  ) {
    const match = avgScore([ext.thumb, ext.index, curl.middle, curl.ring, ext.pinky]);
    const conf = 0.58 + 0.42 * match;
    candidates.push({ gesture: 'i_love_you', confidence: conf });
  }

  return candidates;
}

export function classifyHand(
  landmarks: NormalizedLandmark[],
  handedness: Handedness = 'Unknown'
): GesturePrediction {
  const metrics = analyzeHandMetrics(landmarks, handedness);
  if (!metrics.valid) {
    return makePrediction('unknown', 0, metrics);
  }

  const candidates = evaluateCandidates(landmarks, metrics);
  if (candidates.length === 0) {
    return makePrediction('unknown', 0.25, metrics);
  }

  candidates.sort((a, b) => b.confidence - a.confidence);
  const best = candidates[0];

  if (best.confidence < MIN_CLASSIFICATION_CONFIDENCE) {
    return makePrediction('unknown', best.confidence, metrics);
  }

  return makePrediction(best.gesture, best.confidence, metrics);
}
