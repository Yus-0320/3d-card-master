import './paper.css';
import { createMusicController } from './music.js';
import { createEditor } from './editor.js';
import { extractShareParam, decodeCardHash } from './share.js';
import { DEFAULT_CARD_CONFIG, getStyleById, normalizeCardConfig } from './styles.js';

const $ = (selector) => document.querySelector(selector);
const main = $('main');
const stage = $('#stage');
const toggleBtn = $('#toggle');
const musicBtn = $('#music-toggle');
const treeBtn = $('#tree-btn');
const editToggleBtn = $('#edit-toggle');
const quickShareBtn = $('#quick-share');
const editorPanel = $('#editor-panel');
const statusLine = $('#status');
const loaderText = $('#loader-text');
const toastEl = $('#toast');
const creditEl = $('#credit');
const bgmAudio = $('#bgm');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let scene = null;
let editor = null;
let music = null;
let open = false;
let defaultCard = { ...DEFAULT_CARD_CONFIG };
let activeCard = { ...DEFAULT_CARD_CONFIG };
let currentMode = 'edit';
let toastTimer = 0;

const ORBIT_PER_PX = { yaw: 0.0065, pitch: 0.005 };
const TAP_MOVE_PX = 7;
const TAP_MAX_MS = 600;

function showToast(text, duration = 2800) {
  if (!toastEl) return;
  clearTimeout(toastTimer);
  toastEl.textContent = text;
  toastEl.classList.add('is-visible');
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, duration);
}

function applyThemeAndDOM(card) {
  const styleSpec = getStyleById(card.style);
  document.documentElement.style.setProperty('--bg-canvas', styleSpec.canvasBg);
  main.dataset.theme = styleSpec.theme || 'light';

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', styleSpec.canvasBg);

  const proofImg = $('.proof');
  if (proofImg && styleSpec.thumb) {
    proofImg.src = styleSpec.thumb;
    proofImg.alt = `${styleSpec.name}纸雕贺卡封面`;
  }

  $('h1').textContent = card.title || '纸雕贺卡';
  $('#greeting').textContent = card.greeting || '';
  $('#message').textContent = card.message || '';
  $('#signature').textContent = card.signature || '';
  document.title = card.title ? `${card.title} · 3D 纸雕贺卡` : '3D 纸雕贺卡';

  if (creditEl) {
    creditEl.hidden = card.credit === false;
  }
  if (treeBtn) {
    treeBtn.hidden = card.tree === false;
  }
}

function syncToggleButton() {
  toggleBtn.setAttribute('aria-label', open ? '合上贺卡' : '翻开贺卡');
  toggleBtn.setAttribute('title', open ? '合上' : '翻开');
  toggleBtn.setAttribute('aria-expanded', String(open));
}

function setCardOpen(nextOpen) {
  if (toggleBtn.disabled) return;
  open = Boolean(nextOpen);
  main.dataset.open = String(open);
  $('#letter').hidden = !open;
  syncToggleButton();
  scene?.setOpen(open);
  editor?.setCardOpen(open);
  if (open) music?.start();
}

function flip() {
  setCardOpen(!open);
}

