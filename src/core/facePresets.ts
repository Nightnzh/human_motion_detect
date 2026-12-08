import type { ExpressionId, FaceBlendshapeMap } from '../types/face';
import type { NormalizedLandmark } from '../types/gesture';
import { clamp } from './geometry';

const TOTAL_FACE_LANDMARKS = 478;

const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const LEFT_EYEBROW_INDICES = [276, 283, 282, 295, 285];
const RIGHT_EYEBROW_INDICES = [46, 53, 52, 65, 55];

const LEFT_EYE_INDICES = [
  362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398,
];
const RIGHT_EYE_INDICES = [
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246,
];

const NOSE_BRIDGE_INDICES = [168, 6, 197, 195, 5, 4];

const OUTER_LIPS_INDICES = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];
const INNER_LIPS_INDICES = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

interface ExpressionShapeParams {
  browOuterDy: number;
  browInnerDy: number;
  leftEyeOpenness: number;
  rightEyeOpenness: number;
  mouthWidthScale: number;
  mouthCornerDy: number;
  mouthOpenY: number;
  upperLipLift: number;
  chinDrop: number;
  noseScrunchY: number;
}

const EXPRESSION_SHAPE: Record<ExpressionId, ExpressionShapeParams> = {
  happy: {
    browOuterDy: -0.004,
    browInnerDy: -0.002,
    leftEyeOpenness: 0.78,
    rightEyeOpenness: 0.78,
    mouthWidthScale: 1.24,
    mouthCornerDy: -0.016,
    mouthOpenY: 0.012,
    upperLipLift: -0.003,
    chinDrop: 0.005,
    noseScrunchY: 0,
  },
  surprised: {
    browOuterDy: -0.022,
    browInnerDy: -0.024,
    leftEyeOpenness: 1.45,
    rightEyeOpenness: 1.45,
    mouthWidthScale: 0.82,
    mouthCornerDy: 0.006,
    mouthOpenY: 0.036,
    upperLipLift: -0.006,
    chinDrop: 0.022,
    noseScrunchY: 0,
  },
  angry: {
    browOuterDy: 0.006,
    browInnerDy: 0.018,
    leftEyeOpenness: 0.65,
    rightEyeOpenness: 0.65,
    mouthWidthScale: 0.92,
    mouthCornerDy: 0.008,
    mouthOpenY: 0.001,
    upperLipLift: 0.002,
    chinDrop: 0,
    noseScrunchY: -0.003,
  },
  sad: {
    browOuterDy: 0.008,
    browInnerDy: 0.004,
    leftEyeOpenness: 0.85,
    rightEyeOpenness: 0.85,
    mouthWidthScale: 0.94,
    mouthCornerDy: 0.016,
    mouthOpenY: 0.002,
    upperLipLift: 0.002,
    chinDrop: 0.002,
    noseScrunchY: 0,
  },
  wink: {
    browOuterDy: -0.004,
    browInnerDy: -0.002,
    leftEyeOpenness: 0.08,
    rightEyeOpenness: 1.05,
    mouthWidthScale: 1.12,
    mouthCornerDy: -0.01,
    mouthOpenY: 0.005,
    upperLipLift: -0.002,
    chinDrop: 0.002,
    noseScrunchY: 0,
  },
  disgusted: {
    browOuterDy: 0.008,
    browInnerDy: 0.015,
    leftEyeOpenness: 0.62,
    rightEyeOpenness: 0.62,
    mouthWidthScale: 0.96,
    mouthCornerDy: 0.008,
    mouthOpenY: 0.008,
    upperLipLift: -0.012,
    chinDrop: 0.002,
    noseScrunchY: -0.009,
  },
  pout: {
    browOuterDy: -0.002,
    browInnerDy: -0.002,
    leftEyeOpenness: 0.98,
    rightEyeOpenness: 0.98,
    mouthWidthScale: 0.56,
    mouthCornerDy: 0.002,
    mouthOpenY: 0.006,
    upperLipLift: -0.004,
    chinDrop: 0.002,
    noseScrunchY: 0,
  },
  neutral: {
    browOuterDy: 0,
    browInnerDy: 0,
    leftEyeOpenness: 1,
    rightEyeOpenness: 1,
    mouthWidthScale: 1,
    mouthCornerDy: 0,
    mouthOpenY: 0.002,
    upperLipLift: 0,
    chinDrop: 0,
    noseScrunchY: 0,
  },
};

