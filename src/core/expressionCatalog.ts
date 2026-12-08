import type { ExpressionId, ExpressionMetadata } from '../types/face';

export const EXPRESSION_CATALOG: Record<ExpressionId, ExpressionMetadata> = {
  happy: {
    id: 'happy',
    labelZh: '開心微笑',
    labelEn: 'Happy',
    emoji: '😊',
    descriptionZh: '嘴角明顯上揚並帶動雙頰微抬，呈現愉悅微笑神情。',
    accentColor: '#22c55e',
  },
  surprised: {
    id: 'surprised',
    labelZh: '驚訝',
    labelEn: 'Surprised',
    emoji: '😮',
    descriptionZh: '雙眉高挑、雙眼睜大且張開嘴巴，呈現驚訝反應。',
    accentColor: '#f59e0b',
  },
  angry: {
    id: 'angry',
    labelZh: '生氣',
    labelEn: 'Angry',
    emoji: '😠',
    descriptionZh: '眉頭深鎖下壓、眼神緊繃並抿嘴，呈現憤怒神態。',
    accentColor: '#ef4444',
  },
  sad: {
    id: 'sad',
    labelZh: '難過',
    labelEn: 'Sad',
    emoji: '😢',
    descriptionZh: '內眉微揚呈八字狀、嘴角明顯下垂，呈現低落神情。',
    accentColor: '#3b82f6',
  },
  wink: {
    id: 'wink',
    labelZh: '眨眼',
    labelEn: 'Wink',
    emoji: '😉',
    descriptionZh: '單眼閉合而另一眼保持睜開，呈現俏皮眨眼表情。',
    accentColor: '#ec4899',
  },
  disgusted: {
    id: 'disgusted',
    labelZh: '厭惡',
    labelEn: 'Disgusted',
    emoji: '😖',
    descriptionZh: '皺鼻並抬起上唇、眉眼收緊，呈現反感或厭惡反應。',
    accentColor: '#84cc16',
  },
  pout: {
    id: 'pout',
    labelZh: '嘟嘴',
    labelEn: 'Pout',
    emoji: '😗',
    descriptionZh: '雙唇向前集中嘟起且下顎微閉，呈現可愛嘟嘴表情。',
    accentColor: '#a855f7',
  },
  neutral: {
    id: 'neutral',
    labelZh: '平靜自然',
    labelEn: 'Neutral',
    emoji: '😐',
    descriptionZh: '五官肌肉自然放鬆，無明顯情緒起伏的基準表情。',
    accentColor: '#94a3b8',
  },
};

export const SUPPORTED_EXPRESSION_IDS: ReadonlyArray<ExpressionId> = [
  'happy',
  'surprised',
  'angry',
  'sad',
  'wink',
  'disgusted',
  'pout',
  'neutral',
];

export const SUPPORTED_EXPRESSIONS: ExpressionMetadata[] = SUPPORTED_EXPRESSION_IDS.map(
  (id) => EXPRESSION_CATALOG[id]
);
