/**
 * Pure-frontend URL hash codec for `#c=<Base64URL(deflate(JSON))>`.
 *
 * Only stores compact text fields and preset enum indices (style, font, ink,
 * music). Never trusts arbitrary URLs or oversized payloads, and falls back
 * cleanly to the default card on any decode failure.
 */
import { deflateSync, inflateSync, strToU8, strFromU8 } from 'fflate';
import {
  DEFAULT_CARD_CONFIG,
  FONT_OPTIONS,
  INK_OPTIONS,
  getStyleById,
  getMusicById,
  normalizeCardConfig,
} from './styles.js';

const HASH_PREFIX = 'c=';
const MAX_ENCODED_CHARS = 4096;
const MAX_INFLATED_BYTES = 4096;

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  if (typeof str !== 'string' || !str || str.length > MAX_ENCODED_CHARS) {
    throw new Error('链接参数长度无效');
  }
  if (!/^[A-Za-z0-9_-]+$/.test(str)) {
    throw new Error('链接参数包含非法字符');
  }
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4;
  if (pad === 1) throw new Error('Base64URL 长度非法');
  if (pad > 0) base64 += '='.repeat(4 - pad);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Inspect `location.hash` and extract the `c=` value if present.
 */
export function extractShareParam(hashStr = window.location.hash) {
  const cleaned = (hashStr || '').replace(/^#/, '');
  if (!cleaned) return { isViewMode: false, raw: null };

  // Support both `#c=...` and `#foo=1&c=...`
  const parts = cleaned.split('&');
  for (const part of parts) {
    if (part.startsWith(HASH_PREFIX)) {
      return { isViewMode: true, raw: part.slice(HASH_PREFIX.length) };
    }
  }
  return { isViewMode: false, raw: null };
}

/**
 * Compress and Base64URL-encode a card config into `#c=...`.
 */
export function encodeCardHash(config) {
  const norm = normalizeCardConfig(config);
  const styleIdx = getStyleById(norm.style).shortIndex;
  const musicIdx = getMusicById(norm.music).shortIndex;
  const fontIdx = (FONT_OPTIONS.find((f) => f.id === norm.font) || FONT_OPTIONS[0]).shortIndex;
  const inkIdx = (INK_OPTIONS.find((k) => k.id === norm.ink) || INK_OPTIONS[0]).shortIndex;

  const payload = {
    v: 1,
    s: styleIdx,
    t: norm.title,
    g: norm.greeting,
    m: norm.message,
    sg: norm.signature,
    f: fontIdx,
    k: inkIdx,
    mu: musicIdx,
    tr: norm.tree ? 1 : 0,
  };

  const jsonBytes = strToU8(JSON.stringify(payload));
  const compressed = deflateSync(jsonBytes, { level: 9 });
  return `#${HASH_PREFIX}${bytesToBase64Url(compressed)}`;
}

/**
 * Build an absolute share URL preserving GitHub Pages subpath (`pathname`).
 */
export function buildShareUrl(config) {
  const hash = encodeCardHash(config);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${hash}`;
}

/**
 * Safely decode `#c=...` payload into a normalized card config.
 * Never throws; returns `{ ok: false, config: fallback }` on error.
 */
export function decodeCardHash(rawEncoded, fallback = DEFAULT_CARD_CONFIG) {
  const safeFallback = normalizeCardConfig(fallback, DEFAULT_CARD_CONFIG);
  try {
    const compressed = base64UrlToBytes(rawEncoded);
    const inflated = inflateSync(compressed);
    if (inflated.byteLength > MAX_INFLATED_BYTES) {
      throw new Error('贺卡数据超出限制');
    }
    const parsed = JSON.parse(strFromU8(inflated));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('贺卡数据结构无效');
    }

    const mapped = {
      style: parsed.s !== undefined ? parsed.s : parsed.style,
      title: parsed.t !== undefined ? parsed.t : parsed.title,
      greeting: parsed.g !== undefined ? parsed.g : parsed.greeting,
      message: parsed.m !== undefined ? parsed.m : parsed.message,
      signature: parsed.sg !== undefined ? parsed.sg : parsed.signature,
      font: parsed.f !== undefined ? parsed.f : parsed.font,
      ink: parsed.k !== undefined ? parsed.k : parsed.ink,
      music: parsed.mu !== undefined ? parsed.mu : parsed.music,
      tree: parsed.tr !== undefined ? parsed.tr !== 0 && parsed.tr !== false : parsed.tree !== undefined ? parsed.tree : safeFallback.tree,
      credit: safeFallback.credit,
    };

    return {
      ok: true,
      config: normalizeCardConfig(mapped, safeFallback),
      error: null,
    };
  } catch (error) {
    return {
      ok: false,
      config: safeFallback,
      error: error instanceof Error ? error.message : '链接解析失败',
    };
  }
}