function attachControls() {
  let down = null;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let vx = 0;
  let vy = 0;

  toggleBtn.addEventListener('click', flip);

  if (treeBtn) {
    treeBtn.addEventListener('click', () => {
      try {
        sessionStorage.setItem('3d_card_return_url', window.location.href);
        if (currentMode === 'edit') {
          sessionStorage.setItem('3d_card_edit_draft', JSON.stringify(activeCard));
        }
      } catch {
        // Ignore restricted storage contexts
      }
      window.location.href = './tree/';
    });
  }

  stage.addEventListener('pointerdown', (event) => {
    const onWriting = Boolean(event.target.closest('.writing'));
    if (!event.isPrimary || event.button !== 0) return;
    if (onWriting && main.dataset.renderer !== 'webgl') return;
    const base = scene?.getOrbit ? scene.getOrbit() : { x: 0, y: 0 };
    down = {
      x0: event.clientX,
      y0: event.clientY,
      t0: performance.now(),
      moved: 0,
      baseX: base.x,
      baseY: base.y,
      onWriting,
    };
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = down.t0;
    vx = 0;
    vy = 0;
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointerId
    }
  });

  stage.addEventListener('pointermove', (event) => {
    const now = performance.now();
    const dt = Math.max(0.004, (now - lastT) / 1000);
    const dxStep = event.clientX - lastX;
    const dyStep = event.clientY - lastY;
    vx = vx * 0.4 + (dxStep / dt) * 0.6;
    vy = vy * 0.4 + (dyStep / dt) * 0.6;
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = now;

    if (down) {
      down.moved = Math.max(down.moved, Math.hypot(event.clientX - down.x0, event.clientY - down.y0));
      if (!reduced.matches && down.moved >= TAP_MOVE_PX) {
        const dx = event.clientX - down.x0;
        const dy = event.clientY - down.y0;
        scene?.setOrbit(
          down.baseX + dy * ORBIT_PER_PX.pitch,
          down.baseY + dx * ORBIT_PER_PX.yaw,
          true,
        );
      }
      if (!reduced.matches && !open) {
        scene?.setPointer(event.clientX, event.clientY, true, vx, vy);
      }
      return;
    }

    if (event.pointerType !== 'mouse' || reduced.matches || open) return;
    scene?.setPointer(event.clientX, event.clientY, true, vx, vy);
  });

  stage.addEventListener('pointerup', (event) => {
    if (!down) return;
    const heldMs = performance.now() - down.t0;
    const isTap = down.moved < TAP_MOVE_PX && heldMs < TAP_MAX_MS;
    const onWriting = down.onWriting;
    down = null;
    if (isTap) {
      if (onWriting) return;
      const onCard = scene?.hitCard ? scene.hitCard(event.clientX, event.clientY) : true;
      if (onCard) {
        // Trigger hotspot glow reaction on cover when closed; otherwise flip card.
        const handledHotspot = !open && scene?.tapAt ? scene.tapAt(event.clientX, event.clientY) : false;
        if (!handledHotspot) flip();
      }
    } else if (!reduced.matches) {
      scene?.releaseOrbit(vx, vy);
    }
    if (event.pointerType !== 'mouse' || open) {
      scene?.setPointer(0, 0, false, 0, 0);
    }
  });

  stage.addEventListener('pointercancel', () => {
    down = null;
    scene?.releaseOrbit(0, 0);
    scene?.setPointer(0, 0, false, 0, 0);
  });

  stage.addEventListener('pointerleave', () => {
    if (!down) scene?.setPointer(0, 0, false, 0, 0);
  });

  window.addEventListener('keydown', (event) => {
    const tag = event.target?.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      event.target?.isContentEditable
    ) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      if (tag === 'BUTTON' || tag === 'A') return;
      event.preventDefault();
      flip();
    } else if (event.key === 'Escape' && open) {
      setCardOpen(false);
    }
  });
}

function setModeUI(mode) {
  currentMode = mode;
  main.dataset.mode = mode;
  const isView = mode === 'view';
  editorPanel.hidden = isView;
  editToggleBtn.hidden = isView;
  quickShareBtn.hidden = isView;
  if (isView) {
    editor?.setDrawerOpen(false);
  }
  requestAnimationFrame(() => scene?.resize?.());
}

