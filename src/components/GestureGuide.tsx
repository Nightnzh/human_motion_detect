import React from 'react';
import { BookOpen } from 'lucide-react';
import { SUPPORTED_GESTURES } from '../core';
import type { GestureId, InputMode } from '../types/gesture';

export interface GestureGuideProps {
  mode: InputMode;
  activeGestures: GestureId[];
  selectedDemoGesture: Exclude<GestureId, 'unknown'>;
  onSelectDemoGesture: (gesture: Exclude<GestureId, 'unknown'>) => void;
}

export const GestureGuide: React.FC<GestureGuideProps> = ({
  mode,
  activeGestures,
  selectedDemoGesture,
  onSelectDemoGesture,
}) => {
  const isDemo = mode === 'demo';
  const activeSet = new Set<GestureId>(activeGestures);

  return (
    <section className="panel" aria-label="支援手勢一覽">
      <div className="panel-header">
        <h2 className="panel-title">
          <span className="panel-title-icon" aria-hidden="true">
            <BookOpen size={16} />
          </span>
          支援手勢指南
        </h2>
        <span className="panel-badge">{SUPPORTED_GESTURES.length} 種手勢</span>
      </div>

      <div className="panel-body">
        <p className="guide-hint">
          {isDemo
            ? '點擊任一手勢卡片，即可於左側舞台即時模擬該手勢骨架與辨識結果。'
            : '即時偵測到的手勢將會自動高亮顯示（切換至互動模擬模式可點擊卡片預覽）。'}
        </p>

        <div className="guide-grid">
          {SUPPORTED_GESTURES.map((gesture) => {
            const isActive =
              activeSet.has(gesture.id) ||
              (isDemo && selectedDemoGesture === gesture.id);

            return (
              <button
                key={gesture.id}
                type="button"
                className={`guide-card ${
                  isDemo ? 'guide-card--interactive' : ''
                } ${isActive ? 'guide-card--active' : ''}`}
                disabled={!isDemo}
                aria-pressed={isDemo ? selectedDemoGesture === gesture.id : undefined}
                onClick={() => {
                  if (isDemo) {
                    onSelectDemoGesture(
                      gesture.id as Exclude<GestureId, 'unknown'>
                    );
                  }
                }}
              >
                <div className="guide-card-top">
                  <span className="guide-card-emoji" aria-hidden="true">
                    {gesture.emoji}
                  </span>
                  <span className="guide-card-label">{gesture.labelZh}</span>
                </div>
                <p className="guide-card-desc">{gesture.descriptionZh}</p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
