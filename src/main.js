/**
 * Sunmeadow Haven — Main Game Entry & Loop
 * Orchestrates sprite loading, audio, ocean, island, hero, camera, VFX,
 * ambient wildlife, controls, and pixel-kit HUD.
 */

import { ASSET_MANIFEST } from './data/assets.js';
import { ISLAND1_MAP } from './data/island1_map.js';
import { ISLAND1_ENTITIES } from './data/entities.js';
import { HERO_CONFIG } from './data/hero.js';

import { loadSpriteLibrary, disableSmoothing } from './sprites.js';
import { createOcean } from './ocean.js';
import { createIsland } from './island1.js';
import { createHero } from './hero.js';
import { createCamera } from './camera.js';
import { createVfx } from './vfx.js';
import { createAmbientLife } from './ambient_life.js';
import { createControls } from './controls.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const loadingOverlay = document.getElementById('loading-overlay');
const loadingBarFill = document.getElementById('loading-bar-fill');
const loadingCount = document.getElementById('loading-count');
const loadingStatus = document.getElementById('loading-status');

const TOTAL_ASSETS = ASSET_MANIFEST.length;

let viewW = window.innerWidth;
let viewH = window.innerHeight;
let dpr = 1;

function resizeCanvas(camera = null) {
  viewW = Math.max(1, window.innerWidth);
  viewH = Math.max(1, window.innerHeight);
  dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  disableSmoothing(ctx);

  if (camera) {
    camera.setViewport(viewW, viewH);
  }
}

// Initial crisp sizing before assets finish loading
resizeCanvas();

const LOADING_MESSAGES = [
  'Unrolling island charts…',
  'Warming the coastal breeze…',
  'Painting sunlit turquoise coves…',
  'Sweeping the wooden boat dock…',
  'Lighting the meadow lanterns…',
  'Welcome to Sunmeadow Haven!',
];

