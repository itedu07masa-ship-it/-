import type { BuildDefinition, BuildId, SkillCategory, SkillDefinition, SkillDescContext, SkillId } from './types';

// Board & Logical Coordinates (7 cols x 8 rows + launcher bay)
export const COLS = 7;
export const ROWS = 8;
export const SPAWN_ROWS = 5; // Top 5x7 spawn region
export const CELL = 58;
export const TOP_OFFSET = 10;
export const LOGICAL_W = COLS * CELL; // 406
export const LOGICAL_H = 528;
export const LAUNCH_Y = 500;

export const VISUAL_PAD = 2;
export const CORNER_R = 4.5;
export const BASE_BALL_R = 7.5;

// Physics (60Hz fixed timestep)
export const BALL_SPEED = 11.4;
export const MAX_BALL_SPEED = 17.5;
export const GRAVITY = 0.082;
export const SUBSTEPS = 4;
export const FIXED_DT = 1 / 60;
export const MAX_DT_CLAMP = 0.05;
export const FIRE_INTERVAL_TICKS = 4;

// Match & Timers
export const MAX_TURNS = 10;
export const BASE_SHOTS_PER_TURN = 2;
export const MAX_SHOTS_PER_TURN = 2;

export const AIM_TIME_NORMAL = 15.0;
export const SHOT_TIME_NORMAL = 8.0;
export const AIM_TIME_FAST = 7.0;
export const SHOT_TIME_FAST = 4.0;
export const AIM_COUNTDOWN_START = 5.0;
export const SHOT_COUNTDOWN_START = 3.0;

export const OPP_AIM_GRACE_SEC = 3.5;
export const SKILL_TIME_INITIAL = 5.0;
export const SKILL_TIME_REROLL = 4.0;
export const OPP_SKILL_GRACE_SEC = 4.0;

// Online Heartbeat
export const HB_SEND_INTERVAL_MS = 2500;
export const HB_CHECK_INTERVAL_MS = 1000;
export const HB_TIMEOUT_MS = 9000;

// Block HP & Damage Scaling (17-multiple scaling)
export const HP_UNIT = 17;
export const INITIAL_HP_MULT = 5; // 17 * 5 = 85
export const INITIAL_BASE_ATK = 27; // Power Lv1 (1.6x) = 43
export const DENY_BONUS_SCORE = 150;
export const MAX_REROLLS = 3;
export const MIN_TILT = -80.0;
export const MAX_TILT = 80.0;

// Performance Caps (60fps mobile budget)
export const MAX_PARTICLES = 150;
export const MAX_FLOATING_TEXTS = 30;
export const MAX_SHARDS = 36;
export const TRAIL_LEN = 5;

export const PENTATONIC_HZ = [
  261.63, 293.66, 329.63, 392.00, 440.00,
  523.25, 587.33, 659.25, 783.99, 880.00,
  1046.50, 1174.66, 1318.51, 1567.98
];

export const PLAYER_THEME: ReadonlyArray<{
  name: string;
  short: string;
  color: string;
  dim: string;
}> = [
  { name: 'PLAYER 1', short: 'P1', color: '#22d3ee', dim: '#0891b2' },
  { name: 'PLAYER 2', short: 'P2', color: '#fb7185', dim: '#e11d48' }
];

// Power build explosion scaling per level (index 0 = Lv1 .. index 4 = Lv5)
export const POWER_EXPLOSION_DMG_MULT: readonly [number, number, number, number, number] = [
  0.55, 0.70, 0.85, 1.0, 1.2
];
export const POWER_EXPLOSION_RADIUS_PX: readonly [number, number, number, number, number] = [
  CELL * 1.48, // Lv1: adjacent 8 cells
  CELL * 1.56, // Lv2: slightly wider 8 cells
  CELL * 1.66, // Lv3: expanded blast
  CELL * 1.82, // Lv4: ~1.5 cells
  CELL * 2.02  // Lv5: heavy blast radius
];
export const POWER_WALL_EXPLOSION_RADIUS_PX = CELL * 1.5;
export const POWER_MEGATON_RADIUS_PX = CELL * 2.35; // ~2 cells wide megaton impact

// Rush build scaling per level (index 0 = Lv1 .. index 4 = Lv5)
export const RUSH_DRILL_STEP: readonly [number, number, number, number, number] = [
  0.1, 0.12, 0.15, 0.18, 0.2
];
export const RUSH_DRILL_CAP: readonly [number, number, number, number, number] = [
  0.5, 0.6, 0.75, 0.9, 1.2
];
export const RUSH_SHARD_COUNT: readonly [number, number, number, number, number] = [
  1, 1, 2, 2, 3
];
export const RUSH_SHARD_DMG_MULT: readonly [number, number, number, number, number] = [
  0.5, 0.6, 0.6, 0.7, 0.75
];

// Trick build scaling per level (index 0 = Lv1 .. index 4 = Lv5)
export const TRICK_BASE_PIERCE: readonly [number, number, number, number, number] = [
  1, 1, 2, 2, 3
];
export const TRICK_MARK_MULT: readonly [number, number, number, number, number] = [
  1.0, 1.15, 1.3, 1.45, 1.65
];

// Sabotage (Disrupt) build scaling per level (index 0 = Lv1 .. index 4 = Lv5)
export const DISRUPT_STEAL_RATE: readonly [number, number, number, number, number] = [
  0.02, 0.04, 0.06, 0.08, 0.1
];
export const DISRUPT_PAINT_LIMIT: readonly [number, number, number, number, number] = [
  2, 2, 3, 3, 4
];
export const DISRUPT_SHOCKWAVE_MULT: readonly [number, number, number, number, number] = [
  0.5, 0.6, 0.7, 0.8, 0.95
];

