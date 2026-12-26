/**
 * Unified Desktop + Mobile-Landscape Touch Controls for Sunmeadow Haven.
 * Supports multi-touch pointer IDs so joystick movement works simultaneously
 * with Sprint / Roll / Interact buttons.
 */

import { drawFrameToCanvas } from './sprites.js';

export function renderSpriteToCanvas(frame, canvas, maxSize = 64) {
  if (!frame || !canvas || !frame.image) return false;
  const srcW = frame.sw || frame.w;
  const srcH = frame.sh || frame.h;
  if (!srcW || !srcH) return false;

  const scale = maxSize / Math.max(srcW, srcH);
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  drawFrameToCanvas(frame, canvas, {
    width: outW,
    height: outH,
    contain: true,
    padding: 0,
  });
  return true;
}

export function getUiFrame(sprites, regionName) {
  if (!sprites || typeof sprites.getRegion !== 'function') return null;
  try {
    const frame = sprites.getRegion('ui_kit', regionName);
    if (frame && frame.image && frame.sw > 0 && frame.sh > 0) {
      return frame;
    }
  } catch {
    return null;
  }
  return null;
}

export function createControls({ sprites = null, onFirstGesture = null } = {}) {
  const params = new URLSearchParams(window.location.search);
  const forceTouchParam = params.get('touch') === '1' || params.get('touch') === 'true';

  let touchControlsEnabled = detectTouchMode(forceTouchParam);

  function detectTouchMode(forced) {
    if (forced) return true;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const hasTouch = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
    return Boolean(coarse || hasTouch);
  }

  function syncTouchClass() {
    document.body.classList.toggle('has-touch-controls', touchControlsEnabled);
  }
  syncTouchClass();

  // Keyboard state
  const keys = new Set();
  let rollQueued = false;
  let interactQueued = false;
  let muteQueued = false;

  // Virtual joystick state
  const joystickZone = document.getElementById('joystick-zone');
  const joystickBase = document.getElementById('joystick-base');
  const joystickKnob = document.getElementById('joystick-knob');
  const joystickRingCanvas = document.getElementById('joystick-ring-canvas');
  const joystickKnobCanvas = document.getElementById('joystick-knob-canvas');

  // Action button elements
  const btnSprint = document.getElementById('btn-sprint');
  const btnRoll = document.getElementById('btn-roll');
  const btnInteract = document.getElementById('btn-interact');
  const sprintCanvas = document.getElementById('sprint-btn-canvas');
  const rollCanvas = document.getElementById('roll-btn-canvas');
  const interactCanvas = document.getElementById('interact-btn-canvas');

  let joyPointerId = null;
  let joyVecX = 0;
  let joyVecY = 0;
  const JOY_DEADZONE = 0.14;
  const JOY_MAX_RADIUS = 36;

  // Multi-touch sprint pointers
  const sprintPointers = new Set();

  function notifyGesture() {
    if (typeof onFirstGesture === 'function') {
      onFirstGesture();
    }
  }

  function applySprites(spriteLib) {
    if (!spriteLib) return;

    const ringFrame = getUiFrame(spriteLib, 'joystick_ring');
    const knobFrame = getUiFrame(spriteLib, 'joystick_knob');
    const sprintFrame = getUiFrame(spriteLib, 'btn_sprint');
    const rollFrame = getUiFrame(spriteLib, 'btn_roll');
    const interactFrame = getUiFrame(spriteLib, 'interact_bubble');

    const okRing = renderSpriteToCanvas(ringFrame, joystickRingCanvas, 128);
    joystickBase?.classList.toggle('has-fallback', !okRing);

    const okKnob = renderSpriteToCanvas(knobFrame, joystickKnobCanvas, 64);
    joystickKnob?.classList.toggle('has-fallback', !okKnob);

    const okSprint = renderSpriteToCanvas(sprintFrame, sprintCanvas, 72);
    btnSprint?.classList.toggle('has-fallback', !okSprint);

    const okRoll = renderSpriteToCanvas(rollFrame, rollCanvas, 72);
    btnRoll?.classList.toggle('has-fallback', !okRoll);

    const okInteract = renderSpriteToCanvas(interactFrame, interactCanvas, 64);
    btnInteract?.classList.toggle('has-fallback', !okInteract);
  }

  if (sprites) {
    applySprites(sprites);
  }

  // ---- Keyboard listeners ----
  const PREVENT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

  function onKeyDown(e) {
    notifyGesture();

    if (PREVENT_KEYS.has(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'Space' && !e.repeat) {
      rollQueued = true;
    } else if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) {
      interactQueued = true;
    } else if (e.code === 'KeyM' && !e.repeat) {
      muteQueued = true;
    }

    keys.add(e.code);
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onBlur() {
    keys.clear();
    sprintPointers.clear();
    btnSprint?.setAttribute('data-active', 'false');
    resetJoystick();
  }

  function onTouchFirst() {
    if (!touchControlsEnabled) {
      touchControlsEnabled = true;
      syncTouchClass();
    }
    notifyGesture();
  }

  // ---- Joystick pointer tracking ----
  function updateJoystickFromEvent(e) {
    if (!joystickBase) return;
    const rect = joystickBase.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const maxR = Math.min(JOY_MAX_RADIUS, rect.width * 0.36);

    const clampedDist = Math.min(dist, maxR);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const knobX = Math.cos(angle) * clampedDist;
    const knobY = Math.sin(angle) * clampedDist;

    if (joystickKnob) {
      joystickKnob.style.setProperty('--joy-x', `${knobX.toFixed(1)}px`);
      joystickKnob.style.setProperty('--joy-y', `${knobY.toFixed(1)}px`);
    }

    const norm = maxR > 0 ? dist / maxR : 0;
    if (norm < JOY_DEADZONE) {
      joyVecX = 0;
      joyVecY = 0;
    } else {
      const mag = Math.min(1, (norm - JOY_DEADZONE) / (1 - JOY_DEADZONE));
      joyVecX = (dx / dist) * mag;
      joyVecY = (dy / dist) * mag;
    }
  }

  function resetJoystick() {
    joyPointerId = null;
    joyVecX = 0;
    joyVecY = 0;
    joystickZone?.classList.remove('is-active');
    if (joystickKnob) {
      joystickKnob.style.setProperty('--joy-x', '0px');
      joystickKnob.style.setProperty('--joy-y', '0px');
    }
  }

  function onJoyPointerDown(e) {
    notifyGesture();
    if (joyPointerId !== null) return;
    e.preventDefault();
    joyPointerId = e.pointerId;
    joystickZone?.classList.add('is-active');
    try {
      joystickZone?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
    updateJoystickFromEvent(e);
  }

  function onJoyPointerMove(e) {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    updateJoystickFromEvent(e);
  }

  function onJoyPointerUp(e) {
    if (e.pointerId !== joyPointerId) return;
    resetJoystick();
  }

  // ---- Action button pointer tracking ----
  function onSprintDown(e) {
    notifyGesture();
    e.preventDefault();
    sprintPointers.add(e.pointerId);
    btnSprint?.setAttribute('data-active', 'true');
    try {
      btnSprint?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  }

  function onSprintUp(e) {
    sprintPointers.delete(e.pointerId);
    if (sprintPointers.size === 0) {
      btnSprint?.setAttribute('data-active', 'false');
    }
  }

  function onRollDown(e) {
    notifyGesture();
    e.preventDefault();
    rollQueued = true;
    btnRoll?.setAttribute('data-active', 'true');
    try {
      btnRoll?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  }

  function onRollUp() {
    btnRoll?.setAttribute('data-active', 'false');
  }

  function onInteractDown(e) {
    notifyGesture();
    e.preventDefault();
    interactQueued = true;
    btnInteract?.setAttribute('data-active', 'true');
    try {
      btnInteract?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  }

  function onInteractUp() {
    btnInteract?.setAttribute('data-active', 'false');
  }

  function onWindowPointerDown() {
    notifyGesture();
  }

  // Wire listeners
  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('touchstart', onTouchFirst, { once: true, passive: true });
  window.addEventListener('pointerdown', onWindowPointerDown, { passive: true });

  joystickZone?.addEventListener('pointerdown', onJoyPointerDown);
  joystickZone?.addEventListener('pointermove', onJoyPointerMove);
  joystickZone?.addEventListener('pointerup', onJoyPointerUp);
  joystickZone?.addEventListener('pointercancel', onJoyPointerUp);

  btnSprint?.addEventListener('pointerdown', onSprintDown);
  btnSprint?.addEventListener('pointerup', onSprintUp);
  btnSprint?.addEventListener('pointercancel', onSprintUp);
  btnSprint?.addEventListener('lostpointercapture', onSprintUp);

  btnRoll?.addEventListener('pointerdown', onRollDown);
  btnRoll?.addEventListener('pointerup', onRollUp);
  btnRoll?.addEventListener('pointercancel', onRollUp);
  btnRoll?.addEventListener('lostpointercapture', onRollUp);

  btnInteract?.addEventListener('pointerdown', onInteractDown);
  btnInteract?.addEventListener('pointerup', onInteractUp);
  btnInteract?.addEventListener('pointercancel', onInteractUp);
  btnInteract?.addEventListener('lostpointercapture', onInteractUp);

  function readInput() {
    let kx = 0;
    let ky = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;

    if (kx !== 0 && ky !== 0) {
      const inv = 1 / Math.SQRT2;
      kx *= inv;
      ky *= inv;
    }

    let moveX = kx;
    let moveY = ky;
    if (Math.hypot(joyVecX, joyVecY) > Math.hypot(kx, ky)) {
      moveX = joyVecX;
      moveY = joyVecY;
    }

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const sprint =
      keys.has('ShiftLeft') ||
      keys.has('ShiftRight') ||
      sprintPointers.size > 0;

    const rollPressed = rollQueued;
    const interactPressed = interactQueued;
    const mutePressed = muteQueued;

    rollQueued = false;
    interactQueued = false;
    muteQueued = false;

    return {
      moveX,
      moveY,
      sprint,
      rollPressed,
      interactPressed,
      mutePressed,
    };
  }

  function setInteractAvailable(available) {
    btnInteract?.setAttribute('data-available', available ? 'true' : 'false');
  }

  function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('pointerdown', onWindowPointerDown);
    joystickZone?.removeEventListener('pointerdown', onJoyPointerDown);
    joystickZone?.removeEventListener('pointermove', onJoyPointerMove);
    joystickZone?.removeEventListener('pointerup', onJoyPointerUp);
    joystickZone?.removeEventListener('pointercancel', onJoyPointerUp);
    btnSprint?.removeEventListener('pointerdown', onSprintDown);
    btnSprint?.removeEventListener('pointerup', onSprintUp);
    btnSprint?.removeEventListener('pointercancel', onSprintUp);
    btnSprint?.removeEventListener('lostpointercapture', onSprintUp);
    btnRoll?.removeEventListener('pointerdown', onRollDown);
    btnRoll?.removeEventListener('pointerup', onRollUp);
    btnRoll?.removeEventListener('pointercancel', onRollUp);
    btnRoll?.removeEventListener('lostpointercapture', onRollUp);
    btnInteract?.removeEventListener('pointerdown', onInteractDown);
    btnInteract?.removeEventListener('pointerup', onInteractUp);
    btnInteract?.removeEventListener('pointercancel', onInteractUp);
    btnInteract?.removeEventListener('lostpointercapture', onInteractUp);
  }

  return {
    readInput,
    setInteractAvailable,
    applySprites,
    isTouchActive: () => touchControlsEnabled,
    destroy,
  };
}
