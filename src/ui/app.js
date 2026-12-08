import { ClassicGame } from '../variants/classic.js';
import { GravityGame } from '../variants/gravity.js';
import { SpinGame } from '../variants/spin.js';
import { StackGame } from '../variants/stack.js';
import { GrowGame } from '../variants/grow.js';
import { FogGame } from '../variants/fog.js';
import { DynamicGame } from '../variants/dynamic.js';
import { SphereGame } from '../variants/sphere.js';
import { HexGame } from '../variants/hex.js';
import { OctagonGame } from '../variants/octagon.js';
import { Searcher } from '../core/search.js';
import { BLACK, WHITE, DRAW } from '../core/game.js';
import { BoardView } from './board-view.js';
import { SCENES } from './scenes.js';

const MODES = {
  classic: {
    label: '经典五子棋',
    en: 'CLASSIC',
    board: '7–21 × 7–21',
    tag: '无新规则',
    blurb: '行宽、列宽均可调，五连即胜',
    rules:
      '标准自由规则，黑先。横、竖、斜任意方向连成 5 子及以上即获胜，无禁手。' +
      '棋盘长宽可分别设置为 7–21，连子数可设为 4–6。',
    hint: '点击交叉点落子',
  },
  gravity: {
    label: '重力五子棋',
    en: 'GRAVITY',
    board: '6–14 × 6–14',
    tag: '变体玩法',
    blurb: '选列落子，棋子落到底部',
    rules:
      '黑先。每回合选择一列，棋子在重力作用下落到该列最低的空格。' +
      '横、竖、斜五连获胜；棋盘填满判和。行数与列数可分别调整。',
    hint: '点击某一列，棋子会落到该列最底部',
  },
  spin: {
    label: '旋转五子棋',
    en: 'SPIN',
    board: '6 / 8 / 10',
    tag: '变体玩法',
    blurb: '落子后按间隔旋转象限',
    rules:
      '偶数方形棋盘分为四个等大方形象限，黑先。默认每回合先落一子，再选择任一含棋子的象限顺/逆时针旋转 90°。' +
      '可设置「每 N 子旋转一次」，其余回合只落子不旋转。',
    hint: '第 1 步：点击空位落子；第 2 步：点击高亮象限旋转（右键反向）',
  },
  stack: {
    label: '堆叠五子棋',
    en: 'STACK',
    board: '7–13 × 7–13',
    tag: '变体玩法',
    blurb: '棋子可叠 2–4 层，顶色参战',
    rules:
      '黑先。每格最多叠 2–4 枚棋子，可落在空格或对方棋子之上；只有最顶端的颜色参与连五。' +
      '压住对方棋子可以拆断其连线，顶色连成五子获胜。',
    hint: '点击任意一格落子；可叠在对方棋子上，顶色决定连线',
  },
  grow: {
    label: '扩张五子棋',
    en: 'GROW',
    board: '5–11 → 19',
    tag: '动态棋盘',
    blurb: '小棋盘开局，按间隔逐步生长',
    rules:
      '正方形棋盘，黑先。从 5–11 的小棋盘开局，每落 N 子向外扩张一圈，最大可到 19×19。' +
      '只能在当前区域内落子，五连获胜；扩张只增加可用格子，不会移动已有棋子。',
    hint: '小棋盘开局，按设定的间隔向外扩张一圈',
  },
  fog: {
    label: '迷雾五子棋',
    en: 'FOG',
    board: '9–19 × 9–19',
    tag: '信息受限',
    blurb: '只看得见落点附近的敌子',
    rules:
      '黑先。己方棋子始终可见；对方棋子只有在距离你最近一次落子若干格以内才显示，' +
      '其余藏在迷雾中。落子不受视野限制，终局揭晓全盘。AI 拥有完整棋盘信息。',
    hint: '视野跟随你的最近落子，周围若干格内的敌子可见',
  },
  dynamic: {
    label: '动态五子棋',
    en: 'MORPH',
    board: '7–15 × 7–15',
    tag: '动态棋盘',
    blurb: '每 2–10 步旋转/平移/翻面',
    rules:
      '方形棋盘，黑先。每落 N 子，棋盘按「顺时针旋转 90° → 环形平移 → 对角区域交换」循环变形一次。' +
      '变形后若仅一方成五则该方获胜，双方同时成五判和；落子直接成五则不再变形。',
    hint: '棋盘按设定间隔变形，注意下一次的方向',
  },
  sphere: {
    label: '球面五子棋',
    en: 'SPHERE',
    board: '5–12 × 8–24',
    tag: '三维棋盘',
    blurb: '可拖拽旋转、带南北极点的球面经纬棋盘',
    rules: '',
    hint: '拖动旋转球面，点击正面格点落子；极点也可落子，经度首尾相接',
  },
  hex: {
    label: '六边棋盘',
    en: 'HEX',
    board: 'N = 3–7',
    tag: '棋盘形状',
    blurb: '六向连线的正六边形棋盘',
    rules: '',
    hint: '沿六个方向之一连续连子；拖动不需要，直接点击格点',
  },
  octagon: {
    label: '八边棋盘',
    en: 'OCTAGON',
    board: '9–15 × 9–15',
    tag: '棋盘形状',
    blurb: '切去四角的八边形棋盘',
    rules: '',
    hint: '四角已切去，只能落在八边形区域内',
  },
};

