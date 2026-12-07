import { BLACK, DRAW } from '../core/game.js';

const TAU = Math.PI * 2;
const SANS = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
const MONO = '"JetBrains Mono", "SFMono-Regular", Consolas, monospace';
const ACCENT = '#f4b860';
const ACCENT_SOFT = 'rgba(244, 184, 96, 0.85)';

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
    this.margin = 12;
    this.radius = 13;
    this.grads = null;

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

  computeGeometry() {
    const g = this.game;
    if (!g) return;
    const size = this.size;
    if (g.type === 'classic') {
      const n = g.rows;
      this.cell = size / (n + 1.35);
      this.origin = (size - (n - 1) * this.cell) / 2;
      this.radius = this.cell * 0.43;
    } else {
      this.margin = size * 0.035;
      this.cell = (size - this.margin * 2) / g.rows;
      this.radius = this.cell * 0.4;
    }
    this.grads = null;
  }

  centerOf(cell) {
    const g = this.game;
    const r = Math.floor(cell / g.cols);
    const c = cell % g.cols;
    if (g.type === 'classic') {
      return {
        x: this.origin + c * this.cell,
        y: this.origin + r * this.cell,
      };
    }
    return {
      x: this.margin + (c + 0.5) * this.cell,
      y: this.margin + (r + 0.5) * this.cell,
    };
  }

  quadCenter(quad) {
    const qr = quad >> 1;
    const qc = quad & 1;
    const n = this.game.rows;
    const half = n / 2;
    return {
      x: this.margin + (qc * half + half / 2) * this.cell,
      y: this.margin + (qr * half + half / 2) * this.cell,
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
    const n = g.rows;
    if (g.type === 'classic') {
      const c = Math.round((x - this.origin) / this.cell);
      const r = Math.round((y - this.origin) / this.cell);
      if (r < 0 || r >= n || c < 0 || c >= g.cols) return null;
      const cx = this.origin + c * this.cell;
      const cy = this.origin + r * this.cell;
      if (Math.hypot(x - cx, y - cy) > this.cell * 0.58) return null;
      return { kind: 'cell', cell: r * g.cols + c };
    }
    if (x < this.margin || y < this.margin) return null;
    const c = Math.floor((x - this.margin) / this.cell);
    const r = Math.floor((y - this.margin) / this.cell);
    if (r < 0 || r >= n || c < 0 || c >= g.cols) return null;
    if (g.type === 'gravity') {
      return { kind: 'column', column: c, cell: r * g.cols + c };
    }
    const quad = (r < n / 2 ? 0 : 2) + (c < g.cols / 2 ? 0 : 1);
    return { kind: 'cell', cell: r * g.cols + c, quad };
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
    this.grads = { black, white };
  }

  draw(state, view = {}) {
    const g = this.game;
    const ctx = this.ctx;
    if (!g || !state) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.size, this.size);
    if (!this.grads) this.buildGrads();

    this.drawSurface();
    if (g.type === 'classic') this.drawClassicGrid();
    else this.drawCells();

    if (state.winLine && state.winLine.length) this.drawWinLine(state.winLine);

    this.drawStones(state, view);

    if (state.winLine && state.winLine.length) this.drawWinRings(state.winLine);
    this.drawLastMarker(state, view);
    this.drawHover(state, view);
    if (g.type === 'spin') this.drawSpinHints(state, view);
    if (g.type === 'classic') this.drawCoords();
  }

  drawSurface() {
    const ctx = this.ctx;
    const size = this.size;
    const classic = this.game.type === 'classic';
    const grad = ctx.createLinearGradient(0, 0, size, size);
    if (classic) {
      grad.addColorStop(0, '#f1e0bd');
      grad.addColorStop(0.55, '#e5cda0');
      grad.addColorStop(1, '#d5b782');
    } else {
      grad.addColorStop(0, '#222b41');
      grad.addColorStop(0.6, '#1a2235');
      grad.addColorStop(1, '#131826');
    }
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    roundRect(ctx, 1, 1, size - 2, size - 2, size * 0.022);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = classic ? 'rgba(96, 62, 20, 0.35)' : 'rgba(130, 152, 200, 0.28)';
    roundRect(ctx, 1, 1, size - 2, size - 2, size * 0.022);
    ctx.stroke();
  }

  drawClassicGrid() {
    const ctx = this.ctx;
    const g = this.game;
    const n = g.rows;
    const end = this.origin + (n - 1) * this.cell;
    ctx.save();
    ctx.strokeStyle = 'rgba(94, 64, 28, 0.62)';
    ctx.lineWidth = Math.max(1, this.cell * 0.035);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = this.origin + i * this.cell;
      ctx.moveTo(this.origin, p);
      ctx.lineTo(end, p);
      ctx.moveTo(p, this.origin);
      ctx.lineTo(p, end);
    }
    ctx.stroke();

    // Border
    ctx.strokeStyle = 'rgba(74, 48, 16, 0.75)';
    ctx.lineWidth = Math.max(1.5, this.cell * 0.05);
    ctx.strokeRect(this.origin, this.origin, end - this.origin, end - this.origin);

    // Star points
    const stars =
      n === 15
        ? [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]]
        : n === 7
          ? [[3, 3]]
          : [];
    ctx.fillStyle = 'rgba(74, 48, 16, 0.85)';
    for (const [r, c] of stars) {
      ctx.beginPath();
      ctx.arc(this.origin + c * this.cell, this.origin + r * this.cell, this.cell * 0.1, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  drawCells() {
    const ctx = this.ctx;
    const g = this.game;
    const n = g.rows;
    const m = this.margin;
    const cell = this.cell;

    // Quadrant tints for spin make the 3x3 split legible.
    if (g.type === 'spin') {
      ctx.save();
      for (let q = 0; q < 4; q++) {
        const qr = q >> 1;
        const qc = q & 1;
        ctx.fillStyle = (qr + qc) % 2 === 0 ? 'rgba(120, 150, 230, 0.045)' : 'rgba(255, 255, 255, 0.018)';
        ctx.fillRect(m + qc * cell * 3, m + qr * cell * 3, cell * 3, cell * 3);
      }
      ctx.restore();
    }

    ctx.save();
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < g.cols; c++) {
        const x = m + c * cell;
        const y = m + r * cell;
        const gap = cell * 0.055;
        roundRect(ctx, x + gap, y + gap, cell - gap * 2, cell - gap * 2, cell * 0.14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.032)';
        ctx.fill();
      }
    }
    ctx.restore();

    if (g.type === 'spin') {
      ctx.save();
      ctx.strokeStyle = 'rgba(146, 168, 224, 0.4)';
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.beginPath();
      ctx.moveTo(m + cell * 3, m);
      ctx.lineTo(m + cell * 3, m + cell * 6);
      ctx.moveTo(m, m + cell * 3);
      ctx.lineTo(m + cell * 6, m + cell * 3);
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
      const start = this.margin;
      py = start + (y - start) * easeInQuad(view.anim.t);
    }
    return { x: px, y: py };
  }

  drawStone(x, y, r, player, alpha = 1) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = player === BLACK ? this.grads.black : this.grads.white;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = r * 0.55;
    ctx.shadowOffsetY = r * 0.18;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.strokeStyle = player === BLACK ? 'rgba(180, 195, 220, 0.18)' : 'rgba(60, 55, 45, 0.4)';
    ctx.stroke();
    ctx.restore();
  }

  drawStones(state, view) {
    const g = this.game;
    const board = state.board;
    for (let i = 0; i < board.length; i++) {
      const v = board[i];
      if (v === 0) continue;
      const { x, y } = this.stonePosition(i, view);
      this.drawStone(x, y, this.radius, v);
    }
  }

  drawWinLine(winLine) {
    const ctx = this.ctx;
    const a = this.centerOf(winLine[0]);
    const b = this.centerOf(winLine[winLine.length - 1]);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 196, 92, 0.55)';
    ctx.lineWidth = this.radius * 1.15;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255, 180, 60, 0.9)';
    ctx.shadowBlur = this.radius * 1.6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  drawWinRings(winLine) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = Math.max(2, this.radius * 0.14);
    for (const cell of winLine) {
      const { x, y } = this.centerOf(cell);
      ctx.beginPath();
      ctx.arc(x, y, this.radius * 0.95, 0, TAU);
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
    const { x, y } = this.centerOf(cell);
    ctxDot(this.ctx, x, y, this.radius * 0.16, ACCENT);
  }

  drawHover(state, view) {
    const g = this.game;
    const ctx = this.ctx;
    if (state.winner !== 0) return;
    const humanTurn = view.humanTurn !== false;
    if (!humanTurn) return;

    if (g.type === 'classic') {
      const cell = view.hoverCell;
      if (cell == null || state.board[cell] !== 0) return;
      const { x, y } = this.centerOf(cell);
      this.drawStone(x, y, this.radius, state.side, 0.38);
    } else if (g.type === 'gravity') {
      const col = view.hoverColumn;
      if (col == null || state.heights[col] >= g.rows) return;
      const cell = g.dropCell(state, col);
      const { x, y } = this.centerOf(cell);
      // Column highlight
      ctx.save();
      ctx.fillStyle = 'rgba(244, 184, 96, 0.08)';
      ctx.fillRect(this.margin + col * this.cell, this.margin, this.cell, this.cell * g.rows);
      ctx.restore();
      this.drawStone(x, y, this.radius, state.side, 0.4);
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
    const cell3 = this.cell * 3;
    for (const q of quads) {
      const qr = q >> 1;
      const qc = q & 1;
      const x = this.margin + qc * cell3;
      const y = this.margin + qr * cell3;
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
    for (const q of quads) {
      const center = this.quadCenter(q);
      ctx.save();
      ctx.font = `600 ${Math.max(10, this.cell * 0.26)}px ${MONO}`;
      ctx.fillStyle = ACCENT_SOFT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Q${q + 1}`, center.x, center.y + this.cell * 0.95);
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

  drawCoords() {
    const ctx = this.ctx;
    const g = this.game;
    const n = g.rows;
    ctx.save();
    ctx.fillStyle = 'rgba(82, 56, 24, 0.72)';
    ctx.font = `600 ${Math.max(9, this.cell * 0.42)}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const below = this.origin + (n - 1) * this.cell + this.cell * 0.78;
    const left = this.origin - this.cell * 0.78;
    for (let c = 0; c < n; c++) {
      ctx.fillText(String.fromCharCode(65 + c), this.origin + c * this.cell, below);
    }
    for (let r = 0; r < n; r++) {
      ctx.fillText(String(r + 1), left, this.origin + r * this.cell);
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
