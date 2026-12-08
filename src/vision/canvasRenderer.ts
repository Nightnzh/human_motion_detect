import type {
  DetectedHand,
  Handedness,
  NormalizedLandmark,
  RenderOptions,
} from '../types/gesture';

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  // Thumb
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  // Index finger
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  // Middle finger
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  // Ring finger
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  // Pinky finger
  [13, 17],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
] as const;

const FINGER_COLORS = {
  palm: '#38bdf8',
  thumb: '#f59e0b',
  index: '#10b981',
  middle: '#06b6d4',
  ring: '#8b5cf6',
  pinky: '#f43f5e',
} as const;

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

function getLandmarkColor(index: number): string {
  if (index === 0) return FINGER_COLORS.palm;
  if (index >= 1 && index <= 4) return FINGER_COLORS.thumb;
  if (index >= 5 && index <= 8) return FINGER_COLORS.index;
  if (index >= 9 && index <= 12) return FINGER_COLORS.middle;
  if (index >= 13 && index <= 16) return FINGER_COLORS.ring;
  return FINGER_COLORS.pinky;
}

function getConnectionColor(startIdx: number, endIdx: number): string {
  // Palm bridge segments
  if (
    (startIdx === 0 && (endIdx === 5 || endIdx === 17)) ||
    (startIdx === 5 && endIdx === 9) ||
    (startIdx === 9 && endIdx === 13) ||
    (startIdx === 13 && endIdx === 17)
  ) {
    return FINGER_COLORS.palm;
  }
  return getLandmarkColor(endIdx);
}

function toCanvasPoint(
  lm: NormalizedLandmark,
  width: number,
  height: number,
  mirror: boolean
): { x: number; y: number } {
  const nx = mirror ? 1 - lm.x : lm.x;
  return {
    x: nx * width,
    y: lm.y * height,
  };
}

function formatHandednessZh(handedness: Handedness): string {
  if (handedness === 'Left') return '左手';
  if (handedness === 'Right') return '右手';
  return '手部';
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function renderHandsOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hands: DetectedHand[],
  options: RenderOptions,
  skipClear = false
): void {
  if (!skipClear) {
    ctx.clearRect(0, 0, width, height);
  }

  if (!hands.length || width <= 0 || height <= 0) {
    return;
  }

  const minDim = Math.min(width, height);
  const lineWidth = Math.max(2, Math.min(5, minDim * 0.0045));
  const jointRadius = Math.max(3, Math.min(7, minDim * 0.0065));

  for (const hand of hands) {
    if (!hand.landmarks || hand.landmarks.length === 0) continue;

    // Transform landmark X explicitly when mirror=true instead of ctx.scale(-1, 1)
    // so text labels and landmark numbers always render upright and unreversed.
    const points = hand.landmarks.map((lm) =>
      toCanvasPoint(lm, width, height, options.mirror)
    );

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }

    const pad = Math.max(12, minDim * 0.02);
    const boxX = Math.max(4, minX - pad);
    const boxY = Math.max(4, minY - pad);
    const boxW = Math.min(width - boxX - 4, maxX - minX + pad * 2);
    const boxH = Math.min(height - boxY - 4, maxY - minY + pad * 2);

    if (options.showBoundingBox && boxW > 0 && boxH > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.lineWidth = Math.max(1.5, lineWidth * 0.65);
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (options.showSkeleton) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = lineWidth;

      for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
        const startPt = points[startIdx];
        const endPt = points[endIdx];
        if (!startPt || !endPt) continue;

        ctx.strokeStyle = getConnectionColor(startIdx, endIdx);
        ctx.beginPath();
        ctx.moveTo(startPt.x, startPt.y);
        ctx.lineTo(endPt.x, endPt.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (options.showLandmarks) {
      ctx.save();
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const isTip = FINGERTIP_INDICES.has(i);
        const radius = isTip ? jointRadius * 1.25 : jointRadius;
        const color = getLandmarkColor(i);

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius + 1.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.restore();
    }

    if (options.showLandmarkIds) {
      ctx.save();
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const label = String(i);
        const tx = Math.min(width - 20, pt.x + jointRadius + 4);
        const ty = Math.max(10, pt.y - jointRadius - 2);

        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.strokeText(label, tx, ty);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(label, tx, ty);
      }
      ctx.restore();
    }

    if (options.showLabel) {
      ctx.save();
      const confidencePct = Math.round(
        (hand.stableConfidence || hand.prediction.confidence) * 100
      );
      const handLabel = formatHandednessZh(hand.handedness);
      const gestureText = `${hand.prediction.metadata.emoji} ${handLabel} · ${hand.prediction.metadata.labelZh} ${confidencePct}%`;

      ctx.font =
        '600 13px system-ui, -apple-system, "PingFang TC", "Noto Sans TC", sans-serif';
      const textMetrics = ctx.measureText(gestureText);
      const padX = 12;
      const badgeW = Math.ceil(textMetrics.width + padX * 2);
      const badgeH = 28;
      const badgeX = Math.max(
        8,
        Math.min(width - badgeW - 8, boxX)
      );
      const preferredY = boxY - badgeH - 8;
      const badgeY =
        preferredY >= 8 ? preferredY : Math.min(height - badgeH - 8, boxY + 8);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(gestureText, badgeX + padX, badgeY + badgeH / 2 + 0.5);
      ctx.restore();
    }
  }
}
