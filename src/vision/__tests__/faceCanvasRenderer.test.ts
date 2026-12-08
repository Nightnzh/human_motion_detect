import { describe, expect, it, vi } from 'vitest';
import type { DetectedFace, FaceRenderOptions } from '../../types/face';
import type { DetectedHand, NormalizedLandmark } from '../../types/gesture';
import { renderHandsOverlay } from '../canvasRenderer';
import { FACE_CONTOUR_GROUPS, renderFacesOverlay } from '../faceCanvasRenderer';

function createMockFaceLandmarks(): NormalizedLandmark[] {
  return Array.from({ length: 478 }, (_, idx) => ({
    x: 0.35 + (idx % 20) * 0.015,
    y: 0.25 + Math.floor(idx / 20) * 0.015,
    z: 0,
  }));
}

function createSampleFace(overrides?: Partial<DetectedFace>): DetectedFace {
  return {
    faceIndex: 0,
    landmarks: createMockFaceLandmarks(),
    blendshapes: { mouthSmileLeft: 0.9, mouthSmileRight: 0.9 },
    prediction: {
      expression: 'happy',
      confidence: 0.92,
      scores: {
        happy: 0.92,
        surprised: 0.05,
        angry: 0.01,
        sad: 0.01,
        wink: 0.02,
        disgusted: 0.01,
        pout: 0.01,
        neutral: 0.08,
      },
      metrics: {
        smile: 0.9,
        mouthOpen: 0.1,
        browRaise: 0.1,
        browFurrow: 0,
        leftEyeBlink: 0.05,
        rightEyeBlink: 0.05,
      },
      metadata: {
        id: 'happy',
        labelZh: '開心微笑',
        labelEn: 'Happy',
        emoji: '😊',
        descriptionZh: '嘴角上揚並展現自然笑容',
        accentColor: '#10b981',
      },
    },
    stableExpression: 'happy',
    stableConfidence: 0.92,
    ...overrides,
  };
}

function createMockCtx() {
  const moveTos: Array<{ x: number; y: number }> = [];
  const lineTos: Array<{ x: number; y: number }> = [];
  const fillTexts: Array<{ text: string; x: number; y: number }> = [];

  const ctx = {
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn((x: number, y: number) => moveTos.push({ x, y })),
    lineTo: vi.fn((x: number, y: number) => lineTos.push({ x, y })),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    strokeText: vi.fn(),
    fillText: vi.fn((text: string, x: number, y: number) =>
      fillTexts.push({ text, x, y })
    ),
    measureText: vi.fn((text: string) => ({ width: text.length * 8 })),
    lineCap: 'butt',
    lineJoin: 'miter',
    lineWidth: 1,
    strokeStyle: '',
    fillStyle: '',
    font: '',
    textBaseline: 'alphabetic',
    textAlign: 'start',
  } as unknown as CanvasRenderingContext2D;

  return { ctx, moveTos, lineTos, fillTexts };
}

const DEFAULT_FACE_OPTIONS: FaceRenderOptions = {
  mirror: false,
  showFaceMesh: true,
  showFaceBoundingBox: true,
  showFaceLabel: true,
};

describe('FACE_CONTOUR_GROUPS', () => {
  it('defines all 8 standard MediaPipe face contour groups within 0..467', () => {
    const keys = Object.keys(FACE_CONTOUR_GROUPS);
    expect(keys).toEqual([
      'faceOval',
      'leftEyebrow',
      'rightEyebrow',
      'leftEye',
      'rightEye',
      'noseBridge',
      'outerLips',
      'innerLips',
    ]);

    for (const indices of Object.values(FACE_CONTOUR_GROUPS)) {
      expect(indices.length).toBeGreaterThan(2);
      for (const idx of indices) {
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(idx).toBeLessThan(468);
      }
    }
  });
});

