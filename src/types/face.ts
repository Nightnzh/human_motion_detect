import type { NormalizedLandmark } from './gesture';

export type ExpressionId =
  | 'happy'
  | 'surprised'
  | 'angry'
  | 'sad'
  | 'wink'
  | 'disgusted'
  | 'pout'
  | 'neutral';

export type FaceBlendshapeMap = Record<string, number>;

export interface FacialMetrics {
  smile: number;
  mouthOpen: number;
  browRaise: number;
  browFurrow: number;
  leftEyeBlink: number;
  rightEyeBlink: number;
}

export interface ExpressionMetadata {
  id: ExpressionId;
  labelZh: string;
  labelEn: string;
  emoji: string;
  descriptionZh: string;
  accentColor: string;
}

export interface ExpressionPrediction {
  expression: ExpressionId;
  confidence: number;
  scores: Record<ExpressionId, number>;
  metrics: FacialMetrics;
  metadata: ExpressionMetadata;
}

export interface DetectedFace {
  faceIndex: number;
  landmarks: NormalizedLandmark[];
  blendshapes: FaceBlendshapeMap;
  prediction: ExpressionPrediction;
  stableExpression: ExpressionId;
  stableConfidence: number;
}

export interface ExpressionHistoryEntry {
  id: string;
  timestamp: number;
  faceIndex: number;
  expression: ExpressionId;
  labelZh: string;
  emoji: string;
  confidence: number;
}

export interface FaceRenderOptions {
  mirror: boolean;
  showFaceMesh: boolean;
  showFaceBoundingBox: boolean;
  showFaceLabel: boolean;
}
