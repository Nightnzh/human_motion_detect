import React from 'react';
import {
  Activity,
  Cpu,
  Gauge,
  Hand,
  Radio,
  Smile,
} from 'lucide-react';
import type { InputMode, TrackerStatus } from '../types/gesture';

export interface TelemetryBarProps {
  trackerStatus: TrackerStatus;
  statusDetail?: string;
  fps: number;
  latencyMs: number;
  detectedHandCount: number;
  maxHands: 1 | 2;
  detectedFaceCount: number;
  maxFaces: 1 | 2;
  enableHandDetection: boolean;
  enableFaceDetection: boolean;
  mode: InputMode;
}

const STATUS_LABEL_MAP: Record<TrackerStatus, string> = {
  idle: '模型狀態：待命',
  loading: '模型狀態：載入中',
  ready: '模型狀態：就緒',
  error: '模型狀態：錯誤',
};

const MODE_LABEL_MAP: Record<InputMode, string> = {
  webcam: '即時攝影機',
  upload: '圖片 / 影片上傳',
  demo: '互動模擬模式',
};

export const TelemetryBar: React.FC<TelemetryBarProps> = ({
  trackerStatus,
  statusDetail,
  fps,
  latencyMs,
  detectedHandCount,
  maxHands,
  detectedFaceCount,
  maxFaces,
  enableHandDetection,
  enableFaceDetection,
  mode,
}) => {
  return (
    <header className="telemetry-bar" aria-label="系統狀態與即時遙測">
      <div className="brand-group">
        <div className="brand-icon" aria-hidden="true">
          <Hand size={20} />
        </div>
        <div className="brand-text">
          <div className="brand-title-row">
            <h1 className="brand-title">即時手勢與表情辨識系統</h1>
            <span
              className="status-badge"
              data-status={trackerStatus}
              title={statusDetail || STATUS_LABEL_MAP[trackerStatus]}
            >
              <span className="status-dot" aria-hidden="true" />
              {STATUS_LABEL_MAP[trackerStatus]}
            </span>
          </div>
          <p className="brand-subtitle">
            {statusDetail ||
              'MediaPipe 手部 21 關鍵點與臉部表情網格即時混成辨識引擎'}
          </p>
        </div>
      </div>

      <div className="telemetry-pills">
        <div className="telemetry-pill">
          <span className="telemetry-pill-icon" aria-hidden="true">
            <Gauge size={15} />
          </span>
          <div className="telemetry-pill-content">
            <span className="telemetry-label">FPS</span>
            <span className="telemetry-value">
              {fps > 0 ? `${fps}` : '--'}
            </span>
          </div>
        </div>

        <div className="telemetry-pill">
          <span className="telemetry-pill-icon" aria-hidden="true">
            <Cpu size={15} />
          </span>
          <div className="telemetry-pill-content">
            <span className="telemetry-label">推論延遲</span>
            <span className="telemetry-value">
              {latencyMs > 0 ? `${latencyMs.toFixed(1)} ms` : '--'}
            </span>
          </div>
        </div>

        <div className="telemetry-pill">
          <span className="telemetry-pill-icon" aria-hidden="true">
            <Activity size={15} />
          </span>
          <div className="telemetry-pill-content">
            <span className="telemetry-label">偵測手數</span>
            <span className="telemetry-value">
              {enableHandDetection ? `${detectedHandCount} / ${maxHands}` : '停用'}
            </span>
          </div>
        </div>

        <div className="telemetry-pill">
          <span className="telemetry-pill-icon" aria-hidden="true">
            <Smile size={15} />
          </span>
          <div className="telemetry-pill-content">
            <span className="telemetry-label">偵測臉數</span>
            <span className="telemetry-value">
              {enableFaceDetection ? `${detectedFaceCount} / ${maxFaces}` : '停用'}
            </span>
          </div>
        </div>

        <div className="telemetry-pill">
          <span className="telemetry-pill-icon" aria-hidden="true">
            <Radio size={15} />
          </span>
          <div className="telemetry-pill-content">
            <span className="telemetry-label">運作模式</span>
            <span className="telemetry-value telemetry-value--mode">
              {MODE_LABEL_MAP[mode]}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
