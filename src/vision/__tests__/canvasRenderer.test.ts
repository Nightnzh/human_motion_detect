import { describe, expect, it, vi } from 'vitest';
import type { DetectedHand, NormalizedLandmark, RenderOptions } from '../../types/gesture';
import { HAND_CONNECTIONS, renderHandsOverlay } from '../canvasRenderer';

function createMockLandmarks(): NormalizedLandmark[] {
  return Array.from({ length: 21 }, (_, idx) => ({
    x: 0.2 + idx * 0.01,
    y: 0.3 + (idx % 5) * 0.05,
    z: 0,
  }));
}

function createSampleHand(overrides?: Partial<DetectedHand>): DetectedHand {
  return {
    handIndex: 0,
    handedness: 'Right',
    handednessScore: 0.98,
    landmarks: createMockLandmarks(),
    prediction: {
      gesture: 'thumbs_up',
      confidence: 0.95,
      fingerStates: {
        thumb: true,
        index: false,
        middle: false,
        ring: false,
        pinky: false,
      },
      metadata: {
        id: 'thumbs_up',
        labelZh: '比讚',
        labelEn: 'Thumbs Up',
        emoji: '👍',
        descriptionZh: '豎起大拇指',
      },
    },
    stableGesture: 'thumbs_up',
    stableConfidence: 0.95,
    ...overrides,
  };
}

function createMockCtx() {
  const moveTos: Array<{ x: number; y: number }> = [];
  const lineTos: Array<{ x: number; y: number }> = [];
  const arcs: Array<{ x: number; y: number; r: number }> = [];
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
    arc: vi.fn((x: number, y: number, r: number) => arcs.push({ x, y, r })),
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

  return { ctx, moveTos, lineTos, arcs, fillTexts };
}

const DEFAULT_OPTIONS: RenderOptions = {
  mirror: false,
  showSkeleton: true,
  showLandmarks: true,
  showLandmarkIds: false,
  showBoundingBox: true,
  showLabel: true,
};

describe('HAND_CONNECTIONS', () => {
  it('defines 21 anatomical bone connections covering all 21 landmarks', () => {
    expect(HAND_CONNECTIONS).toHaveLength(21);
    const connectedNodes = new Set<number>();
    for (const [a, b] of HAND_CONNECTIONS) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(20);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(20);
      connectedNodes.add(a);
      connectedNodes.add(b);
    }
    expect(connectedNodes.size).toBe(21);
  });
});

describe('renderHandsOverlay', () => {
  it('clears the canvas even when no hands are detected', () => {
    const { ctx } = createMockCtx();
    renderHandsOverlay(ctx, 1280, 720, [], DEFAULT_OPTIONS);
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 1280, 720);
    expect(ctx.stroke).not.toHaveBeenCalled();
  });

  it('mirrors X coordinates via (1 - x) * width without calling ctx.scale(-1, 1)', () => {
    const hand = createSampleHand();
    const width = 1000;
    const height = 500;

    const unmirrored = createMockCtx();
    renderHandsOverlay(unmirrored.ctx, width, height, [hand], {
      ...DEFAULT_OPTIONS,
      mirror: false,
      showBoundingBox: false,
      showLabel: false,
      showLandmarks: false,
    });

    const mirrored = createMockCtx();
    renderHandsOverlay(mirrored.ctx, width, height, [hand], {
      ...DEFAULT_OPTIONS,
      mirror: true,
      showBoundingBox: false,
      showLabel: false,
      showLandmarks: false,
    });

    expect(mirrored.ctx.scale).not.toHaveBeenCalled();
    // Connection [0, 1]: landmark 0 has x=0.2 -> 200 unmirrored, 800 mirrored
    expect(unmirrored.moveTos[0].x).toBeCloseTo(200, 4);
    expect(mirrored.moveTos[0].x).toBeCloseTo(800, 4);
    expect(unmirrored.lineTos[0].x).toBeCloseTo(210, 4);
    expect(mirrored.lineTos[0].x).toBeCloseTo(790, 4);
  });

  it('draws landmark IDs 0..20 and upright gesture label when mirrored', () => {
    const hand = createSampleHand({ handedness: 'Left', stableConfidence: 0.88 });
    hand.prediction.metadata = {
      id: 'victory',
      labelZh: '剪刀手',
      labelEn: 'Victory',
      emoji: '✌️',
      descriptionZh: '食指與中指比出 V 字',
    };

    const { ctx, fillTexts, arcs } = createMockCtx();
    renderHandsOverlay(ctx, 800, 600, [hand], {
      mirror: true,
      showSkeleton: true,
      showLandmarks: true,
      showLandmarkIds: true,
      showBoundingBox: true,
      showLabel: true,
    });

    expect(ctx.scale).not.toHaveBeenCalled();
    // 21 landmarks * 2 circles (outer ring + inner dot)
    expect(arcs).toHaveLength(42);

    const renderedTexts = fillTexts.map((t) => t.text);
    for (let i = 0; i <= 20; i++) {
      expect(renderedTexts).toContain(String(i));
    }
    expect(renderedTexts).toContain('✌️ 左手 · 剪刀手 88%');
  });

  it('respects disabled visual toggles', () => {
    const hand = createSampleHand();
    const { ctx, arcs, fillTexts } = createMockCtx();

    renderHandsOverlay(ctx, 800, 600, [hand], {
      mirror: false,
      showSkeleton: false,
      showLandmarks: false,
      showLandmarkIds: false,
      showBoundingBox: false,
      showLabel: false,
    });

    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 600);
    expect(arcs).toHaveLength(0);
    expect(fillTexts).toHaveLength(0);
    expect(ctx.stroke).not.toHaveBeenCalled();
  });
});
