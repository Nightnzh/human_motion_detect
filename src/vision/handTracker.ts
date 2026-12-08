import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
} from '@mediapipe/tasks-vision';
import type {
  Handedness,
  NormalizedLandmark,
  TrackerStatus,
} from '../types/gesture';

export interface RawHandDetection {
  landmarks: NormalizedLandmark[];
  worldLandmarks?: NormalizedLandmark[];
  handedness: Handedness;
  handednessScore: number;
}

export interface HandTrackerInitOptions {
  maxHands?: 1 | 2;
  minDetectionConfidence?: number;
  onStatusChange?: (status: TrackerStatus, detail?: string) => void;
}

export interface HandTrackerUpdateOptions {
  maxHands?: 1 | 2;
  minDetectionConfidence?: number;
}

type RunningMode = 'VIDEO' | 'IMAGE';

const LOCAL_WASM_BASE = '/wasm';
const LOCAL_MODEL_PATH = '/models/hand_landmarker.task';
const CDN_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const CDN_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function mapHandedness(categoryName?: string): Handedness {
  if (categoryName === 'Left' || categoryName === 'Right') {
    return categoryName;
  }
  return 'Unknown';
}

function mapLandmarks(
  points?: Array<{ x: number; y: number; z: number; visibility?: number }>
): NormalizedLandmark[] {
  if (!points) return [];
  return points.map((pt) => ({
    x: pt.x,
    y: pt.y,
    z: pt.z,
    ...(pt.visibility !== undefined ? { visibility: pt.visibility } : {}),
  }));
}