export const BUILD_ORDER: readonly BuildId[] = ['power', 'trick', 'rush', 'disrupt'];

export const BUILD_DEFS: Record<BuildId, BuildDefinition> = {
  power: {
    id: 'power',
    name: 'シロクマ（パワー型）',
    short: 'シロクマ',
    concept: 'アイス・バズーカから巨大雪玉と氷雪爆発を叩き込み、硬いブロックや密集地帯を豪快に吹き飛ばす一撃制圧ビルド。',
    basicSummary: '初期弾数1発 / 弾サイズ1.35倍 / 弾速0.85倍',
    passiveSummary: 'ブロック破壊時に周囲（隣接8マス相当）へ氷雪爆発ダメージ。壁ヒット時は1発につき初回1回のみ着弾点周辺へ爆発。',
    ultimateName: 'ギガ・スノーバスター',
    ultimateDesc: '一掃達成の次ショットで1発目が巨大雪玉（1.8倍サイズ・2.5倍火力相当）に変化。壁に当たるたび氷雪爆発し、直接破壊スコアが2倍。',
    startBalls: 1,
    ballRadiusMult: 1.35,
    ballSpeedMult: 0.85,
    fireIntervalSec: 5 / 60,
    levelAtkMults: [1.6, 1.8, 2.0, 2.2, 2.5],
    levels: [
      '基礎火力1.6倍・弾サイズ1.35倍・弾速0.85倍・初期1発。破壊時氷雪爆発＆初回壁ヒット爆発。',
      '基礎火力1.8倍＆爆発強化。【重装甲貫通】HPが基礎火力の半分以下のブロック破壊時、1回だけ減速せず貫通。',
      '基礎火力2.0倍＆爆発強化。【誘爆連鎖】爆発で他ブロックを破壊した際、半分威力（23〜41）の氷雪小爆発が1回連鎖。',
      '基礎火力2.2倍＆範囲拡大。【ヘビーバウンド】壁爆発後、次のブロックへの直撃ダメージが1.3倍。',
      '基礎火力2.5倍＆爆発最大強化。【メガトン・インパクト】各ショット最初の1発目着弾時、2マス相当の広範囲氷雪爆発。'
    ],
    accentColor: '#38bdf8'
  },
  trick: {
    id: 'trick',
    name: 'キツネ（トリック型）',
    short: 'キツネ',
    concept: '陰陽ランチャーから放つ貫通陰陽玉でブロックを突き抜けながら「マーク」を刻み、現在弾数に応じた高火力一斉起爆で列ごと吹き飛ばすテクニカルビルド。',
    basicSummary: '初期2発（最大6発） / 発射間隔0.09秒 / 弾サイズ1.0倍 / 弾速1.15倍',
    passiveSummary: '【貫通＆マーキング】残り貫通があれば反射せず突き抜けて陰陽マーク付与。ショット終了時に「弾数×基礎火力×マーク倍率」で一斉起爆。',
    ultimateName: 'スナイパー・マーク',
    ultimateDesc: '一掃達成の次ショットで1発目が黄金×シアンの高速・全色貫通霊玉になり、触れた全ブロックへ強化マーク（1.5倍〜）を付与して一斉起爆する。',
    startBalls: 2,
    maxBalls: 6,
    baseAtkRef: 17,
    ballRadiusMult: 1.0,
    ballSpeedMult: 1.15,
    fireIntervalSec: 0.09,
    levelAtkMults: [0.7, 0.7, 0.7, 0.7, 0.7],
    levels: [
      '基本貫通1回・マーク威力 1発あたり12（2発時24）。初期2発（+1アイテムで最大6発）。',
      '基本貫通1回・マーク威力 1発あたり14（2発時28）。【マーク延長】壁に1回反射したあとでも残り貫通を維持。',
      '基本貫通2回・マーク威力 1発あたり16（2発時31）。【2枚抜きボーナス】同弾で2個連続マーク時、2個目のダメージ+3（計15）。',
      '基本貫通2回・マーク威力 1発あたり18（2発時35）。【連鎖マーク】マーク起爆で破壊時、隣接する未マーク1個へマーク転移。',
      '基本貫通3回・マーク威力 1発あたり20（2発時40）。【ファントムライン】各ショット1発目が壁到達まで無制限貫通＆マーク付与。'
    ],
    accentColor: '#22d3ee'
  },
  rush: {
    id: 'rush',
    name: 'シロヘビ（ラッシュ型）',
    short: 'シロヘビ',
    concept: 'スケイル・マシンガンから高速鱗弾を連射し、「連続ヒット加速」と「破壊時の小鱗拡散」で密集地帯をドリルのように突破するビルド。',
    basicSummary: '初期弾数4発 / 発射間隔0.06秒 / 弾サイズ0.85倍 / 弾速1.20倍',
    passiveSummary: '【連続ヒット加速】同じブロックへ連撃するほど威力上昇。【破壊時スプリット】破壊時に小鱗の破片弾を周囲へ拡散。',
    ultimateName: '千鱗弾幕',
    ultimateDesc: '一掃達成の次ショットで弾数+4発＆連続ヒット加速の上限解除（メテオ・ストリーム）。さらにブロック破壊ごとに小鱗の破片弾が必ず+2個追加拡散。',
    startBalls: 4,
    baseAtkRef: 30,
    ballRadiusMult: 0.85,
    ballSpeedMult: 1.2,
    fireIntervalSec: 0.06,
    levelAtkMults: [0.42, 0.45, 0.48, 0.52, 0.56],
    levels: [
      '単発13・連続ヒット+2（上限+7）・破壊時破片1個（ダメージ7）。',
      '単発14・連続ヒット+2（上限+9）・破壊時破片1個（ダメージ9）。【スリップストリーム】同弾道の後続弾速1.1倍。',
      '単発15・連続ヒット+3（上限+11）・破壊時破片2個（ダメージ9）。【チェイン・ブースト】破片撃破で1回だけ破片+1。',
      '単発16・連続ヒット+3（上限+15）・破壊時破片2個（ダメージ11）。',
      '単発17・連続ヒット+4（上限+21）・破壊時破片3個（ダメージ13）。【弾幕オーバードライブ】末尾弾が壁2反射で3分裂。'
    ],
    accentColor: '#10b981'
  },
  disrupt: {
    id: 'disrupt',
    name: 'インテリゴリラ（妨害型）',
    short: 'インテリゴリラ',
    concept: 'プレート・ランチャーから重量バーベルプレートを放ち、ノーマルと相手SPを「寝返りブロック」へ塗り替えてSPを奪いつつ、毎ターン相手のスコアを強奪する知性派盤面コントロールビルド。',
    basicSummary: '初期2発（最大6発） / 発射間隔0.09秒 / 弾サイズ1.05倍 / 弾速1.05倍',
    passiveSummary: '【スコア強奪】ターン開始時に相手スコアのLv×2%を強奪。【ペイント＆起爆】触れたノーマル/相手SPを寝返り化（紫）。破壊で+0.5 SP＆隣接4マス紫衝撃波。',
    ultimateName: 'メガ・ウエイト・ハック',
    ultimateDesc: '一掃達成の次ショットで1発目が変換上限なしの特大オーラ・プレート弾になり、ショット中の寝返り衝撃波ダメージ1.5倍。残存寝返り分も一掃時に+0.5 SP回収。',
    startBalls: 2,
    maxBalls: 6,
    baseAtkRef: 17,
    ballRadiusMult: 1.05,
    ballSpeedMult: 1.05,
    fireIntervalSec: 0.09,
    levelAtkMults: [0.65, 0.7, 0.75, 0.8, 0.9],
    levels: [
      'スコア強奪2%・変換上限2個/発・衝撃波6ダメージ・単発12。初期2発（+1アイテムで最大6発）。',
      'スコア強奪4%・変換上限2個/発・衝撃波8ダメージ・単発12。【SPロック】寝返らせた相手SPは相手が壊してもSP不可。',
      'スコア強奪6%・変換上限3個/発・衝撃波9ダメージ・単発13。【連鎖起爆】衝撃波で別寝返り破壊時、5ダメージの衝撃波が1回連鎖。',
      'スコア強奪8%・変換上限3個/発・衝撃波11ダメージ・単発14。【寝返りボーナス】寝返りブロック破壊スコア1.3倍。',
      'スコア強奪10%・変換上限4個/発・衝撃波15ダメージ・単発16。【ドミノ・ペイント】1発目ペイント時、隣接未変換1個にも自動伝播。'
    ],
    accentColor: '#a855f7'
  }
};

