/**
 * Curated card styles, preset music catalog, typography & ink options,
 * and strict card config normalization.
 */

export const CARD_STYLES = [
  {
    id: 'winter-moonlight',
    shortIndex: 0,
    name: '冬夜月光',
    tag: '经典飘雪 · 暖窗烛光',
    swatch: ['#233658', '#f3ede3', '#ffd27a'],
    theme: 'light',
    canvasBg: '#fbfaf9',
    paperTint: '#f3ede3',
    insideTint: '#fbf8f2',
    coverTint: '#ffffff',
    liftedTint: '#ffffff',
    ambientColor: 0xfff9f8,
    ambientIntensity: 1.3,
    hemiSky: 0xfffaf6,
    hemiGround: 0xe0d2cc,
    keyColor: 0xfff8f0,
    keyIntensity: 1.45,
    rimColor: 0xdce8ff,
    rimIntensity: 0.65,
    glow: { at: [418, 640], color: '#ffd27a', size: 0.5, intensity: 0.68, flicker: true },
    particles: { kind: 'snow', area: [218, 140, 504, 655], count: 40, size: 0.15, opacity: 0.92 },
    snowfallPlane: true,
    backLine: 'Warm Wishes · Winter Moonlight',
    defaultFont: 'hand-en',
    defaultInk: 'black',
  },
  {
    id: 'golden-spark',
    shortIndex: 1,
    name: '暖金星火',
    tag: '鎏金星屑 · 庆典暖光',
    swatch: ['#8a5a2b', '#f7efe2', '#f0b84c'],
    theme: 'light',
    canvasBg: '#faf6ef',
    paperTint: '#f7efe2',
    insideTint: '#fcf7ee',
    coverTint: '#fff5e4',
    liftedTint: '#fff8ec',
    ambientColor: 0xfff4e0,
    ambientIntensity: 1.35,
    hemiSky: 0xfff7e8,
    hemiGround: 0xe5d3be,
    keyColor: 0xffefc9,
    keyIntensity: 1.55,
    rimColor: 0xffe0a8,
    rimIntensity: 0.72,
    glow: { at: [418, 640], color: '#ffcb66', size: 0.58, intensity: 0.88, flicker: true },
    particles: { kind: 'gold', area: [180, 120, 580, 720], count: 44, size: 0.16, color: '#ffe299', opacity: 0.9 },
    snowfallPlane: false,
    backLine: 'Golden Wishes · Celebration',
    defaultFont: 'hand-en',
    defaultInk: 'gold',
  },
  {
    id: 'sakura-breeze',
    shortIndex: 2,
    name: '落樱春信',
    tag: '花瓣轻舞 · 柔粉雅笺',
    swatch: ['#c97b84', '#f5ebe9', '#ffccd5'],
    theme: 'light',
    canvasBg: '#fbf6f6',
    paperTint: '#f5ebe9',
    insideTint: '#fdf7f6',
    coverTint: '#fff0f2',
    liftedTint: '#fff4f5',
    ambientColor: 0xfff5f7,
    ambientIntensity: 1.32,
    hemiSky: 0xfff5f6,
    hemiGround: 0xe5cfd2,
    keyColor: 0xfff2ee,
    keyIntensity: 1.42,
    rimColor: 0xffd6e0,
    rimIntensity: 0.75,
    glow: { at: [418, 640], color: '#ffbfd0', size: 0.54, intensity: 0.74, flicker: true },
    particles: { kind: 'petals', area: [180, 110, 580, 730], count: 38, size: 0.16, opacity: 0.92 },
    snowfallPlane: false,
    backLine: 'Spring Blossom · Warm Regards',
    defaultFont: 'hand-zh',
    defaultInk: 'red',
  },
  {
    id: 'midnight-indigo',
    shortIndex: 3,
    name: '星河静夜',
    tag: '深蓝夜幕 · 冷月流霜',
    swatch: ['#151b2b', '#2d3f63', '#a6c8ff'],
    theme: 'dark',
    canvasBg: '#121622',
    paperTint: '#eee8df',
    insideTint: '#faf6ef',
    coverTint: '#ebf2ff',
    liftedTint: '#f2f6ff',
    ambientColor: 0xdce6ff,
    ambientIntensity: 1.15,
    hemiSky: 0xcfdfff,
    hemiGround: 0x3b4459,
    keyColor: 0xf4f7ff,
    keyIntensity: 1.5,
    rimColor: 0x8cb8ff,
    rimIntensity: 0.95,
    glow: { at: [418, 640], color: '#ffcf78', size: 0.6, intensity: 0.95, flicker: true },
    particles: { kind: 'snow', area: [200, 120, 540, 690], count: 48, size: 0.16, color: '#e6f0ff', opacity: 0.95 },
    snowfallPlane: true,
    backLine: 'Under the Starlight',
    defaultFont: 'hand-en',
    defaultInk: 'black',
  },
  {
    id: 'crimson-classic',
    shortIndex: 4,
    name: '朱砂雅笺',
    tag: '宣纸暖金 · 典藏书信',
    swatch: ['#9e2f2b', '#f4e7d4', '#d9a441'],
    theme: 'light',
    canvasBg: '#f7f1ea',
    paperTint: '#f4e7d4',
    insideTint: '#fcf5e8',
    coverTint: '#fff2e6',
    liftedTint: '#fff5ec',
    ambientColor: 0xfff3e8,
    ambientIntensity: 1.32,
    hemiSky: 0xfff4ea,
    hemiGround: 0xd9c2b2,
    keyColor: 0xfff0dc,
    keyIntensity: 1.48,
    rimColor: 0xffcfb0,
    rimIntensity: 0.68,
    glow: { at: [418, 640], color: '#ffae5c', size: 0.56, intensity: 0.84, flicker: true },
    particles: { kind: 'gold', area: [190, 120, 560, 700], count: 36, size: 0.15, color: '#ffd980', opacity: 0.88 },
    snowfallPlane: false,
    backLine: 'Best Wishes · Paper Craft',
    defaultFont: 'serif',
    defaultInk: 'red',
  },
];

