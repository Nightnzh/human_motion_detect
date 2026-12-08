import {
  FilesetResolver,
  FaceLandmarker,
  type FaceLandmarkerResult,
} from '@mediapipe/tasks-vision';
import type { FaceBlendshapeMap } from '../types/face';
import type { NormalizedLandmark, TrackerStatus } from '../types/gesture';

export interface RawFaceDetection {
  landmarks: NormalizedLandmark[];
  blendshapes: FaceBlendshapeMap;
}

export interface FaceTrackerInitOptions {
  maxFaces?: 1 | 2;
  minDetectionConfidence?: number;
  onStatusChange?: (status: TrackerStatus, detail?: string) => void;
}

export interface FaceTrackerUpdateOptions {
  maxFaces?: 1 | 2;
  minDetectionConfidence?: number;
}

type RunningMode = 'VIDEO' | 'IMAGE';

const LOCAL_WASM_BASE = '/wasm';
const LOCAL_MODEL_PATH = '/models/face_landmarker.task';
const CDN_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const CDN_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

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

export class FaceTracker {
  private landmarker: FaceLandmarker | null = null;
  private status: TrackerStatus = 'idle';
  private onStatusChange?: (status: TrackerStatus, detail?: string) => void;
  private maxFaces: 1 | 2 = 1;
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

  public async initialize(options?: FaceTrackerInitOptions): Promise<void> {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.performInitialize(options).finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  private async performInitialize(
    options?: FaceTrackerInitOptions
  ): Promise<void> {
    if (options?.onStatusChange) {
      this.onStatusChange = options.onStatusChange;
    }
    if (options?.maxFaces !== undefined) {
      this.maxFaces = options.maxFaces;
    }
    if (options?.minDetectionConfidence !== undefined) {
      this.minDetectionConfidence = options.minDetectionConfidence;
    }

    this.disposeLandmarkerOnly();
    this.setStatus('loading', '正在載入 MediaPipe 臉部關鍵點與表情模型…');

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
      ): Promise<FaceLandmarker> => {
        return FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: targetModelPath,
            delegate,
          },
          runningMode: 'VIDEO',
          numFaces: this.maxFaces,
          minFaceDetectionConfidence: this.minDetectionConfidence,
          minFacePresenceConfidence: this.minDetectionConfidence,
          minTrackingConfidence: this.minDetectionConfidence,
          outputFaceBlendshapes: true,
        });
      };

      let landmarker: FaceLandmarker | null = null;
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
        throw new Error('無法建立 FaceLandmarker 實例');
      }

      this.landmarker = landmarker;
      this.currentRunningMode = 'VIDEO';
      this.lastTimestampMs = -1;
      this.setStatus(
        'ready',
        hasLocalModel ? '臉部模型就緒（本地資源）' : '臉部模型就緒（CDN 資源）'
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '未知的模型載入錯誤';
      this.setStatus('error', `臉部模型載入失敗：${message}`);
      throw error;
    }
  }

  public async updateOptions(options: FaceTrackerUpdateOptions): Promise<void> {
    if (options.maxFaces !== undefined) {
      this.maxFaces = options.maxFaces;
    }
    if (options.minDetectionConfidence !== undefined) {
      this.minDetectionConfidence = options.minDetectionConfidence;
    }

    if (!this.landmarker || this.status !== 'ready') {
      return;
    }

    await this.landmarker.setOptions({
      numFaces: this.maxFaces,
      minFaceDetectionConfidence: this.minDetectionConfidence,
      minFacePresenceConfidence: this.minDetectionConfidence,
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
  ): RawFaceDetection[] {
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
  ): Promise<RawFaceDetection[]> {
    if (!this.landmarker || this.status !== 'ready') {
      return [];
    }

    await this.ensureRunningMode('IMAGE');
    const result = this.landmarker.detect(source);
    return this.formatResult(result);
  }

  private formatResult(result: FaceLandmarkerResult): RawFaceDetection[] {
    if (!result.faceLandmarks || result.faceLandmarks.length === 0) {
      return [];
    }

    return result.faceLandmarks.map((landmarks, idx) => {
      const blendshapes: FaceBlendshapeMap = {};
      const categories = result.faceBlendshapes?.[idx]?.categories;
      if (categories) {
        for (const cat of categories) {
          if (cat.categoryName) {
            blendshapes[cat.categoryName] = cat.score;
          }
        }
      }

      return {
        landmarks: mapLandmarks(landmarks),
        blendshapes,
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