export const REROLL_COST_RATE = 0.1;

export const CAT_META: Record<SkillCategory, { label: string; colorClass: string }> = {
  power: { label: 'シロクマ固有', colorClass: 'text-sky-300' },
  trick: { label: 'キツネ固有', colorClass: 'text-cyan-300' },
  rush: { label: 'シロヘビ固有', colorClass: 'text-emerald-300' },
  disrupt: { label: 'ゴリラ固有', colorClass: 'text-purple-300' },
  common: { label: '共通', colorClass: 'text-slate-300' }
};

function ceilInt(v: number): number {
  return Math.max(1, Math.ceil(v - 1e-9));
}

function getBuildBaseAtkFloat(buildId: BuildId, buildLv: number): number {
  const def = BUILD_DEFS[buildId];
  const raw = def.baseAtkRef ?? INITIAL_BASE_ATK;
  const lvIdx = Math.max(0, Math.min(4, buildLv - 1));
  return raw * def.levelAtkMults[lvIdx];
}

function getBuildBaseAtk(buildId: BuildId, buildLv: number): number {
  return Math.max(1, Math.round(getBuildBaseAtkFloat(buildId, buildLv)));
}

function resolveCtxBaseAtkFloat(fallbackBuildId: BuildId, ctx?: SkillDescContext): number {
  const bid = ctx?.buildId ?? fallbackBuildId;
  const blv = ctx?.buildLv ?? 1;
  return getBuildBaseAtkFloat(bid, blv);
}

function resolveCtxBaseAtk(fallbackBuildId: BuildId, ctx?: SkillDescContext): number {
  if (ctx) return ctx.effectiveAtk;
  return getBuildBaseAtk(fallbackBuildId, 1);
}

