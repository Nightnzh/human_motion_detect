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
  HandLandmarker: {
    createFromOptions: mockCreateFromOptions,
  },
}));

import { HandTracker } from '../handTracker';

function makeMockLandmarker() {
  return {
    setOptions: mockSetOptions,
    detectForVideo: mockDetectForVideo,
    detect: mockDetect,
    close: mockClose,
  };
}

function makeSampleResult() {
  return {
    landmarks: [
      Array.from({ length: 21 }, (_, idx) => ({
        x: 0.1 + idx * 0.01,
        y: 0.2,
        z: 0,
      })),
    ],
    worldLandmarks: [
      Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 })),
    ],
    handedness: [[{ categoryName: 'Right', score: 0.96, index: 0, displayName: 'Right' }]],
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

describe('HandTracker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockForVisionTasks.mockResolvedValue({ wasm: 'mock-fileset' });
    mockSetOptions.mockResolvedValue(undefined);
    mockCreateFromOptions.mockResolvedValue(makeMockLandmarker());
    mockDetectForVideo.mockReturnValue(makeSampleResult());
    mockDetect.mockReturnValue(makeSampleResult());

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

  it('initializes with local assets when available and reports status transitions', async () => {
    const statuses: TrackerStatus[] = [];
    const tracker = new HandTracker();

    await tracker.initialize({
      maxHands: 2,
      minDetectionConfidence: 0.6,
      onStatusChange: (status) => statuses.push(status),
    });

    expect(statuses).toEqual(['loading', 'ready']);
    expect(tracker.getStatus()).toBe('ready');
    expect(mockForVisionTasks).toHaveBeenCalledWith('/wasm');
    expect(mockCreateFromOptions).toHaveBeenCalledWith(
      { wasm: 'mock-fileset' },
      expect.objectContaining({
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        baseOptions: {
          modelAssetPath: '/models/hand_landmarker.task',
          delegate: 'GPU',
        },
      })
    );
  });

  it('falls back to CDN when local assets return HTML or fail, and falls back to CPU when GPU fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'text/html' }),
      })
    );

    mockCreateFromOptions
      .mockRejectedValueOnce(new Error('WebGL unsupported'))
      .mockResolvedValueOnce(makeMockLandmarker());

    const tracker = new HandTracker();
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
          modelAssetPath: expect.stringContaining('storage.googleapis.com'),
          delegate: 'GPU',
        }),
      })
    );
    expect(mockCreateFromOptions).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({
        baseOptions: expect.objectContaining({
          modelAssetPath: expect.stringContaining('storage.googleapis.com'),
          delegate: 'CPU',
        }),
      })
    );
  });

  it('guards video readyState, dimensions, and strictly monotonic timestamps', async () => {
    const tracker = new HandTracker();
    await tracker.initialize();

    // Not ready / invalid dimensions
    expect(
      tracker.detectVideoFrame(makeMockVideo({ readyState: 1 }), 100)
    ).toEqual([]);
    expect(
      tracker.detectVideoFrame(makeMockVideo({ videoWidth: 0 }), 100)
    ).toEqual([]);
    expect(mockDetectForVideo).not.toHaveBeenCalled();

    const video = makeMockVideo();
    const first = tracker.detectVideoFrame(video, 100);
    expect(first).toHaveLength(1);
    expect(first[0].handedness).toBe('Right');
    expect(first[0].landmarks).toHaveLength(21);

    // Non-monotonic timestamps are rejected
    expect(tracker.detectVideoFrame(video, 100)).toEqual([]);
    expect(tracker.detectVideoFrame(video, 95)).toEqual([]);
    expect(tracker.detectVideoFrame(video, Number.NaN)).toEqual([]);
    expect(mockDetectForVideo).toHaveBeenCalledTimes(1);

    // Strictly greater timestamp succeeds (including sub-ms float)
    const second = tracker.detectVideoFrame(video, 100.5);
    expect(second).toHaveLength(1);
    expect(mockDetectForVideo).toHaveBeenCalledTimes(2);
    expect(tracker.getLastTimestampMs()).toBe(100.5);
  });

  it('switches runningMode between VIDEO and IMAGE safely', async () => {
    const tracker = new HandTracker();
    await tracker.initialize();
    expect(tracker.getRunningMode()).toBe('VIDEO');

    const img = {} as HTMLImageElement;
    const detections = await tracker.detectImage(img);
    expect(detections).toHaveLength(1);
    expect(mockSetOptions).toHaveBeenCalledWith({ runningMode: 'IMAGE' });
    expect(tracker.getRunningMode()).toBe('IMAGE');

    // Consecutive detectImage does not call setOptions again
    await tracker.detectImage(img);
    expect(mockSetOptions).toHaveBeenCalledTimes(1);

    // Calling detectVideoFrame while in IMAGE mode triggers switch back to VIDEO and skips unsafe call
    const video = makeMockVideo();
    expect(tracker.detectVideoFrame(video, 200)).toEqual([]);
    expect(mockDetectForVideo).not.toHaveBeenCalled();

    // Wait for async mode switch promise to settle
    await vi.waitFor(() => {
      expect(tracker.getRunningMode()).toBe('VIDEO');
    });

    expect(tracker.detectVideoFrame(video, 210)).toHaveLength(1);
    expect(mockDetectForVideo).toHaveBeenCalledTimes(1);
  });

  it('updates options and disposes cleanly', async () => {
    const tracker = new HandTracker();
    await tracker.initialize();

    await tracker.updateOptions({ maxHands: 1, minDetectionConfidence: 0.75 });
    expect(mockSetOptions).toHaveBeenCalledWith({
      numHands: 1,
      minHandDetectionConfidence: 0.75,
      minHandPresenceConfidence: 0.75,
      minTrackingConfidence: 0.75,
    });

    tracker.dispose();
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(tracker.getStatus()).toBe('idle');
    expect(tracker.getLastTimestampMs()).toBe(-1);
    expect(tracker.detectVideoFrame(makeMockVideo(), 300)).toEqual([]);
  });
});
