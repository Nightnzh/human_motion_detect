import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EXPRESSION_CATALOG,
  ExpressionSmoother,
  GESTURE_CATALOG,
  GestureSmoother,
  classifyExpression,
  classifyHand,
  getPresetFace,
  getPresetLandmarks,
} from './core';
import {
  CameraController,
  FaceTracker,
  HandTracker,
  renderFacesOverlay,
  renderHandsOverlay,
} from './vision';
import type {
  DetectedFace,
  ExpressionId,
  FaceBlendshapeMap,
  FaceRenderOptions,
} from './types/face';
import type {
  DetectedHand,
  DetectionSettings,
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
import { FaceStatusPanel } from './components/FaceStatusPanel';
import {
  GestureHistory,
  type UnifiedHistoryEntry,
} from './components/GestureHistory';
import { GestureGuide } from './components/GestureGuide';

const MAX_HISTORY_ENTRIES = 50;
const UI_UPDATE_THROTTLE_MS = 100;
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
  enableHandDetection: true,
  enableFaceDetection: true,
  maxFaces: 1,
  faceRenderOptions: {
    mirror: true,
    showFaceMesh: true,
    showFaceBoundingBox: true,
    showFaceLabel: true,
  },
};

function offsetLandmarks(
  landmarks: NormalizedLandmark[],
  deltaX: number,
  deltaY = 0
): NormalizedLandmark[] {
  return landmarks.map((lm) => ({
    ...lm,
    x: Math.min(0.97, Math.max(0.03, lm.x + deltaX)),
    y: Math.min(0.97, Math.max(0.03, lm.y + deltaY)),
  }));
}

function formatHandednessZh(handedness: Handedness): string {
  if (handedness === 'Left') return '左手';
  if (handedness === 'Right') return '右手';
  return '手部';
}

function getDetectionSignature(
  hands: DetectedHand[],
  faces: DetectedFace[]
): string {
  const handSig =
    hands.length === 0
      ? 'h0'
      : hands
          .map(
            (h) =>
              `${h.handIndex}:${h.handedness}:${h.stableGesture}:${h.prediction.gesture}`
          )
          .join('|');
  const faceSig =
    faces.length === 0
      ? 'f0'
      : faces
          .map(
            (f) =>
              `${f.faceIndex}:${f.stableExpression}:${f.prediction.expression}`
          )
          .join('|');
  return `${handSig}__${faceSig}`;
}

