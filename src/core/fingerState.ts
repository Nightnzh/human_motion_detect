import type { FingerStates, Handedness, NormalizedLandmark } from '../types/gesture';
import {
  GEOMETRY_EPSILON,
  LANDMARK_INDEX,
  calculateAngleDeg,
  clamp,
  distance2D,
  getPalmScale,
  isValidLandmarks,
  safeDivide,
} from './geometry';

export interface FingerMetric {
  extended: boolean;
  score: number;
  pipAngle: number;
  dipAngle: number;
  mcpAngle: number;
  tipToWristRatio: number;
  pipToWristRatio: number;
  mcpToWristRatio: number;
  tipToMcpRatio: number;
}

export interface ThumbMetric {
  extended: boolean;
  score: number;
  mcpAngle: number;
  ipAngle: number;
  tipToIndexMcpRatio: number;
  tipToMiddleMcpRatio: number;
  tipToPinkyMcpRatio: number;
  ipToPinkyMcpRatio: number;
  tipToWristRatio: number;
  mcpToWristRatio: number;
}

export interface HandMetrics {
  valid: boolean;
  palmScale: number;
  handedness: Handedness;
  thumb: ThumbMetric;
  index: FingerMetric;
  middle: FingerMetric;
  ring: FingerMetric;
  pinky: FingerMetric;
  states: FingerStates;
}

const EMPTY_FINGER_METRIC: FingerMetric = {
  extended: false,
  score: 0,
  pipAngle: 0,
  dipAngle: 0,
  mcpAngle: 0,
  tipToWristRatio: 0,
  pipToWristRatio: 0,
  mcpToWristRatio: 0,
  tipToMcpRatio: 0,
};

const EMPTY_THUMB_METRIC: ThumbMetric = {
  extended: false,
  score: 0,
  mcpAngle: 0,
  ipAngle: 0,
  tipToIndexMcpRatio: 0,
  tipToMiddleMcpRatio: 0,
  tipToPinkyMcpRatio: 0,
  ipToPinkyMcpRatio: 0,
  tipToWristRatio: 0,
  mcpToWristRatio: 0,
};

function analyzeNonThumbFinger(
  landmarks: NormalizedLandmark[],
  palmScale: number,
  mcpIdx: number,
  pipIdx: number,
  dipIdx: number,
  tipIdx: number
): FingerMetric {
  const wrist = landmarks[LANDMARK_INDEX.WRIST];
  const mcp = landmarks[mcpIdx];
  const pip = landmarks[pipIdx];
  const dip = landmarks[dipIdx];
  const tip = landmarks[tipIdx];

  const mcpAngle = calculateAngleDeg(wrist, mcp, pip);
  const pipAngle = calculateAngleDeg(mcp, pip, dip);
  const dipAngle = calculateAngleDeg(pip, dip, tip);

  const tipToWristRatio = safeDivide(distance2D(tip, wrist), palmScale, 0);
  const pipToWristRatio = safeDivide(distance2D(pip, wrist), palmScale, 0);
  const mcpToWristRatio = safeDivide(distance2D(mcp, wrist), palmScale, 0);
  const tipToMcpRatio = safeDivide(distance2D(tip, mcp), palmScale, 0);

  const pipScore = clamp((pipAngle - 115) / 50, 0, 1);
  const dipScore = clamp((dipAngle - 115) / 50, 0, 1);
  const mcpScore = clamp((mcpAngle - 110) / 50, 0, 1);
  const angleScore = 0.55 * pipScore + 0.3 * dipScore + 0.15 * mcpScore;

  const radialRatio = safeDivide(tipToWristRatio, pipToWristRatio, 0);
  const mcpRatio = safeDivide(tipToWristRatio, mcpToWristRatio, 0);
  const radialScore = clamp((radialRatio - 1.02) / 0.25, 0, 1);
  const mcpDistScore = clamp((mcpRatio - 1.15) / 0.55, 0, 1);
  const distScore = 0.55 * radialScore + 0.45 * mcpDistScore;

  const score = clamp(0.55 * angleScore + 0.45 * distScore, 0, 1);
  const extended =
    score >= 0.5 && pipAngle >= 120 && tipToWristRatio > mcpToWristRatio * 1.1;

  return {
    extended,
    score,
    pipAngle,
    dipAngle,
    mcpAngle,
    tipToWristRatio,
    pipToWristRatio,
    mcpToWristRatio,
    tipToMcpRatio,
  };
}

