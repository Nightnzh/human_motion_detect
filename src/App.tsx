import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  GESTURE_CATALOG,
  GestureSmoother,
  classifyHand,
  getPresetLandmarks,
} from './core';
import { CameraController, HandTracker, renderHandsOverlay } from './vision';
import type {
  DetectedHand,
  DetectionSettings,
  GestureHistoryEntry,
  GestureId,
  Handedness,
  InputMode,
  NormalizedLandmark,
  RenderOptions,
  TrackerStatus,
} from './types/gesture';
import { TelemetryBar } from './components/TelemetryBar';
import {
  StageViewport,
  type UploadedMediaInfo,
} from './components/StageViewport';
import { ControlBar } from './components/ControlBar';
import { HandStatusPanel } from './components/HandStatusPanel';
import { GestureHistory } from './components/GestureHistory';
import { GestureGuide } from './components/GestureGuide';

const MAX_HISTORY_ENTRIES = 50;
const UI_HANDS_THROTTLE_MS = 100;
const TELEMETRY_THROTTLE_MS = 250;

const INITIAL_SETTINGS: DetectionSettings = {
  maxHands: 2,
  minDetectionConfidence: 0.5,
  smoothingWindow: 7,
  minStableFrames: 3,
  mirror: true,
  renderOptions: {
    mirror: true,
    showSkeleton: true,
    showLandmarks: true,
    showLandmarkIds: false,
    showBoundingBox: true,
    showLabel: true,
  },
};

function offsetLandmarksX(
  landmarks: NormalizedLandmark[],
  deltaX: number
): NormalizedLandmark[] {
  return landmarks.map((lm) => ({
    ...lm,
    x: Math.min(0.97, Math.max(0.03, lm.x + deltaX)),
  }));
}

function getHandsSignature(hands: DetectedHand[]): string {
  if (hands.length === 0) return 'empty';
  return hands
    .map(
      (h) =>
        `${h.handIndex}:${h.handedness}:${h.stableGesture}:${h.prediction.gesture}`
    )
    .join('|');
}