function range(min, max, step = 1) {
  const out = [];
  for (let v = min; v <= max; v += step) out.push(v);
  return out;
}

/**
 * Per-mode adjustable parameters. `options` is used for short lists and
 * rendered as segmented buttons; `min`/`max`/`step` are expanded into a
 * native <select> when the list is long (mostly board dimensions).
 */
const PARAM_SPECS = {
  classic: [
    { key: 'rows', label: '行数', options: range(7, 21), fmt: (v) => `${v} 行` },
    { key: 'cols', label: '列数', options: range(7, 21), fmt: (v) => `${v} 列` },
    { key: 'win', label: '连子', options: [4, 5, 6], fmt: (v) => `${v} 子` },
  ],
  gravity: [
    { key: 'rows', label: '行数', options: range(6, 14), fmt: (v) => `${v} 行` },
    { key: 'cols', label: '列数', options: range(6, 14), fmt: (v) => `${v} 列` },
    { key: 'win', label: '连子', options: [4, 5], fmt: (v) => `${v} 子` },
  ],
  spin: [
    { key: 'size', label: '棋盘', options: [6, 8, 10], fmt: (v) => `${v}×${v}` },
    { key: 'spinEvery', label: '旋转间隔', options: [1, 2, 3, 4], fmt: (v) => `每 ${v} 子` },
    { key: 'win', label: '连子', options: [4, 5], fmt: (v) => `${v} 子` },
  ],
  stack: [
    { key: 'rows', label: '行数', options: range(7, 13), fmt: (v) => `${v} 行` },
    { key: 'cols', label: '列数', options: range(7, 13), fmt: (v) => `${v} 列` },
    { key: 'maxStack', label: '叠层', options: [2, 3, 4], fmt: (v) => `${v} 层` },
    { key: 'win', label: '连子', options: [4, 5], fmt: (v) => `${v} 子` },
  ],
  grow: [
    { key: 'startSize', label: '起始', options: [5, 7, 9, 11], fmt: (v) => `${v}×${v}` },
    { key: 'maxSize', label: '上限', options: [11, 13, 15, 17, 19], fmt: (v) => `${v}×${v}` },
    { key: 'growEvery', label: '扩张间隔', options: range(3, 12), fmt: (v) => `每 ${v} 子` },
  ],
  fog: [
    { key: 'rows', label: '行数', options: range(9, 19), fmt: (v) => `${v} 行` },
    { key: 'cols', label: '列数', options: range(9, 19), fmt: (v) => `${v} 列` },
    { key: 'fogRadius', label: '视野', options: [1, 2, 3, 4], fmt: (v) => `半径 ${v}` },
    { key: 'win', label: '连子', options: [4, 5], fmt: (v) => `${v} 子` },
  ],
  dynamic: [
    { key: 'size', label: '棋盘', options: range(7, 15, 2), fmt: (v) => `${v}×${v}` },
    { key: 'transformEvery', label: '变形间隔', options: [2, 3, 4, 5, 6, 8, 10], fmt: (v) => `每 ${v} 步` },
    { key: 'win', label: '连子', options: [4, 5], fmt: (v) => `${v} 子` },
  ],
  sphere: [
    { key: 'rows', label: '纬线', options: range(5, 12), fmt: (v) => `${v} 条` },
    { key: 'cols', label: '经线', options: range(8, 24, 2), fmt: (v) => `${v} 条` },
    { key: 'win', label: '连子', options: [4, 5], fmt: (v) => `${v} 子` },
  ],
  hex: [
    { key: 'radius', label: '半径', options: range(3, 7), fmt: (v) => `N=${v}` },
    { key: 'win', label: '连子', options: [4, 5, 6], fmt: (v) => `${v} 子` },
  ],
  octagon: [
    { key: 'rows', label: '行数', options: range(9, 15, 2), fmt: (v) => `${v} 行` },
    { key: 'cols', label: '列数', options: range(9, 15, 2), fmt: (v) => `${v} 列` },
    { key: 'cut', label: '切角', options: [1, 2, 3, 4], fmt: (v) => `${v} 格` },
    { key: 'win', label: '连子', options: [4, 5, 6], fmt: (v) => `${v} 子` },
  ],
};

