import { BLACK, DRAW } from '../core/game.js';

const TAU = Math.PI * 2;
const SANS = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
const MONO = '"JetBrains Mono", "SFMono-Regular", Consolas, monospace';
const ACCENT = '#f4b860';
const ACCENT_SOFT = 'rgba(244, 184, 96, 0.85)';

// Wuxing elements: wood, fire, earth, metal, water.
const ELEMENTS = ['木', '火', '土', '金', '水'];
const ELEMENT_COLORS = ['#53c07a', '#f06a52', '#e0b24a', '#d7dee8', '#5b9bf0'];
const ELEMENT_INK = ['#1f7a45', '#b5372a', '#8a6410', '#4b5568', '#2456a8'];

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInQuad(t) {
  return t * t;
}

/**
 * Canvas renderer + hit testing for all three variants.
 * Layout: classic boards use intersections, gravity/spin boards use cells.
 */
export class BoardView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = null;
    this.size = 600;
    this.dpr = 1;
    this.cell = 30;
    this.origin = 40;
    this.originX = 40;
    this.originY = 40;
    this.gridX = 12;
    this.gridY = 12;
    this.margin = 12;
    this.radius = 13;
    this.grads = null;
    this.sphereYaw = -0.32;
    this.spherePitch = 0.3;
    this.sphereR = 200;
    this.sphereCx = 300;
    this.sphereCy = 300;
    this.hexS = 12;
    this.hexCx = 300;
    this.hexCy = 300;

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas.parentElement);
  }

  setGame(game) {
    this.game = game;
    this.resize();
  }

  resize() {
    const parent = this.canvas.parentElement;
    const css = Math.max(280, Math.floor(parent.clientWidth));
    const dpr = window.devicePixelRatio || 1;
    this.size = css;
    this.dpr = dpr;
    this.canvas.width = Math.round(css * dpr);
    this.canvas.height = Math.round(css * dpr);
    this.grads = null;
    this.computeGeometry();
    // Resizing the backing store clears the canvas; redraw right away.
    if (this.onResize) this.onResize();
  }

  isHexLike() {
    const t = this.game.type;
    return t === 'hex' || t === 'triple';
  }

  isIntersection() {
    const t = this.game.type;
    return (
      t === 'classic' ||
      t === 'grow' ||
      t === 'fog' ||
      t === 'dynamic' ||
      t === 'movable' ||
      t === 'wuxing' ||
      t === 'custom'
    );
  }

  computeGeometry() {
    const g = this.game;
    if (!g) return;
    const size = this.size;
    if (g.type === 'sphere') {
      this.sphereCx = size / 2;
      this.sphereCy = size / 2;
      this.sphereR = size * 0.365;
      this.radius = this.sphereR * 0.062;
      this.grads = null;
      return;
    }
    if (this.isHexLike()) {
      let ux = 0;
      let uy = 0;
      for (const { q, r } of g.coordOf) {
        ux = Math.max(ux, Math.abs(Math.sqrt(3) * (q + r / 2)));
        uy = Math.max(uy, Math.abs(1.5 * r));
      }
      this.hexCx = size / 2;
      this.hexCy = size / 2;
      this.hexS = (size * 0.84) / (2 * Math.max(ux, uy));
      this.radius = this.hexS * 0.56;
      this.grads = null;
      return;
    }
    if (this.isIntersection()) {
      const maxN = Math.max(g.rows, g.cols);
      this.cell = size / (maxN + 1.35);
      this.originX = (size - (g.cols - 1) * this.cell) / 2;
      this.originY = (size - (g.rows - 1) * this.cell) / 2;
      this.radius = this.cell * 0.43;
    } else {
      this.margin = size * 0.035;
      const maxN = Math.max(g.rows, g.cols);
      this.cell = (size - this.margin * 2) / maxN;
      this.gridX = (size - g.cols * this.cell) / 2;
      this.gridY = (size - g.rows * this.cell) / 2;
      this.radius = this.cell * 0.4;
    }
    this.grads = null;
  }

  centerOf(cell) {
    const g = this.game;
    if (this.isHexLike()) return this.hexCenter(cell);
    const r = Math.floor(cell / g.cols);
    const c = cell % g.cols;
    if (this.isIntersection()) {
      return {
        x: this.originX + c * this.cell,
        y: this.originY + r * this.cell,
      };
    }
    return {
      x: this.gridX + (c + 0.5) * this.cell,
      y: this.gridY + (r + 0.5) * this.cell,
    };
  }

  hexCenter(cell) {
    const { q, r } = this.game.coordOf[cell];
    return {
      x: this.hexCx + Math.sqrt(3) * (q + r / 2) * this.hexS,
      y: this.hexCy + 1.5 * r * this.hexS,
    };
  }

  quadCenter(quad) {
    const qr = quad >> 1;
    const qc = quad & 1;
    const n = this.game.rows;
    const half = n / 2;
    return {
      x: this.gridX + (qc * half + half / 2) * this.cell,
      y: this.gridY + (qr * half + half / 2) * this.cell,
    };
  }

  pointFromEvent(ev) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  /** Convert a canvas point to { kind, cell?, column?, quad? }. */
  hitTest(x, y) {
    const g = this.game;
    if (!g) return null;
    if (g.type === 'sphere') return this.sphereHitTest(x, y);
    if (this.isHexLike()) return this.hexHitTest(x, y);
    const n = g.rows;
    if (this.isIntersection()) {
      const c = Math.round((x - this.originX) / this.cell);
      const r = Math.round((y - this.originY) / this.cell);
      if (r < 0 || r >= g.rows || c < 0 || c >= g.cols) return null;
      const cx = this.originX + c * this.cell;
      const cy = this.originY + r * this.cell;
      if (Math.hypot(x - cx, y - cy) > this.cell * 0.58) return null;
      const cell = r * g.cols + c;
      if (g.type === 'grow') {
        const moves = this.lastState ? this.lastState.moves : 0;
        if (!g.inActive(cell, moves)) return null;
      }
      return { kind: 'cell', cell };
    }
    if (x < this.gridX || y < this.gridY) return null;
    const c = Math.floor((x - this.gridX) / this.cell);
    const r = Math.floor((y - this.gridY) / this.cell);
    if (r < 0 || r >= g.rows || c < 0 || c >= g.cols) return null;
    if (g.type === 'gravity') {
      return { kind: 'column', column: c, cell: r * g.cols + c };
    }
    if (g.type === 'stack') return { kind: 'cell', cell: r * g.cols + c };
    const cell = r * g.cols + c;
    if (g.valid && !g.valid[cell]) return null;
    const quad = (r < n / 2 ? 0 : 2) + (c < g.cols / 2 ? 0 : 1);
    return { kind: 'cell', cell, quad };
  }

  buildGrads() {
    const ctx = this.ctx;
    const r = this.radius;
    const black = ctx.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.12, 0, 0, r * 1.05);
    black.addColorStop(0, '#8d95a6');
    black.addColorStop(0.35, '#3a4150');
    black.addColorStop(0.75, '#171b24');
    black.addColorStop(1, '#07090d');
    const white = ctx.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.12, 0, 0, r * 1.05);
    white.addColorStop(0, '#ffffff');
    white.addColorStop(0.5, '#eef0f5');
    white.addColorStop(0.85, '#d3d8e2');
    white.addColorStop(1, '#aab2c2');
    const red = ctx.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.12, 0, 0, r * 1.05);
    red.addColorStop(0, '#ffd9c8');
    red.addColorStop(0.34, '#f07b63');
    red.addColorStop(0.76, '#be3733');
    red.addColorStop(1, '#7a1418');
    this.grads = { black, white, red };
  }

  draw(state, view = {}) {
    const g = this.game;
    const ctx = this.ctx;
    if (!g || !state) return;
    this.lastState = state;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.size, this.size);
    if (!this.grads) this.buildGrads();

    this.drawSurface();
    if (g.type === 'sphere') {
      this.drawSphere(state, view);
      return;
    }
    if (this.isHexLike()) this.drawHexCells(state);
    else if (this.isIntersection()) {
      this.drawClassicGrid(state);
      if (g.type === 'custom') this.drawCustomMask(state, view);
    } else this.drawCells();

    if (state.winLine && state.winLine.length) this.drawWinLine(state.winLine);

    // Fog sits above the grid and below stones, so hidden cells are misty
    // while visible stones stay crisp.
    if (g.type === 'fog') this.drawFog(state, view);

    this.drawStones(state, view);

    if (state.winLine && state.winLine.length) this.drawWinRings(state.winLine);
    this.drawLastMarker(state, view);
    if (g.type === 'triple') this.drawTripleHints(state, view);
    if (g.type === 'movable') this.drawMovableHints(state, view);
    this.drawHover(state, view);
    if (g.type === 'spin') this.drawSpinHints(state, view);
    if (g.type === 'wuxing') {
      if (state.phase === 2) this.drawFiveThreat(state);
      this.drawWuxingPhase(state);
    }
    if (this.isIntersection()) this.drawCoords();
  }

  drawSurface() {
    const ctx = this.ctx;
    const size = this.size;
    const classic = this.isIntersection();
    const r = size * 0.024;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 12;
    roundRect(ctx, 1, 1, size - 2, size - 2, r);
    const base = ctx.createLinearGradient(0, 0, size, size);
    if (classic) {
      base.addColorStop(0, '#f5e7ca');
      base.addColorStop(0.48, '#e9d2a7');
      base.addColorStop(1, '#cfad74');
    } else {
      base.addColorStop(0, '#243049');
      base.addColorStop(0.55, '#192338');
      base.addColorStop(1, '#0d1220');
    }
    ctx.fillStyle = base;
    ctx.fill();
    ctx.restore();

    // Inner overlays are clipped to the rounded board.
    ctx.save();
    roundRect(ctx, 1, 1, size - 2, size - 2, r);
    ctx.clip();

    const sheen = ctx.createRadialGradient(
      size * 0.24,
      size * 0.04,
      0,
      size * 0.24,
      size * 0.04,
      size * 0.92,
    );
    if (classic) {
      sheen.addColorStop(0, 'rgba(255, 250, 232, 0.5)');
      sheen.addColorStop(0.45, 'rgba(255, 246, 222, 0.08)');
      sheen.addColorStop(1, 'rgba(255, 246, 222, 0)');
    } else {
      sheen.addColorStop(0, 'rgba(126, 158, 232, 0.16)');
      sheen.addColorStop(0.5, 'rgba(126, 158, 232, 0.03)');
      sheen.addColorStop(1, 'rgba(126, 158, 232, 0)');
    }
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);

    // Faint wood grain keeps the classic board from looking like flat paper.
    if (classic) {
      ctx.save();
      ctx.globalAlpha = 0.05;
      ctx.strokeStyle = '#6e4618';
      ctx.lineWidth = 1;
      for (let i = 0; i < 11; i++) {
        const y = ((i + 0.5) * size) / 11;
        const wobble = Math.sin(i * 1.9) * size * 0.012;
        ctx.beginPath();
        ctx.moveTo(-size * 0.05, y);
        ctx.bezierCurveTo(
          size * 0.33,
          y + wobble,
          size * 0.67,
          y - wobble * 0.7,
          size * 1.05,
          y + wobble * 0.3,
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    const vignette = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.3,
      size / 2,
      size / 2,
      size * 0.74,
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, classic ? 'rgba(92, 58, 16, 0.16)' : 'rgba(0, 0, 0, 0.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    // Double frame: dark outer edge plus a light inner bevel.
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = classic ? 'rgba(104, 68, 24, 0.42)' : 'rgba(130, 152, 200, 0.26)';
    roundRect(ctx, 1, 1, size - 2, size - 2, r);
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.strokeStyle = classic ? 'rgba(255, 252, 240, 0.42)' : 'rgba(255, 255, 255, 0.06)';
    roundRect(ctx, size * 0.012, size * 0.012, size * 0.976, size * 0.976, r * 0.72);
    ctx.stroke();
    ctx.restore();
  }

  drawClassicGrid(state) {
    const ctx = this.ctx;
    const g = this.game;
    const endX = this.originX + (g.cols - 1) * this.cell;
    const endY = this.originY + (g.rows - 1) * this.cell;
    ctx.save();
    ctx.strokeStyle = 'rgba(88, 58, 22, 0.56)';
    ctx.lineWidth = Math.max(1, this.cell * 0.032);
    ctx.beginPath();
    for (let c = 0; c < g.cols; c++) {
      const x = this.originX + c * this.cell;
      ctx.moveTo(x, this.originY);
      ctx.lineTo(x, endY);
    }
    for (let r = 0; r < g.rows; r++) {
      const y = this.originY + r * this.cell;
      ctx.moveTo(this.originX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();

    // Border, lifted off the surface with a soft shadow.
    ctx.save();
    ctx.shadowColor = 'rgba(74, 48, 16, 0.3)';
    ctx.shadowBlur = this.cell * 0.22;
    ctx.strokeStyle = 'rgba(68, 42, 12, 0.86)';
    ctx.lineWidth = Math.max(1.6, this.cell * 0.055);
    ctx.strokeRect(this.originX, this.originY, endX - this.originX, endY - this.originY);
    ctx.restore();

    // Star points (only meaningful on the square boards we ship by default).
    const n = g.rows;
    const stars =
      g.rows === g.cols && n === 15
        ? [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]]
        : g.rows === g.cols && n === 11
          ? [[5, 5]]
          : g.rows === g.cols && n === 7
            ? [[3, 3]]
            : [];
    for (const [r, c] of stars) {
      const x = this.originX + c * this.cell;
      const y = this.originY + r * this.cell;
      ctx.fillStyle = 'rgba(68, 42, 14, 0.9)';
      ctx.beginPath();
      ctx.arc(x, y, this.cell * 0.095, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 248, 226, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y - 0.5, this.cell * 0.115, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    if (g.type === 'grow') this.drawGrowMask(state);
  }

  /** Dim the locked outer rings and outline the current playable square. */
  drawGrowMask(state) {
    const g = this.game;
    if (!state) return;
    const { size, off } = g.activeBounds(state.moves);
    if (size >= g.rows) return;
    const ctx = this.ctx;
    const xLo = this.originX + off * this.cell - this.cell * 0.5;
    const xHi = this.originX + (off + size - 1) * this.cell + this.cell * 0.5;
    const yLo = this.originY + off * this.cell - this.cell * 0.5;
    const yHi = this.originY + (off + size - 1) * this.cell + this.cell * 0.5;

    ctx.save();
    roundRect(ctx, 1, 1, this.size - 2, this.size - 2, this.size * 0.024);
    ctx.clip();
    ctx.fillStyle = 'rgba(18, 13, 7, 0.56)';
    ctx.fillRect(0, 0, this.size, yLo);
    ctx.fillRect(0, yHi, this.size, this.size - yHi);
    ctx.fillRect(0, yLo, xLo, yHi - yLo);
    ctx.fillRect(xHi, yLo, this.size - xHi, yHi - yLo);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(244, 184, 96, 0.52)';
    ctx.lineWidth = Math.max(1.5, this.cell * 0.06);
    ctx.shadowColor = 'rgba(244, 184, 96, 0.5)';
    ctx.shadowBlur = this.cell * 0.5;
    ctx.strokeRect(xLo, yLo, xHi - xLo, yHi - yLo);
    ctx.restore();
  }

  drawCells() {
    const ctx = this.ctx;
    const g = this.game;
    const gx = this.gridX;
    const gy = this.gridY;
    const cell = this.cell;
    const gap = cell * 0.06;
    const rr = cell * 0.16;

    // Quadrant tints for spin make the equal split legible.
    if (g.type === 'spin') {
      const half = g.half;
      ctx.save();
      for (let q = 0; q < 4; q++) {
        const qr = q >> 1;
        const qc = q & 1;
        ctx.fillStyle =
          (qr + qc) % 2 === 0 ? 'rgba(126, 150, 232, 0.055)' : 'rgba(255, 255, 255, 0.016)';
        ctx.fillRect(gx + qc * cell * half, gy + qr * cell * half, cell * half, cell * half);
      }
      ctx.restore();
    }

    // One gradient reused across cells; translating the context gives every
    // well the same top-down depth.
    const well = ctx.createLinearGradient(0, 0, 0, cell);
    well.addColorStop(0, 'rgba(4, 7, 13, 0.55)');
    well.addColorStop(1, 'rgba(42, 52, 78, 0.32)');

    ctx.save();
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const idx = r * g.cols + c;
        if (g.valid && !g.valid[idx]) continue;
        ctx.save();
        ctx.translate(gx + c * cell, gy + r * cell);
        roundRect(ctx, gap, gap, cell - gap * 2, cell - gap * 2, rr);
        ctx.fillStyle = well;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();

    if (g.type === 'spin') {
      const half = g.half;
      ctx.save();
      ctx.strokeStyle = 'rgba(156, 178, 236, 0.36)';
      ctx.lineWidth = Math.max(1.6, cell * 0.055);
      ctx.shadowColor = 'rgba(120, 150, 230, 0.45)';
      ctx.shadowBlur = cell * 0.35;
      ctx.beginPath();
      ctx.moveTo(gx + cell * half, gy);
      ctx.lineTo(gx + cell * half, gy + cell * half * 2);
      ctx.moveTo(gx, gy + cell * half);
      ctx.lineTo(gx + cell * half * 2, gy + cell * half);
      ctx.stroke();
      ctx.restore();
    }

    if (g.type === 'octagon') {
      const c = g.cut * cell;
      const x0 = gx;
      const y0 = gy;
      const x1 = gx + g.cols * cell;
      const y1 = gy + g.rows * cell;
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.42)';
      ctx.lineWidth = Math.max(1.4, cell * 0.055);
      ctx.shadowColor = 'rgba(244, 184, 96, 0.35)';
      ctx.shadowBlur = cell * 0.5;
      ctx.beginPath();
      ctx.moveTo(x0 + c, y0);
      ctx.lineTo(x1 - c, y0);
      ctx.lineTo(x1, y0 + c);
      ctx.lineTo(x1, y1 - c);
      ctx.lineTo(x1 - c, y1);
      ctx.lineTo(x0 + c, y1);
      ctx.lineTo(x0, y1 - c);
      ctx.lineTo(x0, y0 + c);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  stonePosition(cell, view) {
    const { x, y } = this.centerOf(cell);
    const g = this.game;
    let px = x;
    let py = y;
    if (view.anim && view.anim.type === 'spin' && g.type === 'spin') {
      const q = g.quadOf[cell];
      if (q === view.anim.quad) {
        const center = this.quadCenter(q);
        const angle = -view.anim.dir * (Math.PI / 2) * (1 - easeOutCubic(view.anim.t));
        const dx = x - center.x;
        const dy = y - center.y;
        px = center.x + dx * Math.cos(angle) - dy * Math.sin(angle);
        py = center.y + dx * Math.sin(angle) + dy * Math.cos(angle);
      }
    }
    if (view.anim && view.anim.type === 'drop' && view.anim.cell === cell) {
      const start = this.gridY;
      py = start + (y - start) * easeInQuad(view.anim.t);
    }
    return { x: px, y: py };
  }

  drawStone(x, y, r, player, alpha = 1) {
    const ctx = this.ctx;
    const fill =
      player === BLACK ? this.grads.black : player === 2 ? this.grads.white : this.grads.red;
    const rim =
      player === BLACK
        ? 'rgba(180, 195, 220, 0.18)'
        : player === 2
          ? 'rgba(60, 55, 45, 0.4)'
          : 'rgba(255, 206, 190, 0.35)';
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = r * 0.55;
    ctx.shadowOffsetY = r * 0.18;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.strokeStyle = rim;
    ctx.stroke();
    ctx.restore();
  }

  /** Element signet: a glowing rim plus the character on top of a stone. */
  drawElement(x, y, r, attr, player, alpha = 1) {
    if (attr < 0 || attr > 4) return;
    const ctx = this.ctx;
    const color = ELEMENT_COLORS[attr];
    const ring = player === 2 && attr === 3 ? '#6b7689' : color;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ring;
    ctx.lineWidth = Math.max(1.2, r * 0.13);
    ctx.shadowColor = ring;
    ctx.shadowBlur = r * 0.4;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.76, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = player === 2 ? ELEMENT_INK[attr] : color;
    ctx.font = `700 ${Math.round(r * 0.98)}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ELEMENTS[attr], x, y + r * 0.04);
    ctx.restore();
  }

  /** Centre and radius of the top stone of a stack. */
  stackTop(cell, h) {
    const base = this.centerOf(cell);
    const k = Math.max(0, h - 1);
    return {
      x: base.x + k * this.cell * 0.035,
      y: base.y - k * this.cell * 0.18,
      r: this.radius * (1 - k * 0.06),
    };
  }

  drawStacks(state) {
    const g = this.game;
    const max = g.maxStack;
    // Draw layer by layer so higher stones always sit visually on top.
    for (let k = 0; k < max; k++) {
      for (let cell = 0; cell < g.cellCount; cell++) {
        const h = state.heights[cell];
        if (h <= k) continue;
        const color = state.stacks[cell * max + k];
        const base = this.centerOf(cell);
        const x = base.x + k * this.cell * 0.035;
        const y = base.y - k * this.cell * 0.18;
        const r = this.radius * (1 - k * 0.06);
        this.drawStone(x, y, r, color);
      }
    }
    // Small amber pips show how many extra layers are buried.
    const ctx = this.ctx;
    for (let cell = 0; cell < g.cellCount; cell++) {
      const h = state.heights[cell];
      if (h <= 1) continue;
      const top = this.stackTop(cell, h);
      const r = Math.max(1.1, this.radius * 0.1);
      for (let i = 0; i < h - 1; i++) {
        const x = top.x + (i - (h - 2) / 2) * r * 2.8;
        const y = top.y + top.r * 0.66;
        ctxDot(ctx, x, y, r, 'rgba(244, 184, 96, 0.92)');
      }
    }
  }

  drawStones(state, view) {
    const g = this.game;
    if (g.type === 'stack') {
      this.drawStacks(state);
      return;
    }
    const board = state.board;
    const fog = g.type === 'fog' && state.winner === 0;
    const wuxing = g.type === 'wuxing';
    const side = view.humanSide ?? state.side;
    for (let i = 0; i < board.length; i++) {
      const v = board[i];
      if (v === 0) continue;
      if (fog && !g.isVisible(state, side, i)) continue;
      const { x, y } = this.stonePosition(i, view);
      this.drawStone(x, y, this.radius, v);
      if (wuxing && state.attr && state.attr[i] >= 0) {
        this.drawElement(x, y, this.radius, state.attr[i], v);
      }
    }
  }

  drawFog(state, view) {
    const g = this.game;
    if (state.winner !== 0) return; // terminal positions reveal everything
    const side = view.humanSide ?? state.side;
    const ctx = this.ctx;
    const r = this.cell * 0.86;
    ctx.save();
    for (let cell = 0; cell < g.cellCount; cell++) {
      if (g.isVisible(state, side, cell)) continue;
      const { x, y } = this.centerOf(cell);
      const grad = ctx.createRadialGradient(x, y, this.cell * 0.12, x, y, r);
      grad.addColorStop(0, 'rgba(13, 18, 29, 0.95)');
      grad.addColorStop(0.7, 'rgba(9, 13, 22, 0.9)');
      grad.addColorStop(1, 'rgba(9, 13, 22, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Translucent frame around the current vision square.
    const center = side === 1 ? state.lastB : state.lastW;
    if (center >= 0) {
      const { x, y } = this.centerOf(center);
      const half = (g.fogRadius + 0.5) * this.cell;
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(x - half, y - half, half * 2, half * 2);
      ctx.restore();
    }
  }

  drawWinLine(winLine) {
    const ctx = this.ctx;
    const g = this.game;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 200, 100, 0.62)';
    ctx.lineWidth = this.radius * 1.15;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255, 180, 60, 0.95)';
    ctx.shadowBlur = this.radius * 1.8;
    ctx.beginPath();
    if (g.type === 'stack' && this.lastState) {
      for (let i = 0; i < winLine.length; i++) {
        const top = this.stackTop(winLine[i], this.lastState.heights[winLine[i]]);
        if (i === 0) ctx.moveTo(top.x, top.y);
        else ctx.lineTo(top.x, top.y);
      }
    } else if (g.type === 'octagon') {
      // Reflected wins bend at a cut corner, so follow every cell.
      for (let i = 0; i < winLine.length; i++) {
        const p = this.centerOf(winLine[i]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    } else {
      const a = this.centerOf(winLine[0]);
      const b = this.centerOf(winLine[winLine.length - 1]);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawWinRings(winLine) {
    const ctx = this.ctx;
    const g = this.game;
    ctx.save();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = Math.max(2, this.radius * 0.16);
    ctx.shadowColor = 'rgba(255, 186, 70, 0.75)';
    ctx.shadowBlur = this.radius * 0.9;
    for (const cell of winLine) {
      let pos;
      let r = this.radius * 0.95;
      if (g.type === 'stack' && this.lastState) {
        pos = this.stackTop(cell, this.lastState.heights[cell]);
        r = pos.r * 0.95;
      } else {
        pos = this.centerOf(cell);
      }
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawLastMarker(state, view) {
    if (state.winner === DRAW) return;
    if (state.lastMove < 0) return;
    if (view.anim) return; // marker would be out of place mid-animation
    if (state.winLine && state.winLine.length) return;
    let cell = state.lastMove;
    if (this.game.type === 'spin' && state.lastSpin) {
      const { quad, dir } = state.lastSpin;
      if (this.game.quadOf[cell] === quad) {
        const map = dir === 1 ? this.game.rotCW[quad] : this.game.rotCCW[quad];
        cell = map[cell];
      }
    }
    const g = this.game;
    if (g.type === 'fog' && state.winner === 0) {
      const side = view.humanSide ?? state.side;
      if (!g.isVisible(state, side, cell)) return;
    }
    if (g.type === 'stack') {
      const top = this.stackTop(cell, state.heights[cell]);
      ctxDot(this.ctx, top.x, top.y, top.r * 0.16, ACCENT);
      return;
    }
    if (g.type === 'movable' && state.lastFrom >= 0) {
      const a = this.centerOf(state.lastFrom);
      const b = this.centerOf(cell);
      this.drawArrow(a, b);
    }
    const { x, y } = this.centerOf(cell);
    ctxDot(this.ctx, x, y, this.radius * 0.16, ACCENT);
  }

  drawArrow(a, b) {
    const ctx = this.ctx;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const head = Math.max(6, this.radius * 0.46);
    const sx = a.x + Math.cos(ang) * this.radius * 0.55;
    const sy = a.y + Math.sin(ang) * this.radius * 0.55;
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 184, 96, 0.78)';
    ctx.lineWidth = Math.max(1.4, this.radius * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(ang - 0.42) * head, b.y - Math.sin(ang - 0.42) * head);
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(ang + 0.42) * head, b.y - Math.sin(ang + 0.42) * head);
    ctx.stroke();
    ctx.restore();
  }

  /** Selection ring plus every reachable point for the movable variant. */
  drawMovableHints(state, view) {
    if (view.selection == null) return;
    const ctx = this.ctx;
    const from = this.centerOf(view.selection);
    ctx.save();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = Math.max(2, this.radius * 0.13);
    ctx.shadowColor = 'rgba(255, 186, 70, 0.8)';
    ctx.shadowBlur = this.radius * 0.9;
    ctx.beginPath();
    ctx.arc(from.x, from.y, this.radius * 1.22, 0, TAU);
    ctx.stroke();
    ctx.restore();

    for (const cell of view.selectedDests || []) {
      const { x, y } = this.centerOf(cell);
      ctx.save();
      ctx.fillStyle = 'rgba(244, 184, 96, 0.18)';
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.88)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, this.radius * 0.36, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    void state;
  }

  /** Encirclement: ring both completion points and name the defender. */
  drawTripleHints(state, view) {
    const enc = state.enc;
    if (!enc) {
      // Before the first stone, mark the ring around the centre: black must
      // open there (the centre itself is not a legal first move).
      if (state.moves === 0) {
        const ctx = this.ctx;
        const s = this.hexS;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = Math.max(1.4, s * 0.08);
        ctx.strokeStyle = 'rgba(244, 184, 96, 0.55)';
        for (const cell of this.game.ring) {
          const { x, y } = this.hexCenter(cell);
          ctx.beginPath();
          ctx.arc(x, y, s * 0.52, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
      }
      void view;
      return;
    }
    const ctx = this.ctx;
    const s = this.hexS;
    for (const end of enc.ends) {
      const { x, y } = this.hexCenter(end);
      const blocked = enc.blocked.includes(end);
      ctx.save();
      ctx.setLineDash(blocked ? [] : [5, 4]);
      ctx.lineWidth = Math.max(1.6, s * 0.09);
      ctx.strokeStyle = blocked ? 'rgba(244, 184, 96, 0.24)' : ACCENT;
      if (!blocked) {
        ctx.shadowColor = 'rgba(255, 186, 70, 0.9)';
        ctx.shadowBlur = s * 0.7;
      }
      ctx.beginPath();
      ctx.arc(x, y, s * 0.66, 0, TAU);
      ctx.stroke();
      if (!blocked) {
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(244, 184, 96, 0.92)';
        ctx.beginPath();
        ctx.arc(x, y, s * 0.13, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    const label = `合围 · ${this.game.sideName(state.side)}封堵`;
    const fs = Math.max(10, this.size * 0.024);
    ctx.save();
    ctx.font = `600 ${fs}px ${MONO}`;
    const tw = ctx.measureText(label).width;
    const padX = fs * 0.7;
    const padY = fs * 0.45;
    const bw = tw + padX * 2;
    const bh = fs + padY * 2;
    const bx = this.size / 2 - bw / 2;
    const by = this.size * 0.045;
    roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = 'rgba(8, 12, 21, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 184, 96, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, this.size / 2, by + bh / 2 + 0.5);
    ctx.restore();
    void view;
  }

  /**
   * A plain five is not a win yet: mark the line in red and name the breaker
   * until the break turn resolves.
   */
  drawFiveThreat(state) {
    const five = state.fiveLine;
    if (!five || five.length < 2) return;
    const ctx = this.ctx;
    const a = this.centerOf(five[0]);
    const b = this.centerOf(five[five.length - 1]);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 108, 92, 0.5)';
    ctx.lineWidth = this.radius * 1.05;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255, 88, 68, 0.8)';
    ctx.shadowBlur = this.radius * 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 128, 108, 0.95)';
    ctx.lineWidth = Math.max(1.6, this.radius * 0.14);
    ctx.setLineDash([4, 3]);
    for (const cell of five) {
      const { x, y } = this.centerOf(cell);
      ctx.beginPath();
      ctx.arc(x, y, this.radius * 1.02, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Banner for the break turn (red) and the three-star bonus (amber). */
  drawWuxingPhase(state) {
    let label = null;
    let color = ACCENT;
    let glow = 'rgba(255, 186, 70, 0.9)';
    if (state.phase === 2) {
      label = `破线 · ${this.game.sideName(state.side)}须移除五连子或反杀`;
      color = 'rgba(255, 150, 128, 0.95)';
      glow = 'rgba(255, 100, 80, 0.9)';
    } else if (state.phase === 1) {
      label = `三连星 · ${this.game.sideName(state.side)}额外落子`;
    }
    if (!label) return;
    const ctx = this.ctx;
    const fs = Math.max(10, this.size * 0.024);
    ctx.save();
    ctx.font = `600 ${fs}px ${MONO}`;
    const tw = ctx.measureText(label).width;
    const padX = fs * 0.7;
    const padY = fs * 0.45;
    const bw = tw + padX * 2;
    const bh = fs + padY * 2;
    const bx = this.size / 2 - bw / 2;
    const by = this.size * 0.045;
    roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = 'rgba(8, 12, 21, 0.78)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.shadowColor = glow;
    ctx.shadowBlur = fs * 0.8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, this.size / 2, by + bh / 2 + 0.5);
    ctx.restore();
  }

  /**
   * Punch out the cells the player removed. Playable points keep the normal
   * wooden intersection look (a small pip, never a filled disc) so they can
   * never be mistaken for stones; only the holes get dark fills.
   */
  drawCustomMask(state, view) {
    const g = this.game;
    const ctx = this.ctx;
    for (let cell = 0; cell < g.cellCount; cell++) {
      const { x, y } = this.centerOf(cell);
      ctx.save();
      if (g.active[cell]) {
        if (view.editing) {
          ctx.beginPath();
          ctx.arc(x, y, this.cell * 0.36, 0, TAU);
          ctx.strokeStyle = 'rgba(168, 110, 34, 0.34)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, y, this.cell * 0.05, 0, TAU);
        ctx.fillStyle = 'rgba(68, 42, 14, 0.4)';
        ctx.fill();
      } else {
        const r = this.cell * 0.3;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fillStyle = 'rgba(26, 16, 6, 0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(12, 7, 2, 0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // A soft top inner shadow sells the "punched hole" reading.
        ctx.beginPath();
        ctx.arc(x, y - r * 0.12, r * 0.72, Math.PI * 1.08, Math.PI * 1.92);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.lineWidth = r * 0.28;
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!view.editing || view.hoverCell == null) return;
    const cell = view.hoverCell;
    if (cell < 0 || cell >= g.cellCount) return;
    const { x, y } = this.centerOf(cell);
    const on = !!g.active[cell];
    ctx.save();
    ctx.strokeStyle = on ? 'rgba(255, 150, 90, 0.95)' : ACCENT;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(x, y, this.cell * 0.43, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - this.cell * 0.16, y);
    ctx.lineTo(x + this.cell * 0.16, y);
    if (!on) {
      ctx.moveTo(x, y - this.cell * 0.16);
      ctx.lineTo(x, y + this.cell * 0.16);
    }
    ctx.stroke();
    ctx.restore();
    void state;
  }

  drawHover(state, view) {
    const g = this.game;
    const ctx = this.ctx;
    if (state.winner !== 0) return;
    if (view.editing) return; // the custom editor paints its own cursor
    const humanTurn = view.humanTurn !== false;
    if (!humanTurn) return;

    if (g.type === 'movable') {
      const cell = view.hoverCell;
      if (cell == null) return;
      if (state.board[cell] === 0) {
        const isDest = view.selection != null && (view.selectedDests || []).includes(cell);
        if (view.selection != null && !isDest) return;
        if (view.selection == null && state.stock[state.side] <= 0) return;
        const { x, y } = this.centerOf(cell);
        this.drawStone(x, y, this.radius, state.side, 0.3);
      } else if (state.board[cell] === state.side && view.selection == null) {
        const { x, y } = this.centerOf(cell);
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 184, 96, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, this.radius * 1.2, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    if (g.type === 'custom') {
      const cell = view.hoverCell;
      if (cell == null || !g.active[cell] || state.board[cell] !== 0) return;
      const { x, y } = this.centerOf(cell);
      this.drawStone(x, y, this.radius, state.side, 0.38);
      return;
    }

    if (g.type === 'wuxing') {
      const cell = view.hoverCell;
      if (cell == null || state.board[cell] !== 0) return;
      const attr = view.selectedAttr;
      if (attr == null || attr < 0) return;
      const { x, y } = this.centerOf(cell);
      this.drawStone(x, y, this.radius, state.side, 0.42);
      this.drawElement(x, y, this.radius, attr, state.side, 0.55);
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(x, y, this.radius * 1.22, 0, TAU);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (this.isIntersection()) {
      const cell = view.hoverCell;
      if (cell == null || state.board[cell] !== 0) return;
      const { x, y } = this.centerOf(cell);
      this.drawStone(x, y, this.radius, state.side, 0.38);
    } else if (g.type === 'stack') {
      const cell = view.hoverCell;
      if (cell == null || state.heights[cell] >= g.maxStack) return;
      const h = state.heights[cell];
      const base = this.centerOf(cell);
      const x = base.x + h * this.cell * 0.035;
      const y = base.y - h * this.cell * 0.18;
      const r = this.radius * (1 - h * 0.06);
      this.drawStone(x, y, r, state.side, 0.38);
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(base.x, base.y, this.cell * 0.34, 0, TAU);
      ctx.stroke();
      ctx.restore();
    } else if (g.type === 'gravity') {
      const col = view.hoverColumn;
      if (col == null || state.heights[col] >= g.rows) return;
      const cell = g.dropCell(state, col);
      const { x, y } = this.centerOf(cell);
      // Column highlight
      ctx.save();
      ctx.fillStyle = 'rgba(244, 184, 96, 0.08)';
      ctx.fillRect(
        this.gridX + col * this.cell,
        this.gridY,
        this.cell,
        this.cell * g.rows
      );
      ctx.restore();
      this.drawStone(x, y, this.radius, state.side, 0.4);
    } else if (g.type === 'hex' || g.type === 'triple' || g.type === 'octagon') {
      const cell = view.hoverCell;
      if (cell == null || state.board[cell] !== 0) return;
      if (g.valid && !g.valid[cell]) return;
      const { x, y } = this.centerOf(cell);
      this.drawStone(x, y, this.radius, state.side, 0.38);
    } else if (g.type === 'spin') {
      if (view.pendingCell == null) {
        const cell = view.hoverCell;
        if (cell != null && state.board[cell] === 0) {
          const { x, y } = this.centerOf(cell);
          this.drawStone(x, y, this.radius, state.side, 0.35);
        }
      } else {
        const { x, y } = this.centerOf(view.pendingCell);
        this.drawStone(x, y, this.radius, state.side, 0.75);
        ctx.save();
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(x, y, this.radius * 1.25, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  drawSpinHints(state, view) {
    const g = this.game;
    if (view.pendingCell == null) return;
    const ctx = this.ctx;
    const quads = g.rotationOptions(state, view.pendingCell);
    const cell3 = this.cell * g.half;
    for (const q of quads) {
      const qr = q >> 1;
      const qc = q & 1;
      const x = this.gridX + qc * cell3;
      const y = this.gridY + qr * cell3;
      const hot = view.hoverQuad === q;
      ctx.save();
      ctx.fillStyle = hot ? 'rgba(244, 184, 96, 0.18)' : 'rgba(244, 184, 96, 0.07)';
      ctx.fillRect(x, y, cell3, cell3);
      ctx.strokeStyle = hot ? ACCENT : 'rgba(244, 184, 96, 0.45)';
      ctx.lineWidth = hot ? 2.5 : 1.5;
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(x + 2, y + 2, cell3 - 4, cell3 - 4);
      ctx.restore();
    }

    // Rotation arrow only for the quadrant under the cursor; the others keep a
    // tint and a small label so the choice stays readable without clutter.
    // Labels sit in a translucent pill: cube centers can be covered by stones.
    for (const q of quads) {
      const center = this.quadCenter(q);
      const fs = Math.max(10, this.cell * 0.26);
      const label = `Q${q + 1}`;
      ctx.save();
      ctx.font = `600 ${fs}px ${MONO}`;
      const tw = ctx.measureText(label).width;
      const padX = fs * 0.62;
      const padY = fs * 0.4;
      const bw = tw + padX * 2;
      const bh = fs + padY * 2;
      const bx = center.x - bw / 2;
      const by = center.y + this.cell * 0.95 - bh / 2;
      roundRect(ctx, bx, by, bw, bh, bh / 2);
      ctx.fillStyle = 'rgba(8, 12, 21, 0.66)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = ACCENT_SOFT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, center.x, by + bh / 2 + 0.5);
      ctx.restore();
    }
    if (view.hoverQuad != null && quads.includes(view.hoverQuad)) {
      const center = this.quadCenter(view.hoverQuad);
      this.drawRotateGlyph(center.x, center.y - this.cell * 0.1, this.cell * 0.5, view.spinDir || 1, ACCENT);
    }
  }

  drawRotateGlyph(x, y, r, dir, color) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.lineCap = 'round';
    const start = -Math.PI * 0.75;
    const end = Math.PI * 0.55;
    ctx.beginPath();
    if (dir === 1) ctx.arc(0, 0, r, start, end);
    else ctx.arc(0, 0, r, -start, -end, true);
    ctx.stroke();
    const tip = dir === 1 ? end : -end;
    const tx = Math.cos(tip) * r;
    const ty = Math.sin(tip) * r;
    const tangent = tip + (dir === 1 ? Math.PI / 2 : -Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - Math.cos(tangent - 0.42) * r * 0.42, ty - Math.sin(tangent - 0.42) * r * 0.42);
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - Math.cos(tangent + 0.42) * r * 0.42, ty - Math.sin(tangent + 0.42) * r * 0.42);
    ctx.stroke();
    ctx.restore();
  }

  /* ------------------------------ hex board ----------------------------- */

  hexPath(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  hexHitTest(x, y) {
    const g = this.game;
    let best = null;
    let bestD = this.hexS * 0.95;
    for (let cell = 0; cell < g.cellCount; cell++) {
      const p = this.hexCenter(cell);
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bestD) {
        bestD = d;
        best = cell;
      }
    }
    return best == null ? null : { kind: 'cell', cell: best };
  }

  drawHexCells() {
    const ctx = this.ctx;
    const g = this.game;
    const s = this.hexS;
    const well = ctx.createLinearGradient(0, -s, 0, s);
    well.addColorStop(0, 'rgba(4, 7, 13, 0.6)');
    well.addColorStop(1, 'rgba(42, 52, 78, 0.36)');

    ctx.save();
    for (let cell = 0; cell < g.cellCount; cell++) {
      const { x, y } = this.hexCenter(cell);
      this.hexPath(ctx, x, y, s * 0.92);
      ctx.fillStyle = well;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(126, 150, 232, 0.08)';
      this.hexPath(ctx, x, y, s * 0.84);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ----------------------------- sphere board ---------------------------- */

  rotateSphere(dx, dy) {
    this.sphereYaw += dx * 0.008;
    this.spherePitch = Math.max(-1.15, Math.min(1.15, this.spherePitch + dy * 0.007));
  }

  projectLatLon(lat, lon) {
    const cp = Math.cos(this.spherePitch);
    const sp = Math.sin(this.spherePitch);
    const cl = Math.cos(lat);
    const x3 = cl * Math.sin(lon + this.sphereYaw);
    const y3 = Math.sin(lat);
    const z3 = cl * Math.cos(lon + this.sphereYaw);
    const y2 = y3 * cp - z3 * sp;
    const z2 = y3 * sp + z3 * cp;
    return {
      x: this.sphereCx + x3 * this.sphereR,
      y: this.sphereCy - y2 * this.sphereR,
      z: z2,
    };
  }

  sphereLat(row) {
    const span = 1.18;
    if (this.game.rows <= 1) return 0;
    // Row 0 is the north ring (it is the ring adjacent to poleN in the rules),
    // so it must project near the top of the globe.
    return span - (row / (this.game.rows - 1)) * span * 2;
  }

  projectSphere(cell) {
    const g = this.game;
    if (cell === g.poleN) return this.projectLatLon(Math.PI / 2, 0);
    if (cell === g.poleS) return this.projectLatLon(-Math.PI / 2, 0);
    const r = Math.floor(cell / g.cols);
    const c = cell % g.cols;
    return this.projectLatLon(this.sphereLat(r), (c / g.cols) * TAU);
  }

  sphereHitTest(x, y) {
    const g = this.game;
    let best = null;
    let bestD = Math.max(14, this.radius * 1.7);
    for (let cell = 0; cell < g.cellCount; cell++) {
      const p = this.projectSphere(cell);
      if (p.z <= 0.04) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bestD) {
        bestD = d;
        best = cell;
      }
    }
    return best == null ? null : { kind: 'cell', cell: best };
  }

  strokeSphereLine(points) {
    const ctx = this.ctx;
    const front = [];
    const back = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const seg = [a, b];
      if (a.z + b.z >= 0) front.push(seg);
      else back.push(seg);
    }
    const paint = (segs, alpha) => {
      if (!segs.length) return;
      ctx.beginPath();
      for (const [a, b] of segs) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.strokeStyle = `rgba(150, 180, 240, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    paint(back, 0.07);
    paint(front, 0.32);
  }

  drawSphereGrid() {
    const g = this.game;
    const steps = 72;
    for (let r = 0; r < g.rows; r++) {
      const lat = this.sphereLat(r);
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        pts.push(this.projectLatLon(lat, (i / steps) * TAU));
      }
      this.strokeSphereLine(pts);
    }
    for (let c = 0; c < g.cols; c++) {
      const lon = (c / g.cols) * TAU;
      const pts = [];
      for (let i = 0; i <= steps / 2; i++) {
        pts.push(this.projectLatLon(-Math.PI / 2 + (i / (steps / 2)) * Math.PI, lon));
      }
      this.strokeSphereLine(pts);
    }
  }

  drawSphere(state, view) {
    const ctx = this.ctx;
    const g = this.game;
    const { sphereCx: cx, sphereCy: cy, sphereR: R } = this;

    const glow = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 1.3);
    glow.addColorStop(0, 'rgba(104, 146, 224, 0.22)');
    glow.addColorStop(0.62, 'rgba(74, 110, 180, 0.08)');
    glow.addColorStop(1, 'rgba(40, 60, 110, 0)');
    ctx.save();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.3, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    const globe = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.08, cx, cy, R);
    globe.addColorStop(0, '#233455');
    globe.addColorStop(0.45, '#141f34');
    globe.addColorStop(1, '#080d18');
    ctx.fillStyle = globe;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(136, 166, 226, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.clip();
    this.drawSphereGrid();
    ctx.restore();

    // Dashed sockets on the two empty poles: they are real cells, just not on
    // a latitude ring, so they need a hint that they can be played.
    ctx.save();
    for (const pole of [g.poleN, g.poleS]) {
      if (state.board[pole] !== 0) continue;
      const p = this.projectSphere(pole);
      if (p.z <= 0.08) continue;
      const pr = this.radius * (0.55 + 0.45 * p.z);
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3.2, 3.2]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    // Front stones only: the globe is opaque, so the back is hidden.
    const stones = [];
    for (let cell = 0; cell < g.cellCount; cell++) {
      if (state.board[cell] === 0) continue;
      const p = this.projectSphere(cell);
      if (p.z <= 0.08) continue;
      stones.push({ cell, ...p });
    }
    stones.sort((a, b) => a.z - b.z);
    for (const s of stones) {
      const r = this.radius * (0.55 + 0.45 * s.z);
      this.drawStone(s.x, s.y, r, state.board[s.cell], 0.5 + 0.5 * s.z);
    }

    if (state.winLine && state.winLine.length > 1) this.drawSphereWinLine(state.winLine, view);

    if (state.lastMove >= 0 && !view.anim && !(state.winLine && state.winLine.length)) {
      const p = this.projectSphere(state.lastMove);
      if (p.z > 0.08) {
        ctxDot(this.ctx, p.x, p.y, this.radius * 0.18, ACCENT);
      }
    }

    if (view.hoverCell != null && state.winner === 0 && state.board[view.hoverCell] === 0) {
      const p = this.projectSphere(view.hoverCell);
      if (p.z > 0.08) {
        const r = this.radius * (0.55 + 0.45 * p.z);
        this.drawStone(p.x, p.y, r, state.side, 0.4);
      }
    }
  }

  drawSphereWinLine(winLine, view) {
    const ctx = this.ctx;
    const pts = winLine.map((cell) => this.projectSphere(cell));
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const z = (a.z + b.z) / 2;
      if (z < 0.02) continue;
      ctx.strokeStyle = `rgba(255, 200, 100, ${0.35 + 0.3 * z})`;
      ctx.lineWidth = this.radius * 1.05;
      ctx.shadowColor = 'rgba(255, 180, 60, 0.8)';
      ctx.shadowBlur = this.radius * 1.4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (const p of pts) {
      if (p.z < 0.02) continue;
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = Math.max(2, this.radius * 0.16);
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.radius * 0.9, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    void view;
  }

  drawCoords() {
    const ctx = this.ctx;
    const g = this.game;
    ctx.save();
    ctx.fillStyle = 'rgba(78, 52, 20, 0.7)';
    ctx.font = `600 ${Math.max(9, this.cell * 0.4)}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const below = this.originY + (g.rows - 1) * this.cell + this.cell * 0.78;
    const left = this.originX - this.cell * 0.78;
    for (let c = 0; c < g.cols; c++) {
      ctx.fillText(String.fromCharCode(65 + c), this.originX + c * this.cell, below);
    }
    for (let r = 0; r < g.rows; r++) {
      ctx.fillText(String(r + 1), left, this.originY + r * this.cell);
    }
    ctx.restore();
  }
}

function ctxDot(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}
