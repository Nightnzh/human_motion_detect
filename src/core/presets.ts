import type { GestureId, Handedness, NormalizedLandmark } from '../types/gesture';
import { clamp } from './geometry';

type SupportedGestureId = Exclude<GestureId, 'unknown'>;

interface FingerPose {
  extended: boolean;
  dx: number;
  dy: number;
  lengths: [number, number, number];
}

const BASE_PALM = {
  wrist: { x: 0.5, y: 0.74, z: 0 },
  thumbCmc: { x: 0.42, y: 0.67, z: -0.01 },
  thumbMcp: { x: 0.38, y: 0.59, z: -0.02 },
  indexMcp: { x: 0.43, y: 0.51, z: 0 },
  middleMcp: { x: 0.5, y: 0.49, z: 0 },
  ringMcp: { x: 0.56, y: 0.51, z: 0 },
  pinkyMcp: { x: 0.61, y: 0.55, z: 0 },
};

function buildStraightFinger(
  mcp: NormalizedLandmark,
  pose: FingerPose
): [NormalizedLandmark, NormalizedLandmark, NormalizedLandmark, NormalizedLandmark] {
  const [l1, l2, l3] = pose.lengths;
  const mag = Math.hypot(pose.dx, pose.dy) || 1;
  const ux = pose.dx / mag;
  const uy = pose.dy / mag;

  const pip: NormalizedLandmark = {
    x: mcp.x + ux * l1,
    y: mcp.y + uy * l1,
    z: mcp.z - 0.01,
  };
  const dip: NormalizedLandmark = {
    x: pip.x + ux * l2,
    y: pip.y + uy * l2,
    z: mcp.z - 0.015,
  };
  const tip: NormalizedLandmark = {
    x: dip.x + ux * l3,
    y: dip.y + uy * l3,
    z: mcp.z - 0.02,
  };
  return [mcp, pip, dip, tip];
}

function buildCurledFinger(
  mcp: NormalizedLandmark,
  curlScale = 1
): [NormalizedLandmark, NormalizedLandmark, NormalizedLandmark, NormalizedLandmark] {
  const pip: NormalizedLandmark = {
    x: mcp.x + 0.005 * curlScale,
    y: mcp.y - 0.03 * curlScale,
    z: mcp.z - 0.04,
  };
  const dip: NormalizedLandmark = {
    x: mcp.x - 0.005 * curlScale,
    y: mcp.y + 0.04 * curlScale,
    z: mcp.z - 0.045,
  };
  const tip: NormalizedLandmark = {
    x: mcp.x - 0.012 * curlScale,
    y: mcp.y + 0.075 * curlScale,
    z: mcp.z - 0.03,
  };
  return [mcp, pip, dip, tip];
}

