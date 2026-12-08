import type { GestureId, GestureMetadata } from '../types/gesture';

export const GESTURE_CATALOG: Record<GestureId, GestureMetadata> = {
  open_palm: {
    id: 'open_palm',
    labelZh: '張開手掌',
    labelEn: 'Open Palm',
    emoji: '🖐️',
    descriptionZh: '五指自然張開並完全伸直，呈現完整手掌。',
  },
  closed_fist: {
    id: 'closed_fist',
    labelZh: '握拳',
    labelEn: 'Closed Fist',
    emoji: '✊',
    descriptionZh: '五指收攏向掌心彎曲，拇指貼合於拳面外側。',
  },
  thumbs_up: {
    id: 'thumbs_up',
    labelZh: '比讚',
    labelEn: 'Thumbs Up',
    emoji: '👍',
    descriptionZh: '拇指朝上伸直，其餘四指自然握拳收起。',
  },
  thumbs_down: {
    id: 'thumbs_down',
    labelZh: '倒讚',
    labelEn: 'Thumbs Down',
    emoji: '👎',
    descriptionZh: '拇指朝下伸直，其餘四指自然握拳收起。',
  },
  victory: {
    id: 'victory',
    labelZh: '剪刀手',
    labelEn: 'Victory',
    emoji: '✌️',
    descriptionZh: '食指與中指伸直分開成 V 字，其餘手指收起。',
  },
  pointing_up: {
    id: 'pointing_up',
    labelZh: '食指指上',
    labelEn: 'Pointing Up',
    emoji: '☝️',
    descriptionZh: '僅食指向上伸直，拇指與其餘三指收起。',
  },
  ok_sign: {
    id: 'ok_sign',
    labelZh: 'OK 手勢',
    labelEn: 'OK Sign',
    emoji: '👌',
    descriptionZh: '拇指與食指指尖相觸成圓圈，中指、無名指與小指伸直。',
  },
  rock_on: {
    id: 'rock_on',
    labelZh: '搖滾手勢',
    labelEn: 'Rock On',
    emoji: '🤘',
    descriptionZh: '食指與小指伸直，中指、無名指與拇指收起。',
  },
  i_love_you: {
    id: 'i_love_you',
    labelZh: '愛你手勢',
    labelEn: 'I Love You',
    emoji: '🤟',
    descriptionZh: '拇指、食指與小指同時伸直，中指與無名指彎曲。',
  },
  three_fingers: {
    id: 'three_fingers',
    labelZh: '數字 3',
    labelEn: 'Three Fingers',
    emoji: '3️⃣',
    descriptionZh: '食指、中指與無名指伸直，拇指與小指彎曲收起。',
  },
  four_fingers: {
    id: 'four_fingers',
    labelZh: '數字 4',
    labelEn: 'Four Fingers',
    emoji: '4️⃣',
    descriptionZh: '食指至小指四指伸直併攏或微張，拇指收向掌心。',
  },
  pinch: {
    id: 'pinch',
    labelZh: '捏合手勢',
    labelEn: 'Pinch',
    emoji: '🤏',
    descriptionZh: '拇指與食指指尖捏合靠攏，其餘三指彎曲收起。',
  },
  unknown: {
    id: 'unknown',
    labelZh: '偵測中',
    labelEn: 'Detecting',
    emoji: '❔',
    descriptionZh: '尚未辨識到符合定義的明確手勢，請調整手部姿勢。',
  },
};

export const SUPPORTED_GESTURE_IDS: ReadonlyArray<Exclude<GestureId, 'unknown'>> = [
  'open_palm',
  'closed_fist',
  'thumbs_up',
  'thumbs_down',
  'victory',
  'pointing_up',
  'ok_sign',
  'rock_on',
  'i_love_you',
  'three_fingers',
  'four_fingers',
  'pinch',
];

export const SUPPORTED_GESTURES: GestureMetadata[] = SUPPORTED_GESTURE_IDS.map(
  (id) => GESTURE_CATALOG[id]
);
