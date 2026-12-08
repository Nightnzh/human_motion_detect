import React from 'react';
import { History, Trash2 } from 'lucide-react';
import type { GestureHistoryEntry, Handedness } from '../types/gesture';

export interface GestureHistoryProps {
  entries: GestureHistoryEntry[];
  onClear: () => void;
}

function formatHandednessZh(handedness: Handedness): string {
  if (handedness === 'Left') return '左手';
  if (handedness === 'Right') return '右手';
  return '手部';
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-TW', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const GestureHistory: React.FC<GestureHistoryProps> = ({
  entries,
  onClear,
}) => {
  return (
    <section className="panel" aria-label="手勢辨識紀錄">
      <div className="panel-header">
        <h2 className="panel-title">
          <span className="panel-title-icon" aria-hidden="true">
            <History size={16} />
          </span>
          穩定手勢紀錄
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="panel-badge">{entries.length} / 50</span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClear}
            disabled={entries.length === 0}
          >
            <Trash2 size={13} />
            清除紀錄
          </button>
        </div>
      </div>

      <div className="panel-body">
        {entries.length === 0 ? (
          <div className="empty-state">
            尚無已確認的手勢轉換紀錄，偵測到穩定手勢後將自動記錄時間軸。
          </div>
        ) : (
          <div className="history-list" role="log" aria-live="polite">
            {entries.map((entry) => (
              <div key={entry.id} className="history-item">
                <div className="history-left">
                  <span className="history-emoji" aria-hidden="true">
                    {entry.emoji}
                  </span>
                  <div>
                    <div className="history-label">{entry.labelZh}</div>
                    <div className="history-hand">
                      {formatHandednessZh(entry.handedness)}
                    </div>
                  </div>
                </div>
                <div className="history-right">
                  <span className="history-conf">
                    {Math.round(entry.confidence * 100)}%
                  </span>
                  <span className="history-time">
                    {formatTime(entry.timestamp)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