function buildBaseBlendshapes(expression: ExpressionId, pulse: number): FaceBlendshapeMap {
  const wiggle = pulse * 0.03;
  switch (expression) {
    case 'happy':
      return {
        mouthSmileLeft: clamp(0.9 + wiggle, 0, 1),
        mouthSmileRight: clamp(0.9 + wiggle, 0, 1),
        cheekSquintLeft: 0.74,
        cheekSquintRight: 0.74,
        eyeSquintLeft: 0.3,
        eyeSquintRight: 0.3,
        jawOpen: 0.14,
      };
    case 'surprised':
      return {
        jawOpen: clamp(0.88 + wiggle, 0, 1),
        eyeWideLeft: 0.88,
        eyeWideRight: 0.88,
        browInnerUp: 0.86,
        browOuterUpLeft: 0.86,
        browOuterUpRight: 0.86,
        mouthFunnel: 0.32,
      };
    case 'angry':
      return {
        browDownLeft: clamp(0.9 + wiggle, 0, 1),
        browDownRight: clamp(0.9 + wiggle, 0, 1),
        eyeSquintLeft: 0.82,
        eyeSquintRight: 0.82,
        mouthPressLeft: 0.84,
        mouthPressRight: 0.84,
        mouthFrownLeft: 0.44,
        mouthFrownRight: 0.44,
      };
    case 'sad':
      return {
        mouthFrownLeft: clamp(0.92 + wiggle, 0, 1),
        mouthFrownRight: clamp(0.92 + wiggle, 0, 1),
        mouthPressLeft: 0.78,
        mouthPressRight: 0.78,
        browDownLeft: 0.18,
        browDownRight: 0.18,
        eyeSquintLeft: 0.22,
        eyeSquintRight: 0.22,
      };
    case 'wink':
      return {
        eyeBlinkLeft: clamp(0.94 + wiggle * 0.5, 0, 1),
        eyeBlinkRight: 0.04,
        mouthSmileLeft: 0.32,
        mouthSmileRight: 0.12,
        cheekSquintLeft: 0.32,
      };
    case 'disgusted':
      return {
        noseSneerLeft: clamp(0.9 + wiggle, 0, 1),
        noseSneerRight: clamp(0.9 + wiggle, 0, 1),
        mouthUpperUpLeft: 0.86,
        mouthUpperUpRight: 0.86,
        browDownLeft: 0.66,
        browDownRight: 0.66,
        eyeSquintLeft: 0.72,
        eyeSquintRight: 0.72,
      };
    case 'pout':
      return {
        mouthPucker: clamp(0.92 + wiggle, 0, 1),
        mouthFunnel: 0.78,
        jawOpen: 0.06,
        mouthPressLeft: 0.22,
        mouthPressRight: 0.22,
      };
    case 'neutral':
      return {
        eyeBlinkLeft: 0.05,
        eyeBlinkRight: 0.05,
        mouthSmileLeft: 0.04,
        mouthSmileRight: 0.04,
      };
  }
}

function buildEyeLoop(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  openness: number,
  startOuterRight: boolean
): NormalizedLandmark[] {
  // 16 points: cornerA -> 7 lower lid points -> cornerB -> 7 upper lid points
  const effRy = ry * clamp(openness, 0.03, 1.6);
  const points: NormalizedLandmark[] = [];
  for (let i = 0; i < 16; i++) {
    // Parameterize angle around eye loop
    const baseAngle = (i / 16) * Math.PI * 2;
    const angle = startOuterRight ? Math.PI - baseAngle : baseAngle;
    const x = cx + Math.cos(angle) * rx;
    // Slight almond pinch near horizontal corners
    const y = cy + Math.sin(angle) * effRy;
    points.push({ x, y, z: -0.02, visibility: 1 });
  }
  return points;
}

function buildMouthLoops(
  cx: number,
  cy: number,
  params: ExpressionShapeParams,
  breathOpen: number
): { outer: NormalizedLandmark[]; inner: NormalizedLandmark[] } {
  const halfW = 0.036 * params.mouthWidthScale;
  const openY = Math.max(0.001, params.mouthOpenY + breathOpen);
  const upperThickness = 0.008;
  const lowerThickness = 0.011;

  // 20 points: 0 is left corner (61/78), 1..9 upper lip, 10 right corner (291/308), 11..19 lower lip
  const outer: NormalizedLandmark[] = [];
  const inner: NormalizedLandmark[] = [];

  for (let i = 0; i < 20; i++) {
    if (i <= 10) {
      // Left corner (t = -1) to right corner (t = +1) along upper lip
      const u = i / 10; // 0..1
      const t = u * 2 - 1; // -1..1
      const arch = Math.cos(t * Math.PI * 0.5);
      const cornerFactor = Math.pow(Math.abs(t), 1.6);

      const xOuter = cx + t * halfW;
      const yBase = cy + cornerFactor * params.mouthCornerDy;
      const cupidDip = Math.abs(t) < 0.25 ? 0.002 * (1 - Math.abs(t) / 0.25) : 0;

      const yInnerUpper = yBase - arch * openY * 0.45 + params.upperLipLift * arch;
      const yOuterUpper = yInnerUpper - upperThickness * (0.45 + 0.55 * arch) + cupidDip;

      outer.push({ x: xOuter, y: yOuterUpper, z: -0.03, visibility: 1 });
      inner.push({
        x: cx + t * halfW * 0.78,
        y: yInnerUpper,
        z: -0.028,
        visibility: 1,
      });
    } else {
      // Right corner back to left corner along lower lip
      const u = (i - 10) / 10; // 0..1 (10->20)
      const t = 1 - u * 2; // 1..-1
      const arch = Math.cos(t * Math.PI * 0.5);
      const cornerFactor = Math.pow(Math.abs(t), 1.6);

      const xOuter = cx + t * halfW;
      const yBase = cy + cornerFactor * params.mouthCornerDy;

      const yInnerLower = yBase + arch * openY * 0.75;
      const yOuterLower = yInnerLower + lowerThickness * (0.4 + 0.6 * arch);

      outer.push({ x: xOuter, y: yOuterLower, z: -0.03, visibility: 1 });
      inner.push({
        x: cx + t * halfW * 0.78,
        y: yInnerLower,
        z: -0.028,
        visibility: 1,
      });
    }
  }

  return { outer, inner };
}