function buildUprightHand(options: {
  thumb: 'extended' | 'tucked' | 'pinch';
  index: 'extended' | 'curled' | 'pinch' | 'victory';
  middle: 'extended' | 'curled' | 'victory';
  ring: 'extended' | 'curled';
  pinky: 'extended' | 'curled';
  spread?: number;
}): NormalizedLandmark[] {
  const spread = options.spread ?? 1;
  const wrist = { ...BASE_PALM.wrist };
  const thumbCmc = { ...BASE_PALM.thumbCmc };

  let thumbMcp: NormalizedLandmark;
  let thumbIp: NormalizedLandmark;
  let thumbTip: NormalizedLandmark;

  if (options.thumb === 'extended') {
    thumbMcp = { x: 0.36, y: 0.59, z: -0.02 };
    thumbIp = { x: 0.29, y: 0.51, z: -0.03 };
    thumbTip = { x: 0.23, y: 0.44, z: -0.04 };
  } else if (options.thumb === 'pinch') {
    thumbMcp = { x: 0.36, y: 0.57, z: -0.02 };
    thumbIp = { x: 0.34, y: 0.46, z: -0.035 };
    thumbTip = { x: 0.365, y: 0.37, z: -0.045 };
  } else {
    // Tucked across palm
    thumbMcp = { x: 0.4, y: 0.6, z: -0.025 };
    thumbIp = { x: 0.46, y: 0.56, z: -0.04 };
    thumbTip = { x: 0.525, y: 0.565, z: -0.045 };
  }

  let indexChain: [NormalizedLandmark, NormalizedLandmark, NormalizedLandmark, NormalizedLandmark];
  if (options.index === 'pinch') {
    indexChain = [
      { ...BASE_PALM.indexMcp },
      { x: 0.42, y: 0.41, z: -0.02 },
      { x: 0.4, y: 0.35, z: -0.035 },
      { x: 0.372, y: 0.365, z: -0.045 },
    ];
  } else if (options.index === 'victory') {
    indexChain = buildStraightFinger(
      { ...BASE_PALM.indexMcp },
      { extended: true, dx: -0.26, dy: -0.96, lengths: [0.095, 0.068, 0.052] }
    );
  } else if (options.index === 'extended') {
    indexChain = buildStraightFinger(
      { ...BASE_PALM.indexMcp },
      { extended: true, dx: -0.1 * spread, dy: -0.99, lengths: [0.095, 0.068, 0.052] }
    );
  } else {
    indexChain = buildCurledFinger({ ...BASE_PALM.indexMcp });
  }

  let middleChain: [NormalizedLandmark, NormalizedLandmark, NormalizedLandmark, NormalizedLandmark];
  if (options.middle === 'victory') {
    middleChain = buildStraightFinger(
      { ...BASE_PALM.middleMcp },
      { extended: true, dx: 0.22, dy: -0.975, lengths: [0.1, 0.072, 0.056] }
    );
  } else if (options.middle === 'extended') {
    middleChain = buildStraightFinger(
      { ...BASE_PALM.middleMcp },
      { extended: true, dx: 0.02, dy: -1.0, lengths: [0.1, 0.072, 0.056] }
    );
  } else {
    middleChain = buildCurledFinger({ ...BASE_PALM.middleMcp });
  }

  const ringChain =
    options.ring === 'extended'
      ? buildStraightFinger(
          { ...BASE_PALM.ringMcp },
          { extended: true, dx: 0.14 * spread, dy: -0.99, lengths: [0.094, 0.068, 0.052] }
        )
      : buildCurledFinger({ ...BASE_PALM.ringMcp });

  const pinkyChain =
    options.pinky === 'extended'
      ? buildStraightFinger(
          { ...BASE_PALM.pinkyMcp },
          { extended: true, dx: 0.26 * spread, dy: -0.965, lengths: [0.078, 0.056, 0.044] }
        )
      : buildCurledFinger({ ...BASE_PALM.pinkyMcp }, 0.9);

  return [
    wrist,
    thumbCmc,
    thumbMcp,
    thumbIp,
    thumbTip,
    ...indexChain,
    ...middleChain,
    ...ringChain,
    ...pinkyChain,
  ];
}

function buildThumbsUpHand(): NormalizedLandmark[] {
  return [
    { x: 0.65, y: 0.58, z: 0 }, // 0 wrist
    { x: 0.58, y: 0.51, z: -0.01 }, // 1 thumb cmc
    { x: 0.52, y: 0.42, z: -0.02 }, // 2 thumb mcp
    { x: 0.49, y: 0.32, z: -0.025 }, // 3 thumb ip
    { x: 0.48, y: 0.22, z: -0.03 }, // 4 thumb tip

    { x: 0.44, y: 0.48, z: 0 }, // 5 index mcp
    { x: 0.37, y: 0.49, z: -0.03 }, // 6 index pip
    { x: 0.42, y: 0.52, z: -0.04 }, // 7 index dip
    { x: 0.47, y: 0.52, z: -0.03 }, // 8 index tip

    { x: 0.44, y: 0.54, z: 0 }, // 9 middle mcp
    { x: 0.36, y: 0.55, z: -0.03 }, // 10 middle pip
    { x: 0.42, y: 0.58, z: -0.04 }, // 11 middle dip
    { x: 0.47, y: 0.58, z: -0.03 }, // 12 middle tip

    { x: 0.45, y: 0.6, z: 0 }, // 13 ring mcp
    { x: 0.37, y: 0.61, z: -0.03 }, // 14 ring pip
    { x: 0.43, y: 0.63, z: -0.04 }, // 15 ring dip
    { x: 0.48, y: 0.63, z: -0.03 }, // 16 ring tip

    { x: 0.47, y: 0.66, z: 0 }, // 17 pinky mcp
    { x: 0.4, y: 0.67, z: -0.03 }, // 18 pinky pip
    { x: 0.45, y: 0.68, z: -0.04 }, // 19 pinky dip
    { x: 0.49, y: 0.68, z: -0.03 }, // 20 pinky tip
  ];
}