async function fetchDefaultCard() {
  try {
    const response = await fetch('./card.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw = await response.json();
    return normalizeCardConfig(raw, DEFAULT_CARD_CONFIG);
  } catch (error) {
    console.warn('card.json load fallback:', error);
    return { ...DEFAULT_CARD_CONFIG };
  }
}

function resolveCardFromLocation() {
  const { isViewMode, raw } = extractShareParam(window.location.hash);
  if (!isViewMode) {
    return { mode: 'edit', card: { ...defaultCard }, decodeFailed: false };
  }
  const decoded = decodeCardHash(raw, defaultCard);
  return {
    mode: 'view',
    card: decoded.config,
    decodeFailed: !decoded.ok,
  };
}

async function applyFullCardState(nextCard, { autoplayMusic = false } = {}) {
  const prevStyle = activeCard.style;
  activeCard = normalizeCardConfig(nextCard, defaultCard);
  applyThemeAndDOM(activeCard);
  music?.setTrack(activeCard.music, { autoplay: autoplayMusic });
  editor?.setConfig(activeCard);

  if (scene) {
    if (prevStyle !== activeCard.style) {
      await scene.setStyle(getStyleById(activeCard.style), activeCard);
    } else {
      await scene.updateText(activeCard);
    }
  }
}

async function init() {
  statusLine.textContent = '';
  defaultCard = await fetchDefaultCard();
  const initial = resolveCardFromLocation();
  activeCard = initial.card;

  // Restore unsaved edit draft when returning from the particle Christmas tree page
  if (initial.mode === 'edit') {
    try {
      const draftRaw = sessionStorage.getItem('3d_card_edit_draft');
      if (draftRaw) {
        sessionStorage.removeItem('3d_card_edit_draft');
        activeCard = normalizeCardConfig(JSON.parse(draftRaw), defaultCard);
      }
    } catch {
      // Ignore malformed draft
    }
  }

  applyThemeAndDOM(activeCard);
  setModeUI(initial.mode);

  music = createMusicController(bgmAudio, musicBtn, (musicState) => {
    editor?.setMusicState(musicState);
  });
  music.setTrack(activeCard.music, { autoplay: false });

  editor = createEditor({
    panelEl: editorPanel,
    mobileOpenBtn: editToggleBtn,
    mobileShareBtn: quickShareBtn,
    initialConfig: activeCard,
    onChange: async (next) => {
      activeCard = normalizeCardConfig(next, defaultCard);
      applyThemeAndDOM(activeCard);
      await scene?.updateText(activeCard);
    },
    onStyleChange: async (styleSpec, next) => {
      activeCard = normalizeCardConfig(next, defaultCard);
      applyThemeAndDOM(activeCard);
      if (scene) {
        if (loaderText) loaderText.textContent = '正在切换 3D 封面…';
        main.dataset.switching = 'true';
        try {
          await scene.setStyle(styleSpec, activeCard);
        } finally {
          delete main.dataset.switching;
        }
      }
    },
    onMusicChange: (musicId, opts) => {
      activeCard.music = musicId;
      music.setTrack(musicId, opts);
    },
    onMusicPreviewToggle: () => {
      music.togglePreview();
    },
    onFlipTo: (wantOpen) => {
      setCardOpen(wantOpen);
    },
    onReset: async () => {
      await applyFullCardState(defaultCard, { autoplayMusic: false });
      showToast('已恢复默认贺卡配置');
    },
    onToast: (msg) => showToast(msg),
  });
  editor.setMusicState(music.getState());

  toggleBtn.disabled = false;
  syncToggleButton();
  attachControls();

  if (initial.decodeFailed) {
    showToast('分享链接无效或已损坏，已为你展示默认贺卡', 4200);
  }

  try {
    const { createScene } = await import('./scene.js');
    scene = await createScene($('canvas'), activeCard);
    scene.setOpen(open);
    main.dataset.renderer = 'webgl';
    statusLine.textContent = '';
  } catch (error) {
    main.dataset.renderer = 'flat';
    statusLine.textContent = '3D 未能载入，已切换为平面预览，仍可翻页与编辑。';
    console.warn('3D preview unavailable:', error);
  }

  window.addEventListener('hashchange', async () => {
    const next = resolveCardFromLocation();
    setModeUI(next.mode);
    await applyFullCardState(next.card, { autoplayMusic: false });
    if (next.decodeFailed) {
      showToast('分享链接无效或已损坏，已为你展示默认贺卡', 4200);
    }
  });
}

init().catch((error) => {
  statusLine.textContent = `贺卡初始化异常，已回退默认模式。${error?.message || ''}`;
  console.error(error);
});
