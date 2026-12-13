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
import { TripleGame, SHI_MOVE } from '../variants/triple.js';
import { MovableGame } from '../variants/movable.js';
import { WuxingGame, ELEMENTS } from '../variants/wuxing.js';
import { CustomGame } from '../variants/custom.js';
import { Searcher } from '../core/search.js';
import { TripleSearcher } from '../core/search3.js';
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
      '可设置「每 N 子旋转一次」，其余回合只落子不旋转。默认 6×6、连 4；想玩连 5 建议把棋盘调到 8×8 以上。',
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
      '其余藏在迷雾中。落子不受视野限制，终局揭晓全盘。AI 默认与你同样受视野限制，可在参数中切换为全知。',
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
      '旋转保持棋子相对位置，平移（越界回绕）与对角交换会重组连线；变形后若仅一方成五则该方获胜，双方同时成五判和。' +
      '落子直接成五则不再变形；若变形只会替对手成五，本次变形取消。',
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
    blurb: '切去四角、斜边可反射连线',
    rules: '',
    hint: '四角已切去，连线撞到切角斜边会折向',
  },
  triad: {
    label: '三足鼎立',
    en: 'TRIAD',
    board: '半径 4–7',
    tag: '三人对局',
    blurb: '三人轮流落子，单活四必被合围',
    rules: '',
    hint: '黑先，第一手必须落在天元旁边的一圈；单活四会被另外两方合围',
  },
  movable: {
    label: '可移动五子棋',
    en: 'MOVABLE',
    board: '9–19 × 9–19',
    tag: '变体玩法',
    blurb: '落子或移动己子，连五获胜',
    rules: '',
    hint: '点击空点落子，或点自己的棋子再点 1–2 格内的空点移动',
  },
  wuxing: {
    label: '五行连珠',
    en: 'WUXING',
    board: '15 × 15',
    tag: '整合玩法',
    blurb: '五行属性落子，相生相克与破线',
    rules: '',
    hint: '先在左侧选择五行属性，再点击棋盘落子',
  },
  custom: {
    label: '自定义棋盘',
    en: 'CUSTOM',
    board: '9–15 × 9–15',
    tag: '棋盘形状',
    blurb: '先在平面上点出形状，再开始对局',
    rules: '',
    hint: '点击或拖动格点绘制棋盘，满意后点「开始对局」',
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
    {
      key: 'fairAI',
      label: 'AI 视野',
      type: 'toggle',
      fmt: (v) => (v ? '同样受限' : '全知'),
    },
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
  triad: [{ key: 'radius', label: '半径', options: range(4, 7), fmt: (v) => `N=${v}` }],
  movable: [
    { key: 'rows', label: '行数', options: range(9, 19, 2), fmt: (v) => `${v} 行` },
    { key: 'cols', label: '列数', options: range(9, 19, 2), fmt: (v) => `${v} 列` },
    { key: 'stockPct', label: '库存比例', options: [8, 10, 12, 14], fmt: (v) => `每方 ${v}%` },
  ],
  wuxing: [
    {
      key: 'variant',
      label: '子模式',
      type: 'choice',
      choices: [
        { value: 'standard', label: '标准' },
        { value: 'blitz', label: '快棋' },
        { value: 'casual', label: '休闲' },
        { value: 'competitive', label: '竞技' },
      ],
      fmt: (v) =>
        ({ standard: '标准模式', blitz: '快棋模式', casual: '休闲模式', competitive: '竞技模式' }[
          v
        ] || '标准模式'),
    },
  ],
  custom: [
    { key: 'rows', label: '行数', options: range(9, 15, 2), fmt: (v) => `${v} 行` },
    { key: 'cols', label: '列数', options: range(9, 15, 2), fmt: (v) => `${v} 列` },
    { key: 'win', label: '连子', options: [4, 5], fmt: (v) => `${v} 子` },
  ],
};

