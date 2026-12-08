import type { FaceRenderOptions } from './face';

export type Handedness = 'Left' | 'Right' | 'Unknown';

export type GestureId =
  | 'open_palm'
  | 'closed_fist'
  | 'thumbs_up'
  | 'thumbs_down'
  | 'victory'
  | 'pointing_up'
  | 'ok_sign'
  | 'rock_on'
  | 'i_love_you'
  | 'three_fingers'
  | 'four_fingers'
  | 'pinch'
  | 'unknown';

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface FingerStates {
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
}

export interface GestureMetadata {
  id: GestureId;
  labelZh: string;
  labelEn: string;
  emoji: string;
  descriptionZh: string;
}

export interface GesturePrediction {
  gesture: GestureId;
  confidence: number;
  fingerStates: FingerStates;
  metadata: GestureMetadata;
}

export interface DetectedHand {
  handIndex: number;
  handedness: Handedness;
  handednessScore: number;
  landmarks: NormalizedLandmark[];
  worldLandmarks?: NormalizedLandmark[];
  prediction: GesturePrediction;
  stableGesture: GestureId;
  stableConfidence: number;
}

export interface GestureHistoryEntry {
  id: string;
  timestamp: number;
  handedness: Handedness;
  gesture: GestureId;
  labelZh: string;
  emoji: string;
  confidence: number;
}

export type InputMode = 'webcam' | 'upload' | 'demo';

export type TrackerStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface RenderOptions {
  mirror: boolean;
  showSkeleton: boolean;
  showLandmarks: boolean;
  showLandmarkIds: boolean;
  showBoundingBox: boolean;
  showLabel: boolean;
}

export interface DetectionSettings {
  maxHands: 1 | 2;
  minDetectionConfidence: number;
  smoothingWindow: number;
  minStableFrames: number;
  mirror: boolean;
  renderOptions: RenderOptions;
  enableHandDetection: boolean;
  enableFaceDetection: boolean;
  maxFaces: 1 | 2;
  faceRenderOptions: FaceRenderOptions;
}