export const App: React.FC = () => {
  const [mode, setMode] = useState<InputMode>('webcam');
  const [settings, setSettings] = useState<DetectionSettings>(INITIAL_SETTINGS);

  const [trackerStatus, setTrackerStatus] = useState<TrackerStatus>('idle');
  const [statusDetail, setStatusDetail] = useState<string>(
    'MediaPipe 21 關鍵點追蹤與幾何時序平滑手勢辨識引擎'
  );
  const [trackerError, setTrackerError] = useState<string | null>(null);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isCameraStarting, setIsCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  const [uploadedMedia, setUploadedMedia] = useState<UploadedMediaInfo | null>(
    null
  );
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);

  const [demoGesture, setDemoGesture] =
    useState<Exclude<GestureId, 'unknown'>>('open_palm');
  const [demoHandedness, setDemoHandedness] =
    useState<Exclude<Handedness, 'Unknown'>>('Right');
  const [demoDualHand, setDemoDualHand] = useState(false);

  const [detectedHands, setDetectedHands] = useState<DetectedHand[]>([]);
  const [history, setHistory] = useState<GestureHistoryEntry[]>([]);
  const [fps, setFps] = useState(0);
  const [latencyMs, setLatencyMs] = useState(0);

  // Refs for hardware, ML pipeline, DOM media & rAF loop
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handTrackerRef = useRef<HandTracker | null>(null);
  const cameraControllerRef = useRef<CameraController | null>(null);
  const smootherRef = useRef<GestureSmoother>(
    new GestureSmoother({
      windowSize: INITIAL_SETTINGS.smoothingWindow,
      minStableFrames: INITIAL_SETTINGS.minStableFrames,
    })
  );

  const rafIdRef = useRef<number | null>(null);
  const uploadedUrlRef = useRef<string | null>(null);
  const lastImageHandsRef = useRef<DetectedHand[]>([]);

  const modeRef = useRef<InputMode>(mode);
  const settingsRef = useRef<DetectionSettings>(settings);
  const demoStateRef = useRef({
    gesture: demoGesture,
    handedness: demoHandedness,
    dualHand: demoDualHand,
  });

  modeRef.current = mode;
  settingsRef.current = settings;
  demoStateRef.current = {
    gesture: demoGesture,
    handedness: demoHandedness,
    dualHand: demoDualHand,
  };

  // Lazy-get singletons
  const getHandTracker = useCallback((): HandTracker => {
    if (!handTrackerRef.current) {
      handTrackerRef.current = new HandTracker();
    }
    return handTrackerRef.current;
  }, []);

  const getCameraController = useCallback((): CameraController => {
    if (!cameraControllerRef.current) {
      cameraControllerRef.current = new CameraController();
    }
    return cameraControllerRef.current;
  }, []);

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const drawHandsToCanvas = useCallback(
    (hands: DetectedHand[], mirrorOverride?: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr =
        typeof window !== 'undefined' && window.devicePixelRatio
          ? window.devicePixelRatio
          : 1;
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderHandsOverlay(ctx, rect.width, rect.height, hands, {
        ...settingsRef.current.renderOptions,
        mirror:
          mirrorOverride !== undefined
            ? mirrorOverride
            : settingsRef.current.renderOptions.mirror,
      });
    },
    []
  );

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const pushHistoryEntries = useCallback((entries: GestureHistoryEntry[]) => {
    if (entries.length === 0) return;
    setHistory((prev) => [...entries, ...prev].slice(0, MAX_HISTORY_ENTRIES));
  }, []);

  const buildDetectedHands = useCallback(
    (
      rawHands: Array<{
        landmarks: NormalizedLandmark[];
        worldLandmarks?: NormalizedLandmark[];
        handedness: Handedness;
        handednessScore: number;
      }>,
      useSmoother: boolean
    ): DetectedHand[] => {
      const limited = rawHands.slice(0, settingsRef.current.maxHands);
      const newHistory: GestureHistoryEntry[] = [];
      const now = Date.now();

      const hands = limited.map((raw, idx) => {
        const rawPrediction = classifyHand(raw.landmarks, raw.handedness);

        if (!useSmoother) {
          if (rawPrediction.gesture !== 'unknown') {
            newHistory.push({
              id: `${now}-${idx}-${rawPrediction.gesture}-${Math.random()
                .toString(36)
                .slice(2, 7)}`,
              timestamp: now,
              handedness: raw.handedness,
              gesture: rawPrediction.gesture,
              labelZh: rawPrediction.metadata.labelZh,
              emoji: rawPrediction.metadata.emoji,
              confidence: rawPrediction.confidence,
            });
          }
          return {
            handIndex: idx,
            handedness: raw.handedness,
            handednessScore: raw.handednessScore,
            landmarks: raw.landmarks,
            ...(raw.worldLandmarks
              ? { worldLandmarks: raw.worldLandmarks }
              : {}),
            prediction: rawPrediction,
            stableGesture: rawPrediction.gesture,
            stableConfidence: rawPrediction.confidence,
          };
        }

        const handKey = `${raw.handedness}-${idx}`;
        const smoothed = smootherRef.current.update(handKey, rawPrediction);

        if (smoothed.changed && smoothed.stableGesture !== 'unknown') {
          const meta = GESTURE_CATALOG[smoothed.stableGesture];
          newHistory.push({
            id: `${now}-${idx}-${smoothed.stableGesture}-${Math.random()
              .toString(36)
              .slice(2, 7)}`,
            timestamp: now,
            handedness: raw.handedness,
            gesture: smoothed.stableGesture,
            labelZh: meta.labelZh,
            emoji: meta.emoji,
            confidence: smoothed.stableConfidence,
          });
        }

        const displayGesture =
          smoothed.stableGesture !== 'unknown'
            ? smoothed.stableGesture
            : rawPrediction.gesture;

        return {
          handIndex: idx,
          handedness: raw.handedness,
          handednessScore: raw.handednessScore,
          landmarks: raw.landmarks,
          ...(raw.worldLandmarks
            ? { worldLandmarks: raw.worldLandmarks }
            : {}),
          prediction: {
            ...rawPrediction,
            gesture: displayGesture,
            metadata: GESTURE_CATALOG[displayGesture],
          },
          stableGesture: smoothed.stableGesture,
          stableConfidence: smoothed.stableConfidence,
        };
      });

      if (newHistory.length > 0) {
        pushHistoryEntries(newHistory);
      }

      return hands;
    },
    [pushHistoryEntries]
  );

  const ensureTrackerReady = useCallback(async (): Promise<HandTracker | null> => {
    const tracker = getHandTracker();
    if (tracker.getStatus() === 'ready') {
      setTrackerStatus('ready');
      setTrackerError(null);
      return tracker;
    }

    setTrackerError(null);
    try {
      await tracker.initialize({
        maxHands: settingsRef.current.maxHands,
        minDetectionConfidence: settingsRef.current.minDetectionConfidence,
        onStatusChange: (status, detail) => {
          setTrackerStatus(status);
          if (detail) setStatusDetail(detail);
        },
      });
      return tracker;
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : '無法初始化手部辨識模型';
      setTrackerStatus('error');
      setTrackerError(msg);
      return null;
    }
  }, [getHandTracker]);

  // Continuous rAF loop for video streams (webcam or uploaded video)
  const startVideoLoop = useCallback(
    (sourceMode: 'webcam' | 'upload') => {
      stopLoop();

      let frameCounter = 0;
      let fpsWindowStart = performance.now();
      let lastTelemetryCommit = fpsWindowStart;
      let lastHandsCommit = 0;
      let lastHandsSig = '';
      let emaLatency = 0;

      const tick = (now: number) => {
        if (modeRef.current !== sourceMode) return;

        const video = videoRef.current;
        const tracker = handTrackerRef.current;

        if (
          video &&
          tracker &&
          tracker.getStatus() === 'ready' &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          !video.paused &&
          !video.ended
        ) {
          const t0 = performance.now();
          const rawHands = tracker.detectVideoFrame(video, t0);
          const dt = performance.now() - t0;
          emaLatency = emaLatency === 0 ? dt : emaLatency * 0.8 + dt * 0.2;

          const hands = buildDetectedHands(rawHands, true);
          drawHandsToCanvas(
            hands,
            sourceMode === 'webcam' ? settingsRef.current.mirror : false
          );

          const sig = getHandsSignature(hands);
          if (
            sig !== lastHandsSig ||
            now - lastHandsCommit >= UI_HANDS_THROTTLE_MS
          ) {
            lastHandsSig = sig;
            lastHandsCommit = now;
            setDetectedHands(hands);
          }

          frameCounter += 1;
        }

        if (now - lastTelemetryCommit >= TELEMETRY_THROTTLE_MS) {
          const elapsedSec = (now - fpsWindowStart) / 1000;
          if (elapsedSec > 0) {
            setFps(Math.round(frameCounter / elapsedSec));
          }
          setLatencyMs(Number(emaLatency.toFixed(1)));
          frameCounter = 0;
          fpsWindowStart = now;
          lastTelemetryCommit = now;
        }

        rafIdRef.current = requestAnimationFrame(tick);
      };

      rafIdRef.current = requestAnimationFrame(tick);
    },
    [buildDetectedHands, drawHandsToCanvas, stopLoop]
  );

  // Continuous rAF loop for Interactive Demo Mode (real classifyHand -> GestureSmoother -> renderHandsOverlay)
  const startDemoLoop = useCallback(() => {
    stopLoop();

    let frameCounter = 0;
    let fpsWindowStart = performance.now();
    let lastTelemetryCommit = fpsWindowStart;
    let lastHandsCommit = 0;
    let lastHandsSig = '';
    let emaLatency = 0;

    const tick = (now: number) => {
      if (modeRef.current !== 'demo') return;

      const t0 = performance.now();
      const timeSec = now / 1000;
      const { gesture, handedness, dualHand } = demoStateRef.current;

      const rawHands: Array<{
        landmarks: NormalizedLandmark[];
        handedness: Handedness;
        handednessScore: number;
      }> = [];

      const primaryLandmarks = getPresetLandmarks(gesture, handedness, timeSec);
      if (dualHand) {
        const primaryOffset = handedness === 'Left' ? -0.18 : 0.18;
        rawHands.push({
          landmarks: offsetLandmarksX(primaryLandmarks, primaryOffset),
          handedness,
          handednessScore: 0.99,
        });

        const secondHandedness: Exclude<Handedness, 'Unknown'> =
          handedness === 'Right' ? 'Left' : 'Right';
        const secondGesture: Exclude<GestureId, 'unknown'> =
          gesture === 'victory' ? 'open_palm' : 'victory';
        const secondLandmarks = getPresetLandmarks(
          secondGesture,
          secondHandedness,
          timeSec + 1.1
        );
        const secondOffset = secondHandedness === 'Left' ? -0.18 : 0.18;
        rawHands.push({
          landmarks: offsetLandmarksX(secondLandmarks, secondOffset),
          handedness: secondHandedness,
          handednessScore: 0.98,
        });
      } else {
        rawHands.push({
          landmarks: primaryLandmarks,
          handedness,
          handednessScore: 0.99,
        });
      }

      const hands = buildDetectedHands(rawHands, true);
      const dt = performance.now() - t0;
      emaLatency = emaLatency === 0 ? dt : emaLatency * 0.8 + dt * 0.2;

      drawHandsToCanvas(hands, false);

      const sig = getHandsSignature(hands);
      if (
        sig !== lastHandsSig ||
        now - lastHandsCommit >= UI_HANDS_THROTTLE_MS
      ) {
        lastHandsSig = sig;
        lastHandsCommit = now;
        setDetectedHands(hands);
      }

      frameCounter += 1;
      if (now - lastTelemetryCommit >= TELEMETRY_THROTTLE_MS) {
        const elapsedSec = (now - fpsWindowStart) / 1000;
        if (elapsedSec > 0) {
          setFps(Math.round(frameCounter / elapsedSec));
        }
        setLatencyMs(Number(Math.max(0.1, emaLatency).toFixed(1)));
        frameCounter = 0;
        fpsWindowStart = now;
        lastTelemetryCommit = now;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [buildDetectedHands, drawHandsToCanvas, stopLoop]);

  const stopCamera = useCallback(() => {
    stopLoop();
    cameraControllerRef.current?.stop();
    setIsCameraActive(false);
    setDetectedHands([]);
    setFps(0);
    setLatencyMs(0);
    smootherRef.current.reset();
    clearCanvas();
  }, [clearCanvas, stopLoop]);

  const startCamera = useCallback(
    async (overrideDeviceId?: string) => {
      const videoEl = videoRef.current;
      if (!videoEl) return;

      setIsCameraStarting(true);
      setCameraError(null);

      try {
        const controller = getCameraController();
        const targetId = overrideDeviceId ?? (selectedDeviceId || undefined);
        await controller.start(videoEl, targetId);
        setIsCameraActive(true);

        const devices = await controller.listVideoDevices();
        setVideoDevices(devices);
        if (!selectedDeviceId && devices.length > 0) {
          setSelectedDeviceId(devices[0].deviceId);
        }

        const tracker = await ensureTrackerReady();
        if (tracker && modeRef.current === 'webcam' && controller.isActive()) {
          smootherRef.current.reset();
          startVideoLoop('webcam');
        }
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : '啟動攝影機時發生錯誤';
        setCameraError(msg);
        setIsCameraActive(false);
      } finally {
        setIsCameraStarting(false);
      }
    },
    [
      ensureTrackerReady,
      getCameraController,
      selectedDeviceId,
      startVideoLoop,
    ]
  );

  const handleToggleCamera = useCallback(() => {
    if (isCameraActive) {
      stopCamera();
    } else {
      void startCamera();
    }
  }, [isCameraActive, startCamera, stopCamera]);

  const handleSelectDevice = useCallback(
    (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      if (isCameraActive) {
        void startCamera(deviceId);
      }
    },
    [isCameraActive, startCamera]
  );

  // Run single-frame detection on an uploaded static image
  const analyzeStaticImage = useCallback(async () => {
    const img = imageRef.current;
    if (!img || !img.complete || img.naturalWidth <= 0) return;

    const tracker = await ensureTrackerReady();
    if (!tracker || modeRef.current !== 'upload') return;

    const t0 = performance.now();
    const rawHands = await tracker.detectImage(img);
    const dt = performance.now() - t0;

    smootherRef.current.reset();
    const hands = buildDetectedHands(rawHands, false);
    lastImageHandsRef.current = hands;
    setDetectedHands(hands);
    setLatencyMs(Number(dt.toFixed(1)));
    setFps(0);
    drawHandsToCanvas(hands, false);
  }, [buildDetectedHands, drawHandsToCanvas, ensureTrackerReady]);

  const handleUploadFile = useCallback(
    (file: File) => {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      if (!isImage && !isVideo) return;

      stopLoop();
      smootherRef.current.reset();
      lastImageHandsRef.current = [];
      setDetectedHands([]);
      clearCanvas();

      if (uploadedUrlRef.current) {
        URL.revokeObjectURL(uploadedUrlRef.current);
      }

      const objectUrl = URL.createObjectURL(file);
      uploadedUrlRef.current = objectUrl;
      setUploadedMedia({
        type: isImage ? 'image' : 'video',
        url: objectUrl,
        name: file.name,
      });
      setIsVideoPlaying(false);
    },
    [clearCanvas, stopLoop]
  );

  const handleClearMedia = useCallback(() => {
    stopLoop();
    if (videoRef.current) {
      videoRef.current.pause();
    }
    if (uploadedUrlRef.current) {
      URL.revokeObjectURL(uploadedUrlRef.current);
      uploadedUrlRef.current = null;
    }
    lastImageHandsRef.current = [];
    smootherRef.current.reset();
    setUploadedMedia(null);
    setIsVideoPlaying(false);
    setDetectedHands([]);
    setFps(0);
    setLatencyMs(0);
    clearCanvas();
  }, [clearCanvas, stopLoop]);

  const handleVideoMetadataLoaded = useCallback(async () => {
    if (modeRef.current !== 'upload') return;
    const video = videoRef.current;
    if (!video) return;

    const tracker = await ensureTrackerReady();
    if (!tracker || modeRef.current !== 'upload') return;

    try {
      await video.play();
      setIsVideoPlaying(true);
      smootherRef.current.reset();
      startVideoLoop('upload');
    } catch {
      setIsVideoPlaying(false);
    }
  }, [ensureTrackerReady, startVideoLoop]);

  const handleToggleVideoPlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video || modeRef.current !== 'upload') return;

    if (video.paused) {
      try {
        await video.play();
        setIsVideoPlaying(true);
        startVideoLoop('upload');
      } catch {
        setIsVideoPlaying(false);
      }
    } else {
      video.pause();
      setIsVideoPlaying(false);
      stopLoop();
    }
  }, [startVideoLoop, stopLoop]);

  // Mode transitions with strict cleanup
  const handleModeChange = useCallback(
    (nextMode: InputMode) => {
      if (nextMode === modeRef.current) return;

      stopLoop();
      cameraControllerRef.current?.stop();
      setIsCameraActive(false);
      setCameraError(null);
      if (videoRef.current) {
        videoRef.current.pause();
      }
      setIsVideoPlaying(false);
      smootherRef.current.reset();
      lastImageHandsRef.current = [];
      setDetectedHands([]);
      setFps(0);
      setLatencyMs(0);
      clearCanvas();

      setMode(nextMode);
      if (nextMode === 'demo') {
        modeRef.current = 'demo';
        startDemoLoop();
      }
    },
    [clearCanvas, startDemoLoop, stopLoop]
  );

  // Sync settings updates to HandTracker, GestureSmoother, and static image overlay
  const handleUpdateSettings = useCallback(
    (patch: Partial<DetectionSettings>) => {
      setSettings((prev) => {
        const next: DetectionSettings = {
          ...prev,
          ...patch,
          renderOptions: {
            ...prev.renderOptions,
            ...(patch.mirror !== undefined ? { mirror: patch.mirror } : {}),
            ...(patch.renderOptions ?? {}),
          },
        };
        settingsRef.current = next;

        smootherRef.current.updateOptions({
          windowSize: next.smoothingWindow,
          minStableFrames: next.minStableFrames,
        });

        if (handTrackerRef.current) {
          void handTrackerRef.current.updateOptions({
            maxHands: next.maxHands,
            minDetectionConfidence: next.minDetectionConfidence,
          });
        }

        if (
          modeRef.current === 'upload' &&
          lastImageHandsRef.current.length > 0
        ) {
          drawHandsToCanvas(lastImageHandsRef.current, false);
        }

        return next;
      });
    },
    [drawHandsToCanvas]
  );

  const handleUpdateRenderOptions = useCallback(
    (patch: Partial<RenderOptions>) => {
      handleUpdateSettings({
        renderOptions: {
          ...settingsRef.current.renderOptions,
          ...patch,
        },
      });
    },
    [handleUpdateSettings]
  );

  const handleToggleDemoDualHand = useCallback(() => {
    setDemoDualHand((prev) => {
      const next = !prev;
      if (next && settingsRef.current.maxHands === 1) {
        handleUpdateSettings({ maxHands: 2 });
      }
      return next;
    });
  }, [handleUpdateSettings]);

  // Global unmount cleanup
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      cameraControllerRef.current?.stop();
      smootherRef.current.reset();
      handTrackerRef.current?.dispose();
      if (uploadedUrlRef.current) {
        URL.revokeObjectURL(uploadedUrlRef.current);
        uploadedUrlRef.current = null;
      }
    };
  }, []);

  const activeGestures = detectedHands.map((h) =>
    h.stableGesture !== 'unknown' ? h.stableGesture : h.prediction.gesture
  );

  return (
    <div className="app-shell">
      <TelemetryBar
        trackerStatus={trackerStatus}
        statusDetail={statusDetail}
        fps={fps}
        latencyMs={latencyMs}
        detectedHandCount={detectedHands.length}
        maxHands={settings.maxHands}
        mode={mode}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleUploadFile(file);
          }
          e.target.value = '';
        }}
      />

      <main className="workspace-grid">
        <div className="stage-column">
          <StageViewport
            mode={mode}
            onModeChange={handleModeChange}
            videoRef={videoRef}
            imageRef={imageRef}
            canvasRef={canvasRef}
            mirror={settings.mirror}
            isCameraActive={isCameraActive}
            isCameraStarting={isCameraStarting}
            cameraError={cameraError}
            trackerStatus={trackerStatus}
            trackerError={trackerError}
            detectedHands={detectedHands}
            uploadedMedia={uploadedMedia}
            onStartCamera={() => void startCamera()}
            onRetryModel={() => void ensureTrackerReady()}
            onUploadFile={handleUploadFile}
            onOpenFilePicker={() => fileInputRef.current?.click()}
            onVideoMetadataLoaded={() => void handleVideoMetadataLoaded()}
            onImageLoaded={() => void analyzeStaticImage()}
          />

          <ControlBar
            mode={mode}
            settings={settings}
            isCameraActive={isCameraActive}
            isCameraStarting={isCameraStarting}
            videoDevices={videoDevices}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={handleSelectDevice}
            onToggleCamera={handleToggleCamera}
            onUpdateSettings={handleUpdateSettings}
            onUpdateRenderOptions={handleUpdateRenderOptions}
            uploadedMedia={uploadedMedia}
            isVideoPlaying={isVideoPlaying}
            onOpenFilePicker={() => fileInputRef.current?.click()}
            onClearMedia={handleClearMedia}
            onToggleVideoPlay={() => void handleToggleVideoPlay()}
            demoGesture={demoGesture}
            demoHandedness={demoHandedness}
            demoDualHand={demoDualHand}
            onDemoGestureChange={setDemoGesture}
            onDemoHandednessChange={setDemoHandedness}
            onToggleDemoDualHand={handleToggleDemoDualHand}
          />
        </div>

        <aside className="sidebar-column" aria-label="側邊即時分析面板">
          <HandStatusPanel hands={detectedHands} />

          <GestureHistory
            entries={history}
            onClear={() => setHistory([])}
          />

          <GestureGuide
            mode={mode}
            activeGestures={activeGestures}
            selectedDemoGesture={demoGesture}
            onSelectDemoGesture={(g) => setDemoGesture(g)}
          />
        </aside>
      </main>
    </div>
  );
};

export default App;
