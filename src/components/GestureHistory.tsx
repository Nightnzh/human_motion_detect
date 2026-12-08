import React from 'react';
import { History, Trash2 } from 'lucide-react';

export interface UnifiedHistoryEntry {
  id: string;
  kind: 'hand' | 'face';
  timestamp: number;
  subjectLabel: string;
  labelZh: string;
  emoji: string;
  confidence: number;
}

export interface GestureHistoryProps {
  entries: UnifiedHistoryEntry[];
  onClear: () => void;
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
    <section className="panel" aria-label="手勢與表情辨識紀錄">
      <div className="panel-header">
        <h2 className="panel-title">
          <span className="panel-title-icon" aria-hidden="true">
            <History size={16} />
          </span>
          穩定辨識紀錄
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
            尚無已確認的手勢或表情轉換紀錄，偵測到穩定狀態後將自動記錄時間軸。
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
                    <div className="history-meta-row">
                      <span
                        className={`history-kind-pill ${
                          entry.kind === 'face'
                            ? 'history-kind-pill--face'
                            : 'history-kind-pill--hand'
                        }`}
                      >
                        {entry.kind === 'face' ? '表情' : '手勢'}
                      </span>
                      <span className="history-hand">{entry.subjectLabel}</span>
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