export const PRESET_MUSIC = [
  { id: 'none', shortIndex: 0, name: '无背景音乐', desc: '静谧翻阅', src: null },
  { id: 'winter-box', shortIndex: 1, name: '冬夜八音盒', desc: '清透温暖 · F大调', src: './music/winter-box.wav' },
  { id: 'starlight-lullaby', shortIndex: 2, name: '星光摇篮曲', desc: '舒缓三拍 · 钢片琴', src: './music/starlight-lullaby.wav' },
  { id: 'warm-wishes', shortIndex: 3, name: '暖光礼赞', desc: '明快祝福 · 暖音和弦', src: './music/warm-wishes.wav' },
];

export const FONT_OPTIONS = [
  { id: 'hand-en', shortIndex: 0, label: '雅致手写' },
  { id: 'hand-zh', shortIndex: 1, label: '中文手札' },
  { id: 'serif', shortIndex: 2, label: '典雅衬线' },
];

export const INK_OPTIONS = [
  { id: 'black', shortIndex: 0, label: '松烟墨', hex: '#2b2623' },
  { id: 'red', shortIndex: 1, label: '朱砂红', hex: '#a8322c' },
  { id: 'gold', shortIndex: 2, label: '鎏金墨', hex: '#c9a24a' },
];

export const DEFAULT_CARD_CONFIG = {
  style: 'winter-moonlight',
  title: '冬夜月光',
  greeting: '亲爱的朋友，',
  message: '愿这个冬天的月光落在你窗前，\n也愿来年有你喜欢的花开。',
  signature: '远方的朋友',
  font: 'hand-en',
  ink: 'black',
  music: 'winter-box',
  credit: true,
};

const MAX_LEN = {
  title: 40,
  greeting: 48,
  message: 400,
  signature: 48,
};

export function getStyleById(idOrIndex) {
  if (typeof idOrIndex === 'number') {
    return CARD_STYLES.find((s) => s.shortIndex === idOrIndex) || CARD_STYLES[0];
  }
  return CARD_STYLES.find((s) => s.id === idOrIndex) || CARD_STYLES[0];
}

export function getMusicById(idOrIndex) {
  if (typeof idOrIndex === 'number') {
    return PRESET_MUSIC.find((m) => m.shortIndex === idOrIndex) || PRESET_MUSIC[0];
  }
  if (typeof idOrIndex === 'string') {
    const direct = PRESET_MUSIC.find((m) => m.id === idOrIndex || m.src === idOrIndex);
    if (direct) return direct;
  }
  return PRESET_MUSIC[0];
}

export function getFontId(idOrIndex, fallback = 'hand-en') {
  if (typeof idOrIndex === 'number') {
    const found = FONT_OPTIONS.find((f) => f.shortIndex === idOrIndex);
    return found ? found.id : fallback;
  }
  return FONT_OPTIONS.some((f) => f.id === idOrIndex) ? idOrIndex : fallback;
}

export function getInkId(idOrIndex, fallback = 'black') {
  if (typeof idOrIndex === 'number') {
    const found = INK_OPTIONS.find((k) => k.shortIndex === idOrIndex);
    return found ? found.id : fallback;
  }
  return INK_OPTIONS.some((k) => k.id === idOrIndex) ? idOrIndex : fallback;
}

function cleanText(val, maxLen, fallback) {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

/**
 * Normalize a raw card object (from card.json or decoded share hash) into a
 * guaranteed-safe config object.
 */
export function normalizeCardConfig(raw, base = DEFAULT_CARD_CONFIG) {
  const safeBase = { ...DEFAULT_CARD_CONFIG, ...(base || {}) };
  if (!raw || typeof raw !== 'object') return safeBase;

  const style = getStyleById(raw.style !== undefined ? raw.style : safeBase.style).id;
  const music =
    raw.music === undefined
      ? getMusicById(safeBase.music).id
      : raw.music === null || raw.music === false || raw.music === ''
        ? 'none'
        : getMusicById(raw.music).id;

  return {
    style,
    title: cleanText(raw.title, MAX_LEN.title, safeBase.title),
    greeting: cleanText(raw.greeting, MAX_LEN.greeting, safeBase.greeting),
    message: cleanText(raw.message, MAX_LEN.message, safeBase.message),
    signature: cleanText(raw.signature, MAX_LEN.signature, safeBase.signature),
    font: getFontId(raw.font, safeBase.font),
    ink: getInkId(raw.ink, safeBase.ink),
    music,
    credit: raw.credit !== undefined ? raw.credit !== false : safeBase.credit !== false,
  };
}