async function isLocalAssetAvailable(url: string): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const response = await fetch(url, { method: 'HEAD' });
    if (!response.ok) return false;
    const contentType = response.headers.get('content-type') ?? '';
    // Vite SPA fallback serves index.html with 200 OK for missing public assets.
    if (contentType.includes('text/html')) return false;
    return true;
  } catch {
    return false;
  }
}

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private status: TrackerStatus = 'idle';
  private onStatusChange?: (status: TrackerStatus, detail?: string) => void;
  private maxHands: 1 | 2 = 2;
  private minDetectionConfidence = 0.5;
  private currentRunningMode: RunningMode = 'VIDEO';
  private lastTimestampMs = -1;
  private modeSwitchPromise: Promise<void> | null = null;
  private initPromise: Promise<void> | null = null;

  private setStatus(status: TrackerStatus, detail?: string): void {
    this.status = status;
    this.onStatusChange?.(status, detail);
  }

  public getStatus(): TrackerStatus {
    return this.status;
  }

  public getRunningMode(): RunningMode {
    return this.currentRunningMode;
  }

  public getLastTimestampMs(): number {
    return this.lastTimestampMs;
  }

  public async initialize(options?: HandTrackerInitOptions): Promise<void> {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.performInitialize(options).finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  private async performInitialize(options?: HandTrackerInitOptions): Promise<void> {
    if (options?.onStatusChange) {
      this.onStatusChange = options.onStatusChange;
    }
    if (options?.maxHands !== undefined) {
      this.maxHands = options.maxHands;
    }
    if (options?.minDetectionConfidence !== undefined) {
      this.minDetectionConfidence = options.minDetectionConfidence;
    }

    this.disposeLandmarkerOnly();
    this.setStatus('loading', '正在載入 MediaPipe 手部關鍵點模型…');

    try {
      const [hasLocalWasm, hasLocalModel] = await Promise.all([
        isLocalAssetAvailable(`${LOCAL_WASM_BASE}/vision_wasm_internal.wasm`),
        isLocalAssetAvailable(LOCAL_MODEL_PATH),
      ]);

      const wasmBase = hasLocalWasm ? LOCAL_WASM_BASE : CDN_WASM_BASE;
      const modelPath = hasLocalModel ? LOCAL_MODEL_PATH : CDN_MODEL_PATH;

      let vision;
      try {
        vision = await FilesetResolver.forVisionTasks(wasmBase);
      } catch {
        vision = await FilesetResolver.forVisionTasks(CDN_WASM_BASE);
      }

      const createWithModel = async (
        targetModelPath: string,
        delegate: 'GPU' | 'CPU'
      ): Promise<HandLandmarker> => {
        return HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: targetModelPath,
            delegate,
          },
          runningMode: 'VIDEO',
          numHands: this.maxHands,
          minHandDetectionConfidence: this.minDetectionConfidence,
          minHandPresenceConfidence: this.minDetectionConfidence,
          minTrackingConfidence: this.minDetectionConfidence,
        });
      };

      let landmarker: HandLandmarker | null = null;
      try {
        landmarker = await createWithModel(modelPath, 'GPU');
      } catch {
        try {
          landmarker = await createWithModel(modelPath, 'CPU');
        } catch {
          if (modelPath !== CDN_MODEL_PATH) {
            try {
              landmarker = await createWithModel(CDN_MODEL_PATH, 'GPU');
            } catch {
              landmarker = await createWithModel(CDN_MODEL_PATH, 'CPU');
            }
          }
        }
      }

      if (!landmarker) {
        throw new Error('無法建立 HandLandmarker 實例');
      }

      this.landmarker = landmarker;
      this.currentRunningMode = 'VIDEO';
      this.lastTimestampMs = -1;
      this.setStatus(
        'ready',
        hasLocalModel ? '模型就緒（本地資源）' : '模型就緒（CDN 資源）'
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '未知的模型載入錯誤';
      this.setStatus('error', `手部模型載入失敗：${message}`);
      throw error;
    }
  }

  public async updateOptions(options: HandTrackerUpdateOptions): Promise<void> {
    if (options.maxHands !== undefined) {
      this.maxHands = options.maxHands;
    }
    if (options.minDetectionConfidence !== undefined) {
      this.minDetectionConfidence = options.minDetectionConfidence;
    }

    if (!this.landmarker || this.status !== 'ready') {
      return;
    }

    await this.landmarker.setOptions({
      numHands: this.maxHands,
      minHandDetectionConfidence: this.minDetectionConfidence,
      minHandPresenceConfidence: this.minDetectionConfidence,
      minTrackingConfidence: this.minDetectionConfidence,
    });
  }

  private async ensureRunningMode(mode: RunningMode): Promise<void> {
    if (!this.landmarker || this.currentRunningMode === mode) {
      return;
    }
    if (this.modeSwitchPromise) {
      await this.modeSwitchPromise;
      if (this.currentRunningMode === mode) {
        return;
      }
    }
    this.modeSwitchPromise = this.landmarker
      .setOptions({ runningMode: mode })
      .then(() => {
        this.currentRunningMode = mode;
      })
      .finally(() => {
        this.modeSwitchPromise = null;
      });
    await this.modeSwitchPromise;
  }

  public detectVideoFrame(
    video: HTMLVideoElement,
    timestampMs: number
  ): RawHandDetection[] {
    if (!this.landmarker || this.status !== 'ready') {
      return [];
    }

    if (
      !video ||
      video.readyState < 2 ||
      video.videoWidth <= 0 ||
      video.videoHeight <= 0
    ) {
      return [];
    }

    if (this.currentRunningMode !== 'VIDEO') {
      void this.ensureRunningMode('VIDEO');
      return [];
    }

    if (!Number.isFinite(timestampMs) || timestampMs <= this.lastTimestampMs) {
      return [];
    }
    this.lastTimestampMs = timestampMs;

    const result = this.landmarker.detectForVideo(video, timestampMs);
    return this.formatResult(result);
  }

  public async detectImage(
    source: HTMLImageElement | HTMLCanvasElement | ImageBitmap
  ): Promise<RawHandDetection[]> {
    if (!this.landmarker || this.status !== 'ready') {
      return [];
    }

    await this.ensureRunningMode('IMAGE');
    const result = this.landmarker.detect(source);
    return this.formatResult(result);
  }

  private formatResult(result: HandLandmarkerResult): RawHandDetection[] {
    if (!result.landmarks || result.landmarks.length === 0) {
      return [];
    }

    return result.landmarks.map((landmarks, idx) => {
      const handednessInfo = result.handedness?.[idx]?.[0];
      const world = result.worldLandmarks?.[idx];
      return {
        landmarks: mapLandmarks(landmarks),
        ...(world ? { worldLandmarks: mapLandmarks(world) } : {}),
        handedness: mapHandedness(handednessInfo?.categoryName),
        handednessScore: handednessInfo?.score ?? 0,
      };
    });
  }

  private disposeLandmarkerOnly(): void {
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore cleanup errors on already-closed instances.
      }
      this.landmarker = null;
    }
    this.currentRunningMode = 'VIDEO';
    this.lastTimestampMs = -1;
    this.modeSwitchPromise = null;
  }

  public dispose(): void {
    this.disposeLandmarkerOnly();
    this.setStatus('idle');
  }
}