export function getPresetFace(
  expression: ExpressionId,
  timeSec = 0
): { landmarks: NormalizedLandmark[]; blendshapes: FaceBlendshapeMap } {
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const pulse = Math.sin(safeTime * 1.9);
  const breath = Math.cos(safeTime * 1.4);

  const cx = 0.5 + pulse * 0.004;
  const cy = 0.42 + breath * 0.003;

  const params = EXPRESSION_SHAPE[expression];
  const blendshapes = buildBaseBlendshapes(expression, pulse);

  const landmarks: NormalizedLandmark[] = Array.from(
    { length: TOTAL_FACE_LANDMARKS },
    () => ({ x: cx, y: cy, z: 0, visibility: 1 })
  );

  // 1. Face oval (36 points clockwise starting at top center 10)
  const rx = 0.115;
  const ryTop = 0.165;
  const ryBottom = 0.18 + params.chinDrop;
  for (let i = 0; i < FACE_OVAL_INDICES.length; i++) {
    const theta = (i / FACE_OVAL_INDICES.length) * Math.PI * 2 - Math.PI / 2;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const ry = sinT >= 0 ? ryBottom : ryTop;
    const jawTaper = sinT > 0 ? 1 - 0.14 * sinT * sinT : 1;
    landmarks[FACE_OVAL_INDICES[i]] = {
      x: clamp(cx + cosT * rx * jawTaper, 0.1, 0.9),
      y: clamp(cy + sinT * ry, 0.1, 0.9),
      z: 0.01,
      visibility: 1,
    };
  }

  // 2. Eyebrows (outer -> inner)
  for (let i = 0; i < 5; i++) {
    const t = i / 4; // 0 = outer, 1 = inner
    const browDy = params.browOuterDy * (1 - t) + params.browInnerDy * t;
    const arch = Math.sin(t * Math.PI) * 0.008;

    // Left eyebrow (viewer right: 0.580 -> 0.520)
    landmarks[LEFT_EYEBROW_INDICES[i]] = {
      x: cx + 0.08 - t * 0.058,
      y: cy - 0.072 - arch + browDy,
      z: -0.02,
      visibility: 1,
    };

    // Right eyebrow (viewer left: 0.420 -> 0.480)
    landmarks[RIGHT_EYEBROW_INDICES[i]] = {
      x: cx - 0.08 + t * 0.058,
      y: cy - 0.072 - arch + browDy,
      z: -0.02,
      visibility: 1,
    };
  }

  // 3. Eyes (leftEye = viewer right, rightEye = viewer left)
  const leftEyePts = buildEyeLoop(
    cx + 0.047,
    cy - 0.04,
    0.024,
    0.011,
    params.leftEyeOpenness,
    true
  );
  for (let i = 0; i < LEFT_EYE_INDICES.length; i++) {
    landmarks[LEFT_EYE_INDICES[i]] = leftEyePts[i];
  }

  const rightEyePts = buildEyeLoop(
    cx - 0.047,
    cy - 0.04,
    0.024,
    0.011,
    params.rightEyeOpenness,
    false
  );
  for (let i = 0; i < RIGHT_EYE_INDICES.length; i++) {
    landmarks[RIGHT_EYE_INDICES[i]] = rightEyePts[i];
  }

  // 4. Nose bridge
  for (let i = 0; i < NOSE_BRIDGE_INDICES.length; i++) {
    const t = i / (NOSE_BRIDGE_INDICES.length - 1);
    const scrunch = t > 0.5 ? params.noseScrunchY * (t - 0.5) * 2 : 0;
    landmarks[NOSE_BRIDGE_INDICES[i]] = {
      x: cx,
      y: cy - 0.05 + t * 0.082 + scrunch,
      z: -0.025 - t * 0.02,
      visibility: 1,
    };
  }

  // 5. Outer & inner lips
  const breathOpen = Math.abs(pulse) * 0.002;
  const { outer, inner } = buildMouthLoops(cx, cy + 0.082, params, breathOpen);
  for (let i = 0; i < OUTER_LIPS_INDICES.length; i++) {
    landmarks[OUTER_LIPS_INDICES[i]] = outer[i];
  }
  for (let i = 0; i < INNER_LIPS_INDICES.length; i++) {
    landmarks[INNER_LIPS_INDICES[i]] = inner[i];
  }

  return { landmarks, blendshapes };
}