export const App: React.FC = () => {
  const [mode, setMode] = useState<InputMode>('webcam');
  const [settings, setSettings] = useState<DetectionSettings>(INITIAL_SETTINGS);

  const [handTrackerStatus, setHandTrackerStatus] =
    useState<TrackerStatus>('idle');
  const [faceTrackerStatus, setFaceTrackerStatus] =
    useState<TrackerStatus>('idle');
  const [statusDetail, setStatusDetail] = useState<string>(
    'MediaPipe 手部 21 關鍵點與臉部表情網格即時混成辨識引擎'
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
  const [demoExpression, setDemoExpression] = useState<ExpressionId>('happy');

  const [detectedHands, setDetectedHands] = useState<DetectedHand[]>([]);
  const [detectedFaces, setDetectedFaces] = useState<DetectedFace[]>([]);
  const [history, setHistory] = useState<UnifiedHistoryEntry[]>([]);
  const [fps, setFps] = useState(0);
  const [latencyMs, setLatencyMs] = useState(0);

  // Refs for hardware, ML pipeline, DOM media & rAF loop
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handTrackerRef = useRef<HandTracker | null>(null);
  const faceTrackerRef = useRef<FaceTracker | null>(null);
  const cameraControllerRef = useRef<CameraController | null>(null);
  const gestureSmootherRef = useRef<GestureSmoother>(
    new GestureSmoother({
      windowSize: INITIAL_SETTINGS.smoothingWindow,
      minStableFrames: INITIAL_SETTINGS.minStableFrames,
    })
  );
  const expressionSmootherRef = useRef<ExpressionSmoother>(
    new ExpressionSmoother({
      windowSize: INITIAL_SETTINGS.smoothingWindow,
      minStableFrames: INITIAL_SETTINGS.minStableFrames,
    })
  );

  const rafIdRef = useRef<number | null>(null);
  const uploadedUrlRef = useRef<string | null>(null);
  const lastImageHandsRef = useRef<DetectedHand[]>([]);
  const lastImageFacesRef = useRef<DetectedFace[]>([]);

  const modeRef = useRef<InputMode>(mode);
  const settingsRef = useRef<DetectionSettings>(settings);
  const demoStateRef = useRef({
    gesture: demoGesture,
    handedness: demoHandedness,
    dualHand: demoDualHand,
    expression: demoExpression,
  });

  modeRef.current = mode;
  settingsRef.current = settings;
  demoStateRef.current = {
    gesture: demoGesture,
    handedness: demoHandedness,
    dualHand: demoDualHand,
    expression: demoExpression,
  };

  // Combined tracker status
  const combinedTrackerStatus = useMemo<TrackerStatus>(() => {
    const activeStatuses: TrackerStatus[] = [];
    if (settings.enableHandDetection) activeStatuses.push(handTrackerStatus);
    if (settings.enableFaceDetection) activeStatuses.push(faceTrackerStatus);

    if (activeStatuses.length === 0) return 'idle';
    if (activeStatuses.some((s) => s === 'loading')) return 'loading';
    if (activeStatuses.some((s) => s === 'ready')) return 'ready';
    if (activeStatuses.some((s) => s === 'error')) return 'error';
    return 'idle';
  }, [
    handTrackerStatus,
    faceTrackerStatus,
    settings.enableHandDetection,
    settings.enableFaceDetection,
  ]);

  const getHandTracker = useCallback((): HandTracker => {
    if (!handTrackerRef.current) {
      handTrackerRef.current = new HandTracker();
    }
    return handTrackerRef.current;
  }, []);

  const getFaceTracker = useCallback((): FaceTracker => {
    if (!faceTrackerRef.current) {
      faceTrackerRef.current = new FaceTracker();
    }
    return faceTrackerRef.current;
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

  const drawOverlaysToCanvas = useCallback(
    (
      hands: DetectedHand[],
      faces: DetectedFace[],
      mirrorOverride?: boolean
    ) => {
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
      ctx.clearRect(0, 0, rect.width, rect.height);

      const effectiveMirror =
        mirrorOverride !== undefined
          ? mirrorOverride
          : settingsRef.current.mirror;

      if (settingsRef.current.enableHandDetection && hands.length > 0) {
        renderHandsOverlay(
          ctx,
          rect.width,
          rect.height,
          hands,
          {
            ...settingsRef.current.renderOptions,
            mirror: effectiveMirror,
          },
          true
        );
      }

      if (settingsRef.current.enableFaceDetection && faces.length > 0) {
        renderFacesOverlay(ctx, rect.width, rect.height, faces, {
          ...settingsRef.current.faceRenderOptions,
          mirror: effectiveMirror,
        });
      }
    },
    []
  );

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const pushHistoryEntries = useCallback((entries: UnifiedHistoryEntry[]) => {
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
      useSmoother: boolean,
      newHistory: UnifiedHistoryEntry[],
      now: number
    ): DetectedHand[] => {
      const limited = rawHands.slice(0, settingsRef.current.maxHands);

      return limited.map((raw, idx) => {
        const rawPrediction = classifyHand(raw.landmarks, raw.handedness);

        if (!useSmoother) {
          if (rawPrediction.gesture !== 'unknown') {
            newHistory.push({
              id: `hand-${now}-${idx}-${rawPrediction.gesture}-${Math.random()
                .toString(36)
                .slice(2, 7)}`,
              kind: 'hand',
              timestamp: now,
              subjectLabel: formatHandednessZh(raw.handedness),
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
        const smoothed = gestureSmootherRef.current.update(
          handKey,
          rawPrediction
        );

        if (smoothed.changed && smoothed.stableGesture !== 'unknown') {
          const meta = GESTURE_CATALOG[smoothed.stableGesture];
          newHistory.push({
            id: `hand-${now}-${idx}-${smoothed.stableGesture}-${Math.random()
              .toString(36)
              .slice(2, 7)}`,
            kind: 'hand',
            timestamp: now,
            subjectLabel: formatHandednessZh(raw.handedness),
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
    },
    []
  );

  const buildDetectedFaces = useCallback(
    (
      rawFaces: Array<{
        landmarks: NormalizedLandmark[];
        blendshapes: FaceBlendshapeMap;
      }>,
      useSmoother: boolean,
      newHistory: UnifiedHistoryEntry[],
      now: number
    ): DetectedFace[] => {
      const limited = rawFaces.slice(0, settingsRef.current.maxFaces);

      return limited.map((raw, idx) => {
        const rawPrediction = classifyExpression(raw.blendshapes, raw.landmarks);

        if (!useSmoother) {
          newHistory.push({
            id: `face-${now}-${idx}-${rawPrediction.expression}-${Math.random()
              .toString(36)
              .slice(2, 7)}`,
            kind: 'face',
            timestamp: now,
            subjectLabel: limited.length > 1 ? `人臉 #${idx + 1}` : '臉部表情',
            labelZh: rawPrediction.metadata.labelZh,
            emoji: rawPrediction.metadata.emoji,
            confidence: rawPrediction.confidence,
          });
          return {
            faceIndex: idx,
            landmarks: raw.landmarks,
            blendshapes: raw.blendshapes,
            prediction: rawPrediction,
            stableExpression: rawPrediction.expression,
            stableConfidence: rawPrediction.confidence,
          };
        }

        const faceKey = `face-${idx}`;
        const smoothed = expressionSmootherRef.current.update(
          faceKey,
          rawPrediction
        );

        if (smoothed.changed) {
          const meta = EXPRESSION_CATALOG[smoothed.stableExpression];
          newHistory.push({
            id: `face-${now}-${idx}-${smoothed.stableExpression}-${Math.random()
              .toString(36)
              .slice(2, 7)}`,
            kind: 'face',
            timestamp: now,
            subjectLabel: limited.length > 1 ? `人臉 #${idx + 1}` : '臉部表情',
            labelZh: meta.labelZh,
            emoji: meta.emoji,
            confidence: smoothed.stableConfidence,
          });
        }

        const stableMeta = EXPRESSION_CATALOG[smoothed.stableExpression];
        return {
          faceIndex: idx,
          landmarks: raw.landmarks,
          blendshapes: raw.blendshapes,
          prediction: {
            ...rawPrediction,
            expression: smoothed.stableExpression,
            metadata: stableMeta,
          },
          stableExpression: smoothed.stableExpression,
          stableConfidence: smoothed.stableConfidence,
        };
      });
    },
    []
  );

  const ensureTrackersReady = useCallback(async (): Promise<{
    handReady: boolean;
    faceReady: boolean;
  }> => {
    const tasks: Array<Promise<void>> = [];
    const errors: string[] = [];

    let handReady = false;
    let faceReady = false;

    if (settingsRef.current.enableHandDetection) {
      const handTracker = getHandTracker();
      if (handTracker.getStatus() === 'ready') {
        setHandTrackerStatus('ready');
        handReady = true;
      } else {
        tasks.push(
          handTracker
            .initialize({
              maxHands: settingsRef.current.maxHands,
              minDetectionConfidence:
                settingsRef.current.minDetectionConfidence,
              onStatusChange: (status, detail) => {
                setHandTrackerStatus(status);
                if (detail) setStatusDetail(detail);
              },
            })
            .then(() => {
              handReady = true;
            })
            .catch((err) => {
              const msg =
                err instanceof Error ? err.message : '手部模型初始化失敗';
              setHandTrackerStatus('error');
              errors.push(msg);
            })
        );
      }
    }

    if (settingsRef.current.enableFaceDetection) {
      const faceTracker = getFaceTracker();
      if (faceTracker.getStatus() === 'ready') {
        setFaceTrackerStatus('ready');
        faceReady = true;
      } else {
        tasks.push(
          faceTracker
            .initialize({
              maxFaces: settingsRef.current.maxFaces,
              minDetectionConfidence:
                settingsRef.current.minDetectionConfidence,
              onStatusChange: (status, detail) => {
                setFaceTrackerStatus(status);
                if (detail) setStatusDetail(detail);
              },
            })
            .then(() => {
              faceReady = true;
            })
            .catch((err) => {
              const msg =
                err instanceof Error ? err.message : '臉部模型初始化失敗';
              setFaceTrackerStatus('error');
              errors.push(msg);
            })
        );
      }
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }

    if (!handReady && !faceReady && errors.length > 0) {
      setTrackerError(errors.join('；'));
    } else {
      setTrackerError(null);
    }

    return { handReady, faceReady };
  }, [getFaceTracker, getHandTracker]);

  // Continuous rAF loop for video streams (webcam or uploaded video)
  const startVideoLoop = useCallback(
    (sourceMode: 'webcam' | 'upload') => {
      stopLoop();

      let frameCounter = 0;
      let fpsWindowStart = performance.now();
      let lastTelemetryCommit = fpsWindowStart;
      let lastUiCommit = 0;
      let lastSig = '';
      let emaLatency = 0;

      const tick = (now: number) => {
        if (modeRef.current !== sourceMode) return;

        const video = videoRef.current;
        const handTracker = handTrackerRef.current;
        const faceTracker = faceTrackerRef.current;

        const canReadVideo =
          video &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          !video.paused &&
          !video.ended;

        const handReady =
          settingsRef.current.enableHandDetection &&
          handTracker &&
          handTracker.getStatus() === 'ready';
        const faceReady =
          settingsRef.current.enableFaceDetection &&
          faceTracker &&
          faceTracker.getStatus() === 'ready';

        if (canReadVideo && (handReady || faceReady)) {
          const t0 = performance.now();
          const rawHands = handReady
            ? handTracker.detectVideoFrame(video, t0)
            : [];
          const rawFaces = faceReady
            ? faceTracker.detectVideoFrame(video, performance.now())
            : [];
          const dt = performance.now() - t0;
          emaLatency = emaLatency === 0 ? dt : emaLatency * 0.8 + dt * 0.2;

          const newHistory: UnifiedHistoryEntry[] = [];
          const epochNow = Date.now();
          const hands = settingsRef.current.enableHandDetection
            ? buildDetectedHands(rawHands, true, newHistory, epochNow)
            : [];
          const faces = settingsRef.current.enableFaceDetection
            ? buildDetectedFaces(rawFaces, true, newHistory, epochNow)
            : [];

          if (newHistory.length > 0) {
            pushHistoryEntries(newHistory);
          }

          drawOverlaysToCanvas(
            hands,
            faces,
            sourceMode === 'webcam' ? settingsRef.current.mirror : false
          );

          const sig = getDetectionSignature(hands, faces);
          if (sig !== lastSig || now - lastUiCommit >= UI_UPDATE_THROTTLE_MS) {
            lastSig = sig;
            lastUiCommit = now;
            setDetectedHands(hands);
            setDetectedFaces(faces);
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
    [
      buildDetectedFaces,
      buildDetectedHands,
      drawOverlaysToCanvas,
      pushHistoryEntries,
      stopLoop,
    ]
  );

  // Continuous rAF loop for Interactive Demo Mode
  const startDemoLoop = useCallback(() => {
    stopLoop();

    let frameCounter = 0;
    let fpsWindowStart = performance.now();
    let lastTelemetryCommit = fpsWindowStart;
    let lastUiCommit = 0;
    let lastSig = '';
    let emaLatency = 0;

    const tick = (now: number) => {
      if (modeRef.current !== 'demo') return;

      const t0 = performance.now();
      const timeSec = now / 1000;
      const { gesture, handedness, dualHand, expression } =
        demoStateRef.current;
      const { enableHandDetection, enableFaceDetection } = settingsRef.current;

      const rawHands: Array<{
        landmarks: NormalizedLandmark[];
        handedness: Handedness;
        handednessScore: number;
      }> = [];

      if (enableHandDetection) {
        const primaryLandmarks = getPresetLandmarks(
          gesture,
          handedness,
          timeSec
        );
        const yOffset = enableFaceDetection ? 0.08 : 0;

        if (dualHand) {
          const sideSpread = enableFaceDetection ? 0.27 : 0.18;
          const primaryOffset =
            handedness === 'Left' ? -sideSpread : sideSpread;
          rawHands.push({
            landmarks: offsetLandmarks(
              primaryLandmarks,
              primaryOffset,
              yOffset
            ),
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
          const secondOffset =
            secondHandedness === 'Left' ? -sideSpread : sideSpread;
          rawHands.push({
            landmarks: offsetLandmarks(
              secondLandmarks,
              secondOffset,
              yOffset
            ),
            handedness: secondHandedness,
            handednessScore: 0.98,
          });
        } else {
          const singleOffset = enableFaceDetection
            ? handedness === 'Left'
              ? -0.24
              : 0.24
            : 0;
          rawHands.push({
            landmarks: offsetLandmarks(primaryLandmarks, singleOffset, yOffset),
            handedness,
            handednessScore: 0.99,
          });
        }
      }

      const rawFaces: Array<{
        landmarks: NormalizedLandmark[];
        blendshapes: FaceBlendshapeMap;
      }> = [];

      if (enableFaceDetection) {
        const presetFace = getPresetFace(expression, timeSec);
        rawFaces.push(presetFace);
      }

      const newHistory: UnifiedHistoryEntry[] = [];
      const epochNow = Date.now();
      const hands = enableHandDetection
        ? buildDetectedHands(rawHands, true, newHistory, epochNow)
        : [];
      const faces = enableFaceDetection
        ? buildDetectedFaces(rawFaces, true, newHistory, epochNow)
        : [];

      if (newHistory.length > 0) {
        pushHistoryEntries(newHistory);
      }

      const dt = performance.now() - t0;
      emaLatency = emaLatency === 0 ? dt : emaLatency * 0.8 + dt * 0.2;

      drawOverlaysToCanvas(hands, faces, false);

      const sig = getDetectionSignature(hands, faces);
      if (sig !== lastSig || now - lastUiCommit >= UI_UPDATE_THROTTLE_MS) {
        lastSig = sig;
        lastUiCommit = now;
        setDetectedHands(hands);
        setDetectedFaces(faces);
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
  }, [
    buildDetectedFaces,
    buildDetectedHands,
    drawOverlaysToCanvas,
    pushHistoryEntries,
    stopLoop,
  ]);

  const stopCamera = useCallback(() => {
    stopLoop();
    cameraControllerRef.current?.stop();
    setIsCameraActive(false);
    setDetectedHands([]);
    setDetectedFaces([]);
    setFps(0);
    setLatencyMs(0);
    gestureSmootherRef.current.reset();
    expressionSmootherRef.current.reset();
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

        const { handReady, faceReady } = await ensureTrackersReady();
        if (
          (handReady || faceReady) &&
          modeRef.current === 'webcam' &&
          controller.isActive()
        ) {
          gestureSmootherRef.current.reset();
          expressionSmootherRef.current.reset();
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
      ensureTrackersReady,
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

    const { handReady, faceReady } = await ensureTrackersReady();
    if ((!handReady && !faceReady) || modeRef.current !== 'upload') return;

    const t0 = performance.now();
    const [rawHands, rawFaces] = await Promise.all([
      handReady && handTrackerRef.current
        ? handTrackerRef.current.detectImage(img)
        : Promise.resolve([]),
      faceReady && faceTrackerRef.current
        ? faceTrackerRef.current.detectImage(img)
        : Promise.resolve([]),
    ]);
    const dt = performance.now() - t0;

    gestureSmootherRef.current.reset();
    expressionSmootherRef.current.reset();

    const newHistory: UnifiedHistoryEntry[] = [];
    const epochNow = Date.now();
    const hands = settingsRef.current.enableHandDetection
      ? buildDetectedHands(rawHands, false, newHistory, epochNow)
      : [];
    const faces = settingsRef.current.enableFaceDetection
      ? buildDetectedFaces(rawFaces, false, newHistory, epochNow)
      : [];

    if (newHistory.length > 0) {
      pushHistoryEntries(newHistory);
    }

    lastImageHandsRef.current = hands;
    lastImageFacesRef.current = faces;
    setDetectedHands(hands);
    setDetectedFaces(faces);
    setLatencyMs(Number(dt.toFixed(1)));
    setFps(0);
    drawOverlaysToCanvas(hands, faces, false);
  }, [
    buildDetectedFaces,
    buildDetectedHands,
    drawOverlaysToCanvas,
    ensureTrackersReady,
    pushHistoryEntries,
  ]);

  const handleUploadFile = useCallback(
    (file: File) => {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      if (!isImage && !isVideo) return;

      stopLoop();
      gestureSmootherRef.current.reset();
      expressionSmootherRef.current.reset();
      lastImageHandsRef.current = [];
      lastImageFacesRef.current = [];
      setDetectedHands([]);
      setDetectedFaces([]);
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
    lastImageFacesRef.current = [];
    gestureSmootherRef.current.reset();
    expressionSmootherRef.current.reset();
    setUploadedMedia(null);
    setIsVideoPlaying(false);
    setDetectedHands([]);
    setDetectedFaces([]);
    setFps(0);
    setLatencyMs(0);
    clearCanvas();
  }, [clearCanvas, stopLoop]);

  const handleVideoMetadataLoaded = useCallback(async () => {
    if (modeRef.current !== 'upload') return;
    const video = videoRef.current;
    if (!video) return;

    const { handReady, faceReady } = await ensureTrackersReady();
    if ((!handReady && !faceReady) || modeRef.current !== 'upload') return;

    try {
      await video.play();
      setIsVideoPlaying(true);
      gestureSmootherRef.current.reset();
      expressionSmootherRef.current.reset();
      startVideoLoop('upload');
    } catch {
      setIsVideoPlaying(false);
    }
  }, [ensureTrackersReady, startVideoLoop]);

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
      gestureSmootherRef.current.reset();
      expressionSmootherRef.current.reset();
      lastImageHandsRef.current = [];
      lastImageFacesRef.current = [];
      setDetectedHands([]);
      setDetectedFaces([]);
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

  // Sync settings updates to HandTracker, FaceTracker, smoothers, and static image overlay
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
          faceRenderOptions: {
            ...prev.faceRenderOptions,
            ...(patch.mirror !== undefined ? { mirror: patch.mirror } : {}),
            ...(patch.faceRenderOptions ?? {}),
          },
        };
        settingsRef.current = next;

        gestureSmootherRef.current.updateOptions({
          windowSize: next.smoothingWindow,
          minStableFrames: next.minStableFrames,
        });
        expressionSmootherRef.current.updateOptions({
          windowSize: next.smoothingWindow,
          minStableFrames: next.minStableFrames,
        });

        if (handTrackerRef.current) {
          void handTrackerRef.current.updateOptions({
            maxHands: next.maxHands,
            minDetectionConfidence: next.minDetectionConfidence,
          });
        }
        if (faceTrackerRef.current) {
          void faceTrackerRef.current.updateOptions({
            maxFaces: next.maxFaces,
            minDetectionConfidence: next.minDetectionConfidence,
          });
        }

        if (!next.enableHandDetection) {
          gestureSmootherRef.current.reset();
          setDetectedHands([]);
        }
        if (!next.enableFaceDetection) {
          expressionSmootherRef.current.reset();
          setDetectedFaces([]);
        }

        // If a tracker was turned on while already streaming/analyzing, initialize it on demand
        const turnedOnTracker =
          (!prev.enableHandDetection && next.enableHandDetection) ||
          (!prev.enableFaceDetection && next.enableFaceDetection);

        if (
          turnedOnTracker &&
          ((modeRef.current === 'webcam' &&
            cameraControllerRef.current?.isActive()) ||
            (modeRef.current === 'upload' && Boolean(uploadedUrlRef.current)))
        ) {
          if (
            modeRef.current === 'upload' &&
            imageRef.current &&
            imageRef.current.complete
          ) {
            void analyzeStaticImage();
          } else {
            void ensureTrackersReady();
          }
        }

        if (
          modeRef.current === 'upload' &&
          (lastImageHandsRef.current.length > 0 ||
            lastImageFacesRef.current.length > 0)
        ) {
          drawOverlaysToCanvas(
            next.enableHandDetection ? lastImageHandsRef.current : [],
            next.enableFaceDetection ? lastImageFacesRef.current : [],
            false
          );
        }

        return next;
      });
    },
    [analyzeStaticImage, drawOverlaysToCanvas, ensureTrackersReady]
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

  const handleUpdateFaceRenderOptions = useCallback(
    (patch: Partial<FaceRenderOptions>) => {
      handleUpdateSettings({
        faceRenderOptions: {
          ...settingsRef.current.faceRenderOptions,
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
      gestureSmootherRef.current.reset();
      expressionSmootherRef.current.reset();
      handTrackerRef.current?.dispose();
      faceTrackerRef.current?.dispose();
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
        trackerStatus={combinedTrackerStatus}
        statusDetail={statusDetail}
        fps={fps}
        latencyMs={latencyMs}
        detectedHandCount={detectedHands.length}
        maxHands={settings.maxHands}
        detectedFaceCount={detectedFaces.length}
        maxFaces={settings.maxFaces}
        enableHandDetection={settings.enableHandDetection}
        enableFaceDetection={settings.enableFaceDetection}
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
            trackerStatus={combinedTrackerStatus}
            trackerError={trackerError}
            detectedHands={detectedHands}
            detectedFaces={detectedFaces}
            uploadedMedia={uploadedMedia}
            onStartCamera={() => void startCamera()}
            onRetryModel={() => void ensureTrackersReady()}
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
            onUpdateFaceRenderOptions={handleUpdateFaceRenderOptions}
            uploadedMedia={uploadedMedia}
            isVideoPlaying={isVideoPlaying}
            onOpenFilePicker={() => fileInputRef.current?.click()}
            onClearMedia={handleClearMedia}
            onToggleVideoPlay={() => void handleToggleVideoPlay()}
            demoGesture={demoGesture}
            demoHandedness={demoHandedness}
            demoDualHand={demoDualHand}
            demoExpression={demoExpression}
            onDemoGestureChange={setDemoGesture}
            onDemoHandednessChange={setDemoHandedness}
            onToggleDemoDualHand={handleToggleDemoDualHand}
            onDemoExpressionChange={setDemoExpression}
          />
        </div>

        <aside className="sidebar-column" aria-label="側邊即時分析面板">
          <FaceStatusPanel
            faces={detectedFaces}
            mode={mode}
            enabled={settings.enableFaceDetection}
            selectedDemoExpression={demoExpression}
            onSelectDemoExpression={setDemoExpression}
          />

          <HandStatusPanel
            hands={detectedHands}
            enabled={settings.enableHandDetection}
          />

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