function defaultParams() {
  return {
    classic: { rows: 15, cols: 15, win: 5 },
    gravity: { rows: 7, cols: 7, win: 5 },
    spin: { size: 6, spinEvery: 1, win: 5 },
    stack: { rows: 9, cols: 9, maxStack: 3, win: 5 },
    grow: { startSize: 7, maxSize: 15, growEvery: 8 },
    fog: { rows: 15, cols: 15, fogRadius: 2, win: 5 },
    dynamic: { size: 11, transformEvery: 4, win: 5 },
    sphere: { rows: 7, cols: 14, win: 5 },
    hex: { radius: 4, win: 5 },
    octagon: { rows: 11, cols: 11, cut: 2, win: 5 },
  };
}

function rulesFor(mode, p) {
  if (mode === 'classic') {
    return (
      `${p.rows}×${p.cols} 棋盘，黑先。横、竖、斜任意方向连成 ${p.win} 子及以上即获胜，无禁手。` +
      '行数与列数可分别调整，最小 7×7，最大 21×21。'
    );
  }
  if (mode === 'gravity') {
    return (
      `${p.rows}×${p.cols} 棋盘，黑先。每回合选择一列，棋子在重力作用下落到该列最低的空格。` +
      `横、竖、斜 ${p.win} 连获胜；棋盘填满判和。`
    );
  }
  if (mode === 'spin') {
    const half = p.size / 2;
    const cadence =
      p.spinEvery === 1
        ? '每回合落子后都要旋转。'
        : `每落 ${p.spinEvery} 子触发一次旋转，其余回合只落子。`;
    return (
      `${p.size}×${p.size} 棋盘分为四个 ${half}×${half} 象限，黑先。${cadence}` +
      `旋转时选择任一含棋子的象限顺/逆时针旋转 90°。落子直接 ${p.win} 连时可免旋转；` +
      `旋转后若双方同时成 ${p.win} 判和；若旋转只为对手成 ${p.win}，则对手获胜。`
    );
  }
  if (mode === 'stack') {
    return (
      `${p.rows}×${p.cols} 棋盘，黑先。每格最多叠 ${p.maxStack} 枚棋子，可落在空格或对方棋子之上；` +
      `只有最顶端的颜色参与连 ${p.win}。压住对方棋子可以拆断其连线；` +
      `所有格子都叠满 ${p.maxStack} 层判和。`
    );
  }
  if (mode === 'grow') {
    return (
      `开局 ${p.startSize}×${p.startSize}，每落 ${p.growEvery} 子向外扩张一圈，最大 ${p.maxSize}×${p.maxSize}。` +
      '只能在当前区域内落子，五连获胜；扩张只增加可用格子，不会移动已有棋子。'
    );
  }
  if (mode === 'fog') {
    const span = p.fogRadius * 2 + 1;
    return (
      `${p.rows}×${p.cols} 棋盘，黑先。己方棋子始终可见；对方棋子只有在距离你最近一次落子 ` +
      `${p.fogRadius} 格（${span}×${span} 范围）以内才显示，其余藏在迷雾中。` +
      `落子不受视野限制，终局揭晓全盘。AI 拥有完整棋盘信息。连 ${p.win} 子获胜。`
    );
  }
  if (mode === 'dynamic') {
    return (
      `${p.size}×${p.size} 棋盘，黑先。每落 ${p.transformEvery} 子，棋盘按` +
      '「顺时针旋转 90° → 环形平移 → 对角区域交换」循环变形一次。' +
      `变形后若仅一方成 ${p.win} 则该方获胜，双方同时成 ${p.win} 判和；落子直接成五则不再变形。`
    );
  }
  if (mode === 'sphere') {
    return (
      `球面棋盘由 ${p.rows} 条纬线与 ${p.cols} 条经线组成，经度方向首尾相接（可以绕球一周）。` +
      `南北两极各是一个可落子的极点格，并与相邻整圈纬线相连；` +
      `极点可以接到竖直的经线和两条斜向的端点上，因此经线、斜线都能延伸到极点参与 ${p.win} 连。` +
      `经度相差半圈的两条经线其实是同一条大圆经线，可以跨过极点接成一线。` +
      `拖动旋转球面，点击正面格点落子；沿纬线、经线或两条斜向连续 ${p.win} 子获胜。`
    );
  }
  if (mode === 'hex') {
    const count = 3 * p.radius * (p.radius + 1) + 1;
    return (
      `半径为 ${p.radius} 的正六边形棋盘，共 ${count} 个格点，黑先。` +
      `沿六条格线方向中的任意一条连续 ${p.win} 子获胜；格点全部填满判和。`
    );
  }
  if (mode === 'octagon') {
    return (
      `${p.rows}×${p.cols} 方形棋盘切去四个 ${p.cut}×${p.cut} 角，形成八边形区域，黑先。` +
      `横、竖、斜任意方向连续 ${p.win} 子获胜；切角处不可落子。`
    );
  }
  return MODES[mode]?.rules || '';
}

