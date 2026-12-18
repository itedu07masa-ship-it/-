export type BuildId = 'power' | 'trick' | 'rush' | 'disrupt';

export type SkillCategory = 'power' | 'trick' | 'rush' | 'disrupt' | 'common';

export type SkillId =
  | 'wide_blast'
  | 'ignition'
  | 'hunter'
  | 'pierce_one'
  | 'heavy_impact'
  | 'pierce_normal'
  | 'pierce_self_sp'
  | 'pierce_opp_sp'
  | 'mark_boost'
  | 'mark_detonate'
  | 'drill_boost'
  | 'extra_shard'
  | 'wall_split'
  | 'rush_chase'
  | 'tempo_drive'
  | 'paint_limit'
  | 'convert_blast'
  | 'paint_spread'
  | 'sp_siphon'
  | 'sabotage_debuff'
  | 'first_strike'
  | 'adversity'
  | 'assist_laser'
  | 'precision'
  | 'sp_boost';

export type GameState = 'TITLE' | 'AIM' | 'FIRING' | 'SKILL' | 'GAMEOVER';

export interface BuildDefinition {
  id: BuildId;
  name: string;
  short: string;
  concept: string;
  basicSummary: string;
  passiveSummary: string;
  ultimateName: string;
  ultimateDesc: string;
  startBalls: number;
  maxBalls?: number;
  baseAtkRef?: number;
  ballRadiusMult: number;
  ballSpeedMult: number;
  fireIntervalSec: number;
  levelAtkMults: [number, number, number, number, number];
  levels: [string, string, string, string, string];
  accentColor: string;
}

export interface SkillDescContext {
  buildId: BuildId;
  buildLv: number;
  ballCount: number;
  effectiveAtk: number;
  oppEffectiveAtk?: number;
}

export interface SkillDefinition {
  id: SkillId;
  cat: SkillCategory;
  buildOnly?: BuildId;
  instantMax?: boolean;
  name: string;
  maxLv: number;
  desc: (lv: number, ctx?: SkillDescContext) => string;
  levels: string[];
}

export interface PlayerSkillState {
  ballCount: number;
  sp: number;
  upgradeCount: number;
  totalCombo: number;
  comboBonusGiven: number;
  skills: Record<SkillId, number>;
}

export interface PlayerState {
  buildId: BuildId;
  buildLv: number;
  overdriveReady: boolean;
  score: number;
  maxShotCombo: number;
  allClears: number;
  build: PlayerSkillState;
}

export interface BlockEntity {
  id: string;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  owner: -1 | 0 | 1;
  flash: number;
  markedBy: -1 | 0 | 1;
  markPowerMult: number;
  markDetonatedThisShot: boolean;
  markTwoPieceBonus: boolean;
  convertedBy: -1 | 0 | 1;
  convertedOriginalOwner: -1 | 0 | 1;
  convertedSpAwarded: boolean;
}

export interface ItemEntity {
  row: number;
  col: number;
  x: number;
  y: number;
  r: number;
  collected: boolean;
  pulse: number;
}

export interface BallEntity {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  hasHitWall: boolean;
  wallBounceCount: number;
  wallExplosionUsed: boolean;
  heavyBoundBuff: boolean;
  heavyPierceUsed: boolean;
  megatonReady: boolean;
  gigaBuster: boolean;
  ceilingBoosted: boolean;
  mirrorSplitUsed: boolean;
  bounceCount: number;
  pierceLeft: number;
  pierceNormalLeft: number;
  pierceSelfSpLeft: number;
  pierceOppSpLeft: number;
  phantomLine: boolean;
  sniperMark: boolean;
  marksAppliedCount: number;
  paintActive: boolean;
  paintLeft: number;
  mindHackUnlimited: boolean;
  sabotageDebuffMult: number;
  canSplitOnHit: boolean;
  isFirstBall: boolean;
  isLastBall: boolean;
  slipstreamApplied: boolean;
  wallSplitSkillUsed: boolean;
  rushOverdriveSplitUsed: boolean;
  drillCharge: number;
  dmgScale: number;
  insideBlocks: Set<string>;
  trail: Array<{ x: number; y: number }>;
}

export interface ShardEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  color: string;
  life: number;
  bouncesLeft: number;
  isChaser: boolean;
  targetId: string | null;
  chainDepth: number;
  ignoreBlockId: string | null;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  shape?: 'circle' | 'diamond' | 'triangle';
  rot?: number;
}

export interface FloatingTextEntity {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface LaserEntity {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  color: string;
  coreColor: string;
}

export interface EffectEntity {
  type: 'explosion' | 'megaton' | 'ripple' | 'shockwave' | 'crosswave' | 'lockon' | 'slash' | 'cross';
  x: number;
  y: number;
  r: number;
  maxR: number;
  ang?: number;
  color: string;
  life: number;
}

export interface OnlineAction {
  seq: number;
  type: 'FIRE' | 'REROLL' | 'SELECT_SKILL';
  player: 0 | 1;
  angle?: number;
  skillId?: SkillId;
}

export interface PlayerHudSnapshot {
  buildId: BuildId;
  buildLv: number;
  overdriveReady: boolean;
  score: number;
  sp: number;
  requiredSp: number;
  ballCount: number;
  effectiveAtk: number;
  adversityBonusPct: number;
  sabotageDebuffPct: number;
  totalCombo: number;
  maxShotCombo: number;
  allClears: number;
  skills: Record<SkillId, number>;
}

export interface BannerSnapshot {
  title: string;
  sub: string;
  playerIdx: 0 | 1;
  accent?: string;
}

export interface SkillModalSnapshot {
  playerIdx: 0 | 1;
  choices: SkillId[];
  rerollsLeft: number;
  rerollCost: number;
  canReroll: boolean;
  rerollDisabledReason: string;
  timer: number;
  timerMax: number;
  hasTimeLimit: boolean;
  isUnlimitedFreeReroll: boolean;
  isMyChoice: boolean;
}

export interface NextBoardCell {
  row: number;
  col: number;
  owner: -1 | 0 | 1;
}

export interface NextWavePreview {
  hpMultiplier: number;
  hp: number;
  cells: NextBoardCell[];
}

export interface HudSnapshot {
  gameState: GameState;
  turn: number;
  maxTurns: number;
  round: number;
  maxRounds: number;
  isAllClearDelay: boolean;
  currentPlayer: 0 | 1;
  shotsLeft: number;
  totalAllClears: number;
  turnAllClearCount: number;
  zoneLevel: number;
  zoneMult: number;
  isAccelerated: boolean;
  hpMultiplier: number;
  currentBlockHp: number;
  nextWave: NextWavePreview | null;
  aimTimeLimit: number;
  shotTimeLimit: number;
  aimTimer: number;
  shotElapsed: number;
  aimTilt: number;
  speedLevel: 1 | 2 | 3;
  shareMode: boolean;
  isOnline: boolean;
  myPlayerIdx: 0 | 1;
  roomCode: string | null;
  canControlCurrent: boolean;
  hintDismissed: boolean;
  players: [PlayerHudSnapshot, PlayerHudSnapshot];
  banner: BannerSnapshot | null;
  skillModal: SkillModalSnapshot | null;
  opponentLeftReason: string | null;
}
