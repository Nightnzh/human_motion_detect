import React from 'react';
import { Smile } from 'lucide-react';
import { EXPRESSION_CATALOG, SUPPORTED_EXPRESSIONS } from '../core';
import type {
  DetectedFace,
  ExpressionId,
  FacialMetrics,
} from '../types/face';
import type { InputMode } from '../types/gesture';

export interface FaceStatusPanelProps {
  faces: DetectedFace[];
  mode: InputMode;
  enabled: boolean;
  selectedDemoExpression: ExpressionId;
  onSelectDemoExpression: (expression: ExpressionId) => void;
}

const METRIC_LABELS: Array<{ key: keyof FacialMetrics; label: string }> = [
  { key: 'smile', label: '微笑程度' },
  { key: 'mouthOpen', label: '張口程度' },
  { key: 'browRaise', label: '揚眉程度' },
  { key: 'browFurrow', label: '皺眉程度' },
  { key: 'leftEyeBlink', label: '左眼閉合' },
  { key: 'rightEyeBlink', label: '右眼閉合' },
];

export const FaceStatusPanel: React.FC<FaceStatusPanelProps> = ({
  faces,
  mode,
  enabled,
  selectedDemoExpression,
  onSelectDemoExpression,
}) => {
  const isDemo = mode === 'demo';
  const activeExpressions = new Set<ExpressionId>(
    faces.map((f) => f.stableExpression || f.prediction.expression)
  );

  return (
    <section className="panel" aria-label="臉部表情狀態">
      <div className="panel-header">
        <h2 className="panel-title">
          <span className="panel-title-icon" aria-hidden="true">
            <Smile size={16} />
          </span>
          臉部表情狀態
        </h2>
        <span className="panel-badge">
          {enabled ? `${faces.length} 張人臉` : '已停用'}
        </span>
      </div>

      <div className="panel-body">
        {!enabled ? (
          <div className="empty-state">
            已關閉臉部表情偵測（可於控制列開啟「臉部表情」）。
          </div>
        ) : faces.length === 0 ? (
          <div className="empty-state">
            尚未偵測到人臉，請面向鏡頭或切換至互動模擬模式。
          </div>
        ) : (
          <div className="hands-list">
            {faces.map((face) => {
              const activeExpr =
                face.stableExpression || face.prediction.expression;
              const meta =
                EXPRESSION_CATALOG[activeExpr] ?? face.prediction.metadata;
              const confidence = Math.round(
                (face.stableConfidence || face.prediction.confidence) * 100
              );

              return (
                <article
                  key={`face-${face.faceIndex}`}
                  className="hand-card"
                >
                  <div className="hand-card-header">
                    <div className="hand-card-title">
                      <span className="hand-card-emoji" aria-hidden="true">
                        {meta.emoji}
                      </span>
                      <div>
                        <div className="hand-card-name">{meta.labelZh}</div>
                        <div className="hand-card-en">{meta.labelEn}</div>
                      </div>
                    </div>
                    <span className="hand-side-pill">
                      {faces.length > 1
                        ? `人臉 #${face.faceIndex + 1}`
                        : '臉部追蹤'}
                    </span>
                  </div>

                  <div className="confidence-row">
                    <div className="confidence-meta">
                      <span>表情信心度</span>
                      <span className="confidence-pct">{confidence}%</span>
                    </div>
                    <div
                      className="confidence-track"
                      role="progressbar"
                      aria-valuenow={confidence}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="confidence-fill"
                        style={{ width: `${confidence}%` }}
                      />
                    </div>
                  </div>

                  <div className="face-metrics-grid" aria-label="臉部肌肉指標">
                    {METRIC_LABELS.map(({ key, label }) => {
                      const pct = Math.round(
                        Math.min(1, Math.max(0, face.prediction.metrics[key])) *
                          100
                      );
                      return (
                        <div key={key} className="face-metric-item">
                          <div className="face-metric-top">
                            <span className="face-metric-label">{label}</span>
                            <span className="face-metric-val">{pct}%</span>
                          </div>
                          <div className="face-metric-track">
                            <div
                              className="face-metric-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="expression-chips-section">
          <p className="guide-hint" style={{ margin: 0 }}>
            {isDemo
              ? '點擊下方任一表情標籤，即可即時切換臉部模擬表情：'
              : '支援 8 種臉部表情分類（互動模擬模式可點擊預覽）：'}
          </p>
          <div className="expression-chips-grid">
            {SUPPORTED_EXPRESSIONS.map((expr) => {
              const isActive =
                activeExpressions.has(expr.id) ||
                (isDemo && enabled && selectedDemoExpression === expr.id);

              return (
                <button
                  key={expr.id}
                  type="button"
                  className={`expression-chip ${
                    isDemo && enabled ? 'expression-chip--interactive' : ''
                  } ${isActive ? 'expression-chip--active' : ''}`}
                  disabled={!isDemo || !enabled}
                  aria-pressed={
                    isDemo && enabled
                      ? selectedDemoExpression === expr.id
                      : undefined
                  }
                  title={expr.descriptionZh}
                  onClick={() => {
                    if (isDemo && enabled) {
                      onSelectDemoExpression(expr.id);
                    }
                  }}
                >
                  <span className="expression-chip-emoji" aria-hidden="true">
                    {expr.emoji}
                  </span>
                  <span>{expr.labelZh}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