function analyzeThumb(landmarks: NormalizedLandmark[], palmScale: number): ThumbMetric {
  const wrist = landmarks[LANDMARK_INDEX.WRIST];
  const cmc = landmarks[LANDMARK_INDEX.THUMB_CMC];
  const mcp = landmarks[LANDMARK_INDEX.THUMB_MCP];
  const ip = landmarks[LANDMARK_INDEX.THUMB_IP];
  const tip = landmarks[LANDMARK_INDEX.THUMB_TIP];
  const indexMcp = landmarks[LANDMARK_INDEX.INDEX_MCP];
  const middleMcp = landmarks[LANDMARK_INDEX.MIDDLE_MCP];
  const pinkyMcp = landmarks[LANDMARK_INDEX.PINKY_MCP];

  const mcpAngle = calculateAngleDeg(cmc, mcp, ip);
  const ipAngle = calculateAngleDeg(mcp, ip, tip);

  const tipToIndexMcpRatio = safeDivide(distance2D(tip, indexMcp), palmScale, 0);
  const tipToMiddleMcpRatio = safeDivide(distance2D(tip, middleMcp), palmScale, 0);
  const tipToPinkyMcpRatio = safeDivide(distance2D(tip, pinkyMcp), palmScale, 0);
  const ipToPinkyMcpRatio = safeDivide(distance2D(ip, pinkyMcp), palmScale, 0);
  const tipToWristRatio = safeDivide(distance2D(tip, wrist), palmScale, 0);
  const mcpToWristRatio = safeDivide(distance2D(mcp, wrist), palmScale, 0);

  const angleScore =
    0.5 * clamp((mcpAngle - 125) / 40, 0, 1) +
    0.5 * clamp((ipAngle - 125) / 40, 0, 1);

  const abductionScore =
    0.4 * clamp((tipToIndexMcpRatio - 0.55) / 0.35, 0, 1) +
    0.35 * clamp((tipToPinkyMcpRatio - 0.95) / 0.45, 0, 1) +
    0.25 * clamp((tipToMiddleMcpRatio - 0.72) / 0.38, 0, 1);

  const outwardFactor = clamp(
    (safeDivide(tipToPinkyMcpRatio, ipToPinkyMcpRatio, 0) - 0.95) / 0.15,
    0,
    1
  );
  const wristFactor = clamp(
    (safeDivide(tipToWristRatio, mcpToWristRatio, 0) - 1.15) / 0.25,
    0,
    1
  );

  const score = clamp(
    0.35 * angleScore + 0.4 * abductionScore + 0.15 * outwardFactor + 0.1 * wristFactor,
    0,
    1
  );

  const extended =
    score >= 0.52 &&
    tipToIndexMcpRatio >= 0.62 &&
    tipToPinkyMcpRatio >= 1.0 &&
    tipToWristRatio > mcpToWristRatio * 1.18;

  return {
    extended,
    score,
    mcpAngle,
    ipAngle,
    tipToIndexMcpRatio,
    tipToMiddleMcpRatio,
    tipToPinkyMcpRatio,
    ipToPinkyMcpRatio,
    tipToWristRatio,
    mcpToWristRatio,
  };
}

export function analyzeHandMetrics(
  landmarks: NormalizedLandmark[],
  handedness: Handedness = 'Unknown'
): HandMetrics {
  const palmScale = getPalmScale(landmarks);
  if (!isValidLandmarks(landmarks) || palmScale <= GEOMETRY_EPSILON) {
    return {
      valid: false,
      palmScale: 0,
      handedness,
      thumb: EMPTY_THUMB_METRIC,
      index: EMPTY_FINGER_METRIC,
      middle: EMPTY_FINGER_METRIC,
      ring: EMPTY_FINGER_METRIC,
      pinky: EMPTY_FINGER_METRIC,
      states: {
        thumb: false,
        index: false,
        middle: false,
        ring: false,
        pinky: false,
      },
    };
  }

  const thumb = analyzeThumb(landmarks, palmScale);
  const index = analyzeNonThumbFinger(
    landmarks,
    palmScale,
    LANDMARK_INDEX.INDEX_MCP,
    LANDMARK_INDEX.INDEX_PIP,
    LANDMARK_INDEX.INDEX_DIP,
    LANDMARK_INDEX.INDEX_TIP
  );
  const middle = analyzeNonThumbFinger(
    landmarks,
    palmScale,
    LANDMARK_INDEX.MIDDLE_MCP,
    LANDMARK_INDEX.MIDDLE_PIP,
    LANDMARK_INDEX.MIDDLE_DIP,
    LANDMARK_INDEX.MIDDLE_TIP
  );
  const ring = analyzeNonThumbFinger(
    landmarks,
    palmScale,
    LANDMARK_INDEX.RING_MCP,
    LANDMARK_INDEX.RING_PIP,
    LANDMARK_INDEX.RING_DIP,
    LANDMARK_INDEX.RING_TIP
  );
  const pinky = analyzeNonThumbFinger(
    landmarks,
    palmScale,
    LANDMARK_INDEX.PINKY_MCP,
    LANDMARK_INDEX.PINKY_PIP,
    LANDMARK_INDEX.PINKY_DIP,
    LANDMARK_INDEX.PINKY_TIP
  );

  return {
    valid: true,
    palmScale,
    handedness,
    thumb,
    index,
    middle,
    ring,
    pinky,
    states: {
      thumb: thumb.extended,
      index: index.extended,
      middle: middle.extended,
      ring: ring.extended,
      pinky: pinky.extended,
    },
  };
}

export function analyzeFingerStates(
  landmarks: NormalizedLandmark[],
  handedness: Handedness = 'Unknown'
): FingerStates {
  return analyzeHandMetrics(landmarks, handedness).states;
}