function defaultParams() {
  return {
    classic: { rows: 15, cols: 15, win: 5 },
    gravity: { rows: 7, cols: 7, win: 5 },
    spin: { size: 6, spinEvery: 1, win: 4 },
    stack: { rows: 9, cols: 9, maxStack: 3, win: 5 },
    grow: { startSize: 7, maxSize: 15, growEvery: 8 },
    fog: { rows: 15, cols: 15, fogRadius: 2, win: 5, fairAI: 1 },
    dynamic: { size: 11, transformEvery: 4, win: 5 },
    sphere: { rows: 7, cols: 14, win: 5 },
    hex: { radius: 5, win: 5 },
    octagon: { rows: 11, cols: 11, cut: 2, win: 5 },
    triad: { radius: 5 },
    movable: { rows: 15, cols: 15, stockPct: 10 },
    wuxing: { variant: 'standard' },
    custom: { rows: 11, cols: 11, win: 5 },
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
      `旋转后若双方同时成 ${p.win} 判和；若旋转只为对手成 ${p.win}，则对手获胜。` +
      `6×6 推荐连 4；要玩连 5 建议把棋盘调到 8×8 以上。`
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
      `落子不受视野限制，终局揭晓全盘。连 ${p.win} 子获胜。` +
      (p.fairAI
        ? '公平模式：AI 也只能看到自己视野内的棋子，并用“隐藏格不可落子”的信念棋盘搜索。'
        : '全知模式：AI 拥有完整棋盘信息，挑战性更高。')
    );
  }
  if (mode === 'dynamic') {
    return (
      `${p.size}×${p.size} 棋盘，黑先。每落 ${p.transformEvery} 子，棋盘按` +
      '「顺时针旋转 90° → 环形平移 → 对角区域交换」循环变形一次。' +
      `变形后若仅一方成 ${p.win} 则该方获胜，双方同时成 ${p.win} 判和；落子直接成五则不再变形。` +
      '旋转不改变棋子的相对位置；平移会让越界棋子从对侧回来，对角交换会重组连线，两者都可能造出新连线。' +
      '若某次变形只会替对手成五（自己不成五），本次变形取消，避免“触发变形反而输棋”。'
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
      `横、竖、斜任意方向连续 ${p.win} 子获胜；切角处不可落子。` +
      `切角的斜边是镜面：连线撞到斜边会像台球一样折向，因此可以绕过切角继续延伸；` +
      `此时一条五连可能由两段折线组成。撞到棋盘最外沿的直边则停止。`
    );
  }
  if (mode === 'triad') {
    const count = 3 * p.radius * (p.radius + 1) + 1;
    return (
      `半径 ${p.radius} 的六边形棋盘（${count} 个格点），黑、白、红三方按黑→白→红循环落子，` +
      '黑方第一手不能下在天元，必须落在天元周围的一圈。任意方向连成 5 子获胜。' +
      '关键制衡：当一方形成「活四」（四子相连、两端皆空）时，另外两方暂停常规回合，' +
      '各落一子封住两个完成点，称为合围；被合围者获得 1 点「势」。' +
      '冲四（一端已被堵）不触发合围。防守方封堵时若顺带连成五子，立即反杀获胜；' +
      '封堵顺带形成的活四则不再触发新的合围（合围进行期间以完成封堵为准）。' +
      '「势」上限 1 点，可在自己回合开始时消耗：先落一枚额外棋子（该子不能直接连五），' +
      '再落常规一子。单活四必被合围，因此需要双活四或活四加冲四才能取胜。'
    );
  }
  if (mode === 'movable') {
    const per = Math.max(8, Math.round((p.rows * p.cols * p.stockPct) / 100));
    return (
      `${p.rows}×${p.cols} 棋盘，黑先，双方各 ${per} 枚库存棋子（约每方 ${p.stockPct}% 格数）。每回合二选一：` +
      '从库存落一枚新子到空点，或移动自己的一枚棋子。移动只能沿横、竖、斜线走 1–2 格，' +
      '路径必须没有棋子阻挡，不能跳子、不能吃子。任一行动后连成 5 子即获胜；' +
      '黑方第一手不能下在天元。防循环：刚移动过的棋子下回合不能再动；' +
      '同一局面（棋盘加轮次）第三次出现判和；连续 30 回合（60 手）没有落新子判和。' +
      '库存用完后只能移动。'
    );
  }
  if (mode === 'wuxing') {
    const variantText = {
      standard:
        '标准模式：破线时可为破线临时忽略「连续同属性」禁令，但仍须满足相邻限制。',
      blitz: '快棋模式：形成同属性三连星直接获胜，不再奖励额外落子。',
      casual: '休闲模式：取消「连续同属性」禁令，并取消每属性 7 枚的库存限制。',
      competitive:
        '竞技模式：保留连续同属性禁令，破线的一手也必须换用与上回合不同的属性。',
    }[p.variant];
    return (
      '15×15 棋盘，黑白各 35 枚（木、火、土、金、水各 7 枚），黑先。每回合落一子并声明属性。' +
      '前 3 手可自由落子；第 4 手起，新子必须与上下左右至少一枚异属性棋子相邻（异属性之间即构成相生或相克）。' +
      '同一玩家不能连续两回合使用同一属性，某属性棋子用完后不可再用。' +
      '相生：木→火→土→金→水→木；相克：金→木→土→水→火→金。' +
      '保护：金被土护、木被水护、土被火护、水被金护、火被木护（指同方上下左右相邻）。' +
      '一手落子后依次结算：相生五连立即获胜；普通五连进入对手的破线回合；' +
      '相克移除上下左右相邻的无保护敌子（同时结算、不连锁）；同属性三连奖励一次额外落子（须换属性、不再触发三连星）。' +
      '破线方须用相克移除至少一枚无保护的五连子，或自己形成相生五连反杀；做不到则五连方获胜。' +
      '无法合法落子时，可自由落一枚仍持有的属性棋子（每方每局最多 2 次）；仍无子可落判负。' +
      '棋盘下满判和。' +
      variantText
    );
  }
  if (mode === 'custom') {
    return (
      `${p.rows}×${p.cols} 的格点平面上，先点击或拖动点出可落子的棋盘形状，再开始对局。` +
      `只有被点出的格点可以落子，横、竖、斜连续 ${p.win} 子获胜；` +
      '跨越空缺格点的「五连」不算数，空缺处相当于棋盘上的洞。'
    );
  }
  return MODES[mode]?.rules || '';
}

const LEVEL_LABEL = { easy: '入门', normal: '普通', hard: '困难' };
const WUXING_VARIANTS = {
  standard: '标准模式',
  blitz: '快棋模式',
  casual: '休闲模式',
  competitive: '竞技模式',
};

function turnDotClass(side) {
  return side === BLACK ? 'black' : side === WHITE ? 'white' : 'red';
}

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
      triad: { maxDepth: 2, timeMs: 350, margin: 0 },
      movable: { maxDepth: 2, timeMs: 300, margin: 4e5 },
      wuxing: { maxDepth: 2, timeMs: 350, margin: 4e5 },
      custom: { maxDepth: 2, timeMs: 250, margin: 4e5 },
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
      triad: { maxDepth: 3, timeMs: 1000, margin: 0 },
      movable: { maxDepth: 4, timeMs: 1000, margin: 0 },
      wuxing: { maxDepth: 3, timeMs: 1200, margin: 0 },
      custom: { maxDepth: 5, timeMs: 1200, margin: 0 },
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
      triad: { maxDepth: 4, timeMs: 1800, margin: 0 },
      movable: { maxDepth: 5, timeMs: 2400, margin: 0 },
      wuxing: { maxDepth: 4, timeMs: 3000, margin: 0 },
      custom: { maxDepth: 6, timeMs: 4500, margin: 0 },
    },
  };
  return table[level][mode];
}

