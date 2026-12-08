import type { GestureId, GesturePrediction } from '../types/gesture';
import { clamp } from './geometry';

export interface GestureSmootherOptions {
  windowSize?: number;
  minStableFrames?: number;
  confidenceAlpha?: number;
}

export interface SmoothedGestureResult {
  stableGesture: GestureId;
  stableConfidence: number;
  changed: boolean;
}

interface HandSmoothingState {
  window: GestureId[];
  stableGesture: GestureId;
  candidateGesture: GestureId | null;
  candidateStreak: number;
  emaConfidence: number;
  initialized: boolean;
}

const DEFAULT_WINDOW_SIZE = 7;
const DEFAULT_MIN_STABLE_FRAMES = 3;
const DEFAULT_CONFIDENCE_ALPHA = 0.35;

export class GestureSmoother {
  private windowSize: number;
  private minStableFrames: number;
  private confidenceAlpha: number;
  private hands = new Map<string, HandSmoothingState>();

  constructor(options: GestureSmootherOptions = {}) {
    this.windowSize = this.normalizeWindowSize(options.windowSize ?? DEFAULT_WINDOW_SIZE);
    this.minStableFrames = this.normalizeMinStableFrames(
      options.minStableFrames ?? DEFAULT_MIN_STABLE_FRAMES
    );
    this.confidenceAlpha = this.normalizeAlpha(
      options.confidenceAlpha ?? DEFAULT_CONFIDENCE_ALPHA
    );
  }

  private normalizeWindowSize(value: number): number {
    if (!Number.isFinite(value)) return DEFAULT_WINDOW_SIZE;
    return Math.max(1, Math.round(value));
  }

  private normalizeMinStableFrames(value: number): number {
    if (!Number.isFinite(value)) return DEFAULT_MIN_STABLE_FRAMES;
    return Math.max(1, Math.round(value));
  }

  private normalizeAlpha(value: number): number {
    if (!Number.isFinite(value)) return DEFAULT_CONFIDENCE_ALPHA;
    return clamp(value, 0.01, 1);
  }

  updateOptions(options: GestureSmootherOptions): void {
    if (options.windowSize !== undefined) {
      this.windowSize = this.normalizeWindowSize(options.windowSize);
      for (const state of this.hands.values()) {
        if (state.window.length > this.windowSize) {
          state.window = state.window.slice(state.window.length - this.windowSize);
        }
      }
    }
    if (options.minStableFrames !== undefined) {
      this.minStableFrames = this.normalizeMinStableFrames(options.minStableFrames);
    }
    if (options.confidenceAlpha !== undefined) {
      this.confidenceAlpha = this.normalizeAlpha(options.confidenceAlpha);
    }
  }

  private getMajorityGesture(
    window: GestureId[],
    currentStable: GestureId,
    latest: GestureId
  ): GestureId {
    const counts = new Map<GestureId, number>();
    for (const g of window) {
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }

    let bestGesture: GestureId = currentStable;
    let bestCount = -1;

    for (const [gesture, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestGesture = gesture;
      } else if (count === bestCount) {
        // Tie-breaker: retain currentStable to avoid flicker; otherwise prefer latest
        if (gesture === currentStable) {
          bestGesture = gesture;
        } else if (bestGesture !== currentStable && gesture === latest) {
          bestGesture = gesture;
        }
      }
    }

    return bestGesture;
  }

  update(handKey: string, prediction: GesturePrediction): SmoothedGestureResult {
    let state = this.hands.get(handKey);
    if (!state) {
      state = {
        window: [],
        stableGesture: 'unknown',
        candidateGesture: null,
        candidateStreak: 0,
        emaConfidence: 0,
        initialized: false,
      };
      this.hands.set(handKey, state);
    }

    const rawConf = clamp(prediction.confidence, 0, 1);
    if (!state.initialized) {
      state.emaConfidence = rawConf;
      state.initialized = true;
    } else {
      state.emaConfidence =
        this.confidenceAlpha * rawConf + (1 - this.confidenceAlpha) * state.emaConfidence;
    }

    state.window.push(prediction.gesture);
    if (state.window.length > this.windowSize) {
      state.window.shift();
    }

    const majorityGesture = this.getMajorityGesture(
      state.window,
      state.stableGesture,
      prediction.gesture
    );

    let changed = false;
    if (majorityGesture === state.stableGesture) {
      state.candidateGesture = null;
      state.candidateStreak = 0;
    } else {
      if (state.candidateGesture === majorityGesture) {
        state.candidateStreak += 1;
      } else {
        state.candidateGesture = majorityGesture;
        state.candidateStreak = 1;
      }

      if (state.candidateStreak >= this.minStableFrames) {
        state.stableGesture = majorityGesture;
        state.candidateGesture = null;
        state.candidateStreak = 0;
        changed = true;
      }
    }

    return {
      stableGesture: state.stableGesture,
      stableConfidence: Number(clamp(state.emaConfidence, 0, 1).toFixed(4)),
      changed,
    };
  }

  reset(handKey?: string): void {
    if (handKey !== undefined) {
      this.hands.delete(handKey);
    } else {
      this.hands.clear();
    }
  }
}
