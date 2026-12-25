/**
 * Responsive Edit Mode studio panel controller.
 *
 * Desktop (>= 860px): frosted-glass side panel beside the live 3D stage.
 * Mobile (< 860px): touch-friendly slide-up drawer triggered from the dock,
 * keeping the top 3D preview visible while editing.
 */
import { CARD_STYLES, PRESET_MUSIC, FONT_OPTIONS, INK_OPTIONS } from './styles.js';
import { buildShareUrl } from './share.js';

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function createEditor({
  panelEl,
  mobileOpenBtn,
  mobileShareBtn,
  initialConfig,
  onChange,
  onStyleChange,
  onMusicChange,
  onMusicPreviewToggle,
  onFlipTo,
  onReset,
  onToast,
}) {
  let state = { ...initialConfig };
  let drawerOpen = false;
  let cardOpenState = false;
  let musicState = { playing: false, hasTrack: false };

  panelEl.innerHTML = `
    <div class="editor-handle" aria-hidden="true"><span></span></div>
    <div class="editor-head">
      <div>
        <h2 class="editor-title">定制你的 3D 纸雕贺卡</h2>
        <p class="editor-sub">实时预览 · 链接直传 · 无需登录</p>
      </div>
      <div class="editor-head-actions">
        <button type="button" class="chip-btn" id="ed-flip-btn" title="切换预览封面或内页">翻开内页</button>
        <button type="button" class="icon-close-btn" id="ed-close-btn" aria-label="收起编辑面板" title="收起面板">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 6 6 18" /><path d="m6 6 12 12" />
          </svg>
        </button>
      </div>
    </div>

    <div class="editor-body">
      <section class="ed-section">
        <div class="ed-label-row">
          <span class="ed-label">封面模板</span>
          <span class="ed-hint" id="ed-style-hint"></span>
        </div>
        <div class="style-grid" id="ed-style-grid" role="radiogroup" aria-label="封面模板">
          ${CARD_STYLES.map(
            (s) => `
            <button type="button" class="style-card" data-style="${s.id}" role="radio" aria-checked="false">
              <span class="style-thumb">
                <img src="${s.thumb}" alt="${s.name}封面预览" loading="lazy" draggable="false" />
              </span>
              <span class="style-name">${s.name}</span>
            </button>`,
          ).join('')}
        </div>
      </section>

      <section class="ed-section">
        <label class="ed-field">
          <span class="ed-label">标题 <small>（页签与左上角显示）</small></span>
          <input type="text" id="ed-title" maxlength="40" autocomplete="off" placeholder="例如：冬夜月光" />
        </label>

        <div class="ed-row-2">
          <label class="ed-field">
            <span class="ed-label">收件人</span>
            <input type="text" id="ed-greeting" maxlength="48" autocomplete="off" placeholder="如 亲爱的朋友，或 Alex" />
          </label>
          <label class="ed-field">
            <span class="ed-label">落款</span>
            <input type="text" id="ed-signature" maxlength="48" autocomplete="off" placeholder="你的名字" />
          </label>
        </div>

        <label class="ed-field">
          <div class="ed-label-row">
            <span class="ed-label">祝福正文</span>
            <span class="ed-hint" id="ed-msg-count">0 / 400</span>
          </div>
          <textarea id="ed-message" rows="4" maxlength="400" placeholder="写下想对 TA 说的话，支持换行…"></textarea>
        </label>
      </section>

      <section class="ed-section">
        <div class="ed-row-2 ed-row-compact">
          <div class="ed-field">
            <span class="ed-label">内页字体</span>
            <div class="pill-group" id="ed-font-group" role="radiogroup" aria-label="内页字体">
              ${FONT_OPTIONS.map(
                (f) => `<button type="button" class="pill-btn" data-font="${f.id}" role="radio" aria-checked="false">${f.label}</button>`,
              ).join('')}
            </div>
          </div>
          <div class="ed-field">
            <span class="ed-label">墨水颜色</span>
            <div class="ink-group" id="ed-ink-group" role="radiogroup" aria-label="墨水颜色">
              ${INK_OPTIONS.map(
                (k) => `<button type="button" class="ink-btn" data-ink="${k.id}" role="radio" aria-checked="false" title="${k.label}" aria-label="${k.label}"><i style="background:${k.hex}"></i><span>${k.label}</span></button>`,
              ).join('')}
            </div>
          </div>
        </div>
      </section>

      <section class="ed-section">
        <div class="ed-label-row">
          <span class="ed-label">预设背景音乐</span>
          <button type="button" class="chip-btn chip-subtle" id="ed-music-preview" hidden>试听</button>
        </div>
        <div class="music-list" id="ed-music-list" role="radiogroup" aria-label="预设背景音乐">
          ${PRESET_MUSIC.map(
            (m) => `
            <button type="button" class="music-item" data-music="${m.id}" role="radio" aria-checked="false">
              <span class="music-name">${m.name}</span>
              <span class="music-desc">${m.desc}</span>
            </button>`,
          ).join('')}
        </div>
      </section>

      <section class="ed-section">
        <label class="ed-toggle-row" for="ed-tree-toggle">
          <span class="ed-toggle-copy">
            <span class="ed-label">附带粒子圣诞树 🎄</span>
            <span class="ed-hint">底部显示「圣诞树」入口，并随链接一起分享</span>
          </span>
          <input type="checkbox" id="ed-tree-toggle" class="ed-switch" />
        </label>
      </section>

      <section class="ed-share-box" id="ed-share-box" hidden>
        <div class="ed-label-row">
          <span class="ed-label">专属分享链接</span>
          <a id="ed-preview-link" class="preview-link" href="#" target="_blank" rel="noopener noreferrer">新标签查看观看模式 ↗</a>
        </div>
        <input type="text" id="ed-share-url" readonly aria-label="生成的专属分享链接" />
      </section>
    </div>

    <div class="editor-foot">
      <button type="button" class="btn-secondary" id="ed-reset-btn">恢复默认</button>
      <button type="button" class="btn-primary" id="ed-share-btn">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
        <span>生成并复制专属链接</span>
      </button>
    </div>
  `;

  const q = (sel) => panelEl.querySelector(sel);
  const titleInput = q('#ed-title');
  const greetingInput = q('#ed-greeting');
  const messageInput = q('#ed-message');
  const signatureInput = q('#ed-signature');
  const msgCount = q('#ed-msg-count');
  const styleHint = q('#ed-style-hint');
  const flipBtn = q('#ed-flip-btn');
  const closeBtn = q('#ed-close-btn');
  const musicPreviewBtn = q('#ed-music-preview');
  const treeToggle = q('#ed-tree-toggle');
  const shareBox = q('#ed-share-box');
  const shareUrlInput = q('#ed-share-url');
  const previewLink = q('#ed-preview-link');
  const shareBtn = q('#ed-share-btn');
  const resetBtn = q('#ed-reset-btn');

  function syncUI() {
    titleInput.value = state.title || '';
    greetingInput.value = state.greeting || '';
    messageInput.value = state.message || '';
    signatureInput.value = state.signature || '';
    msgCount.textContent = `${(state.message || '').length} / 400`;

    const activeStyle = CARD_STYLES.find((s) => s.id === state.style) || CARD_STYLES[0];
    styleHint.textContent = activeStyle.tag;

    panelEl.querySelectorAll('.style-card').forEach((btn) => {
      const active = btn.dataset.style === state.style;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    panelEl.querySelectorAll('.pill-btn').forEach((btn) => {
      const active = btn.dataset.font === state.font;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    panelEl.querySelectorAll('.ink-btn').forEach((btn) => {
      const active = btn.dataset.ink === state.ink;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    panelEl.querySelectorAll('.music-item').forEach((btn) => {
      const active = btn.dataset.music === state.music;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    if (treeToggle) {
      treeToggle.checked = state.tree !== false;
    }

    syncMusicBtn();
  }

  function syncMusicBtn() {
    const hasTrack = state.music !== 'none';
    musicPreviewBtn.hidden = !hasTrack;
    musicPreviewBtn.textContent = musicState.playing ? '暂停试听' : '试听音乐';
    musicPreviewBtn.classList.toggle('is-playing', musicState.playing);
  }

  function syncFlipLabel(isOpen) {
    cardOpenState = isOpen;
    flipBtn.textContent = isOpen ? '合上看封面' : '翻开看内页';
  }

  function setDrawerOpen(open) {
    drawerOpen = Boolean(open);
    panelEl.classList.toggle('is-open', drawerOpen);
    document.querySelector('main')?.setAttribute('data-editor-open', String(drawerOpen));
    if (mobileOpenBtn) {
      mobileOpenBtn.setAttribute('aria-expanded', String(drawerOpen));
    }
  }

  // Debounced text update so 3D canvas redraw stays silky smooth while typing
  let textTimer = 0;
  function emitTextChange() {
    msgCount.textContent = `${(state.message || '').length} / 400`;
    clearTimeout(textTimer);
    textTimer = window.setTimeout(() => {
      onChange({ ...state });
    }, 90);
  }

  titleInput.addEventListener('input', () => {
    state.title = titleInput.value;
    emitTextChange();
  });

  greetingInput.addEventListener('input', () => {
    state.greeting = greetingInput.value;
    emitTextChange();
  });

  signatureInput.addEventListener('input', () => {
    state.signature = signatureInput.value;
    emitTextChange();
  });

  messageInput.addEventListener('input', () => {
    state.message = messageInput.value;
    emitTextChange();
  });

  // Auto-open card inside when user focuses inside-page text fields (so they see live handwriting!)
  for (const field of [greetingInput, messageInput, signatureInput]) {
    field.addEventListener('focus', () => {
      if (!cardOpenState) onFlipTo(true);
    });
  }

  q('#ed-style-grid').addEventListener('click', (event) => {
    const btn = event.target.closest('.style-card');
    if (!btn) return;
    const styleId = btn.dataset.style;
    if (!styleId || styleId === state.style) return;
    const preset = CARD_STYLES.find((s) => s.id === styleId);
    if (!preset) return;
    state.style = styleId;
    syncUI();
    onStyleChange(preset, { ...state });
  });

  q('#ed-font-group').addEventListener('click', (event) => {
    const btn = event.target.closest('.pill-btn');
    if (!btn) return;
    const fontId = btn.dataset.font;
    if (!fontId || fontId === state.font) return;
    state.font = fontId;
    syncUI();
    onChange({ ...state });
  });

  q('#ed-ink-group').addEventListener('click', (event) => {
    const btn = event.target.closest('.ink-btn');
    if (!btn) return;
    const inkId = btn.dataset.ink;
    if (!inkId || inkId === state.ink) return;
    state.ink = inkId;
    syncUI();
    onChange({ ...state });
  });

  q('#ed-music-list').addEventListener('click', (event) => {
    const btn = event.target.closest('.music-item');
    if (!btn) return;
    const musicId = btn.dataset.music;
    if (!musicId) return;
    const changed = musicId !== state.music;
    state.music = musicId;
    syncUI();
    onMusicChange(musicId, { autoplay: changed && musicId !== 'none' });
  });

  musicPreviewBtn.addEventListener('click', () => {
    onMusicPreviewToggle();
  });

  if (treeToggle) {
    treeToggle.addEventListener('change', () => {
      state.tree = treeToggle.checked;
      onChange({ ...state });
    });
  }

  flipBtn.addEventListener('click', () => {
    onFlipTo(!cardOpenState);
  });

  closeBtn.addEventListener('click', () => {
    setDrawerOpen(false);
  });

  if (mobileOpenBtn) {
    mobileOpenBtn.addEventListener('click', () => {
      setDrawerOpen(!drawerOpen);
    });
  }

  async function handleGenerateAndCopy() {
    // Flush any pending text edits immediately
    clearTimeout(textTimer);
    onChange({ ...state });
    const url = buildShareUrl(state);
    shareBox.hidden = false;
    shareUrlInput.value = url;
    previewLink.href = url;
    const copied = await copyTextToClipboard(url);
    if (copied) {
      onToast('专属贺卡链接已复制到剪贴板，快发给 TA 吧');
    } else {
      shareUrlInput.focus();
      shareUrlInput.select();
      onToast('链接已生成，请长按或按 Ctrl+C 复制');
    }
  }

  shareBtn.addEventListener('click', handleGenerateAndCopy);
  if (mobileShareBtn) {
    mobileShareBtn.addEventListener('click', handleGenerateAndCopy);
  }

  shareUrlInput.addEventListener('click', () => {
    shareUrlInput.select();
  });

  resetBtn.addEventListener('click', () => {
    onReset();
  });

  syncUI();

  return {
    setConfig(nextConfig) {
      state = { ...nextConfig };
      shareBox.hidden = true;
      syncUI();
    },
    setCardOpen(isOpen) {
      syncFlipLabel(Boolean(isOpen));
    },
    setMusicState(nextMusicState) {
      musicState = nextMusicState;
      syncMusicBtn();
    },
    setDrawerOpen,
  };
}
