import { ClassicGame } from '../variants/classic.js';
import { GravityGame } from '../variants/gravity.js';
import { SpinGame } from '../variants/spin.js';
import { Searcher } from '../core/search.js';
import { BLACK, WHITE, DRAW } from '../core/game.js';
import { BoardView } from './board-view.js';
import { SCENES } from './scenes.js';

const MODES = {
  classic: {
    label: '经典五子棋',
    en: 'CLASSIC',
    board: '15 × 15',
    tag: '无新规则',
    blurb: '标准自由规则，五连即胜',
    rules:
      '15×15（或 7×7）棋盘，黑先。横、竖、斜任意方向连成 5 子及以上即获胜，无禁手。' +
      '7×7 实验室棋盘用于快速对局与算法实验。',
    hint: '点击交叉点落子',
  },
  gravity: {
    label: '重力五子棋',
    en: 'GRAVITY',
    board: '7 × 7',
    tag: '变体玩法',
    blurb: '选列落子，棋子落到底部',
    rules:
      '7×7 棋盘，黑先。每回合选择一列，棋子在重力作用下落到该列最低的空格。' +
      '横、竖、斜五连获胜；棋盘填满判和。',
    hint: '点击某一列，棋子会落到该列最底部',
  },
  spin: {
    label: '旋转五子棋',
    en: 'SPIN',
    board: '6 × 6',
    tag: '变体玩法',
    blurb: '落子后旋转 3×3 象限',
    rules:
      '6×6 棋盘分为四个 3×3 象限，黑先。每回合先落一子，再选择任一含棋子的象限顺/逆时针旋转 90°。' +
      '落子直接成五时可免旋转；旋转后若双方同时成五判和；若旋转只为对手成五，则对手获胜。',
    hint: '第 1 步：点击空位落子；第 2 步：点击高亮象限旋转（右键反向）',
  },
};

const LEVEL_LABEL = { easy: '入门', normal: '普通', hard: '困难' };

function searchConfig(mode, level) {
  const table = {
    easy: {
      classic: { maxDepth: 1, timeMs: 120, margin: 4e5 },
      gravity: { maxDepth: 2, timeMs: 120, margin: 3e4 },
      spin: { maxDepth: 1, timeMs: 150, margin: 2e5 },
    },
    normal: {
      classic: { maxDepth: 3, timeMs: 450, margin: 200 },
      gravity: { maxDepth: 5, timeMs: 450, margin: 0 },
      spin: { maxDepth: 2, timeMs: 500, margin: 150 },
    },
    hard: {
      classic: { maxDepth: 4, timeMs: 1400, margin: 0 },
      gravity: { maxDepth: 8, timeMs: 1400, margin: 0 },
      spin: { maxDepth: 3, timeMs: 1400, margin: 0 },
    },
  };
  return table[level][mode];
}

function createGame(mode, classicSize) {
  if (mode === 'gravity') return new GravityGame();
  if (mode === 'spin') return new SpinGame();
  return new ClassicGame({ rows: classicSize, cols: classicSize });
}

export class App {
  constructor() {
    this.view = new BoardView(document.getElementById('board'));
    this.view.onResize = () => {
      if (this.game) this.draw();
    };
    this.mode = 'classic';
    this.opponent = 'ai';
    this.level = 'normal';
    this.classicSize = 15;
    this.humanColor = BLACK;
    this.spinDir = 1;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.gen = 0;
    this.hover = null;
    this.anim = null;
    this.pendingCell = null;
    this.lastSearch = null;
    this.aiThinking = false;
    this.drawQueued = false;

    this.els = {
      modeList: document.getElementById('mode-list'),
      opponentSeg: document.getElementById('opponent-seg'),
      levelSeg: document.getElementById('level-seg'),
      sizeSeg: document.getElementById('size-seg'),
      sizeRow: document.getElementById('size-row'),
      newGame: document.getElementById('new-game'),
      undo: document.getElementById('undo'),
      spinDir: document.getElementById('spin-dir'),
      turnDot: document.getElementById('turn-dot'),
      turnText: document.getElementById('turn-text'),
      hint: document.getElementById('hint'),
      aiStats: document.getElementById('ai-stats'),
      rules: document.getElementById('rules-text'),
      log: document.getElementById('move-log'),
      footNote: document.getElementById('foot-note'),
      modeBadge: document.getElementById('mode-badge'),
    };

    this.bindEvents();
    this.newGame();

    const scene = new URLSearchParams(window.location.search).get('scene');
    if (scene) this.loadScene(scene);
  }