const LEVEL_LABEL = { easy: '入门', normal: '普通', hard: '困难' };

/**
 * Search budgets per difficulty. Raised across the board in this revision:
 * normal now searches like the old hard tier and hard gets a deeper ceiling
 * plus a larger clock, so every mode is materially tougher.
 */
function searchConfig(mode, level) {
  const table = {
    easy: {
      classic: { maxDepth: 2, timeMs: 200, margin: 4e5 },
      gravity: { maxDepth: 3, timeMs: 200, margin: 3e4 },
      spin: { maxDepth: 2, timeMs: 250, margin: 2e5 },
      stack: { maxDepth: 2, timeMs: 250, margin: 3e5 },
      grow: { maxDepth: 2, timeMs: 250, margin: 4e5 },
      fog: { maxDepth: 2, timeMs: 250, margin: 4e5 },
      dynamic: { maxDepth: 2, timeMs: 250, margin: 3e5 },
      sphere: { maxDepth: 2, timeMs: 250, margin: 4e5 },
      hex: { maxDepth: 2, timeMs: 250, margin: 4e5 },
      octagon: { maxDepth: 2, timeMs: 250, margin: 4e5 },
    },
    normal: {
      classic: { maxDepth: 5, timeMs: 1200, margin: 0 },
      gravity: { maxDepth: 8, timeMs: 900, margin: 0 },
      spin: { maxDepth: 3, timeMs: 900, margin: 0 },
      stack: { maxDepth: 4, timeMs: 900, margin: 0 },
      grow: { maxDepth: 5, timeMs: 900, margin: 0 },
      fog: { maxDepth: 5, timeMs: 1200, margin: 0 },
      dynamic: { maxDepth: 4, timeMs: 900, margin: 0 },
      sphere: { maxDepth: 4, timeMs: 1100, margin: 0 },
      hex: { maxDepth: 4, timeMs: 1100, margin: 0 },
      octagon: { maxDepth: 5, timeMs: 1100, margin: 0 },
    },
    hard: {
      classic: { maxDepth: 6, timeMs: 4500, margin: 0 },
      gravity: { maxDepth: 12, timeMs: 2200, margin: 0 },
      spin: { maxDepth: 4, timeMs: 2200, margin: 0 },
      stack: { maxDepth: 5, timeMs: 1800, margin: 0 },
      grow: { maxDepth: 6, timeMs: 1800, margin: 0 },
      fog: { maxDepth: 6, timeMs: 4500, margin: 0 },
      dynamic: { maxDepth: 5, timeMs: 2200, margin: 0 },
      sphere: { maxDepth: 5, timeMs: 3000, margin: 0 },
      hex: { maxDepth: 6, timeMs: 3000, margin: 0 },
      octagon: { maxDepth: 6, timeMs: 3500, margin: 0 },
    },
  };
  return table[level][mode];
}