describe('renderFacesOverlay', () => {
  it('does NOT clear the canvas so it layers cleanly with renderHandsOverlay', () => {
    const face = createSampleFace();
    const { ctx } = createMockCtx();

    renderFacesOverlay(ctx, 1280, 720, [face], DEFAULT_FACE_OPTIONS);
    expect(ctx.clearRect).not.toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();

    // Verify skipClear=true on renderHandsOverlay works alongside renderFacesOverlay
    const hand: DetectedHand = {
      handIndex: 0,
      handedness: 'Right',
      handednessScore: 0.99,
      landmarks: Array.from({ length: 21 }, () => ({ x: 0.2, y: 0.5, z: 0 })),
      prediction: {
        gesture: 'open_palm',
        confidence: 0.95,
        fingerStates: {
          thumb: true,
          index: true,
          middle: true,
          ring: true,
          pinky: true,
        },
        metadata: {
          id: 'open_palm',
          labelZh: '張開手掌',
          labelEn: 'Open Palm',
          emoji: '🖐️',
          descriptionZh: '五指張開',
        },
      },
      stableGesture: 'open_palm',
      stableConfidence: 0.95,
    };

    const layered = createMockCtx();
    renderHandsOverlay(
      layered.ctx,
      1280,
      720,
      [hand],
      {
        mirror: false,
        showSkeleton: true,
        showLandmarks: true,
        showLandmarkIds: false,
        showBoundingBox: true,
        showLabel: true,
      },
      true
    );
    renderFacesOverlay(layered.ctx, 1280, 720, [face], DEFAULT_FACE_OPTIONS);
    expect(layered.ctx.clearRect).not.toHaveBeenCalled();
  });

  it('mirrors X coordinates via (1 - lm.x) * width without ctx.scale and keeps label upright', () => {
    const face = createSampleFace();
    const width = 1000;
    const height = 500;

    const unmirrored = createMockCtx();
    renderFacesOverlay(unmirrored.ctx, width, height, [face], {
      mirror: false,
      showFaceMesh: true,
      showFaceBoundingBox: false,
      showFaceLabel: true,
    });

    const mirrored = createMockCtx();
    renderFacesOverlay(mirrored.ctx, width, height, [face], {
      mirror: true,
      showFaceMesh: true,
      showFaceBoundingBox: false,
      showFaceLabel: true,
    });

    expect(mirrored.ctx.scale).not.toHaveBeenCalled();
    // First contour is faceOval starting at index 10 -> x = 0.35 + 10 * 0.015 = 0.50
    // Index 338 -> 338 % 20 = 18 -> x = 0.35 + 18 * 0.015 = 0.62
    expect(unmirrored.lineTos[0].x).toBeCloseTo(620, 4);
    expect(mirrored.lineTos[0].x).toBeCloseTo(380, 4);

    expect(mirrored.fillTexts.map((t) => t.text)).toContain('😊 開心微笑 92%');
  });

  it('skips missing, out-of-bounds, and NaN landmarks safely', () => {
    const sparseLandmarks = Array.from({ length: 100 }, () => ({
      x: 0.5,
      y: 0.5,
      z: 0,
    }));
    sparseLandmarks[10] = { x: Number.NaN, y: 0.5, z: 0 };

    const face = createSampleFace({ landmarks: sparseLandmarks });
    const { ctx } = createMockCtx();

    expect(() =>
      renderFacesOverlay(ctx, 800, 600, [face], DEFAULT_FACE_OPTIONS)
    ).not.toThrow();
    expect(ctx.stroke).toHaveBeenCalled();
  });

  it('respects disabled face render options', () => {
    const face = createSampleFace();
    const { ctx, fillTexts } = createMockCtx();

    renderFacesOverlay(ctx, 800, 600, [face], {
      mirror: false,
      showFaceMesh: false,
      showFaceBoundingBox: false,
      showFaceLabel: false,
    });

    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(fillTexts).toHaveLength(0);
  });
});
