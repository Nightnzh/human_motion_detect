import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ImagePlus,
  Loader2,
  Sparkles,
  Upload,
  Video,
} from 'lucide-react';
import type {
  DetectedHand,
  Handedness,
  InputMode,
  TrackerStatus,
} from '../types/gesture';
import type { DetectedFace } from '../types/face';
import { EXPRESSION_CATALOG } from '../core';

export interface UploadedMediaInfo {
  type: 'image' | 'video';
  url: string;
  name: string;
}

export interface StageViewportProps {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  imageRef: React.RefObject<HTMLImageElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  mirror: boolean;
  isCameraActive: boolean;
  isCameraStarting: boolean;
  cameraError: string | null;
  trackerStatus: TrackerStatus;
  trackerError: string | null;
  detectedHands: DetectedHand[];
  detectedFaces: DetectedFace[];
  uploadedMedia: UploadedMediaInfo | null;
  onStartCamera: () => void;
  onRetryModel: () => void;
  onUploadFile: (file: File) => void;
  onOpenFilePicker: () => void;
  onVideoMetadataLoaded: () => void;
  onImageLoaded: () => void;
}

function formatHandednessZh(handedness: Handedness): string {
  if (handedness === 'Left') return '左手';
  if (handedness === 'Right') return '右手';
  return '手部';
}

