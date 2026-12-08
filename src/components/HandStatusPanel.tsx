import React from 'react';
import { Hand } from 'lucide-react';
import { GESTURE_CATALOG } from '../core';
import type { DetectedHand, FingerStates, Handedness } from '../types/gesture';

export interface HandStatusPanelProps {
  hands: DetectedHand[];
  enabled?: boolean;
}

const FINGER_LABELS: Array<{ key: keyof FingerStates; label: string }> = [
  { key: 'thumb', label: '拇指' },
  { key: 'index', label: '食指' },
  { key: 'middle', label: '中指' },
  { key: 'ring', label: '無名指' },
  { key: 'pinky', label: '小指' },
];

function formatHandednessZh(handedness: Handedness): string {
  if (handedness === 'Left') return '左手';
  if (handedness === 'Right') return '右手';
  return '手部';
}

export const HandStatusPanel: React.FC<HandStatusPanelProps> = ({
  hands,
  enabled = true,
}) => {
  return (
    <section className="panel" aria-label="手部即時狀態">
      <div className="panel-header">
        <h2 className="panel-title">
          <span className="panel-title-icon" aria-hidden="true">
            <Hand size={16} />
          </span>
          手部即時狀態
        </h2>
        <span className="panel-badge">
          {enabled ? `${hands.length} 隻手` : '已停用'}
        </span>
      </div>

      <div className="panel-body">
        {!enabled ? (
          <div className="empty-state">
            已關閉手勢偵測（可於控制列開啟「手勢偵測」）。
          </div>
        ) : hands.length === 0 ? (
          <div className="empty-state">
            尚未偵測到手部，請將手掌置於鏡頭畫面內，或切換至互動模擬模式。
          </div>
        ) : (
          <div className="hands-list">
            {hands.map((hand) => {
              const activeGesture =
                hand.stableGesture !== 'unknown'
                  ? hand.stableGesture
                  : hand.prediction.gesture;
              const meta = GESTURE_CATALOG[activeGesture];
              const confidence = Math.round(
                (hand.stableConfidence || hand.prediction.confidence) * 100
              );

              return (
                <article
                  key={`${hand.handIndex}-${hand.handedness}`}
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
                      {formatHandednessZh(hand.handedness)}
                    </span>
                  </div>

                  <div className="confidence-row">
                    <div className="confidence-meta">
                      <span>辨識信心度</span>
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

                  <div className="fingers-grid" aria-label="五指伸展狀態">
                    {FINGER_LABELS.map(({ key, label }) => {
                      const extended = hand.prediction.fingerStates[key];
                      return (
                        <div
                          key={key}
                          className="finger-pill"
                          data-extended={extended}
                        >
                          <span className="finger-name">{label}</span>
                          <span className="finger-state">
                            {extended ? '伸直' : '彎曲'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
