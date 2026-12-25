/**
 * Preset background music controller.
 *
 * Uses strictly local relative paths inside `./music/` (never remote URLs).
 * Supports live preset track switching & auditioning in Edit Mode, and smooth
 * fade-in on first card open + mute toggle in View Mode.
 */
import { getMusicById } from './styles.js';

const LOCAL_MUSIC = /^(?:\.\/)?music\/[^/\\]+\.(?:mp3|m4a|ogg|wav)$/i;
const TARGET_VOLUME = 0.6;
const FADE_MS = 1000;

export function isLocalMusic(src) {
  return typeof src === 'string' && LOCAL_MUSIC.test(src) && !src.includes('..');
}

function syncButton(button, muted) {
  if (!button) return;
  button.setAttribute('aria-pressed', String(muted));
  button.setAttribute('aria-label', muted ? '播放背景音乐' : '静音背景音乐');
  button.setAttribute('title', muted ? '播放音乐' : '静音');
}

export function createMusicController(audio, button, onStateChange = () => {}) {
  let currentTrack = getMusicById('none');
  let started = false;
  let muted = false;
  let resumeOnShow = false;
  let fadeRaf = 0;

  const notify = () => {
    onStateChange({
      trackId: currentTrack.id,
      hasTrack: Boolean(currentTrack.src),
      playing: Boolean(currentTrack.src) && !audio.paused && !muted,
      muted,
    });
  };

  const stopFade = () => {
    if (fadeRaf) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = 0;
    }
  };

  const fadeIn = () => {
    stopFade();
    const start = performance.now();
    audio.volume = 0;
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / FADE_MS));
      audio.volume = TARGET_VOLUME * t;
      if (t < 1 && !audio.paused) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        fadeRaf = 0;
      }
    };
    fadeRaf = requestAnimationFrame(step);
  };

  const play = () => {
    if (!currentTrack.src) return;
    audio
      .play()
      .then(() => {
        fadeIn();
        notify();
      })
      .catch((error) => {
        console.warn('Background music could not play:', error);
        notify();
      });
  };

  const pause = () => {
    stopFade();
    audio.pause();
    notify();
  };

  audio.loop = true;
  audio.addEventListener('play', notify);
  audio.addEventListener('pause', notify);

  if (button) {
    button.addEventListener('click', () => {
      if (!currentTrack.src) return;
      muted = !muted;
      syncButton(button, muted);
      if (muted) {
        pause();
      } else {
        started = true;
        play();
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resumeOnShow = !audio.paused;
      if (resumeOnShow) pause();
    } else if (resumeOnShow && !muted && currentTrack.src) {
      play();
    }
  });

  function setTrack(trackId, { autoplay = false } = {}) {
    const next = getMusicById(trackId);
    const sameTrack = next.id === currentTrack.id;
    currentTrack = next;

    if (!next.src || !isLocalMusic(next.src)) {
      pause();
      audio.removeAttribute('src');
      audio.load();
      started = false;
      muted = false;
      if (button) button.hidden = true;
      notify();
      return;
    }

    if (!sameTrack) {
      pause();
      audio.src = next.src;
      audio.currentTime = 0;
      started = false;
    }

    if (button) {
      button.hidden = false;
      syncButton(button, muted);
    }

    if (autoplay) {
      muted = false;
      started = true;
      syncButton(button, muted);
      play();
    } else {
      notify();
    }
  }

  return {
    setTrack,
    start() {
      if (!currentTrack.src || started || muted) return;
      started = true;
      play();
    },
    togglePreview() {
      if (!currentTrack.src) return;
      if (audio.paused) {
        muted = false;
        started = true;
        syncButton(button, muted);
        play();
      } else {
        muted = true;
        syncButton(button, muted);
        pause();
      }
    },
    pause,
    getState() {
      return {
        trackId: currentTrack.id,
        hasTrack: Boolean(currentTrack.src),
        playing: Boolean(currentTrack.src) && !audio.paused && !muted,
        muted,
      };
    },
  };
}