async function boot() {
  const audio = createAudio();
  const controls = createControls({
    onFirstGesture: () => audio.unlock(),
  });
  const hud = createHud(null, controls, { audio, bannerHasBakedText: false });

  let loadedCount = 0;
  let ready = false;
  let fps = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let elapsedTime = 0;

  let sprites = null;
  let ocean = null;
  let island = null;
  let hero = null;
  let camera = null;
  let vfx = null;
  let ambientLife = null;

  // Read-only debug handle for inspection & automated verification
  window.__SUNMEADOW__ = Object.freeze({
    get ready() {
      return ready;
    },
    get loadedSprites() {
      return loadedCount;
    },
    get totalSprites() {
      return TOTAL_ASSETS;
    },
    get loadedAssetIds() {
      return ASSET_MANIFEST.filter((a) => Boolean(sprites?.getSheet?.(a.id))).map((a) => a.id);
    },
    get fps() {
      return Math.round(fps);
    },
    get time() {
      return elapsedTime;
    },
    get imageSmoothingEnabled() {
      return ctx.imageSmoothingEnabled;
    },
    get muted() {
      return audio.isMuted();
    },
    get touchControls() {
      return controls.isTouchActive();
    },
    get toast() {
      return hud.getActiveToast();
    },
    get hero() {
      if (!hero) return null;
      const s = hero.state;
      return {
        x: Math.round(s.x * 100) / 100,
        y: Math.round(s.y * 100) / 100,
        vx: Math.round(s.vx * 100) / 100,
        vy: Math.round(s.vy * 100) / 100,
        dir: s.dir,
        dirIndex: s.dirIndex,
        state: s.state,
        frameIndex: s.frameIndex,
        surface: s.surface,
        moving: s.moving,
        isRolling: s.isRolling,
      };
    },
    get activeInteractable() {
      const target = hero?.getActiveInteractable?.() || null;
      if (!target) return null;
      return {
        id: target.id,
        kind: target.kind,
        label: target.label,
        x: target.x,
        y: target.y,
        toast: target.toast,
      };
    },
    get interactables() {
      return island ? island.getInteractables().map((it) => ({
        id: it.id,
        kind: it.kind,
        label: it.label,
        x: it.x,
        y: it.y,
        radius: it.radius,
      })) : [];
    },
    get camera() {
      if (!camera) return null;
      return {
        x: Math.round(camera.x * 10) / 10,
        y: Math.round(camera.y * 10) / 10,
        zoom: camera.zoom,
        viewW: camera.viewW,
        viewH: camera.viewH,
        centerX: Math.round(camera.centerX * 10) / 10,
        centerY: Math.round(camera.centerY * 10) / 10,
      };
    },
    get world() {
      if (!island) return null;
      return {
        width: island.worldWidth,
        height: island.worldHeight,
        tileSize: island.tileSize,
        spawnPoint: island.spawnPoint,
      };
    },
    getSurfaceAt(x, y) {
      return island ? island.getSurfaceAt(x, y) : null;
    },
    getRenderableCount() {
      return island ? island.getRenderables().length + (hero ? 1 : 0) : 0;
    },
    getSortOrder() {
      if (!island || !hero) return [];
      const list = [...island.getRenderables(), hero.getRenderable()];
      list.sort((a, b) => a.sortY - b.sortY);
      return list.map((item) => ({ id: item.id, kind: item.kind, sortY: Math.round(item.sortY * 10) / 10 }));
    },
  });

  // Load all 15 sprite sheets concurrently with real progress bar updates
  try {
    sprites = await loadSpriteLibrary(ASSET_MANIFEST, (loaded, total) => {
      loadedCount = loaded;
      const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      if (loadingBarFill) loadingBarFill.style.width = `${pct}%`;
      if (loadingCount) loadingCount.textContent = `${loaded} / ${total}`;
      if (loadingStatus) {
        const idx = Math.min(
          LOADING_MESSAGES.length - 1,
          Math.floor((loaded / Math.max(1, total)) * LOADING_MESSAGES.length)
        );
        loadingStatus.textContent = LOADING_MESSAGES[idx];
      }
    });
  } catch (err) {
    console.error('[Sunmeadow] Failed to load sprites:', err);
    if (loadingStatus) {
      loadingStatus.textContent = 'Could not load island artwork. Please refresh.';
    }
    return;
  }

  // Hydrate HUD & touch controls with crisp pixel-kit sprites
  controls.applySprites(sprites);
  hud.applySprites(sprites, false);

  // Initialize game world & entities
  ocean = createOcean(sprites, ISLAND1_MAP);
  island = createIsland(sprites, ISLAND1_MAP, ISLAND1_ENTITIES);
  hero = createHero(sprites, HERO_CONFIG, island.spawnPoint);
  camera = createCamera(viewW, viewH, island.worldWidth, island.worldHeight);
  camera.setZoom(1);
  camera.snapTo(hero.state.x, hero.state.y);

  vfx = createVfx(sprites);
  ambientLife = createAmbientLife(sprites, island);

  window.addEventListener('resize', () => resizeCanvas(camera));
  resizeCanvas(camera);

  ready = true;

  // Fade out loading screen cleanly
  if (loadingBarFill) loadingBarFill.style.width = '100%';
  if (loadingCount) loadingCount.textContent = `${TOTAL_ASSETS} / ${TOTAL_ASSETS}`;
  requestAnimationFrame(() => {
    loadingOverlay?.classList.add('is-hidden');
    hud.resetPortraitHintTimer?.();
  });

  // Reusable Y-sort buffer to avoid per-frame array churn
  const drawList = [];

  let lastTimestamp = performance.now();

  function frame(now) {
    const rawDt = (now - lastTimestamp) * 0.001;
    lastTimestamp = now;
    const dt = Math.max(0, Math.min(0.05, rawDt));
    elapsedTime += dt;

    // FPS tracking
    fpsAccum += rawDt;
    fpsFrames += 1;
    if (fpsAccum >= 0.5) {
      fps = fpsFrames / fpsAccum;
      fpsAccum = 0;
      fpsFrames = 0;
    }

    // 1. Read unified desktop + touch input
    const input = controls.readInput();
    if (input.mutePressed) {
      const muted = audio.toggleMute();
      hud.syncMuteUi(muted);
    }

    // 2. Update simulation
    hero.update(dt, input, island, vfx, audio);
    camera.update(dt, hero.state.x, hero.state.y);

    const activeInteractable = hero.getActiveInteractable();
    if (input.interactPressed && activeInteractable) {
      audio.playInteract();
      hud.showToast(
        activeInteractable.label || 'Sunmeadow Haven',
        activeInteractable.toast || ''
      );
    }

    ocean.update(dt, elapsedTime);
    island.update(dt, elapsedTime);
    vfx.update(dt, elapsedTime, camera, viewW, viewH);
    ambientLife.update(dt, elapsedTime, camera, viewW, viewH);
    hud.update(activeInteractable);

    // 3. Render frame (strict pixel-snapped nearest-neighbor)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    disableSmoothing(ctx);

    ctx.fillStyle = '#154e69';
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    camera.apply(ctx);

    // 3.1 Multi-layer ocean
    ocean.render(ctx, camera, viewW, viewH, elapsedTime);

    // 3.2 Island ground, paths, sand, stone stairs, footbridge & cedar dock
    island.renderGround(ctx, camera, viewW, viewH, elapsedTime);

    // 3.3 Drifting cloud shadows across sea & land
    ambientLife.renderGroundShadows(ctx, elapsedTime);

    // 3.4 Pixel ground contact shadows beneath buildings, trees, props & hero
    island.renderShadows(ctx, camera, viewW, viewH, hero.getShadowInfo());

    // 3.5 Dock piling ripples & leaping shallow-water fish
    ambientLife.renderWaterLife(ctx, elapsedTime);

    // 3.6 Behind-hero VFX (footstep dust, water splash rings)
    vfx.renderBehind(ctx, elapsedTime);

    // 3.7 Y-sorted world entities + hero
    drawList.length = 0;
    const worldRenderables = island.getRenderables();
    for (let i = 0; i < worldRenderables.length; i++) {
      drawList.push(worldRenderables[i]);
    }
    drawList.push(hero.getRenderable());
    drawList.sort((a, b) => a.sortY - b.sortY);

    for (let i = 0; i < drawList.length; i++) {
      drawList[i].draw(ctx, elapsedTime);
    }

    // 3.8 Warm golden campfire & lantern glow bloom
    island.renderLighting(ctx, camera, viewW, viewH, elapsedTime);

    // 3.9 Front VFX (roll wind swoosh, drifting pollen sparkles)
    vfx.renderFront(ctx, elapsedTime);

    // 3.10 Ambient world VFX (chimney smoke, lantern glow/fireflies, butterflies, leaves)
    ambientLife.renderWorldVfx(ctx, elapsedTime);

    // 3.11 High sky life (soaring coastal seagulls)
    ambientLife.renderSkyLife(ctx, elapsedTime);

    // 3.12 Floating pixel-kit interact bubble above active interactable
    if (activeInteractable) {
      ambientLife.renderInteractBubble(ctx, activeInteractable, elapsedTime);
    }

    ctx.restore();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot();
