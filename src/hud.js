/**
 * Cozy pixel-kit HUD for Sunmeadow Haven:
 * - Wooden-parchment island title banner plaque
 * - Brass compass rose
 * - Sound speaker toggle button (syncs with Web Audio mute state)
 * - Auto-fading interaction toast popup
 */

import { getUiFrame, renderSpriteToCanvas } from './controls.js';

export function createHud(sprites, controls = null, { audio = null, bannerHasBakedText = false } = {}) {
  const titlePlaque = document.getElementById('title-plaque');
  const titlePlaqueCanvas = document.getElementById('title-plaque-canvas');
  const compassCanvas = document.getElementById('compass-canvas');
  const soundBtn = document.getElementById('sound-toggle-btn');
  const soundCanvas = document.getElementById('sound-canvas');
  const toastEl = document.getElementById('interact-toast');
  const toastTitleEl = document.getElementById('interact-toast-title');
  const toastBodyEl = document.getElementById('interact-toast-body');
  const portraitHintEl = document.getElementById('portrait-hint');

  let toastTimer = null;
  let toastHideTimer = null;
  let portraitHintTimer = null;
  let activeToastText = '';

  function dismissPortraitHint() {
    if (!portraitHintEl) return;
    portraitHintEl.classList.add('is-dismissed');
    clearTimeout(portraitHintTimer);
  }

  function schedulePortraitHintAutoHide() {
    if (!portraitHintEl) return;
    clearTimeout(portraitHintTimer);
    portraitHintTimer = setTimeout(() => {
      portraitHintEl.classList.add('is-dismissed');
    }, 3000);
  }

  portraitHintEl?.addEventListener('click', dismissPortraitHint);

  function applySprites(spriteLib, hasBakedText = bannerHasBakedText) {
    if (!spriteLib) return;

    const bannerFrame = getUiFrame(spriteLib, 'title_banner');
    const compassFrame = getUiFrame(spriteLib, 'compass_rose');
    const soundFrame = getUiFrame(spriteLib, 'btn_sound');

    const okBanner = renderSpriteToCanvas(bannerFrame, titlePlaqueCanvas, 520);
    if (titlePlaque) {
      titlePlaque.classList.toggle('has-sprite', okBanner);
      titlePlaque.classList.toggle('has-fallback', !okBanner);
      titlePlaque.classList.toggle('hide-overlay-text', okBanner && hasBakedText);
    }

    renderSpriteToCanvas(compassFrame, compassCanvas, 64);

    const okSound = renderSpriteToCanvas(soundFrame, soundCanvas, 64);
    soundBtn?.classList.toggle('has-fallback', !okSound);
  }

  if (sprites) {
    applySprites(sprites, bannerHasBakedText);
  }

  function syncMuteUi(muted) {
    if (!soundBtn) return;
    soundBtn.classList.toggle('is-muted', muted);
    soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  }

  if (audio) {
    syncMuteUi(audio.isMuted());
  }

  function onSoundClick(e) {
    e.preventDefault();
    if (audio) {
      const muted = audio.toggleMute();
      syncMuteUi(muted);
    }
  }

  soundBtn?.addEventListener('click', onSoundClick);

  function showToast(title, message, durationMs = 3600) {
    if (!toastEl || !toastBodyEl) return;

    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);

    const safeTitle = title || 'Sunmeadow Haven';
    const safeMsg = message || '';
    activeToastText = safeMsg;

    if (toastTitleEl) {
      toastTitleEl.textContent = safeTitle;
      toastTitleEl.hidden = !safeTitle;
    }
    toastBodyEl.textContent = safeMsg;

    toastEl.hidden = false;
    // Trigger CSS transition on next frame
    requestAnimationFrame(() => {
      toastEl.classList.add('is-visible');
    });

    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
      toastHideTimer = setTimeout(() => {
        toastEl.hidden = true;
        activeToastText = '';
      }, 240);
    }, durationMs);
  }

  function update(activeInteractable) {
    if (controls && typeof controls.setInteractAvailable === 'function') {
      controls.setInteractAvailable(Boolean(activeInteractable));
    }
  }

  function destroy() {
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    clearTimeout(portraitHintTimer);
    soundBtn?.removeEventListener('click', onSoundClick);
    portraitHintEl?.removeEventListener('click', dismissPortraitHint);
  }

  return {
    applySprites,
    syncMuteUi,
    showToast,
    update,
    resetPortraitHintTimer: schedulePortraitHintAutoHide,
    getActiveToast: () => activeToastText,
    destroy,
  };
}