  bindEvents() {
    this.els.modeList.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-mode]');
      if (!btn) return;
      this.setMode(btn.dataset.mode);
    });

    this.els.opponentSeg.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-value]');
      if (!btn) return;
      this.opponent = btn.dataset.value;
      this.setActive(this.els.opponentSeg, this.opponent);
      this.newGame();
    });

    this.els.levelSeg.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-value]');
      if (!btn) return;
      this.level = btn.dataset.value;
      this.setActive(this.els.levelSeg, this.level);
      this.updateAll();
    });

    this.els.sizeSeg.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-value]');
      if (!btn) return;
      this.classicSize = Number(btn.dataset.value);
      this.setActive(this.els.sizeSeg, String(this.classicSize));
      if (this.mode === 'classic') this.newGame();
    });

    this.els.newGame.addEventListener('click', () => this.newGame());
    this.els.undo.addEventListener('click', () => this.undo());
    this.els.spinDir.addEventListener('click', () => this.toggleSpinDir());

    const canvas = this.view.canvas;
    canvas.addEventListener('click', (ev) => this.onCanvasClick(ev));
    canvas.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      this.onCanvasRightClick(ev);
    });
    canvas.addEventListener('mousemove', (ev) => {
      const p = this.view.pointFromEvent(ev);
      this.hover = this.view.hitTest(p.x, p.y);
      this.requestDraw();
    });
    canvas.addEventListener('mouseleave', () => {
      this.hover = null;
      this.requestDraw();
    });

    window.addEventListener('keydown', (ev) => this.onKey(ev));
    window.addEventListener('resize', () => this.requestDraw());
  }

  setActive(seg, value) {
    for (const btn of seg.querySelectorAll('button[data-value]')) {
      btn.classList.toggle('active', btn.dataset.value === String(value));
    }
  }

  setMode(mode) {
    if (!MODES[mode]) return;
    this.mode = mode;
    for (const btn of this.els.modeList.querySelectorAll('button[data-mode]')) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    }
    this.els.sizeRow.classList.toggle('hidden', mode !== 'classic');
    this.els.spinDir.classList.toggle('hidden', mode !== 'spin');
    this.newGame();
  }

  syncControls() {
    document.body.dataset.mode = this.mode;
    for (const btn of this.els.modeList.querySelectorAll('button[data-mode]')) {
      const active = btn.dataset.mode === this.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    this.setActive(this.els.opponentSeg, this.opponent);
    this.setActive(this.els.levelSeg, this.level);
    this.setActive(this.els.sizeSeg, String(this.classicSize));
    this.els.sizeRow.classList.toggle('hidden', this.mode !== 'classic');
    this.els.spinDir.classList.toggle('hidden', this.mode !== 'spin');
  }

  /** Load a scripted position from ?scene=... (also used for docs screenshots). */
  loadScene(name) {
    const scene = SCENES[name];
    if (!scene) return;
    this.mode = scene.mode;
    if (scene.size) this.classicSize = scene.size;
    this.opponent = 'human';
    this.level = 'normal';
    this.spinDir = 1;
    this.syncControls();
    this.newGame();
    if (!scene.moves || scene.moves.length === 0) return;

    let state = this.state;
    const entries = [];
    for (const raw of scene.moves) {
      const move = Array.isArray(raw) ? this.game.encode(raw[0], raw[1], raw[2]) : raw;
      const next = this.game.apply(state, move);
      entries.push({
        state: next,
        move,
        label: this.game.moveLabel(move),
        mover: state.side,
        ai: false,
      });
      state = next;
    }
    this.stack.push(...entries);
    this.pendingCell = scene.pending ?? null;
    this.hover =
      scene.hoverQuad != null ? { kind: 'cell', cell: scene.pending ?? -1, quad: scene.hoverQuad } : null;
    this.updateAll();
    this.draw();
  }

  newGame() {
    this.gen++;
    this.game = createGame(this.mode, this.classicSize);
    this.searcher = new Searcher(this.game);
    const initial = this.game.initial();
    this.stack = [{ state: initial, move: null, label: '', mover: 0, ai: false }];
    this.view.setGame(this.game);
    this.pendingCell = null;
    this.anim = null;
    this.hover = null;
    this.aiThinking = false;
    this.lastSearch = null;
    this.els.aiStats.textContent = '';
    this.els.log.textContent = '';
    this.els.modeBadge.textContent = `${MODES[this.mode].en} · ${this.game.rows}×${this.game.cols}`;
    this.updateAll();
    this.requestDraw();
    this.maybeAI();
  }

  get state() {
    return this.stack[this.stack.length - 1].state;
  }

  isHumanTurn() {
    if (this.game.isTerminal(this.state)) return false;
    if (this.opponent === 'human') return true;
    return this.state.side === this.humanColor;
  }

  maybeAI() {
    if (this.opponent !== 'ai') return;
    const state = this.state;
    if (this.game.isTerminal(state)) return;
    if (state.side === this.humanColor) return;

    this.aiThinking = true;
    this.updateAll();
    const gen = this.gen;
    const cfg = searchConfig(this.mode, this.level);

    setTimeout(() => {
      if (gen !== this.gen) return;
      const res = this.searcher.search(state, cfg);
      if (gen !== this.gen) return;
      this.aiThinking = false;
      if (res.move === null) {
        this.updateAll();
        return;
      }
      this.lastSearch = res;
      this.commitMove(res.move, true, res);
    }, 90);
  }

  onCanvasClick(ev) {
    if (!this.isHumanTurn()) return;
    if (this.aiThinking || this.anim) return;
    const p = this.view.pointFromEvent(ev);
    const hit = this.view.hitTest(p.x, p.y);
    if (!hit) return;
    this.handleHit(hit, this.spinDir);
  }

  onCanvasRightClick(ev) {
    if (this.mode !== 'spin' || !this.isHumanTurn() || this.aiThinking || this.anim) return;
    if (this.pendingCell == null) return;
    const p = this.view.pointFromEvent(ev);
    const hit = this.view.hitTest(p.x, p.y);
    if (!hit || hit.quad == null) return;
    this.handleHit(hit, -1, true);
  }

  handleHit(hit, dir, quadrantOnly = false) {
    const state = this.state;
    const g = this.game;

    if (g.type === 'classic') {
      if (hit.kind !== 'cell' || state.board[hit.cell] !== 0) return;
      this.commitMove(hit.cell, false);
      return;
    }

    if (g.type === 'gravity') {
      if (hit.kind !== 'column') return;
      if (state.heights[hit.column] >= g.rows) return;
      this.commitMove(hit.column, false);
      return;
    }

    // spin: two-step placement + rotation
    if (quadrantOnly) {
      this.tryRotate(hit.quad, dir);
      return;
    }

    if (this.pendingCell != null) {
      if (hit.cell === this.pendingCell) {
        this.pendingCell = null;
        this.updateAll();
        this.requestDraw();
        return;
      }
      if (hit.quad != null) this.tryRotate(hit.quad, dir);
      return;
    }

    if (state.board[hit.cell] !== 0) return;
    const quads = g.rotationOptions(state, hit.cell);
    if (quads.length === 0) {
      // Placement itself wins; rotation is skipped by the rules.
      this.commitMove(g.encode(hit.cell, 0, 1), false);
      return;
    }
    this.pendingCell = hit.cell;
    this.updateAll();
    this.requestDraw();
  }

  tryRotate(quad, dir) {
    if (this.pendingCell == null) return;
    const g = this.game;
    const quads = g.rotationOptions(this.state, this.pendingCell);
    if (!quads.includes(quad)) {
      this.flashHint('该象限还没棋子，换一个高亮象限');
      return;
    }
    this.commitMove(g.encode(this.pendingCell, quad, dir), false);
  }

  commitMove(move, byAI, searchResult = null) {
    const state = this.state;
    const mover = state.side;
    const next = this.game.apply(state, move);
    const label = this.game.moveLabel(move);
    this.pendingCell = null;
    this.stack.push({
      state: next,
      move,
      label,
      mover,
      ai: byAI,
    });

    let anim = null;
    if (this.game.type === 'gravity') {
      anim = { type: 'drop', cell: next.lastMove, t: 0 };
    } else if (next.lastSpin) {
      anim = { type: 'spin', quad: next.lastSpin.quad, dir: next.lastSpin.dir, t: 0 };
    }

    this.updateAll();
    const gen = this.gen;
    const after = () => {
      if (gen !== this.gen) return;
      this.updateAll();
      this.maybeAI();
    };

    if (anim && !this.reduceMotion) {
      const duration = anim.type === 'spin' ? 420 : 260;
      this.animate(anim, duration, after);
    } else {
      this.anim = null;
      this.requestDraw();
      after();
    }
    void searchResult;
  }

  animate(data, duration, done) {
    const start = performance.now();
    const gen = this.gen;
    const tick = (now) => {
      if (gen !== this.gen) return;
      const t = Math.min(1, (now - start) / duration);
      this.anim = { ...data, t };
      this.draw();
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        this.anim = null;
        this.draw();
        done();
      }
    };
    requestAnimationFrame(tick);
  }

  undo() {
    if (this.aiThinking || this.anim) return;
    if (this.stack.length <= 1) return;
    this.gen++;
    this.stack.pop();
    if (this.opponent === 'ai' && this.stack.length > 1 && this.state.side !== this.humanColor) {
      this.stack.pop();
    }
    this.pendingCell = null;
    this.lastSearch = null;
    this.els.aiStats.textContent = '';
    this.updateAll();
    this.requestDraw();
  }

  toggleSpinDir() {
    this.spinDir = this.spinDir === 1 ? -1 : 1;
    this.els.spinDir.textContent = this.spinDir === 1 ? '↻ 顺时针' : '↺ 逆时针';
    this.requestDraw();
  }

  onKey(ev) {
    if (ev.key === 'Escape' && this.pendingCell != null) {
      this.pendingCell = null;
      this.updateAll();
      this.requestDraw();
      return;
    }
    if (this.mode === 'spin' && this.pendingCell != null && /^[1-4]$/.test(ev.key)) {
      this.tryRotate(Number(ev.key) - 1, this.spinDir);
      return;
    }
    if (ev.key === 'r' || ev.key === 'R') {
      if (this.mode === 'spin') this.toggleSpinDir();
    }
  }

  requestDraw() {
    if (this.drawQueued) return;
    this.drawQueued = true;
    // A timeout (rather than rAF) also paints in headless/background tabs where
    // animation frames may be throttled.
    setTimeout(() => {
      this.drawQueued = false;
      this.draw();
    }, 0);
  }

  draw() {
    if (!this.game || !this.stack) return;
    const state = this.state;
    const hover = this.hover;
    this.view.draw(state, {
      hoverCell: hover && hover.kind === 'cell' ? hover.cell : null,
      hoverColumn: hover && hover.kind === 'column' ? hover.column : null,
      hoverQuad: hover && hover.quad != null ? hover.quad : null,
      pendingCell: this.pendingCell,
      spinDir: this.spinDir,
      anim: this.anim,
      humanTurn: this.isHumanTurn(),
    });
  }

  updateAll() {
    const state = this.state;
    document.body.dataset.mode = this.mode;
    const mode = MODES[this.mode];
    this.els.rules.textContent = mode.rules;
    this.els.footNote.textContent = `${mode.label} · ${mode.board} · 黑先 · 五连获胜`;
    this.els.undo.disabled = this.stack.length <= 1 || this.aiThinking;
    this.els.spinDir.textContent = this.spinDir === 1 ? '↻ 顺时针' : '↺ 逆时针';

    const winner = state.winner;
    let turnText = '';
    let dot = 'black';
    if (winner === DRAW) {
      turnText = '和棋';
      dot = 'draw';
    } else if (winner) {
      turnText = `${this.game.sideName(winner)}获胜`;
      dot = winner === BLACK ? 'black' : 'white';
    } else if (this.aiThinking) {
      turnText = 'AI 思考中…';
      dot = 'white';
    } else {
      turnText = `${this.game.sideName(state.side)}落子`;
      dot = state.side === BLACK ? 'black' : 'white';
    }
    this.els.turnText.textContent = turnText;
    this.els.turnDot.className = `turn-dot ${dot}`;

    let hint = mode.hint;
    if (winner) hint = '点击「新局」再来一盘，或「悔棋」回到上一步。';
    else if (this.aiThinking) hint = '正在搜索最佳着法…';
    else if (this.mode === 'spin' && this.pendingCell != null) {
      const label = this.game.moveLabel(this.game.encode(this.pendingCell, 0, 1));
      hint = `已选 ${label.split('↻')[0]}，点击高亮象限旋转（右键反向，Esc 取消，1–4 快选）`;
    }
    this.els.hint.textContent = hint;

    if (this.lastSearch && this.opponent === 'ai') {
      const s = this.lastSearch;
      this.els.aiStats.textContent = `上一步 AI：深度 ${s.depth} · ${s.nodes.toLocaleString('en-US')} 节点 · ${Math.round(s.ms)} ms`;
    }

    this.renderLog();
  }

  renderLog() {
    const entries = this.stack.slice(1);
    const frag = document.createDocumentFragment();
    const start = Math.max(0, entries.length - 40);
    for (let i = start; i < entries.length; i++) {
      const e = entries[i];
      const row = document.createElement('div');
      row.className = 'log-row';
      const num = document.createElement('span');
      num.className = 'log-num';
      num.textContent = String(i + 1).padStart(2, '0');
      const dot = document.createElement('span');
      dot.className = `log-dot ${e.mover === BLACK ? 'black' : 'white'}`;
      const mv = document.createElement('span');
      mv.className = 'log-move';
      mv.textContent = e.label;
      row.append(num, dot, mv);
      if (e.ai) {
        const tag = document.createElement('span');
        tag.className = 'log-ai';
        tag.textContent = 'AI';
        row.append(tag);
      }
      frag.append(row);
    }
    this.els.log.replaceChildren(frag);
    this.els.log.scrollTop = this.els.log.scrollHeight;
  }

  flashHint(text) {
    const original = this.els.hint.textContent;
    this.els.hint.textContent = text;
    this.els.hint.classList.add('warn');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      this.els.hint.classList.remove('warn');
      if (this.els.hint.textContent === text) this.els.hint.textContent = original;
    }, 1600);
  }
}
