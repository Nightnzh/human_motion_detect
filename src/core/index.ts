export { GESTURE_CATALOG, SUPPORTED_GESTURE_IDS, SUPPORTED_GESTURES } from './gestureCatalog';
export {
  EXPECTED_LANDMARK_COUNT,
  GEOMETRY_EPSILON,
  LANDMARK_INDEX,
  calculateAngleDeg,
  calculateVectorAngleDeg,
  clamp,
  distance2D,
  distance3D,
  getNormalizedDistance,
  getPalmCenter,
  getPalmScale,
  getThumbIndexPinchRatio,
  isValidLandmarks,
  safeDivide,
  subtractVec,
  type Vec3,
} from './geometry';
export {
  analyzeFingerStates,
  analyzeHandMetrics,
  type FingerMetric,
  type HandMetrics,
  type ThumbMetric,
} from './fingerState';
export { classifyHand } from './classifier';
export {
  GestureSmoother,
  type GestureSmootherOptions,
  type SmoothedGestureResult,
} from './smoother';
export { getPresetLandmarks } from './presets';
export {
  EXPRESSION_CATALOG,
  SUPPORTED_EXPRESSION_IDS,
  SUPPORTED_EXPRESSIONS,
} from './expressionCatalog';
export { classifyExpression, extractFacialMetrics } from './expressionClassifier';
export {
  ExpressionSmoother,
  type ExpressionSmootherOptions,
  type SmoothedExpressionResult,
} from './expressionSmoother';
export { getPresetFace } from './facePresets';