export const SKILL_DEFS: readonly SkillDefinition[] = [
  // Power-Exclusive Skills (5)
  {
    id: 'wide_blast',
    cat: 'power',
    buildOnly: 'power',
    name: '爆風拡大',
    maxLv: 5,
    desc: (lv, ctx) => {
      const lvIdx = Math.max(0, Math.min(4, (ctx?.buildLv ?? 1) - 1));
      const baseCells = POWER_EXPLOSION_RADIUS_PX[lvIdx] / CELL;
      const mult = 1 + 0.25 + (lv - 1) * 0.15;
      const expanded = (baseCells * mult).toFixed(1);
      const baseStr = baseCells.toFixed(1);
      return `爆発の半径を ${expanded}マス に拡大（元 ${baseStr}マス／壁爆発なども同様に拡大）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const mult = 1 + 0.25 + (lv - 1) * 0.15;
      const lv1Cells = ((POWER_EXPLOSION_RADIUS_PX[0] / CELL) * mult).toFixed(1);
      const lv5Cells = ((POWER_EXPLOSION_RADIUS_PX[4] / CELL) * mult).toFixed(1);
      return `爆発の半径を ${lv1Cells}マス に拡大（ビルドLv5時は ${lv5Cells}マス）`;
    })
  },
  {
    id: 'ignition',
    cat: 'power',
    buildOnly: 'power',
    name: '連鎖の火種',
    maxLv: 5,
    desc: (lv, ctx) => {
      const baseAtk = resolveCtxBaseAtk('power', ctx);
      const dmg = ceilInt(baseAtk * (0.4 + (lv - 1) * 0.2));
      return `ブロック破壊時、最低HPの別ブロック1個へ ${dmg} ダメージの追撃（再連鎖なし）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.4 + (lv - 1) * 0.2;
      const lv1Dmg = ceilInt(getBuildBaseAtk('power', 1) * rate);
      const lv5Dmg = ceilInt(getBuildBaseAtk('power', 5) * rate);
      return `破壊時、盤面最低HPの別ブロック1個へ ${lv1Dmg}ダメージ追撃（ビルドLv5時は ${lv5Dmg}）`;
    })
  },
  {
    id: 'hunter',
    cat: 'power',
    buildOnly: 'power',
    name: 'ハンター',
    maxLv: 5,
    desc: (lv, ctx) => {
      const baseAtk = resolveCtxBaseAtk('power', ctx);
      const rate = 0.75 + (lv - 1) * 0.35;
      const bonus = ceilInt(baseAtk * rate);
      const total = ceilInt(baseAtk * (1 + rate));
      return `上下左右に隣接ブロックがない孤立ブロックへの直撃ダメージ +${bonus}（計${total}）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.75 + (lv - 1) * 0.35;
      const b1 = getBuildBaseAtk('power', 1);
      const b5 = getBuildBaseAtk('power', 5);
      return `孤立ブロック（4方向隣接なし）への直撃ダメージ +${ceilInt(b1 * rate)}（計${ceilInt(b1 * (1 + rate))} / ビルドLv5時は計${ceilInt(b5 * (1 + rate))}）`;
    })
  },
  {
    id: 'pierce_one',
    cat: 'power',
    buildOnly: 'power',
    name: '一点突破',
    maxLv: 5,
    desc: (lv, ctx) => {
      const baseAtk = resolveCtxBaseAtk('power', ctx);
      const rate = 0.6 + (lv - 1) * 0.3;
      const bonus = ceilInt(baseAtk * rate);
      const total = ceilInt(baseAtk * (1 + rate));
      return `各ショット最初の1発目のダメージ +${bonus}（計${total}）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.6 + (lv - 1) * 0.3;
      const b1 = getBuildBaseAtk('power', 1);
      const b5 = getBuildBaseAtk('power', 5);
      return `各ショット1発目の直撃ダメージ +${ceilInt(b1 * rate)}（計${ceilInt(b1 * (1 + rate))} / ビルドLv5時は計${ceilInt(b5 * (1 + rate))}）`;
    })
  },
  {
    id: 'heavy_impact',
    cat: 'power',
    buildOnly: 'power',
    name: 'ヘビーインパクト',
    maxLv: 5,
    desc: (lv, ctx) => {
      const lvIdx = Math.max(0, Math.min(4, (ctx?.buildLv ?? 1) - 1));
      const mult = 1 + 0.35 + (lv - 1) * 0.2;
      const baseAtk = resolveCtxBaseAtk('power', ctx);
      const baseWall = baseAtk * POWER_EXPLOSION_DMG_MULT[lvIdx];
      const baseWallInt = ceilInt(baseWall);
      const totalWallInt = ceilInt(baseWall * mult);
      const baseCells = POWER_WALL_EXPLOSION_RADIUS_PX / CELL;
      const expanded = (baseCells * mult).toFixed(1);
      const baseStr = baseCells.toFixed(1);
      return `壁ヒット時の爆発ダメージが ${totalWallInt} に上昇（元 ${baseWallInt}）＆半径を ${expanded}マス に拡大（元 ${baseStr}マス）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const mult = 1 + 0.35 + (lv - 1) * 0.2;
      const lv1Dmg = ceilInt(getBuildBaseAtk('power', 1) * POWER_EXPLOSION_DMG_MULT[0] * mult);
      const lv5Dmg = ceilInt(getBuildBaseAtk('power', 5) * POWER_EXPLOSION_DMG_MULT[4] * mult);
      const expanded = ((POWER_WALL_EXPLOSION_RADIUS_PX / CELL) * mult).toFixed(1);
      return `壁ヒット時の爆発ダメージ ${lv1Dmg}（ビルドLv5時は ${lv5Dmg}）＆半径を ${expanded}マス に拡大`;
    })
  },
  // Trick-Exclusive Skills (5)
  {
    id: 'pierce_normal',
    cat: 'trick',
    buildOnly: 'trick',
    name: 'ノーマル貫通',
    maxLv: 5,
    desc: (lv) =>
      lv >= 3
        ? `ノーマルブロックへの貫通 +${lv}回（Lv3以上：ノーマル貫通時に残り貫通回数を消費しない）`
        : `ノーマルブロックに対する貫通回数 +${lv}回`,
    levels: [
      'ノーマルブロックに対する貫通回数 +1回',
      'ノーマルブロックに対する貫通回数 +2回',
      'ノーマルブロックに対する貫通回数 +3回＆ノーマル貫通時に残り貫通回数を消費しない',
      'ノーマルブロックに対する貫通回数 +4回＆ノーマル貫通時に残り貫通回数を消費しない',
      'ノーマルブロックに対する貫通回数 +5回＆ノーマル貫通時に残り貫通回数を消費しない'
    ]
  },
  {
    id: 'pierce_self_sp',
    cat: 'trick',
    buildOnly: 'trick',
    name: '自色SP貫通',
    maxLv: 5,
    desc: (lv) => `自分のSPブロックに対する貫通回数 +${lv}回`,
    levels: [
      '自分のSPブロックに対する貫通回数 +1回',
      '自分のSPブロックに対する貫通回数 +2回',
      '自分のSPブロックに対する貫通回数 +3回',
      '自分のSPブロックに対する貫通回数 +4回',
      '自分のSPブロックに対する貫通回数 +5回'
    ]
  },
  {
    id: 'pierce_opp_sp',
    cat: 'trick',
    buildOnly: 'trick',
    name: '相手SP貫通',
    maxLv: 5,
    desc: (lv, ctx) => {
      const lvIdx = Math.max(0, Math.min(4, (ctx?.buildLv ?? 1) - 1));
      const balls = ctx?.ballCount ?? 2;
      const baseFloat = resolveCtxBaseAtkFloat('trick', ctx);
      const baseMark = balls * baseFloat * TRICK_MARK_MULT[lvIdx];
      const rate = 0.35 + (lv - 1) * 0.2;
      const bonus = ceilInt(baseMark * rate);
      const total = ceilInt(baseMark * (1 + rate));
      return `相手SPブロックへの貫通 +${lv}回＆相手SPへのマーキングダメージ +${bonus}（現在${balls}発で計${total}）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.35 + (lv - 1) * 0.2;
      const perBall = getBuildBaseAtkFloat('trick', 1) * TRICK_MARK_MULT[0];
      const twoBallTotal = ceilInt(perBall * 2 * (1 + rate));
      return `相手SP貫通 +${lv}回＆相手SPマークダメージ 1弾あたり +${ceilInt(perBall * rate)}（2発時 計${twoBallTotal}）`;
    })
  },
  {
    id: 'mark_boost',
    cat: 'trick',
    buildOnly: 'trick',
    name: 'マーク強化',
    maxLv: 5,
    desc: (lv, ctx) => {
      const lvIdx = Math.max(0, Math.min(4, (ctx?.buildLv ?? 1) - 1));
      const balls = ctx?.ballCount ?? 2;
      const baseFloat = resolveCtxBaseAtkFloat('trick', ctx);
      const baseMark = balls * baseFloat * TRICK_MARK_MULT[lvIdx];
      const rate = 0.25 + (lv - 1) * 0.15;
      const bonus = ceilInt(baseMark * rate);
      const total = ceilInt(baseMark * (1 + rate));
      return `マーキング起爆ダメージ +${bonus}（現在${balls}発で計${total}）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.25 + (lv - 1) * 0.15;
      const baseLv1 = getBuildBaseAtkFloat('trick', 1) * TRICK_MARK_MULT[0];
      const baseLv5 = getBuildBaseAtkFloat('trick', 5) * TRICK_MARK_MULT[4];
      const twoBallTotal = ceilInt(baseLv1 * 2 * (1 + rate));
      const maxTotal = ceilInt(baseLv5 * 6 * (1 + rate));
      return `マーク起爆ダメージ 1弾あたり +${ceilInt(baseLv1 * rate)}（Lv1・2発時 計${twoBallTotal} / Lv5・6発時 計${maxTotal}）`;
    })
  },
  {
    id: 'mark_detonate',
    cat: 'trick',
    buildOnly: 'trick',
    name: '追撃起爆',
    maxLv: 5,
    desc: (lv, ctx) => {
      const baseFloat = resolveCtxBaseAtkFloat('trick', ctx);
      const dmg = ceilInt(baseFloat * (0.6 + (lv - 1) * 0.25));
      return `マーク付きブロックへの2回目以降ヒットまたは一斉起爆時、+${dmg} の追加固定ダメージ`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const dmg = ceilInt(getBuildBaseAtkFloat('trick', 1) * (0.6 + (lv - 1) * 0.25));
      return `マーク起爆時（2射目ヒット/一斉起爆）に +${dmg} の追加固定ダメージ`;
    })
  },
  // Rush-Exclusive Skills (5)
  {
    id: 'drill_boost',
    cat: 'rush',
    buildOnly: 'rush',
    name: 'ドリル強化',
    maxLv: 5,
    desc: (lv, ctx) => {
      const lvIdx = Math.max(0, Math.min(4, (ctx?.buildLv ?? 1) - 1));
      const baseFloat = resolveCtxBaseAtkFloat('rush', ctx);
      const totalStep = RUSH_DRILL_STEP[lvIdx] + 0.1 + (lv - 1) * 0.05;
      const totalCap = RUSH_DRILL_CAP[lvIdx] + 0.3 + (lv - 1) * 0.2;
      const stepDmg = ceilInt(baseFloat * totalStep);
      const capDmg = ceilInt(baseFloat * totalCap);
      const maxHit = ceilInt(baseFloat * (1 + totalCap));
      return `連続ヒット加速が1ヒットごと +${stepDmg}・上限 +${capDmg}（最大単発 ${maxHit}）に強化`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const addStep = 0.1 + (lv - 1) * 0.05;
      const addCap = 0.3 + (lv - 1) * 0.2;
      const b1 = getBuildBaseAtkFloat('rush', 1);
      const b5 = getBuildBaseAtkFloat('rush', 5);
      const s1 = ceilInt(b1 * (RUSH_DRILL_STEP[0] + addStep));
      const c1 = ceilInt(b1 * (RUSH_DRILL_CAP[0] + addCap));
      const s5 = ceilInt(b5 * (RUSH_DRILL_STEP[4] + addStep));
      const c5 = ceilInt(b5 * (RUSH_DRILL_CAP[4] + addCap));
      return `連続ヒット加速 1ヒットごと +${s1}・上限 +${c1}（ビルドLv5時は +${s5}・上限 +${c5}）`;
    })
  },
  {
    id: 'extra_shard',
    cat: 'rush',
    buildOnly: 'rush',
    name: '破片増量',
    maxLv: 5,
    desc: (lv, ctx) => {
      const lvIdx = Math.max(0, Math.min(4, (ctx?.buildLv ?? 1) - 1));
      const baseFloat = resolveCtxBaseAtkFloat('rush', ctx);
      const rate = 0.2 + (lv - 1) * 0.15;
      const baseShard = ceilInt(baseFloat * RUSH_SHARD_DMG_MULT[lvIdx]);
      const newShard = ceilInt(baseFloat * RUSH_SHARD_DMG_MULT[lvIdx] * (1 + rate));
      return `破壊時の破片弾 +${Math.min(3, lv)}個＆破片ダメージが ${newShard} に上昇（元 ${baseShard}）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.2 + (lv - 1) * 0.15;
      const s1 = ceilInt(getBuildBaseAtkFloat('rush', 1) * RUSH_SHARD_DMG_MULT[0] * (1 + rate));
      const s5 = ceilInt(getBuildBaseAtkFloat('rush', 5) * RUSH_SHARD_DMG_MULT[4] * (1 + rate));
      return `破壊時の破片弾 +${Math.min(3, lv)}個${lv >= 4 ? '（上限）' : ''}＆破片ダメージ ${s1}（ビルドLv5時は ${s5}）`;
    })
  },
  {
    id: 'wall_split',
    cat: 'rush',
    buildOnly: 'rush',
    name: 'スプリットバウンド',
    maxLv: 5,
    desc: (lv) => `ショット1発目が壁に2回反射した瞬間、破片弾を ${1 + lv}個 周囲へ拡散`,
    levels: [
      '1発目の2回目壁反射時、破片弾を2個拡散',
      '1発目の2回目壁反射時、破片弾を3個拡散',
      '1発目の2回目壁反射時、破片弾を4個拡散',
      '1発目の2回目壁反射時、破片弾を5個拡散',
      '1発目の2回目壁反射時、破片弾を6個拡散'
    ]
  },
  {
    id: 'rush_chase',
    cat: 'rush',
    buildOnly: 'rush',
    name: '追い打ち弾',
    maxLv: 5,
    desc: (lv, ctx) => {
      const baseFloat = resolveCtxBaseAtkFloat('rush', ctx);
      const dmg = ceilInt(baseFloat * (0.6 + (lv - 1) * 0.25));
      return `ブロック破壊時、最低HPブロック1個へ ${dmg} ダメージの追尾小弾を1発放つ`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.6 + (lv - 1) * 0.25;
      const d1 = ceilInt(getBuildBaseAtkFloat('rush', 1) * rate);
      const d5 = ceilInt(getBuildBaseAtkFloat('rush', 5) * rate);
      return `破壊時、盤面最低HPへ ${d1}ダメージの追尾小弾を1発放つ（ビルドLv5時は ${d5}）`;
    })
  },
  {
    id: 'tempo_drive',
    cat: 'rush',
    buildOnly: 'rush',
    name: '加速リズム',
    maxLv: 5,
    desc: (lv, ctx) => {
      const baseFloat = resolveCtxBaseAtkFloat('rush', ctx);
      const rate = 0.25 + (lv - 1) * 0.15;
      const bonus = ceilInt(baseFloat * rate);
      const total = ceilInt(baseFloat * (1 + rate));
      return `同一ターン2射目以降、全弾の弾速1.15倍＆単発ダメージ +${bonus}（計${total}）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.25 + (lv - 1) * 0.15;
      const b1 = getBuildBaseAtkFloat('rush', 1);
      const b5 = getBuildBaseAtkFloat('rush', 5);
      return `同一ターン2射目以降、弾速1.15倍＆単発ダメージ +${ceilInt(b1 * rate)}（計${ceilInt(b1 * (1 + rate))} / ビルドLv5時は計${ceilInt(b5 * (1 + rate))}）`;
    })
  },
  // Sabotage (Disrupt)-Exclusive Skills (5)
  {
    id: 'paint_limit',
    cat: 'disrupt',
    buildOnly: 'disrupt',
    name: 'ワイドペイント',
    maxLv: 5,
    desc: (lv) => `1発あたりの寝返り変換上限が +${lv}個 増加`,
    levels: [
      '1発あたりの寝返り変換上限 +1個',
      '1発あたりの寝返り変換上限 +2個',
      '1発あたりの寝返り変換上限 +3個',
      '1発あたりの寝返り変換上限 +4個',
      '1発あたりの寝返り変換上限 +5個'
    ]
  },
  {
    id: 'convert_blast',
    cat: 'disrupt',
    buildOnly: 'disrupt',
    name: '寝返り起爆',
    maxLv: 5,
    desc: (lv, ctx) => {
      const lvIdx = Math.max(0, Math.min(4, (ctx?.buildLv ?? 1) - 1));
      const baseFloat = resolveCtxBaseAtkFloat('disrupt', ctx);
      const rate = 0.3 + (lv - 1) * 0.2;
      const baseWave = ceilInt(baseFloat * DISRUPT_SHOCKWAVE_MULT[lvIdx]);
      const newWave = ceilInt(baseFloat * DISRUPT_SHOCKWAVE_MULT[lvIdx] * (1 + rate));
      return `寝返りブロック破壊時の衝撃波ダメージが ${newWave} に上昇（元 ${baseWave}）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const rate = 0.3 + (lv - 1) * 0.2;
      const w1 = ceilInt(getBuildBaseAtkFloat('disrupt', 1) * DISRUPT_SHOCKWAVE_MULT[0] * (1 + rate));
      const w5 = ceilInt(getBuildBaseAtkFloat('disrupt', 5) * DISRUPT_SHOCKWAVE_MULT[4] * (1 + rate));
      return `寝返りブロック破壊時の衝撃波ダメージ ${w1}（ビルドLv5時は ${w5}）`;
    })
  },
  {
    id: 'paint_spread',
    cat: 'disrupt',
    buildOnly: 'disrupt',
    name: '感染拡散',
    maxLv: 5,
    desc: (lv) => {
      const counts = [1, 2, 2, 3, 4];
      const c = counts[Math.min(4, Math.max(0, lv - 1))];
      return lv >= 3
        ? `寝返りブロック破壊時、未変換ブロック ${c}個 を自動寝返り化（相手SP優先）`
        : `寝返りブロック破壊時、盤面の未変換ブロック ${c}個 を自動で寝返らせる`;
    },
    levels: [
      '寝返りブロック破壊時、盤面の未変換（ノーマル/相手SP）1個を自動寝返り化',
      '寝返りブロック破壊時、盤面の未変換2個を自動寝返り化',
      '寝返りブロック破壊時、盤面の未変換2個を自動寝返り化（相手SP優先）',
      '寝返りブロック破壊時、盤面の未変換3個を自動寝返り化（相手SP優先）',
      '寝返りブロック破壊時、盤面の未変換4個を自動寝返り化（相手SP優先）'
    ]
  },
  {
    id: 'sp_siphon',
    cat: 'disrupt',
    buildOnly: 'disrupt',
    name: '略奪の心得',
    maxLv: 5,
    desc: (lv, ctx) => {
      const spVal = lv >= 3 ? '1.0' : '0.75';
      const rate = [0, 0.15, 0.2, 0.3, 0.45][Math.min(4, Math.max(0, lv - 1))];
      if (rate <= 0) {
        return `寝返らせた相手SPブロック破壊時の獲得SPが 0.5 → ${spVal} に増加`;
      }
      const baseFloat = resolveCtxBaseAtkFloat('disrupt', ctx);
      const bonus = ceilInt(baseFloat * rate);
      const total = ceilInt(baseFloat * (1 + rate));
      return `寝返らせた相手SPブロック破壊時の獲得SPが ${spVal} に増加＆相手SP直撃ダメージ +${bonus}（計${total}）`;
    },
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const spVal = lv >= 3 ? '1.0' : '0.75';
      const rate = [0, 0.15, 0.2, 0.3, 0.45][lv - 1];
      if (rate <= 0) {
        return '寝返らせた相手SPブロック破壊時の獲得SPが 0.5 → 0.75 に増加';
      }
      const b1 = getBuildBaseAtkFloat('disrupt', 1);
      const b5 = getBuildBaseAtkFloat('disrupt', 5);
      return `寝返らせた相手SP破壊時の獲得SP ${spVal}＆相手SP直撃ダメージ +${ceilInt(b1 * rate)}（計${ceilInt(b1 * (1 + rate))} / ビルドLv5時は計${ceilInt(b5 * (1 + rate))}）`;
    })
  },
  {
    id: 'sabotage_debuff',
    cat: 'disrupt',
    buildOnly: 'disrupt',
    name: '妨害トラップ',
    maxLv: 4,
    desc: (lv, ctx) => {
      const rate = Math.min(0.35, 0.2 + (lv - 1) * 0.05);
      if (ctx?.oppEffectiveAtk) {
        const reduce = ceilInt(ctx.oppEffectiveAtk * rate);
        const after = Math.max(1, ctx.oppEffectiveAtk - reduce);
        return `寝返りブロックを2個以上残してターンを渡すと、次の相手ターン最初の1発の与ダメージ -${reduce}（${ctx.oppEffectiveAtk}→${after}）`;
      }
      return `寝返りブロックを2個以上残してターンを渡すと、次の相手ターン最初の1発の与ダメージ -${Math.round(rate * 100)}%`;
    },
    levels: [
      '寝返り2個以上残してターン終了時、次相手ターン最初の1発の与ダメージ -20%',
      '寝返り2個以上残してターン終了時、次相手ターン最初の1発の与ダメージ -25%',
      '寝返り2個以上残してターン終了時、次相手ターン最初の1発の与ダメージ -30%',
      '寝返り2個以上残してターン終了時、次相手ターン最初の1発の与ダメージ -35%（最大）'
    ]
  },
  // Common Skills (5)
  {
    id: 'first_strike',
    cat: 'common',
    name: '先制破壊',
    maxLv: 5,
    desc: (lv, ctx) => {
      const rate = 0.45 + (lv - 1) * 0.25;
      if (ctx) {
        const bonus = ceilInt(ctx.effectiveAtk * rate);
        const total = ceilInt(ctx.effectiveAtk * (1 + rate));
        return `HP満タンのブロックに対する初撃ダメージ +${bonus}（計${total}）`;
      }
      return `HP満タンのブロックに対する初撃ダメージ +${Math.round(rate * 100)}%`;
    },
    levels: [
      'HP満タンのブロックへの初撃ダメージ +45%',
      'HP満タンのブロックへの初撃ダメージ +70%',
      'HP満タンのブロックへの初撃ダメージ +95%',
      'HP満タンのブロックへの初撃ダメージ +120%',
      'HP満タンのブロックへの初撃ダメージ +145%'
    ]
  },
  {
    id: 'adversity',
    cat: 'common',
    name: '逆境',
    maxLv: 5,
    desc: (lv, ctx) => {
      const rate = 0.35 + (lv - 1) * 0.2;
      if (ctx) {
        const bonus = ceilInt(ctx.effectiveAtk * rate);
        const total = ceilInt(ctx.effectiveAtk * (1 + rate));
        return `相手よりスコアが低い場合、与ダメージ +${bonus}（計${total}）`;
      }
      return `相手よりスコアが低い場合、与ダメージ +${Math.round(rate * 100)}%`;
    },
    levels: [
      'スコア劣勢時、与ダメージ +35%',
      'スコア劣勢時、与ダメージ +55%',
      'スコア劣勢時、与ダメージ +75%',
      'スコア劣勢時、与ダメージ +95%',
      'スコア劣勢時、与ダメージ +115%'
    ]
  },
  {
    id: 'assist_laser',
    cat: 'common',
    name: '補助レーザー',
    maxLv: 5,
    desc: (lv) => {
      if (lv === 1) return '発射直前、上端両角のうち存在する1個をレーザーで即時破壊';
      if (lv === 2) return '発射直前、上端両角を最大2個レーザーで即時破壊';
      if (lv === 3) return '発射直前、両角を優先破壊（両角なし時は壁際ブロック1個を破壊）';
      if (lv === 4) return '発射直前、両角を優先破壊（両角なし時は壁際ブロック2個を破壊）';
      return '発射直前、両角を優先しつつ壁際ブロックを合計3個まで即時破壊';
    },
    levels: [
      '両角（上端左右隅）のうち存在するどちらか1個を即時破壊',
      '両角（上端左右隅）を最大2個まで即時破壊',
      '両角を優先破壊。両角がない場合は壁際ブロックを1個破壊',
      '両角を優先破壊。両角がない場合は壁際ブロックを2個破壊',
      '両角を優先しつつ、壁際ブロックを合計3個まで即時破壊'
    ]
  },
  {
    id: 'precision',
    cat: 'common',
    instantMax: true,
    name: '精密予測＆角補正',
    maxLv: 5,
    desc: () => '【取得即Lv.5 MAX】エイム予測線を反射2回まで延長し、盤面隅ヒット時のバウンドを中央方向へ補正',
    levels: [
      '取得と同時にLv.5（MAX）到達：反射2回予測線＋盤面隅バウンドの中央補正'
    ]
  },
  {
    id: 'sp_boost',
    cat: 'common',
    name: 'SPオーバーチャージ',
    maxLv: 5,
    desc: (lv, ctx) => {
      if (ctx) {
        const dmg = ceilInt(ctx.effectiveAtk * 0.8 * lv);
        return `自色SPブロック破壊時、周囲4マスへ ${dmg} ダメージの小衝撃波を発生`;
      }
      return `自色SPブロック破壊時、周囲4マスへ基礎火力の ${lv * 80}% の小衝撃波を発生`;
    },
    levels: [
      '自色SP破壊時、周囲4マスへ基礎火力の80%の小衝撃波',
      '自色SP破壊時、周囲4マスへ基礎火力の160%の小衝撃波',
      '自色SP破壊時、周囲4マスへ基礎火力の240%の小衝撃波',
      '自色SP破壊時、周囲4マスへ基礎火力の320%の小衝撃波',
      '自色SP破壊時、周囲4マスへ基礎火力の400%の小衝撃波'
    ]
  }
];

export const SKILL_MAP: Record<SkillId, SkillDefinition> = SKILL_DEFS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<SkillId, SkillDefinition>
);

export function createEmptySkills(): Record<SkillId, number> {
  return {
    wide_blast: 0,
    ignition: 0,
    hunter: 0,
    pierce_one: 0,
    heavy_impact: 0,
    pierce_normal: 0,
    pierce_self_sp: 0,
    pierce_opp_sp: 0,
    mark_boost: 0,
    mark_detonate: 0,
    drill_boost: 0,
    extra_shard: 0,
    wall_split: 0,
    rush_chase: 0,
    tempo_drive: 0,
    paint_limit: 0,
    convert_blast: 0,
    paint_spread: 0,
    sp_siphon: 0,
    sabotage_debuff: 0,
    first_strike: 0,
    adversity: 0,
    assist_laser: 0,
    precision: 0,
    sp_boost: 0
  };
}
