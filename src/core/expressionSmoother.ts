import type { ExpressionId, ExpressionPrediction } from '../types/face';
import { clamp } from './geometry';

export interface ExpressionSmootherOptions {
  windowSize?: number;
  minStableFrames?: number;
  confidenceAlpha?: number;
}

export interface SmoothedExpressionResult {
  stableExpression: ExpressionId;
  stableConfidence: number;
  changed: boolean;
}

interface FaceSmoothingState {
  window: ExpressionId[];
  stableExpression: ExpressionId;
  candidateExpression: ExpressionId | null;
  candidateStreak: number;
  emaConfidence: number;
  initialized: boolean;
}

const DEFAULT_WINDOW_SIZE = 7;
const DEFAULT_MIN_STABLE_FRAMES = 3;
const DEFAULT_CONFIDENCE_ALPHA = 0.35;

export class ExpressionSmoother {
  private windowSize: number;
  private minStableFrames: number;
  private confidenceAlpha: number;
  private faces = new Map<string, FaceSmoothingState>();

  constructor(options: ExpressionSmootherOptions = {}) {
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

  updateOptions(options: ExpressionSmootherOptions): void {
    if (options.windowSize !== undefined) {
      this.windowSize = this.normalizeWindowSize(options.windowSize);
      for (const state of this.faces.values()) {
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

  private getMajorityExpression(
    window: ExpressionId[],
    currentStable: ExpressionId,
    latest: ExpressionId
  ): ExpressionId {
    const counts = new Map<ExpressionId, number>();
    for (const expr of window) {
      counts.set(expr, (counts.get(expr) ?? 0) + 1);
    }

    let bestExpression: ExpressionId = currentStable;
    let bestCount = -1;

    for (const [expression, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestExpression = expression;
      } else if (count === bestCount) {
        if (expression === currentStable) {
          bestExpression = expression;
        } else if (bestExpression !== currentStable && expression === latest) {
          bestExpression = expression;
        }
      }
    }

    return bestExpression;
  }

  update(faceKey: string, prediction: ExpressionPrediction): SmoothedExpressionResult {
    let state = this.faces.get(faceKey);
    if (!state) {
      state = {
        window: [],
        stableExpression: 'neutral',
        candidateExpression: null,
        candidateStreak: 0,
        emaConfidence: 0,
        initialized: false,
      };
      this.faces.set(faceKey, state);
    }

    const rawConf = clamp(prediction.confidence, 0, 1);
    if (!state.initialized) {
      state.emaConfidence = rawConf;
      state.initialized = true;
    } else {
      state.emaConfidence =
        this.confidenceAlpha * rawConf + (1 - this.confidenceAlpha) * state.emaConfidence;
    }

    state.window.push(prediction.expression);
    if (state.window.length > this.windowSize) {
      state.window.shift();
    }

    const majorityExpression = this.getMajorityExpression(
      state.window,
      state.stableExpression,
      prediction.expression
    );

    let changed = false;
    if (majorityExpression === state.stableExpression) {
      state.candidateExpression = null;
      state.candidateStreak = 0;
    } else {
      if (state.candidateExpression === majorityExpression) {
        state.candidateStreak += 1;
      } else {
        state.candidateExpression = majorityExpression;
        state.candidateStreak = 1;
      }

      if (state.candidateStreak >= this.minStableFrames) {
        state.stableExpression = majorityExpression;
        state.candidateExpression = null;
        state.candidateStreak = 0;
        changed = true;
      }
    }

    return {
      stableExpression: state.stableExpression,
      stableConfidence: Number(clamp(state.emaConfidence, 0, 1).toFixed(4)),
      changed,
    };
  }

  reset(faceKey?: string): void {
    if (faceKey !== undefined) {
      this.faces.delete(faceKey);
    } else {
      this.faces.clear();
    }
  }
}
