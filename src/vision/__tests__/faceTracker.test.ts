import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrackerStatus } from '../../types/gesture';

const {
  mockForVisionTasks,
  mockCreateFromOptions,
  mockSetOptions,
  mockDetectForVideo,
  mockDetect,
  mockClose,
} = vi.hoisted(() => ({
  mockForVisionTasks: vi.fn(),
  mockCreateFromOptions: vi.fn(),
  mockSetOptions: vi.fn(),
  mockDetectForVideo: vi.fn(),
  mockDetect: vi.fn(),
  mockClose: vi.fn(),
}));

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: {
    forVisionTasks: mockForVisionTasks,
  },
  FaceLandmarker: {
    createFromOptions: mockCreateFromOptions,
  },
}));

import { FaceTracker } from '../faceTracker';

function makeMockLandmarker() {
  return {
    setOptions: mockSetOptions,
    detectForVideo: mockDetectForVideo,
    detect: mockDetect,
    close: mockClose,
  };
}

function makeSampleFaceResult() {
  return {
    faceLandmarks: [
      Array.from({ length: 478 }, (_, idx) => ({
        x: 0.4 + (idx % 10) * 0.01,
        y: 0.3 + Math.floor(idx / 10) * 0.004,
        z: 0,
      })),
    ],
    faceBlendshapes: [
      {
        headIndex: 0,
        headName: '',
        categories: [
          { categoryName: 'mouthSmileLeft', score: 0.85, index: 0, displayName: '' },
          { categoryName: 'mouthSmileRight', score: 0.82, index: 1, displayName: '' },
          { categoryName: 'jawOpen', score: 0.12, index: 2, displayName: '' },
        ],
      },
    ],
  };
}

function makeMockVideo(overrides?: Partial<HTMLVideoElement>): HTMLVideoElement {
  return {
    readyState: 4,
    videoWidth: 1280,
    videoHeight: 720,
    ...overrides,
  } as unknown as HTMLVideoElement;
}

describe('FaceTracker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockForVisionTasks.mockResolvedValue({ wasm: 'mock-fileset' });
    mockSetOptions.mockResolvedValue(undefined);
    mockCreateFromOptions.mockResolvedValue(makeMockLandmarker());
    mockDetectForVideo.mockReturnValue(makeSampleFaceResult());
    mockDetect.mockReturnValue(makeSampleFaceResult());

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/octet-stream' }),
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('initializes with local face model, outputFaceBlendshapes=true, and status transitions', async () => {
    const statuses: TrackerStatus[] = [];
    const tracker = new FaceTracker();

    await tracker.initialize({
      maxFaces: 2,
      minDetectionConfidence: 0.65,
      onStatusChange: (status) => statuses.push(status),
    });

    expect(statuses).toEqual(['loading', 'ready']);
    expect(tracker.getStatus()).toBe('ready');
    expect(mockForVisionTasks).toHaveBeenCalledWith('/wasm');
    expect(mockCreateFromOptions).toHaveBeenCalledWith(
      { wasm: 'mock-fileset' },
      expect.objectContaining({
        runningMode: 'VIDEO',
        numFaces: 2,
        minFaceDetectionConfidence: 0.65,
        outputFaceBlendshapes: true,
        baseOptions: {
          modelAssetPath: '/models/face_landmarker.task',
          delegate: 'GPU',
        },
      })
    );
  });

  it('falls back to CDN when local assets return HTML and falls back to CPU when GPU fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'text/html' }),
      })
    );

    mockCreateFromOptions
      .mockRejectedValueOnce(new Error('GPU init failed'))
      .mockResolvedValueOnce(makeMockLandmarker());

    const tracker = new FaceTracker();
    await tracker.initialize();

    expect(tracker.getStatus()).toBe('ready');
    expect(mockForVisionTasks).toHaveBeenCalledWith(
      expect.stringContaining('cdn.jsdelivr.net')
    );
    expect(mockCreateFromOptions).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      expect.objectContaining({
        baseOptions: expect.objectContaining({
          modelAssetPath: expect.stringContaining('face_landmarker.task'),
          delegate: 'GPU',
        }),
      })
    );
    expect(mockCreateFromOptions).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({
        baseOptions: expect.objectContaining({
          modelAssetPath: expect.stringContaining('face_landmarker.task'),
          delegate: 'CPU',
        }),
      })
    );
  });

  it('guards video readiness, dimensions, and monotonic timestamps and maps blendshapes', async () => {
    const tracker = new FaceTracker();
    await tracker.initialize();

    expect(
      tracker.detectVideoFrame(makeMockVideo({ readyState: 1 }), 100)
    ).toEqual([]);
    expect(
      tracker.detectVideoFrame(makeMockVideo({ videoWidth: 0 }), 100)
    ).toEqual([]);
    expect(mockDetectForVideo).not.toHaveBeenCalled();

    const video = makeMockVideo();
    const detections = tracker.detectVideoFrame(video, 100);
    expect(detections).toHaveLength(1);
    expect(detections[0].landmarks).toHaveLength(478);
    expect(detections[0].blendshapes.mouthSmileLeft).toBeCloseTo(0.85, 4);
    expect(detections[0].blendshapes.jawOpen).toBeCloseTo(0.12, 4);

    // Non-monotonic timestamps are rejected
    expect(tracker.detectVideoFrame(video, 100)).toEqual([]);
    expect(tracker.detectVideoFrame(video, 90)).toEqual([]);
    expect(tracker.detectVideoFrame(video, Number.NaN)).toEqual([]);
    expect(mockDetectForVideo).toHaveBeenCalledTimes(1);

    const next = tracker.detectVideoFrame(video, 116.7);
    expect(next).toHaveLength(1);
    expect(tracker.getLastTimestampMs()).toBe(116.7);
  });

  it('switches runningMode cleanly between IMAGE and VIDEO', async () => {
    const tracker = new FaceTracker();
    await tracker.initialize();
    expect(tracker.getRunningMode()).toBe('VIDEO');

    const canvas = {} as HTMLCanvasElement;
    const imgDetections = await tracker.detectImage(canvas);
    expect(imgDetections).toHaveLength(1);
    expect(mockSetOptions).toHaveBeenCalledWith({ runningMode: 'IMAGE' });
    expect(tracker.getRunningMode()).toBe('IMAGE');

    await tracker.detectImage(canvas);
    expect(mockSetOptions).toHaveBeenCalledTimes(1);

    const video = makeMockVideo();
    expect(tracker.detectVideoFrame(video, 200)).toEqual([]);
    expect(mockDetectForVideo).not.toHaveBeenCalled();

    await vi.waitFor(() => {
      expect(tracker.getRunningMode()).toBe('VIDEO');
    });

    expect(tracker.detectVideoFrame(video, 210)).toHaveLength(1);
  });

  it('updates options and disposes cleanly', async () => {
    const tracker = new FaceTracker();
    await tracker.initialize();

    await tracker.updateOptions({ maxFaces: 2, minDetectionConfidence: 0.7 });
    expect(mockSetOptions).toHaveBeenCalledWith({
      numFaces: 2,
      minFaceDetectionConfidence: 0.7,
      minFacePresenceConfidence: 0.7,
      minTrackingConfidence: 0.7,
    });

    tracker.dispose();
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(tracker.getStatus()).toBe('idle');
    expect(tracker.getLastTimestampMs()).toBe(-1);
    expect(tracker.detectVideoFrame(makeMockVideo(), 300)).toEqual([]);
  });
});