/** Painted shapes offered by the custom-board editor. */
function customShape(rows, cols, kind = 'diamond') {
  const cells = [];
  const cr = (rows - 1) / 2;
  const cc = (cols - 1) / 2;
  const rad = Math.max(2, Math.min(cr, cc) - 1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = r * cols + c;
      if (kind === 'all') cells.push(cell);
      else if (kind === 'square') {
        if (r >= 1 && r < rows - 1 && c >= 1 && c < cols - 1) cells.push(cell);
      } else if (Math.abs(r - cr) + Math.abs(c - cc) <= rad) {
        cells.push(cell);
      }
    }
  }
  return cells;
}

function createGame(mode, p, cells = null) {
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
      fairAI: !!p.fairAI,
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
  if (mode === 'triad') return new TripleGame({ radius: p.radius, win: 5 });
  if (mode === 'movable') {
    const stock = Math.max(8, Math.round((p.rows * p.cols * p.stockPct) / 100));
    return new MovableGame({ rows: p.rows, cols: p.cols, win: 5, stock });
  }
  if (mode === 'wuxing') {
    return new WuxingGame({ rows: 15, cols: 15, variant: p.variant, perAttr: 7 });
  }
  if (mode === 'custom') {
    return new CustomGame({ rows: p.rows, cols: p.cols, win: p.win, cells: cells || [] });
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

    // Movable: the selected origin stone; Custom: the painted mask + editor.
    this.selectedCell = null;
    this.customCells = null;
    this.customEditing = false;
    this.customDimsKey = '';
    this.customPaint = null;

    // Wuxing: the element the next placement will declare (-1 = auto).
    this.selectedAttr = -1;

    this.els = {
      modeList: document.getElementById('mode-list'),
      opponentSeg: document.getElementById('opponent-seg'),
      levelSeg: document.getElementById('level-seg'),
      params: document.getElementById('param-fields'),
      newGame: document.getElementById('new-game'),
      undo: document.getElementById('undo'),
      keyHelp: document.getElementById('key-help'),
      spinDir: document.getElementById('spin-dir'),
      useShi: document.getElementById('use-shi'),
      editBoard: document.getElementById('edit-board'),
      shiRow: document.getElementById('shi-row'),
      shiBlack: document.getElementById('shi-black'),
      shiWhite: document.getElementById('shi-white'),
      shiRed: document.getElementById('shi-red'),
      turnDot: document.getElementById('turn-dot'),
      turnText: document.getElementById('turn-text'),
      hint: document.getElementById('hint'),
      aiStats: document.getElementById('ai-stats'),
      rules: document.getElementById('rules-text'),
      log: document.getElementById('move-log'),
      footNote: document.getElementById('foot-note'),
      footRule: document.getElementById('foot-rule'),
      modeBadge: document.getElementById('mode-badge'),
      editor: document.getElementById('board-editor'),
      editorCount: document.getElementById('editor-count'),
      editorStart: document.getElementById('editor-start'),
      elementPanel: document.getElementById('element-panel'),
      elementGrid: document.getElementById('element-grid'),
      elementNote: document.getElementById('element-note'),
      elementHint: document.getElementById('element-hint'),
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

    this.els.params.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-param]');
      if (!btn) return;
      const key = btn.dataset.param;
      this.params[this.mode][key] = btn.dataset.value;
      this.renderParams();
      this.newGame();
    });

    this.els.params.addEventListener('input', (ev) => {
      const input = ev.target.closest('input[data-param]');
      if (!input) return;
      const key = input.dataset.param;
      const value = input.type === 'checkbox' ? (input.checked ? 1 : 0) : Number(input.value);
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
    this.els.useShi.addEventListener('click', () => this.useShi());
    this.els.editBoard.addEventListener('click', () => this.editCustom());

    this.els.elementGrid.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-attr]');
      if (!btn || this.mode !== 'wuxing') return;
      const attr = Number(btn.dataset.attr);
      if (!this.attrUsable(attr)) return;
      this.selectedAttr = attr;
      this.updateAll();
      this.requestDraw();
    });

    const editor = this.els.editor;
    document.getElementById('editor-diamond').addEventListener('click', () => {
      this.setCustomShape('diamond');
    });
    document.getElementById('editor-square').addEventListener('click', () => {
      this.setCustomShape('square');
    });
    document.getElementById('editor-all').addEventListener('click', () => {
      this.setCustomShape('all');
    });
    document.getElementById('editor-clear').addEventListener('click', () => {
      this.setCustomShape('clear');
    });
    this.els.editorStart.addEventListener('click', () => this.startCustomGame());
    // Keep clicks on the floating editor panel from painting the board below.
    editor.addEventListener('mousedown', (ev) => ev.stopPropagation());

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
    this.selectedCell = null;
    this.selectedAttr = -1;
    // Entering the custom board always opens the shape editor first.
    if (mode === 'custom') this.customEditing = true;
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

      if (spec.type === 'toggle') {
        const toggle = document.createElement('label');
        toggle.className = 'param-toggle';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !!values[spec.key];
        input.dataset.param = spec.key;
        input.setAttribute('aria-label', spec.label);
        const track = document.createElement('span');
        track.className = 'param-switch';
        toggle.append(input, track);
        wrap.append(head, toggle);
        frag.append(wrap);
        continue;
      }

      if (spec.type === 'choice') {
        const seg = document.createElement('div');
        seg.className = 'param-choice';
        for (const choice of spec.choices) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.param = spec.key;
          btn.dataset.value = String(choice.value);
          btn.textContent = choice.label;
          if (String(values[spec.key]) === String(choice.value)) {
            btn.classList.add('active');
          }
          seg.append(btn);
        }
        wrap.append(head, seg);
        frag.append(wrap);
        continue;
      }

      const options = spec.options;
      if (!options.includes(values[spec.key])) values[spec.key] = options[0];
      const step = Math.max(1, options[1] - options[0]);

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
    if (scene.mode === 'custom') {
      const p = this.params.custom;
      this.customCells = new Uint8Array(p.rows * p.cols);
      if (scene.cells) {
        for (const cell of scene.cells) {
          if (cell >= 0 && cell < this.customCells.length) this.customCells[cell] = 1;
        }
      }
      this.customEditing = !!scene.editing;
      this.customDimsKey = `${p.rows}x${p.cols}`;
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
        if (this.mode === 'wuxing') move = this.game.encodeFor(state, raw[0], raw[1]);
        else if (this.mode === 'hex') move = this.game.indexOf(raw[0], raw[1]);
        else if (this.mode === 'movable') move = this.game.encodeMove(raw[0], raw[1]);
        else if (this.mode === 'custom') move = raw[0];
        else move = this.game.encode(raw[0], raw[1], raw[2]);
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
    this.sceneViewer = scene.viewer ?? 0;
    this.pendingCell = scene.pending ?? null;
    this.selectedCell = scene.select ?? null;
    this.selectedAttr = scene.attr ?? -1;
    if (this.mode === 'wuxing' && this.selectedAttr < 0) this.autoSelectAttr();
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
    const p = this.params[this.mode];
    if (this.mode === 'custom') this.prepareCustomDraft();
    this.customPaint = null;
    this.selectedCell = null;
    this.game = createGame(this.mode, p, this.mode === 'custom' ? this.activeList() : null);
    this.searcher = this.mode === 'triad' ? new TripleSearcher(this.game) : new Searcher(this.game);
    this.resetPlayState();
    this.updateAll();
    this.requestDraw();
    if (this.mode === 'custom' && this.customEditing) return;
    this.maybeAI();
  }

  resetPlayState() {
    const initial = this.game.initial();
    this.stack = [{ state: initial, move: null, label: '', mover: 0, ai: false }];
    this.view.setGame(this.game);
    this.pendingCell = null;
    this.anim = null;
    this.hover = null;
    this.dragState = null;
    this.aiThinking = false;
    this.lastSearch = null;
    this.sceneViewer = 0;
    this.selectedAttr = -1;
    this.els.aiStats.textContent = '';
    this.els.log.textContent = '';
    this.els.modeBadge.textContent = `${MODES[this.mode].en} · ${this.boardDims()}`;
    if (this.mode === 'wuxing') this.autoSelectAttr();
  }

  /** Ensure the custom mask exists and matches the current lattice size. */
  prepareCustomDraft() {
    const p = this.params.custom;
    const size = p.rows * p.cols;
    const key = `${p.rows}x${p.cols}`;
    if (!this.customCells || this.customCells.length !== size || this.customDimsKey !== key) {
      const mask = new Uint8Array(size);
      for (const cell of customShape(p.rows, p.cols, 'diamond')) mask[cell] = 1;
      this.customCells = mask;
      const resized = this.customDimsKey !== '';
      this.customDimsKey = key;
      if (resized) this.customEditing = true;
    }
  }

  activeList() {
    const p = this.params.custom;
    const out = [];
    if (!this.customCells) return out;
    for (let cell = 0; cell < p.rows * p.cols; cell++) {
      if (this.customCells[cell]) out.push(cell);
    }
    return out;
  }

  rebuildCustom() {
    this.gen++;
    this.game = createGame('custom', this.params.custom, this.activeList());
    this.searcher = new Searcher(this.game);
    this.resetPlayState();
    this.updateAll();
    this.requestDraw();
  }

  setCustomShape(kind) {
    if (this.mode !== 'custom' || !this.customEditing) return;
    const p = this.params.custom;
    const mask = new Uint8Array(p.rows * p.cols);
    if (kind !== 'clear') {
      for (const cell of customShape(p.rows, p.cols, kind)) mask[cell] = 1;
    }
    this.customCells = mask;
    this.rebuildCustom();
  }

  startCustomGame() {
    if (this.mode !== 'custom') return;
    if (!this.game.isPlayable) {
      this.flashHint(`至少需要 ${this.params.custom.win} 个连通格点组成一条五连线`);
      return;
    }
    this.customEditing = false;
    this.gen++;
    this.resetPlayState();
    this.updateAll();
    this.requestDraw();
    this.maybeAI();
  }

  editCustom() {
    if (this.mode !== 'custom' || this.customEditing) return;
    this.customEditing = true;
    this.gen++;
    this.resetPlayState();
    this.updateAll();
    this.requestDraw();
  }

  /** Toggle one lattice point while the editor's paint stroke is active. */
  paintCustomCell(cell) {
    const paint = this.customPaint;
    if (!paint || paint.visited.has(cell)) return;
    paint.visited.add(cell);
    const want = paint.add ? 1 : 0;
    if (this.customCells[cell] === want) return;
    this.customCells[cell] = want;
    this.rebuildCustom();
  }

  boardDims() {
    const g = this.game;
    if (this.mode === 'grow') return `${this.params.grow.startSize}→${g.rows}`;
    if (this.mode === 'sphere') return `${g.rows}纬×${g.cols}经`;
    if (this.mode === 'hex') return `N=${g.radiusN}`;
    if (this.mode === 'triad') return `半径 ${g.radiusN} · ${g.cellCount} 格`;
    if (this.mode === 'movable') return `${g.rows}×${g.cols} · 库存 ${g.stockEach}`;
    if (this.mode === 'wuxing') return `${g.rows}×${g.cols} · 五行各 ${g.perAttr}`;
    if (this.mode === 'custom') return `${g.rows}×${g.cols} · ${g.activeCount} 点`;
    return `${g.rows}×${g.cols}`;
  }

  get state() {
    return this.stack[this.stack.length - 1].state;
  }

  /** Whose eyes the board is drawn for; in a hot-seat game, the side to move. */
  viewerSide() {
    if (this.opponent === 'ai') return this.humanColor;
    return this.sceneViewer || this.state.side;
  }

  isHumanTurn() {
    if (this.mode === 'custom' && this.customEditing) return false;
    if (this.game.isTerminal(this.state)) return false;
    if (this.opponent === 'human') return true;
    return this.state.side === this.humanColor;
  }

  maybeAI() {
    if (this.opponent !== 'ai') return;
    if (this.mode === 'custom' && this.customEditing) return;
    const state = this.state;
    if (this.game.isTerminal(state)) return;
    if (state.side === this.humanColor) return;

    this.aiThinking = true;
    this.updateAll();
    const gen = this.gen;
    const cfg = searchConfig(this.mode, this.level);

    setTimeout(() => {
      if (gen !== this.gen) return;
      // Fog fair mode: the AI searches a belief board without hidden enemies.
      const view = this.game.aiView ? this.game.aiView(state) : state;
      const res = this.searcher.search(view, cfg);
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
    if (this.mode === 'custom' && this.customEditing) return;
    if (!this.isHumanTurn()) return;
    if (this.aiThinking || this.anim) return;
    const p = this.view.pointFromEvent(ev);
    const hit = this.view.hitTest(p.x, p.y);
    if (!hit) return;
    this.handleHit(hit, this.spinDir);
  }

  onCanvasDown(ev) {
    if (ev.button !== 0) return;
    if (this.mode === 'sphere') {
      this.dragState = { x: ev.clientX, y: ev.clientY, moved: false };
      return;
    }
    if (this.mode === 'custom' && this.customEditing) {
      const p = this.view.pointFromEvent(ev);
      const hit = this.view.hitTest(p.x, p.y);
      if (!hit || hit.kind !== 'cell') return;
      this.customPaint = { add: this.customCells[hit.cell] !== 1, visited: new Set() };
      this.paintCustomCell(hit.cell);
      ev.preventDefault();
    }
  }

  onWindowMove(ev) {
    if (this.customPaint) {
      const p = this.view.pointFromEvent(ev);
      const hit = this.view.hitTest(p.x, p.y);
      if (hit && hit.kind === 'cell') this.paintCustomCell(hit.cell);
      return;
    }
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
    if (this.customPaint) {
      this.customPaint = null;
      return;
    }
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

    if (g.type === 'triple') {
      if (hit.kind !== 'cell') return;
      if (state.phase === 1) {
        const enc = state.enc;
        if (!enc || !enc.ends.includes(hit.cell) || enc.blocked.includes(hit.cell)) {
          this.flashHint('合围时只能封堵高亮的两个完成点');
          return;
        }
        this.commitMove(hit.cell, false);
        return;
      }
      if (state.moves === 0 && !g.ring.includes(hit.cell)) {
        this.flashHint('黑方首手必须落在天元周围的一圈');
        return;
      }
      if (state.board[hit.cell] !== 0) return;
      if (state.extra && g.wouldWin(state.board, hit.cell, state.side)) {
        this.flashHint('「势」的额外棋子不能直接连五');
        return;
      }
      this.commitMove(hit.cell, false);
      return;
    }

    if (g.type === 'movable') {
      this.handleMovableHit(hit);
      return;
    }

    if (g.type === 'wuxing') {
      this.handleWuxingHit(hit);
      return;
    }

    if (g.type === 'custom') {
      if (hit.kind !== 'cell' || !g.active[hit.cell]) return;
      if (state.board[hit.cell] !== 0) return;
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

  movableDests() {
    if (this.selectedCell == null) return [];
    return this.game.moveDests(this.state, this.selectedCell);
  }

  handleMovableHit(hit) {
    if (hit.kind !== 'cell') return;
    const g = this.game;
    const state = this.state;
    const cell = hit.cell;
    const side = state.side;

    if (this.selectedCell != null) {
      // Clicking another own stone reselects; the frozen rule is enforced.
      if (state.board[cell] === side) {
        if (g.isFrozen(state, cell)) {
          this.flashHint('刚移动过的棋子，本方下一回合才能再次移动');
          return;
        }
        this.selectedCell = cell;
        this.updateAll();
        this.requestDraw();
        return;
      }
      if (state.board[cell] === 0 && this.movableDests().includes(cell)) {
        this.commitMove(g.encodeMove(this.selectedCell, cell), false);
        return;
      }
      // Anything else clears the selection (avoid accidental placements).
      this.selectedCell = null;
      this.updateAll();
      this.requestDraw();
      return;
    }

    if (state.board[cell] === side) {
      if (g.isFrozen(state, cell)) {
        this.flashHint('刚移动过的棋子，本方下一回合才能再次移动');
        return;
      }
      if (g.moveDests(state, cell).length === 0) {
        this.flashHint('这枚棋子四周都被堵住，无法移动');
        return;
      }
      this.selectedCell = cell;
      this.updateAll();
      this.requestDraw();
      return;
    }

    if (state.board[cell] !== 0) return;
    if (state.stock[side] <= 0) {
      this.flashHint('库存已经用完，只能移动棋子');
      return;
    }
    if (state.moves === 0 && cell === g.center) {
      this.flashHint('黑方第一手不能下在天元');
      return;
    }
    this.commitMove(cell, false);
  }

  useShi() {
    if (!this.canUseShi()) return;
    this.commitMove(SHI_MOVE, false);
  }

  /* ------------------------------- wuxing ------------------------------- */

  /** Whether the given element may label a stone this turn (ignoring the cell). */
  attrUsable(attr) {
    const g = this.game;
    const state = this.state;
    if (!g || g.type !== 'wuxing' || state.winner) return false;
    if (!g.hasStock(state, state.side, attr)) return false;
    if (state.phase === 1) return attr !== state.lastAttrPlayed;
    if (state.phase === 2) {
      return !(g.variant === 'competitive' && state.lastAttr[state.side] === attr);
    }
    if (g.variant !== 'casual' && state.lastAttr[state.side] === attr) return false;
    return true;
  }

  /** Keep a usable element selected after every move. */
  autoSelectAttr() {
    const g = this.game;
    if (!g || g.type !== 'wuxing' || this.state.winner) return;
    if (this.selectedAttr >= 0 && this.attrUsable(this.selectedAttr)) return;
    this.selectedAttr = [0, 1, 2, 3, 4].find((a) => this.attrUsable(a)) ?? -1;
  }

  handleWuxingHit(hit) {
    if (hit.kind !== 'cell') return;
    const g = this.game;
    const state = this.state;
    const cell = hit.cell;
    if (state.board[cell] !== 0) return;

    const attr = this.selectedAttr;
    if (attr == null || attr < 0) {
      this.flashHint('先在左侧选择一个五行属性');
      return;
    }
    if (!g.hasStock(state, state.side, attr)) {
      this.flashHint(`${ELEMENTS[attr]}属性棋子已经用完`);
      return;
    }
    if (state.phase === 1 && attr === state.lastAttrPlayed) {
      this.flashHint('三连星的额外落子必须换一种属性');
      return;
    }
    if (state.phase === 2 && g.variant === 'competitive' && state.lastAttr[state.side] === attr) {
      this.flashHint('竞技模式：破线也必须换一种属性');
      return;
    }
    if (state.phase === 0 && g.variant !== 'casual' && state.lastAttr[state.side] === attr) {
      this.flashHint('同一玩家不能连续两回合使用同一属性');
      return;
    }

    const move = g.encodeFor(state, cell, attr);
    if (!g.isLegalMove(state, move)) {
      if (state.phase === 2) {
        this.flashHint('破线：只能下在五连旁，用相克属性移除无保护五连子，或成相生五连');
      } else if (state.phase === 1) {
        this.flashHint('三连星加落：任意空位，但须换一种属性');
      } else if (state.turn >= 3) {
        this.flashHint('第 4 手起，必须与上下左右邻子的属性不同');
      } else {
        this.flashHint('这里不能落子');
      }
      return;
    }
    this.commitMove(move, false);
  }

  canUseShi() {
    const state = this.state;
    return (
      this.mode === 'triad' &&
      !state.winner &&
      state.phase === 0 &&
      state.left === 1 &&
      state.moves > 0 &&
      state.shi[state.side] === 1 &&
      this.isHumanTurn() &&
      !this.aiThinking &&
      !this.anim
    );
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
    this.selectedCell = null;

    let tag = '';
    if (this.game.type === 'triple') {
      if (move === SHI_MOVE) tag = '势';
      else if (state.phase === 1) tag = next.winner === mover ? '反杀' : '合围';
    } else if (this.game.type === 'wuxing') {
      const dec = this.game.decode(move);
      if (dec) {
        if (next.winner === mover && next.winLine && next.winLine.length) {
          tag = this.game.isWuxingWindow(next.attr, next.winLine) ? '相生五连' : '五连';
        }
        else if (dec.kind === 'extra') tag = '三连星';
        else if (dec.kind === 'break') tag = '破线';
        else if (dec.kind === 'free') tag = '自由';
        else if (next.phase === 2) tag = '待破';
        if (next.captured && next.captured.length) {
          tag = `克${next.captured.length}${tag ? ' · ' + tag : ''}`;
        }
      }
    }

    this.sceneViewer = 0;
    this.stack.push({
      state: next,
      move,
      label,
      mover,
      ai: byAI,
      tag,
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
    if (this.mode === 'custom' && this.customEditing) return;
    if (this.stack.length <= 1) return;
    this.gen++;
    this.stack.pop();
    // More than one AI ply may follow a human move (two AIs in triad, bonus
    // placements in wuxing), so rewind until it is the human's turn again.
    while (this.opponent === 'ai' && this.stack.length > 1 && this.state.side !== this.humanColor) {
      this.stack.pop();
    }
    this.pendingCell = null;
    this.selectedCell = null;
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
    if (ev.key === 'Escape') {
      if (this.selectedCell != null) {
        this.selectedCell = null;
        this.updateAll();
        this.requestDraw();
        return;
      }
      if (this.pendingCell != null) {
        this.pendingCell = null;
        this.updateAll();
        this.requestDraw();
        return;
      }
    }
    if (this.mode === 'wuxing' && /^[1-5]$/.test(ev.key)) {
      const attr = Number(ev.key) - 1;
      if (this.attrUsable(attr)) {
        this.selectedAttr = attr;
        this.updateAll();
        this.requestDraw();
      }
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
      humanSide: this.viewerSide(),
      selection: this.selectedCell,
      selectedDests: this.mode === 'movable' ? this.movableDests() : null,
      selectedAttr: this.mode === 'wuxing' ? this.selectedAttr : null,
      editing: this.mode === 'custom' && this.customEditing,
    });
  }

  updateAll() {
    const state = this.state;
    document.body.dataset.mode = this.mode;
    const mode = MODES[this.mode];
    const p = this.params[this.mode];
    const g = this.game;
    const editing = this.mode === 'custom' && this.customEditing;
    if (this.mode === 'wuxing') this.autoSelectAttr();
    this.els.rules.textContent = rulesFor(this.mode, p);
    let foot = `${mode.label} · ${g.rows}×${g.cols} · 黑先`;
    let rule = `黑先 · ${g.win} 连获胜`;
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
    } else if (this.mode === 'triad') {
      foot = `${mode.label} · 半径 ${g.radiusN} · ${g.cellCount} 格点 · 黑→白→红`;
      rule = '黑先 · 单活四触发合围 · 五连获胜';
    } else if (this.mode === 'movable') {
      foot = `${mode.label} · ${g.rows}×${g.cols} · 黑剩 ${state.stock[BLACK]} / 白剩 ${state.stock[WHITE]}`;
      rule = `黑先 · 每人 ${g.stockEach} 子 · 连五获胜`;
    } else if (this.mode === 'wuxing') {
      const variantName = WUXING_VARIANTS[g.variant] || '标准模式';
      foot = `${mode.label} · ${g.rows}×${g.cols} · ${variantName} · 第 ${state.turn + 1} 回合`;
      if (state.phase === 2) rule = '破线回合 · 移除无保护五连子或相生反杀';
      else if (state.phase === 1) rule = '三连星 · 本回合额外落子一次';
      else rule = '黑先 · 相生五连即胜 · 五行各 7 枚';
    } else if (this.mode === 'custom') {
      foot = `${mode.label} · ${g.rows}×${g.cols} · ${g.activeCount} 个可用点 · ${g.win} 连`;
      rule = editing
        ? `已点出 ${g.activeCount} 个格点 · ${g.windows.length} 条五连线`
        : `黑先 · ${g.win} 连获胜 · ${g.activeCount} 个可用点`;
    } else {
      foot = `${mode.label} · ${g.rows}×${g.cols} · ${g.win} 连获胜`;
    }
    this.els.footNote.textContent = foot;
    this.els.footRule.textContent = rule;
    this.els.undo.disabled = this.stack.length <= 1 || this.aiThinking || editing;
    this.els.spinDir.textContent = this.spinDir === 1 ? '↻ 顺时针' : '↺ 逆时针';

    // Custom editor overlay + triad 势 chips / buttons.
    document.body.dataset.editing = editing ? '1' : '';
    this.els.editor.classList.toggle('hidden', !editing);
    if (editing) {
      this.els.editorCount.textContent = `${g.activeCount} 点 · ${g.windows.length} 条五连线`;
      this.els.editorStart.disabled = !g.isPlayable;
    }
    const isWuxing = this.mode === 'wuxing';
    this.els.elementPanel.classList.toggle('hidden', !isWuxing);
    if (isWuxing) this.renderElements();
    const isTriad = this.mode === 'triad';
    this.els.shiRow.classList.toggle('hidden', !isTriad);
    if (isTriad) {
      this.els.shiBlack.textContent = `黑 ${state.shi[1]}`;
      this.els.shiWhite.textContent = `白 ${state.shi[2]}`;
      this.els.shiRed.textContent = `红 ${state.shi[3]}`;
      this.els.shiBlack.classList.toggle('on', state.shi[1] === 1);
      this.els.shiWhite.classList.toggle('on', state.shi[2] === 1);
      this.els.shiRed.classList.toggle('on', state.shi[3] === 1);
    }
    this.els.editBoard.classList.toggle('hidden', this.mode !== 'custom');
    this.els.editBoard.disabled = editing;
    this.els.useShi.classList.toggle('hidden', !isTriad);
    this.els.useShi.disabled = !this.canUseShi();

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
      } else if (this.mode === 'triad') {
        this.els.keyHelp.textContent = '单活四必被合围 · 双威胁才能赢 · 势可一回合两子';
      } else if (this.mode === 'movable') {
        this.els.keyHelp.textContent = '点击己子选中，再点 1–2 格内的空点移动 · 不可跳子';
      } else if (this.mode === 'wuxing') {
        this.els.keyHelp.textContent = '先选属性再落子 · 第 4 手起须挨异属性子 · 相生五连即胜';
      } else if (this.mode === 'custom') {
        this.els.keyHelp.textContent = '点击 / 拖动格点绘制棋盘 · 洞不算连线';
      } else {
        this.els.keyHelp.textContent = '点击交叉点落子';
      }
    }

    const winner = state.winner;
    let turnText = '';
    let dot = 'black';
    if (editing) {
      turnText = '绘制棋盘';
      dot = 'edit';
    } else if (winner === DRAW) {
      turnText = '和棋';
      dot = 'draw';
    } else if (winner) {
      turnText = `${this.game.sideName(winner)}获胜`;
      dot = turnDotClass(winner);
    } else if (this.aiThinking) {
      turnText = 'AI 思考中…';
      dot = turnDotClass(state.side);
    } else {
      turnText = `${this.game.sideName(state.side)}落子`;
      if (this.mode === 'wuxing') {
        if (state.phase === 1) turnText = `${this.game.sideName(state.side)}三连星加落`;
        else if (state.phase === 2) turnText = `${this.game.sideName(state.side)}破线`;
      }
      dot = turnDotClass(state.side);
    }
    this.els.turnText.textContent = turnText;
    this.els.turnDot.className = `turn-dot ${dot}`;

    let hint = mode.hint;
    if (editing) {
      hint = '点击或拖动格点增删位置；至少一条五连线后点「开始对局」';
    } else if (winner) {
      hint = '点击「新局」再来一盘，或「悔棋」回到上一步。';
    } else if (this.aiThinking) {
      hint = '正在搜索最佳着法…';
    } else if (this.mode === 'triad') {
      if (state.phase === 1 && state.enc) {
        const left = state.enc.ends.filter((c) => !state.enc.blocked.includes(c)).length;
        hint = `合围！${g.sideName(state.side)} 封住完成点（还剩 ${left} 处），落子后轮到下一位防守方`;
      } else if (state.extra) {
        hint = '用势：先落奖励子（不能直接连五），再落常规一子';
      } else if (this.canUseShi()) {
        hint = `${g.sideName(state.side)}有 1 点势：可点「用势」本回合落两子`;
      } else {
        hint = '单活四必被合围，需要双活四或活四加冲四才能取胜';
      }
    } else if (this.mode === 'movable') {
      if (this.selectedCell != null) {
        hint = `已选 ${g.moveLabel(this.selectedCell)}，点击琥珀色落点移动（1–2 格直线，不可跳子）`;
      } else if (state.stock[state.side] > 0) {
        hint = '点击空点落子，或点自己的棋子再点落点移动；黑方首手不可下天元';
      } else {
        hint = '库存已经用完，只能移动自己的棋子';
      }
    } else if (this.mode === 'wuxing') {
      if (state.phase === 2) {
        hint = `破线！${g.sideName(state.side)} 用相克属性移除无保护五连子，或自己成相生五连反杀`;
      } else if (state.phase === 1) {
        hint = `三连星！${g.sideName(state.side)} 在任意空位加落一子（须换一种属性）`;
      } else if (this.selectedAttr < 0) {
        hint = '先在左侧选择一个仍有存量的五行属性';
      } else if (state.turn < 3) {
        hint = `已选 ${ELEMENTS[this.selectedAttr]} · 前 3 手可自由落子`;
      } else if (g.variant === 'casual') {
        hint = `已选 ${ELEMENTS[this.selectedAttr]} · 须挨着上下左右的异属性棋子`;
      } else {
        hint = `已选 ${ELEMENTS[this.selectedAttr]} · 须挨异属性子，且不能与上回合同属性`;
      }
    } else if (this.mode === 'custom') {
      hint = `只能在已点出的 ${g.activeCount} 个格点落子；跨过空缺的五连不算数`;
    } else if (this.mode === 'spin' && this.pendingCell != null) {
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
      let stats = `上一步 AI：深度 ${s.depth} · ${s.nodes.toLocaleString('en-US')} 节点 · ${Math.round(s.ms)} ms`;
      if (s.scores && this.mode === 'triad') {
        const [b, w, r] = [s.scores[1], s.scores[2], s.scores[3]].map((v) =>
          Math.abs(v) > 1e8 ? (v > 0 ? '+M' : '-M') : Math.round(v)
        );
        stats += ` · 局分 黑${b} 白${w} 红${r}`;
      }
      this.els.aiStats.textContent = stats;
    }

    this.renderLog();
  }

  /** Element picker: stock counts and usable/selected state for this turn. */
  renderElements() {
    const g = this.game;
    const state = this.state;
    if (!g || g.type !== 'wuxing') return;
    const side = state.side;
    const casual = g.variant === 'casual';
    const over = state.winner !== 0;

    for (const btn of this.els.elementGrid.querySelectorAll('button[data-attr]')) {
      const attr = Number(btn.dataset.attr);
      const left = g.stockOf(state, side, attr);
      const count = btn.querySelector('.element-count');
      if (count) count.textContent = casual ? '∞' : String(left);
      const usable = !over && this.attrUsable(attr);
      btn.disabled = !usable;
      btn.classList.toggle('disabled', !usable);
      btn.classList.toggle('active', !over && this.selectedAttr === attr);
      btn.setAttribute('aria-pressed', String(this.selectedAttr === attr));
    }

    let note = `${WUXING_VARIANTS[g.variant] || '标准模式'} · 每属性 ${g.perAttr} 枚`;
    if (casual) note = `${WUXING_VARIANTS.casual} · 不限属性枚数`;
    if (state.phase === 1) note += ' · 三连星加落';
    else if (state.phase === 2) note += ' · 破线回合';
    this.els.elementNote.textContent = note;

    let hint;
    if (over) {
      hint = '对局结束';
    } else if (state.phase === 2) {
      hint = `${g.sideName(side)}破线：相克移除五连子，或相生反杀`;
    } else if (state.phase === 1) {
      hint = `${g.sideName(side)}加落：任意空位，须换属性`;
    } else if (this.selectedAttr >= 0) {
      hint = `轮到${g.sideName(side)} · 已选 ${ELEMENTS[this.selectedAttr]}`;
    } else {
      hint = '没有可用的属性';
    }
    if (!over && state.phase === 0 && g.normalPlaceMoves(state).length === 0) {
      hint = `${g.sideName(side)}无法常规落子：可自由落子（剩 ${state.fallback[side]} 次）`;
    }
    this.els.elementHint.textContent = hint;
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
      dot.className = `log-dot ${turnDotClass(e.mover)}`;
      const mv = document.createElement('span');
      mv.className = 'log-move';
      // In the fog, the log must not reveal what the board hides.
      const hidden =
        this.game.type === 'fog' &&
        !this.state.winner &&
        !this.game.isVisible(this.state, this.viewerSide(), e.move);
      mv.textContent = hidden ? '？' : e.label;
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
      if (e.tag) {
        const tag = document.createElement('span');
        tag.className = `log-tag${e.tag === '反杀' ? ' red' : ''}`;
        tag.textContent = e.tag;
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
