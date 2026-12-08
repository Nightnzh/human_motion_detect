import type { DetectedFace, FaceRenderOptions } from '../types/face';
import type { NormalizedLandmark } from '../types/gesture';

export const FACE_CONTOUR_GROUPS = {
  faceOval: [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379,
    378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127,
    162, 21, 54, 103, 67, 109, 10,
  ],
  leftEyebrow: [276, 283, 282, 295, 285],
  rightEyebrow: [46, 53, 52, 65, 55],
  leftEye: [
    362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384,
    398, 362,
  ],
  rightEye: [
    33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161,
    246, 33,
  ],
  noseBridge: [168, 6, 197, 195, 5, 4],
  outerLips: [
    61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17,
    84, 181, 91, 146, 61,
  ],
  innerLips: [
    78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14,
    87, 178, 88, 95, 78,
  ],
} as const satisfies Record<string, readonly number[]>;

type ContourGroupKey = keyof typeof FACE_CONTOUR_GROUPS;

const CONTOUR_COLORS: Record<ContourGroupKey, string> = {
  faceOval: 'rgba(56, 189, 248, 0.72)',
  leftEyebrow: '#f59e0b',
  rightEyebrow: '#f59e0b',
  leftEye: '#22d3ee',
  rightEye: '#22d3ee',
  noseBridge: 'rgba(148, 163, 184, 0.85)',
  outerLips: '#fb7185',
  innerLips: '#f43f5e',
};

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

function isValidLandmark(lm?: NormalizedLandmark): lm is NormalizedLandmark {
  return (
    lm !== undefined &&
    Number.isFinite(lm.x) &&
    Number.isFinite(lm.y)
  );
}

export function renderFacesOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  faces: DetectedFace[],
  options: FaceRenderOptions
): void {
  // Intentionally do NOT clear the canvas so face overlays compose cleanly with renderHandsOverlay.
  if (!faces.length || width <= 0 || height <= 0) {
    return;
  }

  const minDim = Math.min(width, height);
  const baseLineWidth = Math.max(1.5, Math.min(3.5, minDim * 0.0032));

  for (const face of faces) {
    if (!face.landmarks || face.landmarks.length === 0) continue;

    // Compute bounding box from all valid landmarks (skip missing/out-of-bounds cleanly).
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let validCount = 0;

    for (const lm of face.landmarks) {
      if (!isValidLandmark(lm)) continue;
      const pt = toCanvasPoint(lm, width, height, options.mirror);
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
      validCount++;
    }

    if (validCount === 0) continue;

    const pad = Math.max(12, minDim * 0.022);
    const boxX = Math.max(4, minX - pad);
    const boxY = Math.max(4, minY - pad);
    const boxW = Math.min(width - boxX - 4, maxX - minX + pad * 2);
    const boxH = Math.min(height - boxY - 4, maxY - minY + pad * 2);
    const accentColor =
      face.prediction.metadata.accentColor || '#38bdf8';

    if (options.showFaceBoundingBox && boxW > 0 && boxH > 0) {
      ctx.save();
      ctx.strokeStyle = accentColor;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = Math.max(1.5, baseLineWidth * 0.85);
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (options.showFaceMesh) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      (Object.keys(FACE_CONTOUR_GROUPS) as ContourGroupKey[]).forEach(
        (groupKey) => {
          const indices = FACE_CONTOUR_GROUPS[groupKey];
          ctx.strokeStyle = CONTOUR_COLORS[groupKey];
          ctx.lineWidth =
            groupKey === 'faceOval' ? baseLineWidth * 1.1 : baseLineWidth;

          let hasActiveSubpath = false;
          ctx.beginPath();

          for (const idx of indices) {
            if (idx < 0 || idx >= face.landmarks.length) {
              hasActiveSubpath = false;
              continue;
            }
            const lm = face.landmarks[idx];
            if (!isValidLandmark(lm)) {
              hasActiveSubpath = false;
              continue;
            }
            const pt = toCanvasPoint(lm, width, height, options.mirror);
            if (!hasActiveSubpath) {
              ctx.moveTo(pt.x, pt.y);
              hasActiveSubpath = true;
            } else {
              ctx.lineTo(pt.x, pt.y);
            }
          }

          ctx.stroke();
        }
      );

      ctx.restore();
    }

    if (options.showFaceLabel) {
      ctx.save();
      const confidencePct = Math.round(
        (face.stableConfidence || face.prediction.confidence) * 100
      );
      const labelText = `${face.prediction.metadata.emoji} ${face.prediction.metadata.labelZh} ${confidencePct}%`;

      ctx.font =
        '600 13px system-ui, -apple-system, "PingFang TC", "Noto Sans TC", sans-serif';
      const textMetrics = ctx.measureText(labelText);
      const padX = 12;
      const badgeW = Math.ceil(textMetrics.width + padX * 2);
      const badgeH = 28;
      const badgeX = Math.max(8, Math.min(width - badgeW - 8, boxX));
      const preferredY = boxY - badgeH - 8;
      const badgeY =
        preferredY >= 8 ? preferredY : Math.min(height - badgeH - 8, boxY + 8);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(labelText, badgeX + padX, badgeY + badgeH / 2 + 0.5);
      ctx.restore();
    }
  }
}