export const StageViewport: React.FC<StageViewportProps> = ({
  mode,
  onModeChange,
  videoRef,
  imageRef,
  canvasRef,
  mirror,
  isCameraActive,
  isCameraStarting,
  cameraError,
  trackerStatus,
  trackerError,
  detectedHands,
  detectedFaces,
  uploadedMedia,
  onStartCamera,
  onRetryModel,
  onUploadFile,
  onOpenFilePicker,
  onVideoMetadataLoaded,
  onImageLoaded,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 540 });
  const [mediaAspect, setMediaAspect] = useState(16 / 9);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset aspect ratio to 16:9 when switching to demo or clearing upload
  useEffect(() => {
    if (mode === 'demo' || (mode === 'upload' && !uploadedMedia)) {
      setMediaAspect(16 / 9);
    }
  }, [mode, uploadedMedia]);

  const syncAspectFromVideo = () => {
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      setMediaAspect(video.videoWidth / video.videoHeight);
    }
    onVideoMetadataLoaded();
  };

  const syncAspectFromImage = () => {
    const img = imageRef.current;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setMediaAspect(img.naturalWidth / img.naturalHeight);
    }
    onImageLoaded();
  };

  // Compute exact contain box so canvas overlays media 1:1 regardless of aspect ratio
  const containerAspect =
    viewportSize.height > 0 ? viewportSize.width / viewportSize.height : 16 / 9;
  const safeMediaAspect =
    Number.isFinite(mediaAspect) && mediaAspect > 0 ? mediaAspect : 16 / 9;

  let boxWidth = viewportSize.width;
  let boxHeight = viewportSize.height;
  if (safeMediaAspect > containerAspect) {
    boxWidth = viewportSize.width;
    boxHeight = viewportSize.width / safeMediaAspect;
  } else {
    boxHeight = viewportSize.height;
    boxWidth = viewportSize.height * safeMediaAspect;
  }

  const showVideoElement =
    mode === 'webcam' || (mode === 'upload' && uploadedMedia?.type === 'video');
  const showImageElement =
    mode === 'upload' && uploadedMedia?.type === 'image';

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (mode !== 'upload') return;
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('image/') || file.type.startsWith('video/'))) {
      onUploadFile(file);
    }
  };

  const renderOverlay = () => {
    if (mode === 'webcam') {
      if (cameraError) {
        return (
          <div className="stage-overlay">
            <div className="overlay-card">
              <div className="overlay-icon overlay-icon--error">
                <AlertTriangle size={24} />
              </div>
              <h2 className="overlay-title">無法開啟攝影機</h2>
              <p className="overlay-desc">{cameraError}</p>
              <div className="overlay-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onStartCamera}
                  disabled={isCameraStarting}
                >
                  <Camera size={16} />
                  重試啟動攝影機
                </button>
                <button
                  type="button"
                  className="btn btn-secondary-cyan"
                  onClick={() => onModeChange('demo')}
                >
                  <Sparkles size={16} />
                  切換至互動模擬模式
                </button>
              </div>
            </div>
          </div>
        );
      }

      if (trackerStatus === 'error' && trackerError) {
        return (
          <div className="stage-overlay">
            <div className="overlay-card">
              <div className="overlay-icon overlay-icon--error">
                <AlertTriangle size={24} />
              </div>
              <h2 className="overlay-title">手部模型載入失敗</h2>
              <p className="overlay-desc">{trackerError}</p>
              <div className="overlay-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onRetryModel}
                >
                  重新載入模型
                </button>
                <button
                  type="button"
                  className="btn btn-secondary-cyan"
                  onClick={() => onModeChange('demo')}
                >
                  <Sparkles size={16} />
                  切換至互動模擬模式
                </button>
              </div>
            </div>
          </div>
        );
      }

      if (!isCameraActive) {
        return (
          <div className="stage-overlay">
            <div className="overlay-card">
              <div
                className={`overlay-icon ${
                  isCameraStarting || trackerStatus === 'loading'
                    ? 'overlay-icon--loading'
                    : ''
                }`}
              >
                {isCameraStarting || trackerStatus === 'loading' ? (
                  <Loader2 size={24} className="spin" />
                ) : (
                  <Camera size={24} />
                )}
              </div>
              <h2 className="overlay-title">
                {isCameraStarting
                  ? '正在啟動攝影機與辨識模型…'
                  : '準備好進行即時手勢追蹤'}
              </h2>
              <p className="overlay-desc">
                系統支援 12 種手勢與 8 種臉部表情即時追蹤。您也可以直接開啟互動模擬模式，無需攝影機即可體驗完整辨識管線。
              </p>
              <div className="overlay-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onStartCamera}
                  disabled={isCameraStarting}
                >
                  <Camera size={16} />
                  {isCameraStarting ? '啟動中…' : '啟動即時攝影機'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary-cyan"
                  onClick={() => onModeChange('demo')}
                >
                  <Sparkles size={16} />
                  互動模擬模式
                </button>
              </div>
            </div>
          </div>
        );
      }

      if (trackerStatus === 'loading') {
        return (
          <div className="stage-overlay stage-overlay--subtle">
            <div className="overlay-card">
              <div className="overlay-icon overlay-icon--loading">
                <Loader2 size={24} className="spin" />
              </div>
              <h2 className="overlay-title">正在載入 MediaPipe 手部模型…</h2>
              <p className="overlay-desc">
                攝影機畫面已就緒，模型初始化完成後將自動開始追蹤 21 個手部關鍵點。
              </p>
            </div>
          </div>
        );
      }
    }

    if (mode === 'upload') {
      if (trackerStatus === 'error' && trackerError) {
        return (
          <div className="stage-overlay">
            <div className="overlay-card">
              <div className="overlay-icon overlay-icon--error">
                <AlertTriangle size={24} />
              </div>
              <h2 className="overlay-title">手部模型載入失敗</h2>
              <p className="overlay-desc">{trackerError}</p>
              <div className="overlay-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onRetryModel}
                >
                  重新載入模型
                </button>
                <button
                  type="button"
                  className="btn btn-secondary-cyan"
                  onClick={() => onModeChange('demo')}
                >
                  <Sparkles size={16} />
                  切換至互動模擬模式
                </button>
              </div>
            </div>
          </div>
        );
      }

      if (!uploadedMedia) {
        return (
          <div className="stage-overlay">
            <div className="overlay-card">
              <div className="overlay-icon">
                <ImagePlus size={24} />
              </div>
              <h2 className="overlay-title">上傳圖片或影片進行手勢分析</h2>
              <p className="overlay-desc">
                {isDragging
                  ? '放開滑鼠以上傳檔案…'
                  : '支援常見圖片 (JPG / PNG / WebP) 與影片 (MP4 / WebM) 格式，可直接拖曳檔案至此或點擊選擇。'}
              </p>
              <div className="overlay-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onOpenFilePicker}
                >
                  <Upload size={16} />
                  選擇圖片或影片
                </button>
                <button
                  type="button"
                  className="btn btn-secondary-cyan"
                  onClick={() => onModeChange('demo')}
                >
                  <Sparkles size={16} />
                  互動模擬模式
                </button>
              </div>
            </div>
          </div>
        );
      }

      if (trackerStatus === 'loading') {
        return (
          <div className="stage-overlay stage-overlay--subtle">
            <div className="overlay-card">
              <div className="overlay-icon overlay-icon--loading">
                <Loader2 size={24} className="spin" />
              </div>
              <h2 className="overlay-title">正在載入辨識模型…</h2>
              <p className="overlay-desc">
                模型就緒後將自動分析您上傳的媒體畫面。
              </p>
            </div>
          </div>
        );
      }
    }

    return null;
  };

  return (
    <section className="panel stage-card" aria-label="視覺辨識主舞台">
      <div className="mode-tabs-bar">
        <div className="mode-tabs" role="tablist" aria-label="輸入訊號模式">
          <button
            type="button"
            role="tab"
            className="mode-tab"
            aria-selected={mode === 'webcam'}
            onClick={() => onModeChange('webcam')}
          >
            <Video size={15} />
            即時攝影機
          </button>
          <button
            type="button"
            role="tab"
            className="mode-tab"
            aria-selected={mode === 'upload'}
            onClick={() => onModeChange('upload')}
          >
            <Upload size={15} />
            圖片 / 影片上傳
          </button>
          <button
            type="button"
            role="tab"
            className="mode-tab"
            aria-selected={mode === 'demo'}
            onClick={() => onModeChange('demo')}
          >
            <Sparkles size={15} />
            互動模擬模式
          </button>
        </div>

        <div className="stage-meta-pill">
          {mode === 'webcam' &&
            (isCameraActive ? '串流追蹤中' : '等待攝影機啟動')}
          {mode === 'upload' &&
            (uploadedMedia ? `已載入：${uploadedMedia.name}` : '尚未選擇檔案')}
          {mode === 'demo' && '21 關鍵點即時物理模擬'}
        </div>
      </div>

      <div
        ref={viewportRef}
        className="stage-viewport"
        onDragOver={(e) => {
          if (mode === 'upload') {
            e.preventDefault();
            setIsDragging(true);
          }
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <div
          className="stage-media-box"
          style={{
            width: `${Math.round(boxWidth)}px`,
            height: `${Math.round(boxHeight)}px`,
          }}
        >
          <video
            ref={videoRef}
            className={`stage-video ${
              mode === 'webcam' && mirror ? 'stage-video--mirrored' : ''
            }`}
            style={{ display: showVideoElement ? 'block' : 'none' }}
            src={
              mode === 'upload' && uploadedMedia?.type === 'video'
                ? uploadedMedia.url
                : undefined
            }
            playsInline
            muted
            loop={mode === 'upload'}
            onLoadedMetadata={syncAspectFromVideo}
          />

          {showImageElement && uploadedMedia && (
            <img
              ref={imageRef}
              className="stage-image"
              src={uploadedMedia.url}
              alt={uploadedMedia.name}
              onLoad={syncAspectFromImage}
            />
          )}

          <canvas ref={canvasRef} className="stage-canvas" />
        </div>

        {/* Floating Corner Gesture & Expression HUD */}
        {(detectedHands.length > 0 || detectedFaces.length > 0) && (
          <div className="stage-hud-stack" aria-live="polite">
            {detectedHands.map((hand) => {
              const confPct = Math.round(
                (hand.stableConfidence || hand.prediction.confidence) * 100
              );
              return (
                <div
                  key={`hand-${hand.handIndex}-${hand.handedness}`}
                  className="stage-hud-badge"
                >
                  <span className="stage-hud-emoji" aria-hidden="true">
                    {hand.prediction.metadata.emoji}
                  </span>
                  <div className="stage-hud-info">
                    <div className="stage-hud-top">
                      <span className="stage-hud-zh">
                        {hand.prediction.metadata.labelZh}
                      </span>
                      <span className="stage-hud-hand-pill">
                        {formatHandednessZh(hand.handedness)}
                      </span>
                    </div>
                    <div className="stage-hud-bottom">
                      <span>{hand.prediction.metadata.labelEn}</span>
                      <span className="stage-hud-confidence">{confPct}%</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {detectedFaces.map((face) => {
              const activeExpr = face.stableExpression || face.prediction.expression;
              const meta = EXPRESSION_CATALOG[activeExpr] ?? face.prediction.metadata;
              const confPct = Math.round(
                (face.stableConfidence || face.prediction.confidence) * 100
              );
              return (
                <div
                  key={`face-${face.faceIndex}`}
                  className="stage-hud-badge stage-hud-badge--face"
                  style={{ borderColor: meta.accentColor }}
                >
                  <span className="stage-hud-emoji" aria-hidden="true">
                    {meta.emoji}
                  </span>
                  <div className="stage-hud-info">
                    <div className="stage-hud-top">
                      <span className="stage-hud-zh">{meta.labelZh}</span>
                      <span className="stage-hud-hand-pill stage-hud-hand-pill--face">
                        {detectedFaces.length > 1
                          ? `人臉 #${face.faceIndex + 1}`
                          : '臉部表情'}
                      </span>
                    </div>
                    <div className="stage-hud-bottom">
                      <span>{meta.labelEn}</span>
                      <span className="stage-hud-confidence">{confPct}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Corner Live Indicator */}
        {(mode === 'demo' ||
          (mode === 'webcam' && isCameraActive) ||
          (mode === 'upload' && Boolean(uploadedMedia))) && (
          <div className="stage-live-tag">
            <span
              className={`stage-live-dot ${
                mode === 'demo' ? 'stage-live-dot--demo' : ''
              }`}
              aria-hidden="true"
            />
            {mode === 'demo'
              ? '模擬訊號即時推論中'
              : mode === 'webcam'
              ? 'LIVE 攝影機追蹤'
              : '媒體辨識中'}
          </div>
        )}

        {renderOverlay()}
      </div>
    </section>
  );
};
