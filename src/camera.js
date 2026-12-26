/**
 * Smooth exponential damped 2D pixel-snapped camera.
 * Keeps camera.x / camera.y as the top-left world coordinate so tile culling
 * and ocean UV offsets can read camera bounds directly.
 */
export function createCamera(viewW, viewH, worldW, worldH) {
  const camera = {
    x: 0,
    y: 0,
    viewW: Math.max(1, viewW),
    viewH: Math.max(1, viewH),
    worldW: Math.max(1, worldW),
    worldH: Math.max(1, worldH),
    zoom: 1,

    // Internal smoothing state
    _followSpeed: 8.5,
    _lookAheadX: 0,
    _lookAheadY: 0,
    _lookAheadMax: 32,
    _lookAheadSmooth: 5.5,
    _lastTargetX: null,
    _lastTargetY: null,
    _initialized: false,

    get viewWorldW() {
      return this.viewW / this.zoom;
    },

    get viewWorldH() {
      return this.viewH / this.zoom;
    },

    get centerX() {
      return this.x + this.viewWorldW * 0.5;
    },

    get centerY() {
      return this.y + this.viewWorldH * 0.5;
    },

    get right() {
      return this.x + this.viewWorldW;
    },

    get bottom() {
      return this.y + this.viewWorldH;
    },

    _clamp(cx, cy) {
      const vw = this.viewWorldW;
      const vh = this.viewWorldH;
      let nextX = cx;
      let nextY = cy;

      if (vw >= this.worldW) {
        nextX = (this.worldW - vw) * 0.5;
      } else {
        nextX = Math.max(0, Math.min(this.worldW - vw, nextX));
      }

      if (vh >= this.worldH) {
        nextY = (this.worldH - vh) * 0.5;
      } else {
        nextY = Math.max(0, Math.min(this.worldH - vh, nextY));
      }

      return { x: nextX, y: nextY };
    },

    setViewport(w, h) {
      const prevCX = this.centerX;
      const prevCY = this.centerY;
      this.viewW = Math.max(1, w);
      this.viewH = Math.max(1, h);
      if (this._initialized) {
        const clamped = this._clamp(
          prevCX - this.viewWorldW * 0.5,
          prevCY - this.viewWorldH * 0.5
        );
        this.x = clamped.x;
        this.y = clamped.y;
      }
    },

    setWorldBounds(w, h) {
      this.worldW = Math.max(1, w);
      this.worldH = Math.max(1, h);
      const clamped = this._clamp(this.x, this.y);
      this.x = clamped.x;
      this.y = clamped.y;
    },

    setZoom(z) {
      const prevCX = this.centerX;
      const prevCY = this.centerY;
      this.zoom = Math.max(0.5, Math.min(4, z));
      if (this._initialized) {
        const clamped = this._clamp(
          prevCX - this.viewWorldW * 0.5,
          prevCY - this.viewWorldH * 0.5
        );
        this.x = clamped.x;
        this.y = clamped.y;
      }
    },

    snapTo(tx, ty) {
      const clamped = this._clamp(
        tx - this.viewWorldW * 0.5,
        ty - this.viewWorldH * 0.5
      );
      this.x = clamped.x;
      this.y = clamped.y;
      this._lookAheadX = 0;
      this._lookAheadY = 0;
      this._lastTargetX = tx;
      this._lastTargetY = ty;
      this._initialized = true;
    },

    update(dt, targetX, targetY) {
      if (!this._initialized) {
        this.snapTo(targetX, targetY);
        return;
      }

      const safeDt = Math.max(0, Math.min(0.1, dt));
      if (safeDt === 0) return;

      // Subtle velocity-based look-ahead derived cleanly from target delta
      const vx = this._lastTargetX === null ? 0 : (targetX - this._lastTargetX) / safeDt;
      const vy = this._lastTargetY === null ? 0 : (targetY - this._lastTargetY) / safeDt;
      this._lastTargetX = targetX;
      this._lastTargetY = targetY;

      const rawLAx = Math.max(-this._lookAheadMax, Math.min(this._lookAheadMax, vx * 0.14));
      const rawLAy = Math.max(-this._lookAheadMax * 0.75, Math.min(this._lookAheadMax * 0.75, vy * 0.14));
      const laAlpha = 1 - Math.exp(-this._lookAheadSmooth * safeDt);
      this._lookAheadX += (rawLAx - this._lookAheadX) * laAlpha;
      this._lookAheadY += (rawLAy - this._lookAheadY) * laAlpha;

      const desired = this._clamp(
        targetX + this._lookAheadX - this.viewWorldW * 0.5,
        targetY + this._lookAheadY - this.viewWorldH * 0.5
      );

      const alpha = 1 - Math.exp(-this._followSpeed * safeDt);
      this.x += (desired.x - this.x) * alpha;
      this.y += (desired.y - this.y) * alpha;

      // Final clamp keeps viewport strictly inside ocean bounds
      const finalPos = this._clamp(this.x, this.y);
      this.x = finalPos.x;
      this.y = finalPos.y;
    },

    worldToScreen(wx, wy) {
      return {
        x: Math.round((wx - this.x) * this.zoom),
        y: Math.round((wy - this.y) * this.zoom),
      };
    },

    screenToWorld(sx, sy) {
      return {
        x: this.x + sx / this.zoom,
        y: this.y + sy / this.zoom,
      };
    },

    apply(ctx) {
      ctx.imageSmoothingEnabled = false;
      const tx = Math.round(-this.x * this.zoom);
      const ty = Math.round(-this.y * this.zoom);
      ctx.translate(tx, ty);
      if (this.zoom !== 1) {
        ctx.scale(this.zoom, this.zoom);
      }
    },
  };

  return camera;
}