function buildCanonicalRightHand(gesture: SupportedGestureId): NormalizedLandmark[] {
  switch (gesture) {
    case 'open_palm':
      return buildUprightHand({
        thumb: 'extended',
        index: 'extended',
        middle: 'extended',
        ring: 'extended',
        pinky: 'extended',
        spread: 1.15,
      });
    case 'closed_fist':
      return buildUprightHand({
        thumb: 'tucked',
        index: 'curled',
        middle: 'curled',
        ring: 'curled',
        pinky: 'curled',
      });
    case 'thumbs_up':
      return buildThumbsUpHand();
    case 'thumbs_down':
      return buildThumbsUpHand().map((lm) => ({
        x: lm.x,
        y: 1 - lm.y,
        z: lm.z,
      }));
    case 'victory':
      return buildUprightHand({
        thumb: 'tucked',
        index: 'victory',
        middle: 'victory',
        ring: 'curled',
        pinky: 'curled',
      });
    case 'pointing_up':
      return buildUprightHand({
        thumb: 'tucked',
        index: 'extended',
        middle: 'curled',
        ring: 'curled',
        pinky: 'curled',
      });
    case 'ok_sign':
      return buildUprightHand({
        thumb: 'pinch',
        index: 'pinch',
        middle: 'extended',
        ring: 'extended',
        pinky: 'extended',
        spread: 1.2,
      });
    case 'rock_on':
      return buildUprightHand({
        thumb: 'tucked',
        index: 'extended',
        middle: 'curled',
        ring: 'curled',
        pinky: 'extended',
        spread: 1.15,
      });
    case 'i_love_you':
      return buildUprightHand({
        thumb: 'extended',
        index: 'extended',
        middle: 'curled',
        ring: 'curled',
        pinky: 'extended',
        spread: 1.15,
      });
    case 'three_fingers':
      return buildUprightHand({
        thumb: 'tucked',
        index: 'extended',
        middle: 'extended',
        ring: 'extended',
        pinky: 'curled',
        spread: 1.05,
      });
    case 'four_fingers':
      return buildUprightHand({
        thumb: 'tucked',
        index: 'extended',
        middle: 'extended',
        ring: 'extended',
        pinky: 'extended',
        spread: 1.0,
      });
    case 'pinch':
      return buildUprightHand({
        thumb: 'pinch',
        index: 'pinch',
        middle: 'curled',
        ring: 'curled',
        pinky: 'curled',
      });
  }
}

export function getPresetLandmarks(
  gesture: SupportedGestureId,
  handedness: Handedness = 'Right',
  timeSec = 0
): NormalizedLandmark[] {
  const base = buildCanonicalRightHand(gesture);
  const mirrorX = handedness === 'Left';
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;

  // Subtle organic breathing motion that keeps relative joint angles & distances stable
  const phase = mirrorX ? safeTime * 2.1 + Math.PI * 0.35 : safeTime * 2.1;
  const globalDx = Math.sin(phase) * 0.008;
  const globalDy = Math.cos(phase * 0.85) * 0.008;

  return base.map((lm, idx) => {
    const rawX = mirrorX ? 1 - lm.x : lm.x;
    // Slight micro-flutter on distal joints proportional to index
    const distalWeight = idx === 0 ? 0 : (idx % 4 === 0 ? 0.003 : 0.0015);
    const localDx = Math.sin(phase * 1.4 + idx * 0.2) * distalWeight;
    const localDy = Math.cos(phase * 1.2 + idx * 0.2) * distalWeight;

    return {
      x: clamp(rawX + globalDx + localDx, 0.15, 0.85),
      y: clamp(lm.y + globalDy + localDy, 0.15, 0.85),
      z: lm.z,
      visibility: 1,
    };
  });
}
