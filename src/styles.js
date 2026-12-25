/**
 * Four independent 3D layered paper-cut card templates (each with its own
 * cover artwork, separated foreground paper-cut layers, baked cotton relief +
 * metallic gold foil PBR maps, motifs, glow, and particles), plus preset music,
 * typography & ink options, and strict config normalization.
 */

export const CARD_STYLES = [
  {
    id: 'winter-moonlight',
    shortIndex: 0,
    name: '冬夜月光',
    tag: '经典飘雪 · 暖窗月色',
    artDir: './art/winter-moonlight',
    thumb: './art/winter-moonlight/cover.webp',
    theme: 'light',
    canvasBg: '#fbfaf9',
    paperTint: '#f3ede3',
    insideTint: '#fbf8f2',
    ambientColor: 0xfff9f8,
    ambientIntensity: 1.3,
    hemiSky: 0xfffaf6,
    hemiGround: 0xe0d2cc,
    keyColor: 0xfff8f0,
    keyIntensity: 1.45,
    rimColor: 0xdce8ff,
    rimIntensity: 0.65,
    defaultFont: 'hand-en',
    defaultInk: 'black',
  },
  {
    id: 'birthday-candlelight',
    shortIndex: 1,
    name: '生日烛光',
    tag: '奶油蛋糕 · 金色星火',
    artDir: './art/birthday-candlelight',
    thumb: './art/birthday-candlelight/cover.webp',
    theme: 'light',
    canvasBg: '#faf7f2',
    paperTint: '#f6efe4',
    insideTint: '#fcf8f1',
    ambientColor: 0xfff7ec,
    ambientIntensity: 1.32,
    hemiSky: 0xfff9f0,
    hemiGround: 0xe4d5c6,
    keyColor: 0xfff4e0,
    keyIntensity: 1.48,
    rimColor: 0xffe6c4,
    rimIntensity: 0.68,
    defaultFont: 'hand-en',
    defaultInk: 'gold',
  },
  {
    id: 'lantern-newyear',
    shortIndex: 2,
    name: '新春灯会',
    tag: '红灯烟火 · 暖金祥云',
    artDir: './art/lantern-newyear',
    thumb: './art/lantern-newyear/cover.webp',
    theme: 'light',
    canvasBg: '#f9f4ed',
    paperTint: '#f5ebdc',
    insideTint: '#fcf6ec',
    ambientColor: 0xfff6ea,
    ambientIntensity: 1.32,
    hemiSky: 0xfff8ee,
    hemiGround: 0xdfc9b8,
    keyColor: 0xfff2dc,
    keyIntensity: 1.48,
    rimColor: 0xffd9b3,
    rimIntensity: 0.68,
    defaultFont: 'hand-zh',
    defaultInk: 'red',
  },
  {
    id: 'sakura-spring',
    shortIndex: 3,
    name: '春日落樱',
    tag: '暮色水亭 · 花瓣轻舞',
    artDir: './art/sakura-spring',
    thumb: './art/sakura-spring/cover.webp',
    theme: 'light',
    canvasBg: '#fbf7f6',
    paperTint: '#f5ece9',
    insideTint: '#fdf8f6',
    ambientColor: 0xfff8f8,
    ambientIntensity: 1.32,
    hemiSky: 0xfff8f7,
    hemiGround: 0xe3d2d2,
    keyColor: 0xfff5f0,
    keyIntensity: 1.44,
    rimColor: 0xffdce4,
    rimIntensity: 0.7,
    defaultFont: 'hand-zh',
    defaultInk: 'black',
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
  tree: true,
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
    tree: raw.tree !== undefined ? raw.tree !== false && raw.tree !== 0 : safeBase.tree !== false,
    credit: raw.credit !== undefined ? raw.credit !== false : safeBase.credit !== false,
  };
}
