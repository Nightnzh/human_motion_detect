import React from 'react';
import {
  Camera,
  CameraOff,
  FlipHorizontal2,
  Pause,
  Play,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { SUPPORTED_GESTURES } from '../core';
import type {
  DetectionSettings,
  GestureId,
  Handedness,
  InputMode,
  RenderOptions,
} from '../types/gesture';
import type { UploadedMediaInfo } from './StageViewport';

export interface ControlBarProps {
  mode: InputMode;
  settings: DetectionSettings;
  isCameraActive: boolean;
  isCameraStarting: boolean;
  videoDevices: MediaDeviceInfo[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  onToggleCamera: () => void;
  onUpdateSettings: (patch: Partial<DetectionSettings>) => void;
  onUpdateRenderOptions: (patch: Partial<RenderOptions>) => void;
  // Upload mode props
  uploadedMedia: UploadedMediaInfo | null;
  isVideoPlaying: boolean;
  onOpenFilePicker: () => void;
  onClearMedia: () => void;
  onToggleVideoPlay: () => void;
  // Demo mode props
  demoGesture: Exclude<GestureId, 'unknown'>;
  demoHandedness: Exclude<Handedness, 'Unknown'>;
  demoDualHand: boolean;
  onDemoGestureChange: (gesture: Exclude<GestureId, 'unknown'>) => void;
  onDemoHandednessChange: (handedness: Exclude<Handedness, 'Unknown'>) => void;
  onToggleDemoDualHand: () => void;
}

export const ControlBar: React.FC<ControlBarProps> = ({
  mode,
  settings,
  isCameraActive,
  isCameraStarting,
  videoDevices,
  selectedDeviceId,
  onSelectDevice,
  onToggleCamera,
  onUpdateSettings,
  onUpdateRenderOptions,
  uploadedMedia,
  isVideoPlaying,
  onOpenFilePicker,
  onClearMedia,
  onToggleVideoPlay,
  demoGesture,
  demoHandedness,
  demoDualHand,
  onDemoGestureChange,
  onDemoHandednessChange,
  onToggleDemoDualHand,
}) => {
  const { renderOptions } = settings;

  return (
    <section className="panel" aria-label="控制面板與參數調整">
      <div className="panel-header">
        <h2 className="panel-title">
          <span className="panel-title-icon" aria-hidden="true">
            <SlidersHorizontal size={16} />
          </span>
          訊號來源與視覺參數設定
        </h2>
      </div>

      <div className="panel-body control-bar">
        {/* Mode-specific controls */}
        <div className="control-section">
          <span className="control-section-label">
            {mode === 'webcam'
              ? '攝影機控制'
              : mode === 'upload'
              ? '媒體檔案控制'
              : '模擬訊號控制'}
          </span>

          {mode === 'webcam' && (
            <div className="control-row">
              <button
                type="button"
                className={`btn ${isCameraActive ? 'btn-danger' : 'btn-primary'}`}
                onClick={onToggleCamera}
                disabled={isCameraStarting}
              >
                {isCameraActive ? (
                  <>
                    <CameraOff size={15} />
                    停止攝影機
                  </>
                ) : (
                  <>
                    <Camera size={15} />
                    {isCameraStarting ? '啟動中…' : '啟動攝影機'}
                  </>
                )}
              </button>

              {videoDevices.length > 1 && (
                <select
                  className="select-input"
                  aria-label="選擇攝影機裝置"
                  value={selectedDeviceId}
                  onChange={(e) => onSelectDevice(e.target.value)}
                >
                  {videoDevices.map((device, index) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label || `攝影機裝置 ${index + 1}`}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                className="toggle-chip"
                aria-pressed={settings.mirror}
                onClick={() => onUpdateSettings({ mirror: !settings.mirror })}
              >
                <FlipHorizontal2 size={14} />
                鏡像翻轉
              </button>
            </div>
          )}

          {mode === 'upload' && (
            <div className="control-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={onOpenFilePicker}
              >
                <Upload size={15} />
                選擇圖片 / 影片
              </button>

              {uploadedMedia?.type === 'video' && (
                <button
                  type="button"
                  className="btn btn-secondary-cyan"
                  onClick={onToggleVideoPlay}
                >
                  {isVideoPlaying ? (
                    <>
                      <Pause size={15} />
                      暫停播放
                    </>
                  ) : (
                    <>
                      <Play size={15} />
                      繼續播放
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                className="btn"
                onClick={onClearMedia}
                disabled={!uploadedMedia}
              >
                <Trash2 size={15} />
                清除媒體
              </button>
            </div>
          )}

          {mode === 'demo' && (
            <div className="control-row">
              <select
                className="select-input"
                aria-label="選擇預設手勢"
                value={demoGesture}
                onChange={(e) =>
                  onDemoGestureChange(
                    e.target.value as Exclude<GestureId, 'unknown'>
                  )
                }
              >
                {SUPPORTED_GESTURES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.emoji} {g.labelZh}（{g.labelEn}）
                  </option>
                ))}
              </select>

              <div
                className="segmented-group"
                role="group"
                aria-label="選擇模擬左右手"
              >
                <button
                  type="button"
                  className="segmented-btn"
                  aria-pressed={demoHandedness === 'Right'}
                  onClick={() => onDemoHandednessChange('Right')}
                >
                  右手
                </button>
                <button
                  type="button"
                  className="segmented-btn"
                  aria-pressed={demoHandedness === 'Left'}
                  onClick={() => onDemoHandednessChange('Left')}
                >
                  左手
                </button>
              </div>

              <button
                type="button"
                className="toggle-chip"
                aria-pressed={demoDualHand}
                onClick={onToggleDemoDualHand}
              >
                <span className="toggle-chip-dot" aria-hidden="true" />
                雙手模擬
              </button>
            </div>
          )}
        </div>

        {/* Visualization & sensitivity controls */}
        <div className="control-section">
          <span className="control-section-label">骨架圖層與偵測手數</span>
          <div className="control-row">
            <button
              type="button"
              className="toggle-chip"
              aria-pressed={renderOptions.showSkeleton}
              onClick={() =>
                onUpdateRenderOptions({
                  showSkeleton: !renderOptions.showSkeleton,
                })
              }
            >
              <span className="toggle-chip-dot" aria-hidden="true" />
              骨架連線
            </button>

            <button
              type="button"
              className="toggle-chip"
              aria-pressed={renderOptions.showLandmarks}
              onClick={() =>
                onUpdateRenderOptions({
                  showLandmarks: !renderOptions.showLandmarks,
                })
              }
            >
              <span className="toggle-chip-dot" aria-hidden="true" />
              關鍵點
            </button>

            <button
              type="button"
              className="toggle-chip"
              aria-pressed={renderOptions.showLandmarkIds}
              onClick={() =>
                onUpdateRenderOptions({
                  showLandmarkIds: !renderOptions.showLandmarkIds,
                })
              }
            >
              <span className="toggle-chip-dot" aria-hidden="true" />
              節點編號
            </button>

            <button
              type="button"
              className="toggle-chip"
              aria-pressed={renderOptions.showBoundingBox}
              onClick={() =>
                onUpdateRenderOptions({
                  showBoundingBox: !renderOptions.showBoundingBox,
                })
              }
            >
              <span className="toggle-chip-dot" aria-hidden="true" />
              邊界框
            </button>

            <div
              className="segmented-group"
              role="group"
              aria-label="最大偵測手數"
            >
              <button
                type="button"
                className="segmented-btn"
                aria-pressed={settings.maxHands === 1}
                onClick={() => onUpdateSettings({ maxHands: 1 })}
              >
                最大 1 手
              </button>
              <button
                type="button"
                className="segmented-btn"
                aria-pressed={settings.maxHands === 2}
                onClick={() => onUpdateSettings({ maxHands: 2 })}
              >
                最大 2 手
              </button>
            </div>
          </div>

          <div className="sliders-grid">
            <label className="slider-field">
              <div className="slider-header">
                <span className="slider-label">信心度門檻</span>
                <span className="slider-value">
                  {Math.round(settings.minDetectionConfidence * 100)}%
                </span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={0.3}
                max={0.9}
                step={0.05}
                value={settings.minDetectionConfidence}
                onChange={(e) =>
                  onUpdateSettings({
                    minDetectionConfidence: Number(e.target.value),
                  })
                }
              />
            </label>

            <label className="slider-field">
              <div className="slider-header">
                <span className="slider-label">平滑視窗（防抖動幀數）</span>
                <span className="slider-value">{settings.smoothingWindow} 幀</span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={1}
                max={12}
                step={1}
                value={settings.smoothingWindow}
                onChange={(e) => {
                  const windowSize = Number(e.target.value);
                  onUpdateSettings({
                    smoothingWindow: windowSize,
                    minStableFrames: Math.max(1, Math.ceil(windowSize * 0.5)),
                  });
                }}
              />
            </label>
          </div>
        </div>
      </div>
    </section>
  );
};