function createGame(mode, p) {
  if (mode === 'gravity') {
    return new GravityGame({ rows: p.rows, cols: p.cols, win: p.win });
  }
  if (mode === 'spin') {
    return new SpinGame({
      rows: p.size,
      cols: p.size,
      win: p.win,
      spinEvery: p.spinEvery,
    });
  }
  if (mode === 'stack') {
    return new StackGame({
      rows: p.rows,
      cols: p.cols,
      win: p.win,
      maxStack: p.maxStack,
    });
  }
  if (mode === 'grow') {
    return new GrowGame({
      rows: p.maxSize,
      cols: p.maxSize,
      win: 5,
      startSize: Math.min(p.startSize, p.maxSize),
      growEvery: p.growEvery,
    });
  }
  if (mode === 'fog') {
    return new FogGame({
      rows: p.rows,
      cols: p.cols,
      win: p.win,
      fogRadius: p.fogRadius,
    });
  }
  if (mode === 'dynamic') {
    return new DynamicGame({
      rows: p.size,
      cols: p.size,
      win: p.win,
      transformEvery: p.transformEvery,
    });
  }
  if (mode === 'sphere') return new SphereGame(p);
  if (mode === 'hex') return new HexGame(p);
  if (mode === 'octagon') {
    return new OctagonGame({
      rows: p.rows,
      cols: p.cols,
      cut: p.cut,
      win: p.win,
    });
  }
  return new ClassicGame({ rows: p.rows, cols: p.cols, win: p.win });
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
    this.params = defaultParams();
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
    this.dragState = null;
    this.justDragged = false;

    this.els = {
      modeList: document.getElementById('mode-list'),
      opponentSeg: document.getElementById('opponent-seg'),
      levelSeg: document.getElementById('level-seg'),
      params: document.getElementById('param-fields'),
      newGame: document.getElementById('new-game'),
      undo: document.getElementById('undo'),
      keyHelp: document.getElementById('key-help'),
      spinDir: document.getElementById('spin-dir'),
      turnDot: document.getElementById('turn-dot'),
      turnText: document.getElementById('turn-text'),
      hint: document.getElementById('hint'),
      aiStats: document.getElementById('ai-stats'),
      rules: document.getElementById('rules-text'),
      log: document.getElementById('move-log'),
      footNote: document.getElementById('foot-note'),
      footRule: document.getElementById('foot-rule'),
      modeBadge: document.getElementById('mode-badge'),
    };

    this.bindEvents();
    this.syncControls();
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

    this.els.params.addEventListener('input', (ev) => {
      const input = ev.target.closest('input[data-param]');
      if (!input) return;
      const key = input.dataset.param;
      const value = Number(input.value);
      this.params[this.mode][key] = value;
      const spec = (PARAM_SPECS[this.mode] || []).find((s) => s.key === key);
      const out = input.closest('.param')?.querySelector('.param-value');
      if (spec && out) out.textContent = spec.fmt(value);
      // Rebuild on a short debounce so dragging stays smooth but the board
      // still resizes while the player scrubs the slider.
      clearTimeout(this.paramTimer);
      this.paramTimer = setTimeout(() => this.newGame(), 140);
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
    canvas.addEventListener('mousedown', (ev) => this.onCanvasDown(ev));
    window.addEventListener('mousemove', (ev) => this.onWindowMove(ev));
    window.addEventListener('mouseup', (ev) => this.onWindowUp(ev));
    canvas.addEventListener('mousemove', (ev) => {
      if (this.dragState) return;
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
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode));
    }
    this.els.spinDir.classList.toggle('hidden', mode !== 'spin');
    this.renderParams();
    this.newGame();
  }

  syncControls() {
    document.body.dataset.mode = this.mode;
    for (const btn of this.els.modeList.querySelectorAll('button[data-mode]')) {
      const active = btn.dataset.mode === this.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
      const meta = MODES[btn.dataset.mode];
      if (meta) btn.title = `${meta.label} · ${meta.board}\n${meta.blurb}`;
    }
    this.setActive(this.els.opponentSeg, this.opponent);
    this.setActive(this.els.levelSeg, this.level);
    this.els.spinDir.classList.toggle('hidden', this.mode !== 'spin');
    this.renderParams();
  }

  /** Rebuild the per-mode parameter sliders from PARAM_SPECS. */
  renderParams() {
    const specs = PARAM_SPECS[this.mode] || [];
    const values = this.params[this.mode];
    const frag = document.createDocumentFragment();
    for (const spec of specs) {
      const options = spec.options;
      if (!options.includes(values[spec.key])) values[spec.key] = options[0];
      const step = Math.max(1, options[1] - options[0]);

      const wrap = document.createElement('div');
      wrap.className = 'param';

      const head = document.createElement('div');
      head.className = 'param-head';
      const name = document.createElement('span');
      name.className = 'param-name';
      name.textContent = spec.label;
      const out = document.createElement('output');
      out.className = 'param-value';
      out.textContent = spec.fmt(values[spec.key]);
      head.append(name, out);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(options[0]);
      input.max = String(options[options.length - 1]);
      input.step = String(step);
      input.value = String(values[spec.key]);
      input.dataset.param = spec.key;
      input.setAttribute('aria-label', spec.label);

      wrap.append(head, input);
      frag.append(wrap);
    }
    this.els.params.replaceChildren(frag);
  }

  /** Load a scripted position from ?scene=... (also used for docs screenshots). */
  loadScene(name) {
    const scene = SCENES[name];
    if (!scene) return;
    this.mode = scene.mode;
    if (scene.params) Object.assign(this.params[scene.mode], scene.params);
    if (scene.size && scene.mode === 'classic') {
      this.params.classic.rows = scene.size;
      this.params.classic.cols = scene.size;
    }
    this.opponent = 'human';
    this.level = 'normal';
    this.spinDir = 1;
    this.syncControls();
    this.newGame();
    if (!scene.moves || scene.moves.length === 0) return;

    let state = this.state;
    const entries = [];
    for (const raw of scene.moves) {
      let move;
      if (Array.isArray(raw)) {
        move =
          this.mode === 'hex'
            ? this.game.indexOf(raw[0], raw[1])
            : this.game.encode(raw[0], raw[1], raw[2]);
      } else {
        move = raw;
      }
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
      scene.hoverCell != null
        ? { kind: 'cell', cell: scene.hoverCell }
        : scene.hoverQuad != null
          ? { kind: 'cell', cell: scene.pending ?? -1, quad: scene.hoverQuad }
          : null;
    this.updateAll();
    this.draw();
  }

  newGame() {
    this.gen++;
    this.game = createGame(this.mode, this.params[this.mode]);
    this.searcher = new Searcher(this.game);
    const initial = this.game.initial();
    this.stack = [{ state: initial, move: null, label: '', mover: 0, ai: false }];
    this.view.setGame(this.game);
    this.pendingCell = null;
    this.anim = null;
    this.hover = null;
    this.dragState = null;
    this.aiThinking = false;
    this.lastSearch = null;
    this.els.aiStats.textContent = '';
    this.els.log.textContent = '';
    this.els.modeBadge.textContent = `${MODES[this.mode].en} · ${this.boardDims()}`;
    this.updateAll();
    this.requestDraw();
    this.maybeAI();
  }

  boardDims() {
    const g = this.game;
    if (this.mode === 'grow') return `${this.params.grow.startSize}→${g.rows}`;
    if (this.mode === 'sphere') return `${g.rows}纬×${g.cols}经`;
    if (this.mode === 'hex') return `N=${g.radiusN}`;
    return `${g.rows}×${g.cols}`;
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
    if (this.justDragged) return;
    if (!this.isHumanTurn()) return;
    if (this.aiThinking || this.anim) return;
    const p = this.view.pointFromEvent(ev);
    const hit = this.view.hitTest(p.x, p.y);
    if (!hit) return;
    this.handleHit(hit, this.spinDir);
  }

  onCanvasDown(ev) {
    if (this.mode !== 'sphere' || ev.button !== 0) return;
    this.dragState = { x: ev.clientX, y: ev.clientY, moved: false };
  }

  onWindowMove(ev) {
    const drag = this.dragState;
    if (!drag) return;
    const dx = ev.clientX - drag.x;
    const dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    drag.x = ev.clientX;
    drag.y = ev.clientY;
    this.hover = null;
    this.view.rotateSphere(dx, dy);
    this.requestDraw();
  }

  onWindowUp() {
    const drag = this.dragState;
    if (!drag) return;
    this.dragState = null;
    if (!drag.moved) return;
    // The click event follows mouseup; swallow exactly that one.
    this.justDragged = true;
    setTimeout(() => {
      this.justDragged = false;
    }, 0);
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

    if (g.type === 'stack') {
      if (hit.kind !== 'cell') return;
      if (state.heights[hit.cell] >= g.maxStack) return;
      this.commitMove(hit.cell, false);
      return;
    }

    if (
      g.type === 'grow' ||
      g.type === 'fog' ||
      g.type === 'dynamic' ||
      g.type === 'sphere' ||
      g.type === 'hex' ||
      g.type === 'octagon'
    ) {
      if (hit.kind !== 'cell' || state.board[hit.cell] !== 0) return;
      this.commitMove(hit.cell, false);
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
      humanSide: this.humanColor,
    });
  }

  updateAll() {
    const state = this.state;
    document.body.dataset.mode = this.mode;
    const mode = MODES[this.mode];
    const p = this.params[this.mode];
    const g = this.game;
    this.els.rules.textContent = rulesFor(this.mode, p);
    let foot = `${mode.label} · ${g.rows}×${g.cols} · 黑先`;
    if (this.mode === 'grow') {
      const size = g.activeSize(state.moves);
      foot = `${mode.label} · 当前 ${size}×${size} · 上限 ${g.rows}×${g.rows}`;
    } else if (this.mode === 'stack') {
      foot = `${mode.label} · ${g.rows}×${g.cols} · 每格最多 ${g.maxStack} 层`;
    } else if (this.mode === 'fog') {
      foot = `${mode.label} · ${g.rows}×${g.cols} · 视野半径 ${g.fogRadius}`;
    } else if (this.mode === 'dynamic') {
      foot = `${mode.label} · ${g.rows}×${g.cols} · 每 ${g.transformEvery} 步变形`;
    } else if (this.mode === 'spin') {
      foot = `${mode.label} · ${g.rows}×${g.cols} · 象限 ${g.half}×${g.half} · 每 ${g.spinEvery} 子旋转`;
    } else if (this.mode === 'sphere') {
      foot = `${mode.label} · ${g.rows} 纬 × ${g.cols} 经 · ${g.win} 连`;
    } else if (this.mode === 'hex') {
      foot = `${mode.label} · N=${g.radiusN} · ${g.cellCount} 格点 · ${g.win} 连`;
    } else if (this.mode === 'octagon') {
      foot = `${mode.label} · ${g.rows}×${g.cols} 切角 ${g.cut} · ${g.win} 连`;
    } else {
      foot = `${mode.label} · ${g.rows}×${g.cols} · ${g.win} 连获胜`;
    }
    this.els.footNote.textContent = foot;
    this.els.footRule.textContent = `黑先 · ${g.win} 连获胜`;
    this.els.undo.disabled = this.stack.length <= 1 || this.aiThinking;
    this.els.spinDir.textContent = this.spinDir === 1 ? '↻ 顺时针' : '↺ 逆时针';

    if (this.els.keyHelp) {
      if (this.mode === 'spin') {
        this.els.keyHelp.innerHTML =
          `<kbd>Esc</kbd> 取消落子 <kbd>1</kbd>–<kbd>4</kbd> 旋转象限 <kbd>R</kbd> 换向 · 每 ${g.spinEvery} 子旋转`;
      } else if (this.mode === 'stack') {
        this.els.keyHelp.textContent = '顶色参与连五 · 可压住对方棋子';
      } else if (this.mode === 'fog') {
        this.els.keyHelp.textContent = '迷雾只遮挡敌子 · 落子不限视野';
      } else if (this.mode === 'dynamic') {
        this.els.keyHelp.textContent = '变形本身也可能产生五连';
      } else if (this.mode === 'grow') {
        this.els.keyHelp.textContent = `每 ${g.growEvery} 子扩张一圈 · 上限 ${g.rows}×${g.rows}`;
      } else if (this.mode === 'sphere') {
        this.els.keyHelp.textContent = '拖动旋转球面 · 点击正面落子 · 经度首尾相接';
      } else if (this.mode === 'hex') {
        this.els.keyHelp.textContent = '六个方向均可连子 · 无需旋转';
      } else if (this.mode === 'octagon') {
        this.els.keyHelp.textContent = '四角为切角 · 只在八边形内落子';
      } else {
        this.els.keyHelp.textContent = '点击交叉点落子';
      }
    }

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
    } else if (this.mode === 'grow') {
      const size = this.game.activeSize(state.moves);
      const next = this.game.nextGrowthAt(state.moves);
      hint =
        next == null
          ? `棋盘已扩张至 ${g.rows}×${g.rows}，继续落子`
          : `当前 ${size}×${size}，再落 ${next - state.moves} 子向外扩张一圈`;
    } else if (this.mode === 'dynamic') {
      const left = this.game.movesToTransform(state.moves);
      const next = this.game.nextTransform(state.moves);
      hint = `再落 ${left} 子：${next.label}`;
      if (state.lastTransform) hint = `刚刚${state.lastTransform.label}；` + hint;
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
      if (this.game.type === 'stack' && e.state && e.state.heights && e.move != null) {
        const h = e.state.heights[e.move];
        if (h > 1) {
          const tag = document.createElement('span');
          tag.className = 'log-layer';
          tag.textContent = `×${h}`;
          row.append(tag);
        }
      }
      if (e.state && e.state.lastTransform) {
        const tag = document.createElement('span');
        tag.className = 'log-morph';
        tag.textContent = '变形';
        tag.title = e.state.lastTransform.label;
        row.append(tag);
      }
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
