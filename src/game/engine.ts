import { sound } from './audio';
import {
  AIM_COUNTDOWN_START,
  AIM_TIME_FAST,
  AIM_TIME_NORMAL,
  BALL_SPEED,
  BASE_BALL_R,
  BASE_SHOTS_PER_TURN,
  BUILD_DEFS,
  CELL,
  COLS,
  CORNER_R,
  createEmptySkills,
  DENY_BONUS_SCORE,
  DISRUPT_PAINT_LIMIT,
  DISRUPT_SHOCKWAVE_MULT,
  DISRUPT_STEAL_RATE,
  FIXED_DT,
  GRAVITY,
  HP_UNIT,
  INITIAL_BASE_ATK,
  INITIAL_HP_MULT,
  LAUNCH_Y,
  LOGICAL_H,
  LOGICAL_W,
  MAX_BALL_SPEED,
  MAX_DT_CLAMP,
  MAX_FLOATING_TEXTS,
  MAX_PARTICLES,
  MAX_REROLLS,
  MAX_SHARDS,
  MAX_SHOTS_PER_TURN,
  MAX_TILT,
  MAX_TURNS,
  MIN_TILT,
  OPP_AIM_GRACE_SEC,
  OPP_SKILL_GRACE_SEC,
  PLAYER_THEME,
  POWER_EXPLOSION_DMG_MULT,
  POWER_EXPLOSION_RADIUS_PX,
  POWER_MEGATON_RADIUS_PX,
  POWER_WALL_EXPLOSION_RADIUS_PX,
  REROLL_COST_RATE,
  ROWS,
  RUSH_DRILL_CAP,
  RUSH_DRILL_STEP,
  RUSH_SHARD_COUNT,
  RUSH_SHARD_DMG_MULT,
  SHOT_COUNTDOWN_START,
  SHOT_TIME_FAST,
  SHOT_TIME_NORMAL,
  SKILL_DEFS,
  SKILL_MAP,
  SKILL_TIME_INITIAL,
  SKILL_TIME_REROLL,
  SPAWN_ROWS,
  SUBSTEPS,
  TOP_OFFSET,
  TRAIL_LEN,
  TRICK_BASE_PIERCE,
  TRICK_MARK_MULT,
  VISUAL_PAD
} from './constants';
import { OnlineRoomManager } from './online';
import type {
  BallEntity,
  BannerSnapshot,
  BlockEntity,
  BuildId,
  EffectEntity,
  FloatingTextEntity,
  GameState,
  HudSnapshot,
  ItemEntity,
  LaserEntity,
  NextBoardCell,
  NextWavePreview,
  OnlineAction,
  ParticleEntity,
  PlayerHudSnapshot,
  PlayerSkillState,
  PlayerState,
  ShardEntity,
  SkillDefinition,
  SkillId
} from './types';

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class BuzzRogueEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;

  // Deterministic Mulberry32 PRNG
  private rngState = 123456789;

  // Match State
  private gameState: GameState = 'TITLE';
  private shareMode = false;
  private selectedBuilds: [BuildId, BuildId] = ['power', 'power'];
  private turn = 1;
  private currentPlayer: 0 | 1 = 0;
  private shotsLeft = BASE_SHOTS_PER_TURN;
  private shotFinished = false;
  private totalAllClears = 0;
  private turnAllClearCount = 0;
  private hpMultiplier = INITIAL_HP_MULT;
  private currentBlockHp = HP_UNIT * INITIAL_HP_MULT;
  private nextWave: NextWavePreview | null = null;
  private blockIdSeq = 1;

  // Launcher & Visual FX
  private launcherX = LOGICAL_W / 2;
  private aimTilt = 0.0;
  private recoilOffset = 0;
  private rapidRecoilJitter = 0;
  private visualTick = 0;
  private shakeFrames = 0;
  private shakePower = 0;
  private hitstopFrames = 0;
  private screenFlashAlpha = 0;
  private screenFlashColor = '#ffffff';

  // Timers
  private speedLevel: 1 | 2 | 3 = 1;
  private aimTimer = AIM_TIME_NORMAL;
  private oppAimGraceTimer = 0;
  private lastAimBeepSec = 6;
  private shotElapsed = 0;
  private lastShotBeepSec = 4;

  // Misc Flags
  private allClearTriggered = false;
  private waitingSkillDelay = false;
  private pendingSkillDelayTimer = 0;
  private pendingSkillDelayPlayer: 0 | 1 = 0;
  private pendingSkillDelayCallback: (() => void) | null = null;
  private banner: BannerSnapshot | null = null;
  private bannerTimer = 0;
  private detailModalOpen = false;
  private hintDismissed = false;
  private opponentLeftReason: string | null = null;
  private bgCacheCanvas: HTMLCanvasElement | null = null;
  private bgCacheDpr = 0;
  private crateSprites: Record<'normal' | 'p1' | 'p2' | 'turncoat', HTMLCanvasElement> | null = null;
  private crateCacheDpr = 0;
  private lastDisplayW = 0;
  private lastDisplayH = 0;
  private rewardDepth = 0;
  private visibilityHandler: (() => void) | null = null;

  // Players & Entities
  private players: [PlayerState, PlayerState];
  private sharedBuild: PlayerSkillState;

  private blocks: BlockEntity[] = [];
  private items: ItemEntity[] = [];
  private balls: BallEntity[] = [];
  private shards: ShardEntity[] = [];
  private particles: ParticleEntity[] = [];
  private floatingTexts: FloatingTextEntity[] = [];
  private lasers: LaserEntity[] = [];
  private effects: EffectEntity[] = [];

  // Shot Tracking
  private turnShotNumber = 0;
  private fireQueueCount = 0;
  private fireQueueTotal = 0;
  private fireQueueTimer = 0;
  private fireBallSpawnedIdx = 0;
  private fireAngleRad = -Math.PI / 2;
  private shotAdversityActive = false;
  private shotOverdriveActive = false;
  private shotHitCombo = 0;
  private shotHadKillOrHit = false;
  private shotBlockHitCounts = new Map<string, number>();
  private turnFirstBallDebuffPlayer: -1 | 0 | 1 = -1;
  private turnFirstBallDebuffRate = 0;
  private shotFirstBallDebuffMult = 1.0;

  private comboPopup: { text: string; color: string; life: number; maxLife: number } | null = null;
  private trajectoryCache: {
    points: Array<{ x: number; y: number; pierced: boolean }>;
    predictMap: Map<string, number>;
  } | null = null;
  private trajectoryDirty = true;

  // Skill Modal State
  private skillPendingPlayer: 0 | 1 = 0;
  private skillPendingCallback: (() => void) | null = null;
  private skillRerollsLeft = MAX_REROLLS;
  private skillTimer = SKILL_TIME_INITIAL;
  private skillTimerMax = SKILL_TIME_INITIAL;
  private oppSkillGraceTimer = 0;
  private skillAutoSent = false;
  private currentSkillChoices: SkillDefinition[] = [];

  // Online Lockstep Queue
  private online: OnlineRoomManager;
  private processedSeq = 0;
  private incomingActionQueue: OnlineAction[] = [];

  // Dirty-flag HUD Emitter
  private onHudUpdate: (snap: HudSnapshot) => void;
  private hudDirty = true;
  private lastEmittedTimerTenth = -1;
  private lastEmittedSkillTenth = -1;

  constructor(
    onHudUpdate: (snap: HudSnapshot) => void,
    onlineCallbacks: {
      onLobbyStatus: (msg: string, tone: 'neutral' | 'ok' | 'err') => void;
      onWaitingRoom: (roomCode: string) => void;
    }
  ) {
    this.onHudUpdate = onHudUpdate;
    this.players = [this.createPlayer('power'), this.createPlayer('power')];
    this.sharedBuild = this.createBuild('power');

    this.online = new OnlineRoomManager({
      onStatus: onlineCallbacks.onLobbyStatus,
      onWaitingRoomCreated: onlineCallbacks.onWaitingRoom,
      onMatchStart: (seed, builds, shareMode) => {
        this.shareMode = shareMode;
        this.selectedBuilds = [builds[0], builds[1]];
        this.opponentLeftReason = null;
        this.processedSeq = 0;
        this.incomingActionQueue = [];
        this.startMatch(seed, builds);
      },
      onRemoteActions: (actions) => {
        for (let i = 0; i < actions.length; i++) {
          const act = actions[i];
          if (act && typeof act.seq === 'number' && act.seq > this.processedSeq) {
            if (!this.incomingActionQueue.some((q) => q.seq === act.seq)) {
              this.incomingActionQueue.push(act);
            }
          }
        }
        this.incomingActionQueue.sort((a, b) => a.seq - b.seq);
      },
      onOpponentLeft: (reason) => {
        if (this.gameState === 'GAMEOVER' || this.gameState === 'TITLE') return;
        this.opponentLeftReason = reason;
        this.gameState = 'GAMEOVER';
        this.markHudDirty();
      }
    });
  }

  public initOnline(): void {
    this.online.init();
  }

  public attachCanvas(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
    if (canvas) {
      this.buildArenaBgCache(Math.min(window.devicePixelRatio || 1, 2));
    }
  }

  private buildArenaBgCache(dpr: number): void {
    if (this.bgCacheCanvas && this.bgCacheDpr === dpr) return;
    if (typeof document === 'undefined') return;
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.floor(LOGICAL_W * dpr));
    off.height = Math.max(1, Math.floor(LOGICAL_H * dpr));
    const bctx = off.getContext('2d', { alpha: false });
    if (!bctx) return;

    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // One-time vertical atmospheric gradient (cached offscreen, zero per-frame allocation)
    const bgGrad = bctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    bgGrad.addColorStop(0, '#0c1528');
    bgGrad.addColorStop(0.55, '#09101f');
    bgGrad.addColorStop(1, '#060a14');
    bctx.fillStyle = bgGrad;
    bctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Spawn Zone recessed surface (top 5x7 rows)
    const spawnH = SPAWN_ROWS * CELL;
    bctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    bctx.fillRect(0, TOP_OFFSET, LOGICAL_W, spawnH);

    // Subtle recessed cell slots inside spawn zone
    for (let r = 0; r < SPAWN_ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cx = c * CELL + 3;
        const cy = TOP_OFFSET + r * CELL + 3;
        drawRoundRect(bctx, cx, cy, CELL - 6, CELL - 6, 4);
        bctx.fillStyle = 'rgba(30, 41, 59, 0.24)';
        bctx.fill();
      }
    }

    // Crisp hairline grid (7x8)
    bctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    bctx.lineWidth = 1;
    bctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      bctx.moveTo(c * CELL + 0.5, TOP_OFFSET);
      bctx.lineTo(c * CELL + 0.5, TOP_OFFSET + ROWS * CELL);
    }
    for (let r = 0; r <= ROWS; r++) {
      bctx.moveTo(0, TOP_OFFSET + r * CELL + 0.5);
      bctx.lineTo(LOGICAL_W, TOP_OFFSET + r * CELL + 0.5);
    }
    bctx.stroke();

    // Tactical grid intersection crosshairs in spawn zone
    bctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    bctx.lineWidth = 1;
    bctx.beginPath();
    for (let r = 1; r < SPAWN_ROWS; r++) {
      const y = TOP_OFFSET + r * CELL + 0.5;
      for (let c = 1; c < COLS; c++) {
        const x = c * CELL + 0.5;
        bctx.moveTo(x - 2.5, y);
        bctx.lineTo(x + 2.5, y);
        bctx.moveTo(x, y - 2.5);
        bctx.lineTo(x, y + 2.5);
      }
    }
    bctx.stroke();

    // Spawn Zone tactical lower boundary line (row 5)
    const divY = TOP_OFFSET + spawnH + 0.5;
    bctx.strokeStyle = 'rgba(251, 191, 36, 0.34)';
    bctx.lineWidth = 1.25;
    bctx.setLineDash([5, 5]);
    bctx.beginPath();
    bctx.moveTo(6, divY);
    bctx.lineTo(LOGICAL_W - 6, divY);
    bctx.stroke();
    bctx.setLineDash([]);

    // Launcher bay deck plate along bottom
    const bayTop = TOP_OFFSET + ROWS * CELL + 6;
    bctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    bctx.fillRect(0, bayTop, LOGICAL_W, LOGICAL_H - bayTop);

    bctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.moveTo(0, bayTop + 0.5);
    bctx.lineTo(LOGICAL_W, bayTop + 0.5);
    bctx.stroke();

    // Subtle center sightline ticks on launcher bay
    const midX = LOGICAL_W / 2;
    bctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    bctx.beginPath();
    for (let offset = -120; offset <= 120; offset += 24) {
      if (offset === 0) continue;
      const tickH = offset % 48 === 0 ? 7 : 4;
      bctx.moveTo(midX + offset, bayTop + 1);
      bctx.lineTo(midX + offset, bayTop + 1 + tickH);
    }
    bctx.stroke();

    // Top rim edge accent
    bctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    bctx.fillRect(0, 0, LOGICAL_W, TOP_OFFSET);

    this.bgCacheCanvas = off;
    this.bgCacheDpr = dpr;
  }

  private buildCrateSprites(dpr: number): void {
    if (this.crateSprites && this.crateCacheDpr === dpr) return;

    const w = CELL - VISUAL_PAD * 2;
    const h = CELL - VISUAL_PAD * 2;
    const pw = Math.max(1, Math.ceil(w * dpr));
    const ph = Math.max(1, Math.ceil(h * dpr));

    type CrateKey = 'normal' | 'p1' | 'p2' | 'turncoat';
    interface CratePalette {
      planks: [string, string, string];
      grain: string;
      seam: string;
      brace: string;
      braceHi: string;
      frame: string;
      frameDark: string;
      frameHi: string;
      rim: string;
      nail: string;
      nailShadow: string;
    }

    const palettes: Record<CrateKey, CratePalette> = {
      normal: {
        planks: ['#915a2d', '#7f4c24', '#895328'],
        grain: 'rgba(56, 29, 10, 0.28)',
        seam: 'rgba(42, 20, 7, 0.72)',
        brace: '#a46937',
        braceHi: 'rgba(246, 211, 159, 0.28)',
        frame: '#b37540',
        frameDark: '#633818',
        frameHi: 'rgba(255, 228, 181, 0.36)',
        rim: '#d6a46b',
        nail: '#e8c78d',
        nailShadow: '#3e210b'
      },
      p1: {
        planks: ['#1a566b', '#14475a', '#184f63'],
        grain: 'rgba(7, 30, 42, 0.34)',
        seam: 'rgba(6, 24, 34, 0.76)',
        brace: '#1f6882',
        braceHi: 'rgba(165, 243, 252, 0.28)',
        frame: '#136b8a',
        frameDark: '#0b384a',
        frameHi: 'rgba(165, 243, 252, 0.42)',
        rim: '#22d3ee',
        nail: '#a5f3fc',
        nailShadow: '#082f49'
      },
      p2: {
        planks: ['#702336', '#5e1c2d', '#671f31'],
        grain: 'rgba(42, 8, 18, 0.34)',
        seam: 'rgba(34, 6, 14, 0.76)',
        brace: '#852940',
        braceHi: 'rgba(254, 205, 211, 0.26)',
        frame: '#942843',
        frameDark: '#4a1220',
        frameHi: 'rgba(254, 205, 211, 0.4)',
        rim: '#fb7185',
        nail: '#fecdd3',
        nailShadow: '#3b0a17'
      },
      turncoat: {
        planks: ['#4c2073', '#3f1961', '#461c6b'],
        grain: 'rgba(28, 7, 46, 0.36)',
        seam: 'rgba(24, 5, 40, 0.78)',
        brace: '#5d268c',
        braceHi: 'rgba(245, 208, 254, 0.26)',
        frame: '#6b28a1',
        frameDark: '#2e0e4a',
        frameHi: 'rgba(245, 208, 254, 0.38)',
        rim: '#e879f9',
        nail: '#f5d0fe',
        nailShadow: '#23073a'
      }
    };

    const keys: CrateKey[] = ['normal', 'p1', 'p2', 'turncoat'];
    const result = {} as Record<CrateKey, HTMLCanvasElement>;
    const frameW = 5.5;
    const innerX = frameW;
    const innerY = frameW;
    const innerW = w - frameW * 2;
    const innerH = h - frameW * 2;

    for (let k = 0; k < keys.length; k++) {
      const key = keys[k];
      const pal = palettes[key];
      const c = document.createElement('canvas');
      c.width = pw;
      c.height = ph;
      const g = c.getContext('2d');
      if (!g) {
        result[key] = c;
        continue;
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Clip entire crate to rounded rectangle
      g.save();
      drawRoundRect(g, 0.5, 0.5, w - 1, h - 1, CORNER_R);
      g.clip();

      // 1. Inner horizontal wooden planks (3 slats)
      const plankCount = 3;
      const plankH = innerH / plankCount;
      for (let p = 0; p < plankCount; p++) {
        const py = innerY + p * plankH;
        g.fillStyle = pal.planks[p % 3];
        g.fillRect(innerX, py, innerW, plankH + 0.5);

        // Subtle horizontal wood grain streaks
        g.fillStyle = pal.grain;
        g.fillRect(innerX + 2, py + plankH * 0.28, innerW - 5, 1);
        g.fillRect(innerX + 5, py + plankH * 0.68, innerW - 8, 0.9);

        // Dark plank seam
        if (p > 0) {
          g.fillStyle = pal.seam;
          g.fillRect(innerX, py - 0.6, innerW, 1.2);
        }
      }

      // 2. Classic diagonal wooden crate cross-brace inside inner cavity
      g.save();
      g.beginPath();
      g.rect(innerX, innerY, innerW, innerH);
      g.clip();

      const braceW = 6.2;
      g.translate(w * 0.5, h * 0.5);
      g.rotate(-Math.PI / 4);
      const braceLen = Math.hypot(innerW, innerH) + 8;
      // Underside shadow
      g.fillStyle = pal.seam;
      g.fillRect(-braceLen * 0.5, -braceW * 0.5 + 1.4, braceLen, braceW);
      // Main diagonal slat
      g.fillStyle = pal.brace;
      g.fillRect(-braceLen * 0.5, -braceW * 0.5, braceLen, braceW);
      // Top edge bevel highlight on diagonal slat
      g.fillStyle = pal.braceHi;
      g.fillRect(-braceLen * 0.5, -braceW * 0.5, braceLen, 1.3);
      // Inner wood grain streak along brace
      g.fillStyle = pal.grain;
      g.fillRect(-braceLen * 0.5, 0.5, braceLen, 0.9);
      g.restore();

      // Inner recessed frame shadow around planks
      g.strokeStyle = pal.seam;
      g.lineWidth = 1.4;
      g.strokeRect(innerX + 0.3, innerY + 0.3, innerW - 0.6, innerH - 0.6);

      // 3. Sturdy Outer Wood Frame Rails (top, bottom, left, right)
      g.fillStyle = pal.frame;
      g.fillRect(0, 0, w, frameW); // Top rail
      g.fillRect(0, h - frameW, w, frameW); // Bottom rail
      g.fillRect(0, frameW, frameW, h - frameW * 2); // Left rail
      g.fillRect(w - frameW, frameW, frameW, h - frameW * 2); // Right rail

      // Frame top sunlit bevel & bottom dark shade
      g.fillStyle = pal.frameHi;
      g.fillRect(1, 1, w - 2, 2);
      g.fillStyle = pal.frameDark;
      g.fillRect(1, h - 2.6, w - 2, 2.2);
      g.fillRect(w - 2.2, frameW, 1.8, h - frameW * 2);

      // Frame joint seams (carpentry lines)
      g.strokeStyle = pal.seam;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(frameW, 1);
      g.lineTo(frameW, frameW);
      g.moveTo(w - frameW, 1);
      g.lineTo(w - frameW, frameW);
      g.moveTo(frameW, h - frameW);
      g.lineTo(frameW, h - 1);
      g.moveTo(w - frameW, h - frameW);
      g.lineTo(w - frameW, h - 1);
      g.stroke();

      // 4. Four metallic corner nails / rivets
      const nailOff = 3.1;
      const nails: Array<[number, number]> = [
        [nailOff, nailOff],
        [w - nailOff, nailOff],
        [nailOff, h - nailOff],
        [w - nailOff, h - nailOff]
      ];
      for (let n = 0; n < nails.length; n++) {
        const [nx, ny] = nails[n];
        g.beginPath();
        g.arc(nx + 0.4, ny + 0.5, 1.45, 0, Math.PI * 2);
        g.fillStyle = pal.nailShadow;
        g.fill();

        g.beginPath();
        g.arc(nx, ny, 1.35, 0, Math.PI * 2);
        g.fillStyle = pal.nail;
        g.fill();
      }

      g.restore();

      // Crisp outer crate border rim
      drawRoundRect(g, 0.8, 0.8, w - 1.6, h - 1.6, CORNER_R);
      g.lineWidth = key === 'normal' ? 1.5 : 1.9;
      g.strokeStyle = pal.rim;
      g.stroke();

      result[key] = c;
    }

    this.crateSprites = result;
    this.crateCacheDpr = dpr;
  }

  public resizeCanvas(availW: number, availH: number): void {
    if (!this.canvas || !this.ctx) return;
    if (!Number.isFinite(availW) || !Number.isFinite(availH) || availW < 40 || availH < 40) return;
    const w = Math.max(200, availW);
    const h = Math.max(220, availH);
    const aspect = LOGICAL_W / LOGICAL_H;

    let displayW = w;
    let displayH = displayW / aspect;
    if (displayH > h) {
      displayH = h;
      displayW = displayH * aspect;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const floorW = Math.floor(displayW);
    const floorH = Math.floor(displayH);
    const targetW = Math.max(1, Math.floor(LOGICAL_W * dpr));
    const targetH = Math.max(1, Math.floor(LOGICAL_H * dpr));

    if (
      floorW === this.lastDisplayW &&
      floorH === this.lastDisplayH &&
      this.canvas.width === targetW &&
      this.canvas.height === targetH
    ) {
      return;
    }

    this.lastDisplayW = floorW;
    this.lastDisplayH = floorH;
    this.canvas.style.width = `${floorW}px`;
    this.canvas.style.height = `${floorH}px`;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.buildArenaBgCache(dpr);
    this.buildCrateSprites(dpr);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTime = 0;
    this.accumulator = 0;

    if (typeof document !== 'undefined' && !this.visibilityHandler) {
      this.visibilityHandler = () => {
        // Reset frame delta accumulator when returning from background/sleep
        this.lastTime = 0;
        this.accumulator = 0;
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    const tick = (ts: number) => {
      try {
        if (typeof document !== 'undefined' && document.hidden) {
          this.lastTime = 0;
          this.accumulator = 0;
        } else {
          if (!this.lastTime) this.lastTime = ts;
          const dt = Math.min(MAX_DT_CLAMP, Math.max(0, (ts - this.lastTime) / 1000));
          this.lastTime = ts;
          this.accumulator += dt;

          // Cap fixed steps per frame to prevent CPU freeze spiral on slow devices
          let steps = 0;
          while (this.accumulator >= FIXED_DT && steps < 4) {
            this.stepSimulation();
            this.accumulator -= FIXED_DT;
            steps++;
          }
          if (steps >= 4) {
            this.accumulator = 0;
          }

          this.render();
          this.flushHudIfDirty();
        }
      } catch {
        // Recover cleanly from transient frame/canvas errors without killing the loop
        this.effects.length = 0;
        this.particles.length = 0;
        this.accumulator = 0;
        if (this.ctx) {
          try {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            this.ctx.globalAlpha = 1.0;
          } catch {
            // ignore
          }
        }
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof document !== 'undefined' && this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  public destroy(): void {
    this.stopLoop();
    this.online.cleanup();
    // Release offscreen canvas GPU backing stores immediately
    if (this.bgCacheCanvas) {
      this.bgCacheCanvas.width = 0;
      this.bgCacheCanvas.height = 0;
      this.bgCacheCanvas = null;
    }
    if (this.crateSprites) {
      const keys = Object.keys(this.crateSprites) as Array<keyof typeof this.crateSprites>;
      for (let i = 0; i < keys.length; i++) {
        const c = this.crateSprites[keys[i]];
        c.width = 0;
        c.height = 0;
      }
      this.crateSprites = null;
    }
  }

  // ==========================================
  // Public Actions for UI Controls
  // ==========================================
  public setSelectedBuilds(builds: [BuildId, BuildId]): void {
    this.selectedBuilds = [builds[0], builds[1]];
  }

  public setShareMode(val: boolean): void {
    this.shareMode = val;
    this.markHudDirty();
  }

  public toggleShareModeInMatch(): void {
    if (this.online.isOnline) return;
    sound.unlock();
    this.shareMode = !this.shareMode;
    this.startMatch();
  }

  public startLocalMatch(builds: [BuildId, BuildId], shareMode: boolean): void {
    sound.unlock();
    this.online.cleanup();
    this.selectedBuilds = [builds[0], builds[1]];
    this.shareMode = shareMode;
    this.opponentLeftReason = null;
    this.startMatch(undefined, builds);
  }

  public restartLocalMatch(): void {
    if (this.online.isOnline) return;
    sound.unlock();
    this.startMatch();
  }

  public async createOnlineRoom(p0Build: BuildId, shareMode: boolean): Promise<void> {
    sound.unlock();
    this.shareMode = shareMode;
    this.selectedBuilds[0] = p0Build;
    await this.online.createRoom(p0Build, shareMode);
  }

  public async joinOnlineRoom(code: string, p1Build: BuildId): Promise<void> {
    sound.unlock();
    this.selectedBuilds[0] = p1Build;
    await this.online.joinRoom(code, p1Build);
  }

  public cancelOnlineWaiting(): void {
    this.online.cleanup();
  }

  public leaveOnlineAndReturnToTitle(): void {
    this.online.notifyLeaveSync();
    this.returnToTitle();
  }

  public notifyBeforeUnload(): void {
    this.online.notifyLeaveSync();
  }

  public returnToTitle(): void {
    this.online.cleanup();
    this.gameState = 'TITLE';
    this.waitingSkillDelay = false;
    this.pendingSkillDelayTimer = 0;
    this.pendingSkillDelayCallback = null;
    this.banner = null;
    this.bannerTimer = 0;
    this.opponentLeftReason = null;
    this.detailModalOpen = false;
    this.markHudDirty();
    this.flushHudIfDirty();
  }

  public setDetailModalOpen(open: boolean): void {
    this.detailModalOpen = open;
  }

  public setAimTilt(val: number): void {
    const clamped = Math.round(clamp(val, MIN_TILT, MAX_TILT) * 100) / 100;
    if (clamped !== this.aimTilt) {
      this.aimTilt = clamped;
      this.trajectoryDirty = true;
      this.markHudDirty();
    }
  }

  public nudgeAimTilt(delta: number): void {
    if (this.gameState !== 'AIM' || !this.isMyControlTurn(this.currentPlayer)) return;
    sound.unlock();
    this.setAimTilt(this.aimTilt + delta);
  }

  public resetAimTilt(): void {
    if (this.gameState !== 'AIM' || !this.isMyControlTurn(this.currentPlayer)) return;
    sound.unlock();
    this.setAimTilt(0.0);
    sound.playTone(520, 'sine', 0.05, 0.06);
  }

  public aimFromCanvasPoint(clientX: number, clientY: number): void {
    if (!this.canvas || this.gameState !== 'AIM' || !this.isMyControlTurn(this.currentPlayer)) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const lx = ((clientX - rect.left) / rect.width) * LOGICAL_W;
    const ly = ((clientY - rect.top) / rect.height) * LOGICAL_H;
    const dx = lx - this.launcherX;
    const dy = ly - LAUNCH_Y;
    if (dy < -8) {
      this.setAimTilt(Math.atan2(dx, -dy) * (180 / Math.PI));
    }
  }

  public cycleSpeed(): void {
    sound.unlock();
    this.speedLevel = this.speedLevel >= 3 ? 1 : ((this.speedLevel + 1) as 1 | 2 | 3);
    this.markHudDirty();
  }

  public requestFireShot(): void {
    if (this.gameState !== 'AIM' || !this.isMyControlTurn(this.currentPlayer)) return;
    sound.unlock();
    if (this.online.isOnline) {
      const angleFixed = Math.round(this.aimTilt * 100) / 100;
      this.online.pushAction(
        { type: 'FIRE', player: this.currentPlayer, angle: angleFixed },
        this.processedSeq + 1
      );
    } else {
      this.executeFireShot();
    }
  }

  public requestSkillReroll(): void {
    if (this.gameState !== 'SKILL' || !this.isMyControlTurn(this.skillPendingPlayer)) return;
    sound.unlock();
    if (this.online.isOnline) {
      this.online.pushAction({ type: 'REROLL', player: this.skillPendingPlayer }, this.processedSeq + 1);
    } else {
      this.executeSkillReroll();
    }
  }

  public requestSelectSkill(skillId: SkillId): void {
    if (this.gameState !== 'SKILL' || !this.isMyControlTurn(this.skillPendingPlayer)) return;
    const def = SKILL_MAP[skillId];
    if (!def) return;
    sound.unlock();
    if (this.online.isOnline) {
      this.online.pushAction(
        { type: 'SELECT_SKILL', player: this.skillPendingPlayer, skillId },
        this.processedSeq + 1
      );
    } else {
      this.executeSelectSkill(def);
    }
  }

  // ==========================================
  // PRNG & Calculation Helpers
  // ==========================================
  private setSeed(seed: number): void {
    this.rngState = seed >>> 0 || 1;
  }

  private gameRng(): number {
    let t = (this.rngState += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private createBuild(buildId: BuildId): PlayerSkillState {
    const def = BUILD_DEFS[buildId] || BUILD_DEFS.power;
    return {
      ballCount: def.startBalls,
      sp: 0,
      upgradeCount: 0,
      totalCombo: 0,
      comboBonusGiven: 0,
      skills: createEmptySkills()
    };
  }

  private createPlayer(buildId: BuildId): PlayerState {
    return {
      buildId,
      buildLv: 1,
      overdriveReady: false,
      score: 0,
      maxShotCombo: 0,
      allClears: 0,
      build: this.createBuild(buildId)
    };
  }

  private getBuild(pIdx: 0 | 1): PlayerSkillState {
    return this.shareMode ? this.sharedBuild : this.players[pIdx].build;
  }

  private isMyControlTurn(pIdx: 0 | 1): boolean {
    return !this.online.isOnline || pIdx === this.online.myPlayerIdx;
  }

  private getRequiredSp(_upgradeCount: number): number {
    return 1;
  }

  private getZoneLevel(): number {
    return this.turnAllClearCount >= 2 ? this.turnAllClearCount - 1 : 0;
  }

  private getZoneMult(): number {
    const lv = this.getZoneLevel();
    if (lv <= 0) return 1.0;
    return Math.min(1.5, Math.round((1.0 + lv * 0.1) * 10) / 10);
  }

  private getAimTimeLimit(): number {
    const zoneLv = this.getZoneLevel();
    if (zoneLv <= 0) return AIM_TIME_NORMAL;
    return Math.max(1, Math.ceil(AIM_TIME_FAST * Math.pow(0.5, zoneLv)));
  }

  private getShotTimeLimit(): number {
    return this.turnAllClearCount >= 2 ? SHOT_TIME_FAST : SHOT_TIME_NORMAL;
  }

  private getRawBaseAtk(pIdx: 0 | 1): number {
    return BUILD_DEFS[this.players[pIdx].buildId].baseAtkRef ?? INITIAL_BASE_ATK;
  }

  private getEffectiveBallBaseAtkFloat(pIdx: 0 | 1): number {
    const raw = this.getRawBaseAtk(pIdx);
    const p = this.players[pIdx];
    const def = BUILD_DEFS[p.buildId];
    const lvIdx = clamp(p.buildLv - 1, 0, 4);
    return raw * def.levelAtkMults[lvIdx];
  }

  private getEffectiveBallBaseAtk(pIdx: 0 | 1): number {
    return Math.max(1, Math.round(this.getEffectiveBallBaseAtkFloat(pIdx)));
  }

  private getTempoDriveDmgMult(pIdx: 0 | 1, shotNum: number): number {
    if (shotNum < 2) return 1.0;
    const lv = this.getBuild(pIdx).skills.tempo_drive;
    return lv > 0 ? 1 + 0.25 + (lv - 1) * 0.15 : 1.0;
  }

  private getTempoDriveSpeedMult(pIdx: 0 | 1, shotNum: number): number {
    if (shotNum < 2) return 1.0;
    return this.getBuild(pIdx).skills.tempo_drive > 0 ? 1.15 : 1.0;
  }

  private getRushDrillMult(pIdx: 0 | 1, hitsBefore: number, overdriveActive: boolean): number {
    if (hitsBefore <= 0) return 1.0;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);
    const lvIdx = clamp(p.buildLv - 1, 0, 4);
    const drillLv = build.skills.drill_boost;
    const step = RUSH_DRILL_STEP[lvIdx] + (drillLv > 0 ? 0.1 + (drillLv - 1) * 0.05 : 0);
    const cap = overdriveActive
      ? Infinity
      : RUSH_DRILL_CAP[lvIdx] + (drillLv > 0 ? 0.3 + (drillLv - 1) * 0.2 : 0);
    return 1 + Math.min(cap, hitsBefore * step);
  }

  private getWideBlastMult(pIdx: 0 | 1): number {
    const lv = this.getBuild(pIdx).skills.wide_blast;
    return lv > 0 ? 1 + 0.25 + (lv - 1) * 0.15 : 1.0;
  }

  private getHeavyImpactMult(pIdx: 0 | 1): number {
    const lv = this.getBuild(pIdx).skills.heavy_impact;
    return lv > 0 ? 1 + 0.35 + (lv - 1) * 0.2 : 1.0;
  }

  private getAdversityBonusPct(pIdx: 0 | 1): number {
    const lv = this.getBuild(pIdx).skills.adversity;
    if (lv <= 0) return 0;
    if (this.players[pIdx].score >= this.players[1 - pIdx].score) return 0;
    return 35 + (lv - 1) * 20;
  }

  private getActiveAdversityMult(pIdx: 0 | 1): number {
    if (!this.shotAdversityActive) return 1.0;
    const lv = this.getBuild(pIdx).skills.adversity;
    return lv > 0 ? 1 + 0.35 + (lv - 1) * 0.2 : 1.0;
  }

  private isBlockIsolated(target: BlockEntity, blockList: BlockEntity[]): boolean {
    for (let i = 0; i < blockList.length; i++) {
      const other = blockList[i];
      if (other.hp <= 0 || other.id === target.id) continue;
      if (Math.abs(other.row - target.row) + Math.abs(other.col - target.col) === 1) {
        return false;
      }
    }
    return true;
  }

  private applyPrecisionCornerCorrection(ball: BallEntity, pIdx: 0 | 1, isSim: boolean): boolean {
    if (this.getBuild(pIdx).skills.precision <= 0) return false;
    const br = ball.r || BASE_BALL_R;
    const cornerZone = CELL * 0.92;
    const nearTop = ball.y <= TOP_OFFSET + br + cornerZone;
    const nearLeft = ball.x <= br + cornerZone;
    const nearRight = ball.x >= LOGICAL_W - br - cornerZone;
    if (!nearTop || (!nearLeft && !nearRight)) return false;

    const spd = Math.hypot(ball.vx, ball.vy);
    if (spd <= 0.1) return false;

    const targetX = LOGICAL_W * 0.5;
    const targetY = TOP_OFFSET + SPAWN_ROWS * CELL * 0.55;
    const dx = targetX - ball.x;
    const dy = targetY - ball.y;
    const dLen = Math.hypot(dx, dy);
    if (dLen <= 0.1) return false;

    const ux = ball.vx / spd;
    const uy = ball.vy / spd;
    const tx = dx / dLen;
    const ty = dy / dLen;

    const bx = ux * 0.62 + tx * 0.38;
    const by = uy * 0.62 + ty * 0.38;
    const bLen = Math.hypot(bx, by);
    if (bLen > 0.001) {
      ball.vx = (bx / bLen) * spd;
      ball.vy = (by / bLen) * spd;
    }

    if (!isSim) {
      this.effects.push({
        type: 'shockwave',
        x: ball.x,
        y: ball.y,
        r: 6,
        maxR: 28,
        color: '#22d3ee',
        life: 1.0
      });
      this.spawnFloatingText(ball.x, ball.y + 14, '角補正!', '#67e8f9');
    }
    return true;
  }

  private getBallRadius(pIdx: 0 | 1, isGigaBuster: boolean): number {
    if (isGigaBuster) return BASE_BALL_R * 1.8;
    return BASE_BALL_R * BUILD_DEFS[this.players[pIdx].buildId].ballRadiusMult;
  }

  private getBallLaunchSpeed(pIdx: 0 | 1): number {
    return BALL_SPEED * BUILD_DEFS[this.players[pIdx].buildId].ballSpeedMult * this.getZoneMult();
  }

  private getMaxBallSpeed(): number {
    return MAX_BALL_SPEED * this.getZoneMult();
  }

  private getScoreMultiplier(_pIdx: 0 | 1): number {
    return 1.0;
  }

  private getMaxBallsForPlayer(pIdx: 0 | 1): number {
    return BUILD_DEFS[this.players[pIdx].buildId].maxBalls ?? 99;
  }

  private tryAddBall(pIdx: 0 | 1, x: number, y: number, label: string): boolean {
    const build = this.getBuild(pIdx);
    const maxBalls = this.getMaxBallsForPlayer(pIdx);
    if (build.ballCount < maxBalls) {
      build.ballCount++;
      this.spawnParticles(x, y, '#34d399', 7);
      this.spawnFloatingText(x, y, label, '#6ee7b7');
      return true;
    }
    this.spawnParticles(x, y, '#94a3b8', 5);
    this.spawnFloatingText(x, y, `MAX ${maxBalls} BALLS`, '#cbd5e1');
    return false;
  }

  private getBasePierceForPlayer(pIdx: 0 | 1): number {
    const p = this.players[pIdx];
    if (p.buildId === 'trick') {
      const lvIdx = clamp(p.buildLv - 1, 0, 4);
      return TRICK_BASE_PIERCE[lvIdx];
    }
    return 0;
  }

  private getDisruptPaintLimit(pIdx: 0 | 1): number {
    const p = this.players[pIdx];
    const lvIdx = clamp(p.buildLv - 1, 0, 4);
    const build = this.getBuild(pIdx);
    return DISRUPT_PAINT_LIMIT[lvIdx] + build.skills.paint_limit;
  }

  private getConvertedSpGain(pIdx: 0 | 1, originalOwner: -1 | 0 | 1): number {
    const enemyIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
    const siphonLv = this.getBuild(pIdx).skills.sp_siphon;
    if (originalOwner === enemyIdx && siphonLv > 0) {
      return siphonLv >= 3 ? 1.0 : 0.75;
    }
    return 0.5;
  }

  private triggerTurnStartScoreSteal(pIdx: 0 | 1): void {
    const p = this.players[pIdx];
    if (p.buildId !== 'disrupt') return;
    const enemyIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
    const opp = this.players[enemyIdx];
    if (opp.score <= 0) return;

    const lvIdx = clamp(p.buildLv - 1, 0, 4);
    const steal = Math.floor(opp.score * DISRUPT_STEAL_RATE[lvIdx]);
    if (steal <= 0) return;

    opp.score -= steal;
    p.score += steal;
    sound.playTone(390, 'triangle', 0.08, 0.07, 560);

    const gainX = pIdx === 0 ? LOGICAL_W * 0.25 : LOGICAL_W * 0.75;
    const lossX = enemyIdx === 0 ? LOGICAL_W * 0.25 : LOGICAL_W * 0.75;
    this.effects.push({
      type: 'ripple',
      x: gainX,
      y: 28,
      r: 6,
      maxR: 32,
      color: '#a855f7',
      life: 0.9
    });
    this.spawnFloatingText(gainX, 28, `+${steal} 強奪!`, '#c084fc');
    this.spawnFloatingText(lossX, 28, `-${steal}`, '#fb7185');
    this.markHudDirty();
  }

  private convertBlockToTurncoat(
    b: BlockEntity,
    pIdx: 0 | 1,
    label: string,
    showEffect: boolean
  ): boolean {
    const enemyIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
    if (b.hp <= 0 || b.convertedBy === pIdx) return false;
    if (b.owner !== -1 && b.owner !== enemyIdx) return false;

    if (b.convertedBy === -1) {
      b.convertedOriginalOwner = b.owner;
    }
    b.convertedBy = pIdx;
    b.convertedSpAwarded = false;

    if (showEffect) {
      const bcx = b.x + b.w * 0.5;
      const bcy = b.y + b.h * 0.5;
      this.effects.push({
        type: 'ripple',
        x: bcx,
        y: bcy,
        r: 8,
        maxR: 38,
        color: '#d946ef',
        life: 1.0
      });
      this.spawnGorillaShockParticles(bcx, bcy, 5, false);
      this.spawnFloatingText(bcx, b.y + 10, label, '#f0abfc');
    }
    return true;
  }

  private tryPaintBlockOnHit(ball: BallEntity, b: BlockEntity, pIdx: 0 | 1): void {
    const p = this.players[pIdx];
    if (p.buildId !== 'disrupt') return;
    if (!ball.mindHackUnlimited && ball.paintLeft <= 0) return;

    const enemyIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
    if (b.convertedBy === pIdx) return;
    if (b.owner !== -1 && b.owner !== enemyIdx) return;

    if (!ball.mindHackUnlimited) {
      ball.paintLeft--;
    }

    const converted = this.convertBlockToTurncoat(
      b,
      pIdx,
      ball.mindHackUnlimited ? 'MIND HACK!' : '寝返り!',
      true
    );

    // Disrupt Lv5 Domino Paint: 1st ball painting also spreads to 1 orthogonal unconverted neighbor
    if (converted && p.buildLv >= 5 && ball.isFirstBall) {
      const neighbors: BlockEntity[] = [];
      for (let i = 0; i < this.blocks.length; i++) {
        const nb = this.blocks[i];
        if (
          nb.hp > 0 &&
          nb.id !== b.id &&
          nb.convertedBy !== pIdx &&
          (nb.owner === -1 || nb.owner === enemyIdx) &&
          Math.abs(nb.row - b.row) + Math.abs(nb.col - b.col) === 1
        ) {
          neighbors.push(nb);
        }
      }
      if (neighbors.length > 0) {
        const pick = neighbors[Math.floor(this.gameRng() * neighbors.length)];
        this.convertBlockToTurncoat(pick, pIdx, 'DOMINO!', true);
      }
    }
  }

  private triggerPaintSpread(src: BlockEntity, pIdx: 0 | 1): void {
    const build = this.getBuild(pIdx);
    const lv = build.skills.paint_spread;
    if (lv <= 0) return;

    const enemyIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
    const countTable = [1, 2, 2, 3, 4];
    let remaining = countTable[clamp(lv - 1, 0, 4)];
    const prioritizeOppSp = lv >= 3;

    const oppPool: BlockEntity[] = [];
    const normPool: BlockEntity[] = [];
    for (let i = 0; i < this.blocks.length; i++) {
      const cand = this.blocks[i];
      if (cand.hp <= 0 || cand.id === src.id || cand.convertedBy === pIdx) continue;
      if (cand.owner === enemyIdx) oppPool.push(cand);
      else if (cand.owner === -1) normPool.push(cand);
    }

    const pickFrom = (pool: BlockEntity[]) => {
      while (remaining > 0 && pool.length > 0) {
        const idx = Math.floor(this.gameRng() * pool.length);
        const target = pool.splice(idx, 1)[0];
        if (this.convertBlockToTurncoat(target, pIdx, '感染!', true)) {
          remaining--;
        }
      }
    };

    if (prioritizeOppSp) {
      pickFrom(oppPool);
      pickFrom(normPool);
    } else {
      pickFrom(oppPool.concat(normPool));
    }
  }

  private getTrickMarkBaseMult(pIdx: 0 | 1, isSniperMark: boolean): number {
    const p = this.players[pIdx];
    const lvIdx = clamp(p.buildLv - 1, 0, 4);
    const lvMult = TRICK_MARK_MULT[lvIdx];
    return isSniperMark ? Math.max(1.5, lvMult + 0.5) : lvMult;
  }

  private calcTrickMarkDamage(
    pIdx: 0 | 1,
    targetBlock: BlockEntity,
    markMult: number,
    twoPieceBonus: boolean,
    adversityActive: boolean,
    shotBallCount: number
  ): number {
    const build = this.getBuild(pIdx);
    const baseAtk = this.getEffectiveBallBaseAtkFloat(pIdx);
    const boostLv = build.skills.mark_boost;
    const boostMult = boostLv > 0 ? 1 + 0.25 + (boostLv - 1) * 0.15 : 1.0;
    const oppSpLv = build.skills.pierce_opp_sp;
    const oppSpMult =
      targetBlock.owner === 1 - pIdx && oppSpLv > 0 ? 1 + 0.35 + (oppSpLv - 1) * 0.2 : 1.0;
    const twoPieceMult = twoPieceBonus ? 1.2 : 1.0;
    const advMult =
      adversityActive && build.skills.adversity > 0
        ? 1 + 0.35 + (build.skills.adversity - 1) * 0.2
        : 1.0;

    let dmg = shotBallCount * baseAtk * markMult * boostMult * oppSpMult * twoPieceMult * advMult;
    const detonateLv = build.skills.mark_detonate;
    if (detonateLv > 0) {
      dmg += baseAtk * (0.6 + (detonateLv - 1) * 0.25) * advMult;
    }
    return Math.max(1, Math.round(dmg));
  }

  private applyTrickWallPierceRule(ball: BallEntity, pIdx: 0 | 1): void {
    const p = this.players[pIdx];
    if (p.buildId !== 'trick') return;

    // Lv5 Phantom Line ends upon hitting a wall
    ball.phantomLine = false;

    // Sniper Mark retains full-board all-color pierce through its first sweep & 1st bounce
    if (ball.sniperMark && ball.wallBounceCount >= 2) {
      ball.sniperMark = false;
    }

    // Lv1 clears remaining pierce on 1st wall hit; Lv2+ (マーク延長) preserves remaining pierce after 1st wall hit
    const clearThreshold = p.buildLv >= 2 ? 2 : 1;
    if (ball.wallBounceCount >= clearThreshold) {
      ball.pierceLeft = 0;
      ball.pierceNormalLeft = 0;
      ball.pierceSelfSpLeft = 0;
      ball.pierceOppSpLeft = 0;
    }
  }

  private tryConsumeTrickPierce(ball: BallEntity, b: BlockEntity, pIdx: 0 | 1): boolean {
    const p = this.players[pIdx];
    if (p.buildId !== 'trick') return false;

    // Lv5 Phantom Line or ALL CLEAR Sniper Mark: unlimited pierce
    if (ball.sniperMark || ball.phantomLine) {
      return true;
    }

    const build = this.getBuild(pIdx);
    if (b.owner === -1) {
      // Normal block pierce skill (Lv3+ does not consume base pierceLeft)
      if (build.skills.pierce_normal >= 3) {
        if (ball.pierceNormalLeft > 0) {
          ball.pierceNormalLeft--;
          return true;
        }
        if (ball.pierceLeft > 0) {
          return true;
        }
      } else if (ball.pierceNormalLeft > 0) {
        ball.pierceNormalLeft--;
        return true;
      }
    } else if (b.owner === pIdx) {
      if (ball.pierceSelfSpLeft > 0) {
        ball.pierceSelfSpLeft--;
        return true;
      }
    } else if (b.owner === 1 - pIdx) {
      if (ball.pierceOppSpLeft > 0) {
        ball.pierceOppSpLeft--;
        return true;
      }
    }

    if (ball.pierceLeft > 0) {
      ball.pierceLeft--;
      return true;
    }
    return false;
  }

  private isAdversityReady(pIdx: 0 | 1): boolean {
    return this.getAdversityBonusPct(pIdx) > 0;
  }

  // ==========================================
  // Match Setup & Wave Spawning
  // ==========================================
  private startMatch(seedValue?: number, matchBuilds?: [BuildId, BuildId]): void {
    const seed = typeof seedValue === 'number' ? seedValue : Math.floor(100000 + Math.random() * 899999999);
    this.setSeed(seed);

    const b0 = matchBuilds ? matchBuilds[0] : this.selectedBuilds[0];
    const b1 = matchBuilds ? matchBuilds[1] : this.selectedBuilds[1];

    this.turn = 1;
    this.currentPlayer = 0;
    this.shotsLeft = BASE_SHOTS_PER_TURN;
    this.turnShotNumber = 0;
    this.shotFinished = false;
    this.totalAllClears = 0;
    this.turnAllClearCount = 0;
    this.hpMultiplier = INITIAL_HP_MULT;
    this.currentBlockHp = HP_UNIT * this.hpMultiplier;
    this.blockIdSeq = 1;

    this.launcherX = LOGICAL_W / 2;
    this.aimTilt = 0.0;
    this.speedLevel = 1;
    this.allClearTriggered = false;
    this.waitingSkillDelay = false;
    this.pendingSkillDelayTimer = 0;
    this.pendingSkillDelayCallback = null;
    this.hitstopFrames = 0;
    this.screenFlashAlpha = 0;
    this.comboPopup = null;
    this.detailModalOpen = false;
    this.opponentLeftReason = null;

    this.players = [this.createPlayer(b0), this.createPlayer(b1)];
    this.sharedBuild = this.createBuild(b0);

    this.blocks = [];
    this.items = [];
    this.balls = [];
    this.shards = [];
    this.particles = [];
    this.floatingTexts = [];
    this.lasers = [];
    this.effects = [];
    this.shotBlockHitCounts.clear();
    this.turnFirstBallDebuffPlayer = -1;
    this.turnFirstBallDebuffRate = 0;
    this.shotFirstBallDebuffMult = 1.0;

    const initialPlan = this.createWavePlan(INITIAL_HP_MULT);
    this.applyWavePlan(initialPlan);
    this.nextWave = this.generateNextWavePlan(1, this.hpMultiplier);
    this.spawnTurnItem();
    this.triggerTurnStartScoreSteal(0);
    this.enterAimPhase();
    const maxRounds = Math.ceil(MAX_TURNS / 2);
    this.showBanner(
      `${PLAYER_THEME[0].name} TURN`,
      `ROUND 1/${maxRounds} · ${BUILD_DEFS[b0].name} Lv.1`,
      0
    );
    this.markHudDirty();
    this.flushHudIfDirty();
  }

  private createWavePlan(hpMultiplier: number): NextWavePreview {
    // Top 5x7 spawn region
    const cells: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < SPAWN_ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        cells.push({ r, c });
      }
    }
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(this.gameRng() * (i + 1));
      const tmp = cells[i];
      cells[i] = cells[j];
      cells[j] = tmp;
    }

    // 4 Normal (-1), 3 P1 SP (0), 3 P2 SP (1) = 10 blocks
    const owners: Array<-1 | 0 | 1> = [0, 0, 0, 1, 1, 1, -1, -1, -1, -1];
    const previewCells: NextBoardCell[] = [];
    for (let i = 0; i < owners.length; i++) {
      previewCells.push({
        row: cells[i].r,
        col: cells[i].c,
        owner: owners[i]
      });
    }

    return {
      hpMultiplier,
      hp: HP_UNIT * hpMultiplier,
      cells: previewCells
    };
  }

  private generateNextWavePlan(nextClearCount: number, prevMult: number): NextWavePreview {
    // HP Multiplier inflation: 5 -> 10 -> 12 -> 14 -> prev + (1..4)
    let nextMult: number;
    if (nextClearCount === 1) nextMult = 10;
    else if (nextClearCount === 2) nextMult = 12;
    else if (nextClearCount === 3) nextMult = 14;
    else nextMult = prevMult + 1 + Math.floor(this.gameRng() * 4);
    return this.createWavePlan(nextMult);
  }

  private applyWavePlan(plan: NextWavePreview): void {
    this.blocks = [];
    this.items = [];
    this.hpMultiplier = plan.hpMultiplier;
    this.currentBlockHp = plan.hp;

    for (let i = 0; i < plan.cells.length; i++) {
      const cell = plan.cells[i];
      this.blocks.push({
        id: 'b' + this.blockIdSeq++,
        col: cell.col,
        row: cell.row,
        x: cell.col * CELL,
        y: TOP_OFFSET + cell.row * CELL,
        w: CELL,
        h: CELL,
        hp: plan.hp,
        maxHp: plan.hp,
        owner: cell.owner,
        flash: 0,
        markedBy: -1,
        markPowerMult: 0,
        markDetonatedThisShot: false,
        markTwoPieceBonus: false,
        convertedBy: -1,
        convertedOriginalOwner: cell.owner,
        convertedSpAwarded: false
      });
    }
    this.trajectoryDirty = true;
  }

  private spawnTurnItem(): void {
    const isOccupied = (r: number, c: number) => {
      for (let i = 0; i < this.blocks.length; i++) {
        if (this.blocks[i].hp > 0 && this.blocks[i].row === r && this.blocks[i].col === c) return true;
      }
      for (let i = 0; i < this.items.length; i++) {
        if (!this.items[i].collected && this.items[i].row === r && this.items[i].col === c) return true;
      }
      return false;
    };

    const preferred: Array<{ r: number; c: number }> = [];
    const fallback: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!isOccupied(r, c)) {
          if (r <= 5) preferred.push({ r, c });
          else fallback.push({ r, c });
        }
      }
    }
    const pool = preferred.length > 0 ? preferred : fallback;
    if (pool.length === 0) return;

    const picked = pool[Math.floor(this.gameRng() * pool.length)];
    this.items.push({
      row: picked.r,
      col: picked.c,
      x: picked.c * CELL + CELL / 2,
      y: TOP_OFFSET + picked.r * CELL + CELL / 2,
      r: 13,
      collected: false,
      pulse: 0
    });
  }

  private enterAimPhase(): void {
    this.gameState = 'AIM';
    this.shotFinished = false;
    this.aimTimer = this.getAimTimeLimit();
    this.oppAimGraceTimer = 0;
    this.lastAimBeepSec = Math.ceil(AIM_COUNTDOWN_START) + 1;
    this.shotElapsed = 0;
    this.speedLevel = 1;
    this.allClearTriggered = false;
    this.balls = [];
    this.shards = [];
    this.shotBlockHitCounts.clear();
    this.fireQueueCount = 0;
    this.trajectoryDirty = true;
    this.markHudDirty();
  }

  // ==========================================
  // Physics & Collision Resolution
  // ==========================================
  private applyAccelBounce(ball: BallEntity): void {
    ball.bounceCount = (ball.bounceCount || 0) + 1;
  }

  private resolveBlockCollisions(
    ball: BallEntity,
    blockList: BlockEntity[],
    isSim: boolean,
    pIdx: 0 | 1,
    onHitBlock: (b: BlockEntity, pierced: boolean, heavyArmorPierced: boolean) => void
  ): void {
    const hitThisStep: string[] = [];
    const br = ball.r || BASE_BALL_R;
    const p = this.players[pIdx];
    const powerBaseAtk = this.getEffectiveBallBaseAtk(pIdx);

    for (let iter = 0; iter < 3; iter++) {
      let totalNx = 0;
      let totalNy = 0;
      let maxPen = 0;
      const collidedList: Array<{ block: BlockEntity; nx: number; ny: number; pen: number }> = [];

      for (let i = 0; i < blockList.length; i++) {
        const b = blockList[i];
        if (b.hp <= 0) continue;

        const ix0 = b.x + CORNER_R;
        const ix1 = b.x + b.w - CORNER_R;
        const iy0 = b.y + CORNER_R;
        const iy1 = b.y + b.h - CORNER_R;

        const cx = clamp(ball.x, ix0, ix1);
        const cy = clamp(ball.y, iy0, iy1);
        const dx = ball.x - cx;
        const dy = ball.y - cy;
        const distSq = dx * dx + dy * dy;
        const minDist = br + CORNER_R;

        if (distSq < minDist * minDist) {
          if (ball.insideBlocks.has(b.id)) continue;
          const dist = Math.sqrt(distSq);
          let nx: number;
          let ny: number;
          let pen: number;
          if (dist > 0.0001) {
            nx = dx / dist;
            ny = dy / dist;
            pen = minDist - dist;
          } else {
            const fdx = ball.x - (b.x + b.w * 0.5);
            const fdy = ball.y - (b.y + b.h * 0.5);
            if (Math.abs(fdx) > Math.abs(fdy)) {
              nx = fdx >= 0 ? 1 : -1;
              ny = 0;
            } else {
              nx = 0;
              ny = fdy >= 0 ? 1 : -1;
            }
            pen = minDist;
          }
          collidedList.push({ block: b, nx, ny, pen });
        }
      }

      if (collidedList.length === 0) break;

      let shouldReflect = false;
      for (let k = 0; k < collidedList.length; k++) {
        const c = collidedList[k];
        const b = c.block;
        let pierced = false;
        let heavyArmorPierced = false;

        // Power Lv2 Heavy Armor Pierce: if block HP <= half of base ATK, pierce once without slowing down
        const canHeavyArmorPierce =
          p.buildId === 'power' &&
          p.buildLv >= 2 &&
          !ball.heavyPierceUsed &&
          b.hp <= powerBaseAtk * 0.5;

        if (canHeavyArmorPierce) {
          pierced = true;
          heavyArmorPierced = true;
          ball.heavyPierceUsed = true;
          ball.insideBlocks.add(b.id);
        } else if (p.buildId === 'trick' && this.tryConsumeTrickPierce(ball, b, pIdx)) {
          pierced = true;
          ball.insideBlocks.add(b.id);
        } else if (p.buildId !== 'trick' && ball.pierceLeft > 0) {
          pierced = true;
          ball.pierceLeft--;
          ball.insideBlocks.add(b.id);
        } else {
          shouldReflect = true;
          totalNx += c.nx;
          totalNy += c.ny;
          if (c.pen > maxPen) maxPen = c.pen;
        }

        if (!hitThisStep.includes(b.id)) {
          hitThisStep.push(b.id);
          onHitBlock(b, pierced, heavyArmorPierced);
        }
      }

      if (shouldReflect) {
        const nLen = Math.hypot(totalNx, totalNy);
        if (nLen > 0.0001) {
          const nx = totalNx / nLen;
          const ny = totalNy / nLen;
          ball.x += nx * (maxPen + 0.05);
          ball.y += ny * (maxPen + 0.05);
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            if (!isSim) this.applyAccelBounce(ball);
            else ball.bounceCount = (ball.bounceCount || 0) + 1;
          }
        }
      } else {
        break;
      }
    }

    if (ball.insideBlocks.size > 0) {
      for (const bid of Array.from(ball.insideBlocks)) {
        const b = blockList.find((x) => x.id === bid);
        if (!b || b.hp <= 0) {
          ball.insideBlocks.delete(bid);
          continue;
        }
        const cx = clamp(ball.x, b.x + CORNER_R, b.x + b.w - CORNER_R);
        const cy = clamp(ball.y, b.y + CORNER_R, b.y + b.h - CORNER_R);
        const minDist = br + CORNER_R;
        if (Math.hypot(ball.x - cx, ball.y - cy) >= minDist + 0.5) {
          ball.insideBlocks.delete(bid);
        }
      }
    }
  }

  private calcBallDamage(
    ball: BallEntity,
    pIdx: 0 | 1,
    adversityActive: boolean,
    overdriveActive: boolean,
    targetBlock?: BlockEntity,
    blockList?: BlockEntity[],
    drillHitsBefore = 0,
    shotNumOverride?: number
  ): number {
    const p = this.players[pIdx];
    const b = this.getBuild(pIdx);
    let dmg =
      p.buildId === 'rush' || p.buildId === 'trick' || p.buildId === 'disrupt'
        ? this.getEffectiveBallBaseAtkFloat(pIdx)
        : this.getEffectiveBallBaseAtk(pIdx);

    // Power Giga Buster (1st giant shell = 2.5x firepower equivalent)
    if (ball.gigaBuster) {
      dmg *= 2.5;
    }

    // Power Lv4 Heavy Bound (+30% next direct hit after wall explosion)
    if (ball.heavyBoundBuff) {
      dmg *= 1.3;
    }

    // Rush Passive: Consecutive Hit Drill Acceleration on same block
    if (p.buildId === 'rush' && drillHitsBefore > 0) {
      dmg *= this.getRushDrillMult(pIdx, drillHitsBefore, overdriveActive);
    }

    // Trick Lv3 Passive: Two-Piece Bonus (+20% damage on 2nd consecutive block marked by same ball)
    if (p.buildId === 'trick' && p.buildLv >= 3 && ball.marksAppliedCount === 1) {
      dmg *= 1.2;
    }

    // Power Exclusive: Pierce One (1st ball of shot +60% / +30% per Lv)
    if (ball.isFirstBall && b.skills.pierce_one > 0) {
      dmg *= 1 + 0.6 + (b.skills.pierce_one - 1) * 0.3;
    }

    // Power Exclusive: Hunter (isolated block with no 4-way neighbor +75% / +35% per Lv)
    if (
      targetBlock &&
      b.skills.hunter > 0 &&
      this.isBlockIsolated(targetBlock, blockList ?? this.blocks)
    ) {
      dmg *= 1 + 0.75 + (b.skills.hunter - 1) * 0.35;
    }

    // Common: First Strike (full HP block +45% / +25% per Lv)
    if (targetBlock && b.skills.first_strike > 0 && targetBlock.hp === targetBlock.maxHp) {
      dmg *= 1 + 0.45 + (b.skills.first_strike - 1) * 0.25;
    }

    // Sabotage Exclusive: sp_siphon Lv2+ direct damage bonus vs opponent SP blocks
    if (
      targetBlock &&
      b.skills.sp_siphon >= 2 &&
      (targetBlock.owner === 1 - pIdx || targetBlock.convertedOriginalOwner === 1 - pIdx)
    ) {
      const siphonBonus = [0, 0.15, 0.2, 0.3, 0.45][clamp(b.skills.sp_siphon - 1, 0, 4)];
      dmg *= 1 + siphonBonus;
    }

    // Sabotage Trap Debuff on opponent's 1st ball of 1st shot
    if (ball.sabotageDebuffMult && ball.sabotageDebuffMult !== 1.0) {
      dmg *= ball.sabotageDebuffMult;
    }

    if (ball.dmgScale && ball.dmgScale !== 1.0) dmg *= ball.dmgScale;

    // Rush Exclusive: Tempo Drive (2nd+ shot of same turn damage boost)
    const activeShotNum = shotNumOverride ?? this.turnShotNumber;
    const tempoDmgMult = this.getTempoDriveDmgMult(pIdx, activeShotNum);
    if (tempoDmgMult !== 1.0) {
      dmg *= tempoDmgMult;
    }

    // Common: Adversity (+35% / +20% per Lv when trailing)
    if (adversityActive && b.skills.adversity > 0) {
      dmg *= 1 + 0.35 + (b.skills.adversity - 1) * 0.2;
    }

    return Math.max(1, Math.round(dmg));
  }

  // ==========================================
  // Trajectory Preview
  // ==========================================
  private computeTrajectory(): void {
    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);
    const rad = (-90 + this.aimTilt) * (Math.PI / 180);
    const hasPrecision = build.skills.precision > 0;
    const maxBounces = hasPrecision ? 2 : 1;
    const baseMaxPathLen = Math.hypot(
      Math.max(this.launcherX, LOGICAL_W - this.launcherX),
      LAUNCH_Y - TOP_OFFSET
    );
    const maxPathLen = baseMaxPathLen * (hasPrecision ? 1.85 : 1.0);
    const advActive = this.isAdversityReady(pIdx);
    const odActive = p.overdriveReady;
    const nextShotNum = this.turnShotNumber + 1;
    const isGiga = p.buildId === 'power' && odActive;
    const isSniper = p.buildId === 'trick' && odActive;
    const br = this.getBallRadius(pIdx, isGiga);
    const spd = Math.min(
      this.getMaxBallSpeed(),
      this.getBallLaunchSpeed(pIdx) *
        (isSniper ? 1.35 : 1.0) *
        this.getTempoDriveSpeedMult(pIdx, nextShotNum)
    );
    const simBallCount =
      p.buildId === 'rush' && odActive ? build.ballCount + 4 : build.ballCount;

    const simBlocks: BlockEntity[] = this.blocks.map((b) => ({ ...b }));
    const simBlockHits = new Map<string, number>();
    const simMarked = new Set<string>();

    const simBall: BallEntity = {
      x: this.launcherX,
      y: LAUNCH_Y,
      r: br,
      vx: Math.cos(rad) * spd,
      vy: Math.sin(rad) * spd,
      hasHitWall: false,
      wallBounceCount: 0,
      wallExplosionUsed: false,
      heavyBoundBuff: false,
      heavyPierceUsed: false,
      megatonReady: p.buildId === 'power' && p.buildLv >= 5,
      gigaBuster: isGiga,
      ceilingBoosted: false,
      mirrorSplitUsed: false,
      bounceCount: 0,
      pierceLeft: this.getBasePierceForPlayer(pIdx),
      pierceNormalLeft: p.buildId === 'trick' ? build.skills.pierce_normal : 0,
      pierceSelfSpLeft: p.buildId === 'trick' ? build.skills.pierce_self_sp : 0,
      pierceOppSpLeft: p.buildId === 'trick' ? build.skills.pierce_opp_sp : 0,
      phantomLine: p.buildId === 'trick' && p.buildLv >= 5,
      sniperMark: isSniper,
      marksAppliedCount: 0,
      paintActive: false,
      paintLeft: p.buildId === 'disrupt' ? this.getDisruptPaintLimit(pIdx) : 0,
      mindHackUnlimited: p.buildId === 'disrupt' && odActive,
      sabotageDebuffMult:
        this.turnFirstBallDebuffPlayer === pIdx && this.turnShotNumber === 0
          ? 1 - this.turnFirstBallDebuffRate
          : 1.0,
      canSplitOnHit: false,
      isFirstBall: true,
      isLastBall: simBallCount <= 1,
      slipstreamApplied: false,
      wallSplitSkillUsed: false,
      rushOverdriveSplitUsed: false,
      drillCharge: 0,
      dmgScale: 1.0,
      insideBlocks: new Set<string>(),
      trail: []
    };

    const points: Array<{ x: number; y: number; pierced: boolean }> = [
      { x: simBall.x, y: simBall.y, pierced: false }
    ];
    const hitDamageMap = new Map<string, number>();
    let traveled = 0;
    let isPiercingSegment = false;
    let reflections = 0;
    let reachedLimit = false;

    const simSubsteps = Math.max(SUBSTEPS, Math.ceil(SUBSTEPS * this.getZoneMult()));
    for (let step = 0; step < 360 && traveled < maxPathLen && !reachedLimit; step++) {
      for (let s = 0; s < simSubsteps; s++) {
        const prevX = simBall.x;
        const prevY = simBall.y;
        simBall.vy += GRAVITY / simSubsteps;
        simBall.x += simBall.vx / simSubsteps;
        simBall.y += simBall.vy / simSubsteps;

        let wallHit = false;
        if (simBall.x - br < 0) {
          simBall.x = br;
          simBall.vx = Math.abs(simBall.vx);
          wallHit = true;
        } else if (simBall.x + br > LOGICAL_W) {
          simBall.x = LOGICAL_W - br;
          simBall.vx = -Math.abs(simBall.vx);
          wallHit = true;
        }
        if (simBall.y - br < TOP_OFFSET) {
          simBall.y = TOP_OFFSET + br;
          simBall.vy = Math.abs(simBall.vy);
          wallHit = true;
        }

        if (wallHit) {
          simBall.hasHitWall = true;
          simBall.wallBounceCount++;
          simBall.bounceCount++;
          reflections++;
          this.applyPrecisionCornerCorrection(simBall, pIdx, true);
          this.applyTrickWallPierceRule(simBall, pIdx);
          if (p.buildId === 'power' && (!simBall.wallExplosionUsed || simBall.gigaBuster)) {
            simBall.wallExplosionUsed = true;
            if (p.buildLv >= 4) simBall.heavyBoundBuff = true;
          }
          isPiercingSegment = false;
          if (reflections > maxBounces) {
            reachedLimit = true;
            break;
          }
        }

        const prevBounceCount = simBall.bounceCount;
        this.resolveBlockCollisions(simBall, simBlocks, true, pIdx, (b, pierced) => {
          isPiercingSegment = pierced;
          let hitsOnBlock = simBlockHits.get(b.id) ?? 0;
          const isTwoPiece = p.buildId === 'trick' && p.buildLv >= 3 && simBall.marksAppliedCount === 1;
          const firstBallDmg = this.calcBallDamage(
            simBall,
            pIdx,
            advActive,
            odActive,
            b,
            simBlocks,
            hitsOnBlock,
            nextShotNum
          );
          hitsOnBlock++;
          if (p.buildId === 'trick') simBall.marksAppliedCount++;
          if (simBall.heavyBoundBuff) simBall.heavyBoundBuff = false;

          let totalDmgForHit = firstBallDmg;
          if (simBallCount > 1 && p.buildId !== 'trick') {
            const followBall: BallEntity = {
              ...simBall,
              gigaBuster: false,
              isFirstBall: false,
              sabotageDebuffMult: 1.0
            };
            let simRemHp = Math.max(0, b.hp - firstBallDmg);
            for (let k = 1; k < simBallCount && simRemHp > 0; k++) {
              const tempBlock: BlockEntity = { ...b, hp: simRemHp };
              const d = this.calcBallDamage(
                followBall,
                pIdx,
                advActive,
                odActive,
                tempBlock,
                simBlocks,
                hitsOnBlock,
                nextShotNum
              );
              hitsOnBlock++;
              totalDmgForHit += d;
              simRemHp = Math.max(0, simRemHp - d);
            }
          } else if (p.buildId === 'trick') {
            // Add follow-up direct hits (if within normal pierce) + Trick mark detonation preview once per block
            if (simBallCount > 1 && !simBall.sniperMark && !simBall.phantomLine) {
              const followBall: BallEntity = {
                ...simBall,
                gigaBuster: false,
                isFirstBall: false,
                marksAppliedCount: 0,
                sabotageDebuffMult: 1.0
              };
              const d = this.calcBallDamage(
                followBall,
                pIdx,
                advActive,
                odActive,
                { ...b, hp: Math.max(1, b.hp - firstBallDmg) },
                simBlocks,
                hitsOnBlock,
                nextShotNum
              );
              totalDmgForHit += d * (simBallCount - 1);
            }
            if (!simMarked.has(b.id)) {
              simMarked.add(b.id);
              const markMult = this.getTrickMarkBaseMult(pIdx, simBall.sniperMark);
              totalDmgForHit += this.calcTrickMarkDamage(
                pIdx,
                b,
                markMult,
                isTwoPiece,
                advActive,
                simBallCount
              );
            }
          }

          simBlockHits.set(b.id, hitsOnBlock);
          hitDamageMap.set(b.id, (hitDamageMap.get(b.id) || 0) + totalDmgForHit);
          b.hp -= totalDmgForHit;
        });

        if (simBall.bounceCount > prevBounceCount) {
          reflections += simBall.bounceCount - prevBounceCount;
          if (reflections > maxBounces) {
            reachedLimit = true;
            break;
          }
        }

        traveled += Math.hypot(simBall.x - prevX, simBall.y - prevY);
        if (traveled >= maxPathLen || simBall.y > LOGICAL_H) break;
      }
      points.push({ x: simBall.x, y: simBall.y, pierced: isPiercingSegment });
      if (simBall.y > LOGICAL_H) break;
    }

    const predictMap = new Map<string, number>();
    for (const [bid, totalDmg] of hitDamageMap.entries()) {
      const realBlock = this.blocks.find((x) => x.id === bid);
      if (!realBlock) continue;
      const rem = realBlock.hp - totalDmg;
      predictMap.set(bid, Math.max(0, Math.ceil(rem)));
    }

    this.trajectoryCache = { points, predictMap };
    this.trajectoryDirty = false;
  }

  // ==========================================
  // Firing & Combat Mechanics
  // ==========================================
  private executeFireShot(): void {
    if (this.gameState !== 'AIM') return;
    if (!this.hintDismissed) {
      this.hintDismissed = true;
    }

    this.shotsLeft = Math.max(0, this.shotsLeft - 1);
    this.turnShotNumber++;
    this.gameState = 'FIRING';
    this.shotFinished = false;
    this.shotElapsed = 0;
    this.lastShotBeepSec = Math.ceil(SHOT_COUNTDOWN_START) + 1;
    this.allClearTriggered = false;
    this.shotHitCombo = 0;
    this.shotHadKillOrHit = false;
    sound.resetBreakStreak();
    this.shotBlockHitCounts.clear();
    this.shards = [];
    for (let i = 0; i < this.blocks.length; i++) {
      this.blocks[i].markDetonatedThisShot = false;
    }

    const p = this.players[this.currentPlayer];
    const build = this.getBuild(this.currentPlayer);
    this.shotAdversityActive = this.isAdversityReady(this.currentPlayer);
    this.shotOverdriveActive = p.overdriveReady;
    p.overdriveReady = false;

    // Consume pending Sabotage Trap debuff on the targeted player's first shot
    if (this.turnFirstBallDebuffPlayer === this.currentPlayer && this.turnFirstBallDebuffRate > 0) {
      this.shotFirstBallDebuffMult = Math.max(0.5, 1 - this.turnFirstBallDebuffRate);
      const debuffDmg = Math.max(
        1,
        Math.ceil(this.getEffectiveBallBaseAtkFloat(this.currentPlayer) * this.turnFirstBallDebuffRate - 1e-9)
      );
      this.turnFirstBallDebuffPlayer = -1;
      this.turnFirstBallDebuffRate = 0;
      this.spawnFloatingText(
        this.launcherX,
        LAUNCH_Y - 42,
        `妨害トラップ! 初弾-${debuffDmg}`,
        '#e879f9'
      );
    } else {
      this.shotFirstBallDebuffMult = 1.0;
    }

    this.fireAngleRad = (-90 + this.aimTilt) * (Math.PI / 180);
    this.fireQueueTotal =
      p.buildId === 'rush' && this.shotOverdriveActive
        ? build.ballCount + 4
        : build.ballCount;
    this.fireQueueCount = this.fireQueueTotal;
    this.fireQueueTimer = 0;
    this.fireBallSpawnedIdx = 0;

    if (this.shotOverdriveActive) {
      const ultLabel = `${BUILD_DEFS[p.buildId].ultimateName}発動！`;
      this.spawnFloatingText(this.launcherX, LAUNCH_Y - 26, ultLabel, '#fde047');
    } else if (this.turnShotNumber >= 2 && build.skills.tempo_drive > 0) {
      this.spawnFloatingText(this.launcherX, LAUNCH_Y - 26, '加速リズム ON!', '#facc15');
    }

    if (build.skills.assist_laser > 0) {
      this.triggerAssistLaser(build.skills.assist_laser);
    }

    this.checkAllClear();
    this.markHudDirty();
  }

  private triggerAssistLaser(lv: number): void {
    const targets: BlockEntity[] = [];
    const leftCorner = this.blocks.find((b) => b.hp > 0 && b.row === 0 && b.col === 0);
    const rightCorner = this.blocks.find((b) => b.hp > 0 && b.row === 0 && b.col === COLS - 1);
    const corners = [leftCorner, rightCorner].filter((x): x is BlockEntity => Boolean(x));

    const wallOthers = this.blocks.filter(
      (b) =>
        b.hp > 0 &&
        (b.row === 0 || b.col === 0 || b.col === COLS - 1) &&
        !(b.row === 0 && (b.col === 0 || b.col === COLS - 1))
    );

    const pickRandomWalls = (count: number) => {
      const pool = wallOthers.slice();
      for (let i = 0; i < count && pool.length > 0; i++) {
        const idx = Math.floor(this.gameRng() * pool.length);
        targets.push(pool.splice(idx, 1)[0]);
      }
    };

    if (lv === 1) {
      // Lv1: Either corner (random if both exist)
      if (corners.length > 0) {
        targets.push(corners[Math.floor(this.gameRng() * corners.length)]);
      }
    } else if (lv === 2) {
      // Lv2: Both corners (up to 2)
      for (let i = 0; i < corners.length; i++) targets.push(corners[i]);
    } else if (lv === 3) {
      // Lv3: Prioritize corners; if no corners exist, destroy 1 wall block
      if (corners.length > 0) {
        for (let i = 0; i < corners.length; i++) targets.push(corners[i]);
      } else {
        pickRandomWalls(1);
      }
    } else if (lv === 4) {
      // Lv4: Prioritize corners; if no corners exist, destroy 2 wall blocks
      if (corners.length > 0) {
        for (let i = 0; i < corners.length; i++) targets.push(corners[i]);
      } else {
        pickRandomWalls(2);
      }
    } else {
      // Lv5: Prioritize corners + fill up to 3 total wall-adjacent blocks
      for (let i = 0; i < corners.length; i++) targets.push(corners[i]);
      const remain = Math.max(0, 3 - targets.length);
      if (remain > 0) pickRandomWalls(remain);
    }

    if (targets.length === 0) return;
    sound.playLaser();

    const pIdx = this.currentPlayer;
    const mult = this.getScoreMultiplier(pIdx);
    for (let i = 0; i < targets.length; i++) {
      const b = targets[i];
      if (b.hp <= 0) continue;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const dmg = b.hp;
      const pts = Math.max(1, Math.round(dmg * mult));
      this.players[pIdx].score += pts;
      this.lasers.push({
        x1: this.launcherX,
        y1: LAUNCH_Y,
        x2: cx,
        y2: cy,
        life: 1.0,
        color: 'rgba(56, 189, 248, 0.5)',
        coreColor: '#e0f2fe'
      });
      this.effects.push({
        type: 'lockon',
        x: cx,
        y: cy,
        r: 20,
        maxR: 20,
        color: '#38bdf8',
        life: 1.0
      });
      b.hp = 0;
      this.spawnParticles(cx, cy, '#38bdf8', 8);
      this.spawnFloatingText(cx, cy, `LASER +${pts}`, '#7dd3fc');
      this.awardBlockDestructionRewards(b, true, false, false);
    }
    this.blocks = this.blocks.filter((b) => b.hp > 0);
  }

  private spawnOneBall(): void {
    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const idx = this.fireBallSpawnedIdx;
    const isFirstBall = idx === 0;
    const isLastBall = idx === this.fireQueueTotal - 1;
    this.fireBallSpawnedIdx++;

    const isGigaBuster = p.buildId === 'power' && this.shotOverdriveActive && isFirstBall;
    const isSniperMark = p.buildId === 'trick' && this.shotOverdriveActive && isFirstBall;
    const isPhantomLine = p.buildId === 'trick' && p.buildLv >= 5 && isFirstBall;
    const build = this.getBuild(pIdx);
    const br = this.getBallRadius(pIdx, isGigaBuster);
    const maxSpd = this.getMaxBallSpeed();
    let spd = Math.min(
      maxSpd,
      this.getBallLaunchSpeed(pIdx) *
        (isSniperMark ? 1.35 : 1.0) *
        this.getTempoDriveSpeedMult(pIdx, this.turnShotNumber)
    );

    // Rush Lv2 Slipstream: follow-up balls on the same trajectory get +10% speed once earlier balls make contact
    let slipstreamApplied = false;
    if (p.buildId === 'rush' && p.buildLv >= 2 && !isFirstBall && this.shotHadKillOrHit) {
      spd = Math.min(maxSpd, spd * 1.1);
      slipstreamApplied = true;
    }

    const mindHackUnlimited = p.buildId === 'disrupt' && this.shotOverdriveActive && isFirstBall;

    if (p.buildId === 'rush') {
      this.recoilOffset = this.shotOverdriveActive ? 5.8 : 4.4;
      this.rapidRecoilJitter = (idx % 2 === 0 ? 1 : -1) * (this.shotOverdriveActive ? 2.4 : 1.7);
    } else if (p.buildId === 'disrupt') {
      // Heavy plate-launcher recoil kickback
      this.recoilOffset = mindHackUnlimited ? 12.2 : this.shotOverdriveActive ? 9.6 : 8.6;
      this.rapidRecoilJitter = 0;
    } else {
      this.recoilOffset = isGigaBuster ? 11 : this.shotOverdriveActive ? 8.5 : p.buildId === 'power' ? 6.5 : 5;
      this.rapidRecoilJitter = 0;
    }

    const paintLeft = p.buildId === 'disrupt' ? this.getDisruptPaintLimit(pIdx) : 0;
    const sabotageDebuffMult = isFirstBall ? this.shotFirstBallDebuffMult : 1.0;

    this.balls.push({
      x: this.launcherX,
      y: LAUNCH_Y,
      r: br,
      vx: Math.cos(this.fireAngleRad) * spd,
      vy: Math.sin(this.fireAngleRad) * spd,
      hasHitWall: false,
      wallBounceCount: 0,
      wallExplosionUsed: false,
      heavyBoundBuff: false,
      heavyPierceUsed: false,
      megatonReady: p.buildId === 'power' && p.buildLv >= 5 && isFirstBall,
      gigaBuster: isGigaBuster,
      ceilingBoosted: false,
      mirrorSplitUsed: false,
      bounceCount: 0,
      pierceLeft: this.getBasePierceForPlayer(pIdx),
      pierceNormalLeft: p.buildId === 'trick' ? build.skills.pierce_normal : 0,
      pierceSelfSpLeft: p.buildId === 'trick' ? build.skills.pierce_self_sp : 0,
      pierceOppSpLeft: p.buildId === 'trick' ? build.skills.pierce_opp_sp : 0,
      phantomLine: isPhantomLine,
      sniperMark: isSniperMark,
      marksAppliedCount: 0,
      paintActive: p.buildId === 'disrupt',
      paintLeft,
      mindHackUnlimited,
      sabotageDebuffMult,
      canSplitOnHit: false,
      isFirstBall,
      isLastBall,
      slipstreamApplied,
      wallSplitSkillUsed: false,
      rushOverdriveSplitUsed: false,
      drillCharge: 0,
      dmgScale: 1.0,
      insideBlocks: new Set<string>(),
      trail: []
    });

    sound.playTone(
      isGigaBuster
        ? 180
        : mindHackUnlimited
          ? 145
          : p.buildId === 'disrupt'
            ? 210
            : isSniperMark
              ? 520
              : this.shotOverdriveActive
                ? 230
                : 320,
      p.buildId === 'disrupt' ? 'triangle' : 'sine',
      0.06,
      0.06,
      isSniperMark ? 240 : p.buildId === 'disrupt' ? 95 : 130
    );
  }

  private handleBallHitBlock(
    ball: BallEntity,
    b: BlockEntity,
    pierced: boolean,
    heavyArmorPierced: boolean
  ): void {
    if (b.hp <= 0) return;
    const pIdx = this.currentPlayer;
    const enemyIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);

    this.shotHitCombo++;
    build.totalCombo++;
    if (this.shotHitCombo > p.maxShotCombo) p.maxShotCombo = this.shotHitCombo;

    const prevHitsOnBlock = this.shotBlockHitCounts.get(b.id) ?? 0;

    // Rush Lv2 Slipstream: follow-up ball hitting a block already struck in this shot gains +10% speed
    if (
      p.buildId === 'rush' &&
      p.buildLv >= 2 &&
      !ball.isFirstBall &&
      !ball.slipstreamApplied &&
      (prevHitsOnBlock > 0 || this.shotHadKillOrHit)
    ) {
      const curSpd = Math.hypot(ball.vx, ball.vy);
      if (curSpd > 0.1) {
        const nextSpd = Math.min(this.getMaxBallSpeed(), curSpd * 1.1);
        const ratio = nextSpd / curSpd;
        ball.vx *= ratio;
        ball.vy *= ratio;
      }
      ball.slipstreamApplied = true;
    }

    this.shotHadKillOrHit = true;

    if (pierced) {
      const ang = Math.atan2(ball.vy, ball.vx);
      this.effects.push({
        type: 'slash',
        x: ball.x,
        y: ball.y,
        r: 0,
        maxR: 0,
        ang,
        color: heavyArmorPierced ? '#38bdf8' : '#00f5ff',
        life: 1.0
      });
      if (heavyArmorPierced) {
        this.spawnIceExplosionParticles(ball.x, ball.y, 6);
        this.spawnFloatingText(b.x + b.w / 2, b.y + 8, '重装甲貫通!', '#bae6fd');
      } else {
        this.spawnFoxSpiritParticles(ball.x, ball.y, 6, ball.sniperMark);
      }
    }

    // Sabotage Passive: Paint touched Normal / Opponent SP block into purple Turncoat block
    if (p.buildId === 'disrupt') {
      this.tryPaintBlockOnHit(ball, b, pIdx);
    }

    const hadHeavyBound = ball.heavyBoundBuff;
    const isFullHpHit = b.hp === b.maxHp;
    const isIsolatedHit = build.skills.hunter > 0 && this.isBlockIsolated(b, this.blocks);
    const isTrickTwoPiece = p.buildId === 'trick' && p.buildLv >= 3 && ball.marksAppliedCount === 1;
    const dmg = this.calcBallDamage(
      ball,
      pIdx,
      this.shotAdversityActive,
      this.shotOverdriveActive,
      b,
      this.blocks,
      prevHitsOnBlock
    );
    this.shotBlockHitCounts.set(b.id, prevHitsOnBlock + 1);

    if (p.buildId === 'rush' && prevHitsOnBlock >= 1) {
      const drillMult = this.getRushDrillMult(pIdx, prevHitsOnBlock, this.shotOverdriveActive);
      ball.drillCharge = Math.max(ball.drillCharge, clamp((drillMult - 1) / 0.75, 0, 1));
    }

    if (hadHeavyBound) {
      ball.heavyBoundBuff = false;
      this.spawnFloatingText(b.x + b.w / 2, b.y + 6, 'HEAVY x1.3!', '#fde047');
    } else if (isTrickTwoPiece) {
      const bonusDmg = Math.max(1, Math.ceil(this.getEffectiveBallBaseAtkFloat(pIdx) * 0.2 - 1e-9));
      this.spawnFloatingText(b.x + b.w / 2, b.y + 6, `2枚抜き +${bonusDmg}!`, '#67e8f9');
    } else if (isIsolatedHit) {
      this.spawnFloatingText(b.x + b.w / 2, b.y + 6, 'HUNTER!', '#fb923c');
    } else if (isFullHpHit && build.skills.first_strike > 0) {
      this.spawnFloatingText(b.x + b.w / 2, b.y + 6, '先制!', '#7dd3fc');
    } else if (p.buildId === 'rush' && prevHitsOnBlock >= 2) {
      const drillBonus = Math.max(
        1,
        Math.ceil(
          this.getEffectiveBallBaseAtkFloat(pIdx) *
            (this.getRushDrillMult(pIdx, prevHitsOnBlock, this.shotOverdriveActive) - 1) -
            1e-9
        )
      );
      this.spawnFloatingText(b.x + b.w / 2, b.y + 6, `DRILL +${drillBonus}`, '#a3e635');
    } else if (ball.sabotageDebuffMult < 1.0) {
      const debuffDmg = Math.max(
        1,
        Math.ceil(this.getEffectiveBallBaseAtkFloat(pIdx) * (1 - ball.sabotageDebuffMult) - 1e-9)
      );
      this.spawnFloatingText(b.x + b.w / 2, b.y + 6, `妨害-${debuffDmg}`, '#c084fc');
    }

    const actualDmg = Math.min(b.hp, dmg);
    b.hp -= actualDmg;
    b.flash = 1.0;

    let extraMult = 1.0;

    // Power Giga Buster: 2x score on directly destroyed blocks!
    const gigaDirectKill = ball.gigaBuster && b.hp <= 0;
    if (gigaDirectKill) {
      extraMult *= 2.0;
    }

    const scoreGain = Math.max(1, Math.round(actualDmg * this.getScoreMultiplier(pIdx) * extraMult));
    p.score += scoreGain;

    if (gigaDirectKill) {
      sound.playGigaBuster();
      this.hitstopFrames = Math.max(this.hitstopFrames, 4);
      this.triggerShake(6.5, 9);
      this.screenFlashColor = '#38bdf8';
      this.screenFlashAlpha = 0.3;
      this.spawnFloatingText(b.x + b.w / 2, b.y + b.h / 2 - 12, `GIGA x2 +${scoreGain}`, '#7dd3fc');
    } else {
      sound.playHit(this.shotHitCombo - 1);
    }

    if (p.buildId === 'power') {
      this.spawnIceExplosionParticles(ball.x, ball.y, ball.gigaBuster ? 8 : 5);
    } else if (p.buildId === 'rush') {
      this.spawnRushSparkleParticles(ball.x, ball.y, this.shotOverdriveActive ? 6 : 4);
    } else if (p.buildId === 'trick') {
      this.spawnFoxSpiritParticles(ball.x, ball.y, ball.sniperMark ? 6 : 4, ball.sniperMark);
    } else {
      this.spawnParticles(ball.x, ball.y, ball.gigaBuster ? '#fde047' : PLAYER_THEME[pIdx].color, 4);
    }

    // Power Lv5 Megaton Impact on first ball's first block impact
    const shouldMegaton = ball.megatonReady;
    if (shouldMegaton) {
      ball.megatonReady = false;
      this.triggerMegatonImpact(b.x + b.w / 2, b.y + b.h / 2, b.id);
    }

    if (b.hp <= 0) {
      if (p.buildId === 'trick') ball.marksAppliedCount++;
      this.handleBlockDestroyed(b, false);
    } else if (p.buildId === 'trick') {
      // Trick Passive: Apply mark or trigger mid-shot detonation (mark_detonate skill)
      ball.marksAppliedCount++;
      if (b.markedBy === pIdx && !b.markDetonatedThisShot && build.skills.mark_detonate > 0) {
        this.detonateBlockMark(b, pIdx, 'mid');
      } else if (!b.markDetonatedThisShot) {
        const appliedMult = this.getTrickMarkBaseMult(pIdx, ball.sniperMark);
        b.markedBy = pIdx;
        b.markPowerMult = Math.max(b.markPowerMult, appliedMult);
        if (isTrickTwoPiece) b.markTwoPieceBonus = true;
      }
    }

    this.markHudDirty();
  }

  // Trick Passive: Detonate a single marked block (capped 1 detonation per block per shot)
  private detonateBlockMark(b: BlockEntity, pIdx: 0 | 1, reason: 'mid' | 'end'): boolean {
    if (b.hp <= 0 || b.markedBy !== pIdx || b.markDetonatedThisShot) return false;
    const p = this.players[pIdx];
    const shotBallCount = Math.max(1, this.fireQueueTotal || this.getBuild(pIdx).ballCount);
    const prevMult = b.markPowerMult > 0 ? b.markPowerMult : this.getTrickMarkBaseMult(pIdx, false);
    const dmg = this.calcTrickMarkDamage(
      pIdx,
      b,
      prevMult,
      b.markTwoPieceBonus,
      this.shotAdversityActive,
      shotBallCount
    );

    b.markedBy = -1;
    b.markPowerMult = 0;
    b.markDetonatedThisShot = true;
    b.markTwoPieceBonus = false;

    const actual = Math.min(b.hp, dmg);
    b.hp -= actual;
    b.flash = 1.0;
    p.score += Math.max(1, Math.round(actual * this.getScoreMultiplier(pIdx)));

    const cx = b.x + b.w * 0.5;
    const cy = b.y + b.h * 0.5;
    const isSuper = prevMult >= 1.5;
    const fxColor = isSuper ? '#facc15' : '#22d3ee';
    // Sharp cyan + white (or gold + white) dual detonation flash rings
    this.effects.push({
      type: 'shockwave',
      x: cx,
      y: cy,
      r: 8,
      maxR: isSuper ? 44 : 38,
      color: fxColor,
      life: 1.0
    });
    this.effects.push({
      type: 'ripple',
      x: cx,
      y: cy,
      r: 5,
      maxR: isSuper ? 30 : 25,
      color: '#ffffff',
      life: 0.9
    });
    this.spawnFoxSpiritParticles(cx, cy, isSuper ? 9 : 7, isSuper);
    this.spawnFloatingText(
      cx,
      cy - 6,
      `${reason === 'mid' ? '追撃起爆' : 'MARK起爆'} -${actual}`,
      isSuper ? '#fde047' : '#67e8f9'
    );

    if (b.hp <= 0) {
      this.awardBlockDestructionRewards(b, false, false, false, false, false, 0);

      // Trick Lv4 Chain Mark: transfer mark to 1 orthogonal unmarked neighbor
      if (p.buildId === 'trick' && p.buildLv >= 4) {
        const neighbors: BlockEntity[] = [];
        for (let i = 0; i < this.blocks.length; i++) {
          const nb = this.blocks[i];
          if (
            nb.hp > 0 &&
            nb.id !== b.id &&
            nb.markedBy === -1 &&
            !nb.markDetonatedThisShot &&
            Math.abs(nb.row - b.row) + Math.abs(nb.col - b.col) === 1
          ) {
            neighbors.push(nb);
          }
        }
        if (neighbors.length > 0) {
          const pick = neighbors[Math.floor(this.gameRng() * neighbors.length)];
          pick.markedBy = pIdx;
          pick.markPowerMult = prevMult;
          pick.markTwoPieceBonus = false;
          this.effects.push({
            type: 'ripple',
            x: pick.x + pick.w * 0.5,
            y: pick.y + pick.h * 0.5,
            r: 6,
            maxR: 32,
            color: '#22d3ee',
            life: 1.0
          });
          this.spawnFloatingText(pick.x + pick.w * 0.5, pick.y + 10, '連鎖マーク!', '#67e8f9');
        }
      }
    }

    return true;
  }

  // Trick End-of-Shot Simultaneous Mark Detonation (bounded loop, no infinite chain possible)
  private detonateAllMarkedBlocks(): void {
    const pIdx = this.currentPlayer;
    if (this.players[pIdx].buildId !== 'trick') return;

    let anyDetonated = false;
    for (let pass = 0; pass < 12; pass++) {
      const waveTargets: BlockEntity[] = [];
      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b.hp > 0 && b.markedBy === pIdx && !b.markDetonatedThisShot) {
          waveTargets.push(b);
        }
      }
      if (waveTargets.length === 0) break;
      for (let i = 0; i < waveTargets.length; i++) {
        if (this.detonateBlockMark(waveTargets[i], pIdx, 'end')) {
          anyDetonated = true;
        }
      }
    }

    if (anyDetonated) {
      sound.playExplosion();
      this.triggerShake(4.2, 7);
      this.markHudDirty();
    }
  }

  // Power Lv5 Megaton Impact (wide 2-cell area blast on 1st ball impact)
  private triggerMegatonImpact(cx: number, cy: number, excludeBlockId: string): void {
    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const powerBaseAtk = this.getEffectiveBallBaseAtk(pIdx);
    const wideMult = this.getWideBlastMult(pIdx);
    const advMult = this.getActiveAdversityMult(pIdx);
    const megatonDmg = Math.max(1, Math.round(powerBaseAtk * 1.35 * advMult));
    const megatonRadius = POWER_MEGATON_RADIUS_PX * wideMult;
    const scoreMult = this.getScoreMultiplier(pIdx);

    sound.playMegaton();
    this.hitstopFrames = Math.max(this.hitstopFrames, 4);
    this.triggerShake(7.5, 11);
    this.screenFlashColor = '#38bdf8';
    this.screenFlashAlpha = 0.34;

    this.effects.push({
      type: 'megaton',
      x: cx,
      y: cy,
      r: 14,
      maxR: megatonRadius,
      color: '#38bdf8',
      life: 1.0
    });
    this.spawnFloatingText(cx, cy - 16, 'MEGATON IMPACT!', '#bae6fd');
    this.spawnIceExplosionParticles(cx, cy, 18);

    const destroyedByMegaton: BlockEntity[] = [];
    for (let i = 0; i < this.blocks.length; i++) {
      const target = this.blocks[i];
      if (target.hp <= 0 || target.id === excludeBlockId) continue;
      const tcx = target.x + target.w / 2;
      const tcy = target.y + target.h / 2;
      if (Math.hypot(tcx - cx, tcy - cy) <= megatonRadius) {
        const actual = Math.min(target.hp, megatonDmg);
        target.hp -= actual;
        target.flash = 1.0;
        p.score += Math.max(1, Math.round(actual * scoreMult));
        this.spawnIceExplosionParticles(tcx, tcy, 5);
        if (target.hp <= 0) {
          this.awardBlockDestructionRewards(target, false, false, false);
          destroyedByMegaton.push(target);
        }
      }
    }

    // Lv3+ Chain Detonation (1-step 50% mini-explosion from blocks broken by Megaton)
    if (p.buildLv >= 3 && destroyedByMegaton.length > 0) {
      for (let i = 0; i < destroyedByMegaton.length; i++) {
        this.triggerPowerAreaExplosion(
          destroyedByMegaton[i].x + destroyedByMegaton[i].w / 2,
          destroyedByMegaton[i].y + destroyedByMegaton[i].h / 2,
          1,
          destroyedByMegaton[i].id,
          false
        );
      }
    }
  }

  // Power Explosion (block-break, wall-hit, and Lv3 1-step 50% chain detonation)
  private triggerPowerAreaExplosion(
    cx: number,
    cy: number,
    chainDepth: number,
    excludeBlockId: string | null,
    isGigaWall: boolean
  ): void {
    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const lvIdx = clamp(p.buildLv - 1, 0, 4);
    const powerBaseAtk = this.getEffectiveBallBaseAtk(pIdx);
    const isWallExplosion = excludeBlockId === null;
    const wideMult = this.getWideBlastMult(pIdx);
    const heavyMult = isWallExplosion ? this.getHeavyImpactMult(pIdx) : 1.0;
    const advMult = this.getActiveAdversityMult(pIdx);

    const baseExpDmg = powerBaseAtk * POWER_EXPLOSION_DMG_MULT[lvIdx];
    const rawDmg =
      chainDepth > 0 ? baseExpDmg * 0.5 : isGigaWall ? baseExpDmg * 1.4 : baseExpDmg;
    const dmg = Math.max(1, Math.round(rawDmg * heavyMult * advMult));

    const rawRadius =
      chainDepth > 0
        ? POWER_EXPLOSION_RADIUS_PX[lvIdx] * 0.85
        : isGigaWall
          ? CELL * 1.85
          : isWallExplosion
            ? POWER_WALL_EXPLOSION_RADIUS_PX
            : POWER_EXPLOSION_RADIUS_PX[lvIdx];
    const radius = rawRadius * wideMult * heavyMult;

    const scoreMult = this.getScoreMultiplier(pIdx);
    sound.playExplosion();

    this.effects.push({
      type: 'explosion',
      x: cx,
      y: cy,
      r: 10,
      maxR: radius,
      color: chainDepth > 0 ? '#7dd3fc' : isGigaWall ? '#22d3ee' : '#38bdf8',
      life: 1.0
    });
    this.spawnIceExplosionParticles(cx, cy, chainDepth > 0 ? 7 : isGigaWall ? 12 : 10);

    if (chainDepth > 0) {
      this.spawnFloatingText(cx, cy - 8, `氷雪誘爆 -${dmg}!`, '#bae6fd');
    }

    const newlyDestroyed: BlockEntity[] = [];
    for (let i = 0; i < this.blocks.length; i++) {
      const target = this.blocks[i];
      if (target.hp <= 0 || target.id === excludeBlockId) continue;
      const tcx = target.x + target.w / 2;
      const tcy = target.y + target.h / 2;
      if (Math.hypot(tcx - cx, tcy - cy) <= radius) {
        const actual = Math.min(target.hp, dmg);
        target.hp -= actual;
        target.flash = 1.0;
        p.score += Math.max(1, Math.round(actual * scoreMult));
        this.spawnIceExplosionParticles(tcx, tcy, 4);
        if (target.hp <= 0) {
          this.awardBlockDestructionRewards(target, false, false, false);
          newlyDestroyed.push(target);
        }
      }
    }

    // Lv3 Chain Detonation: strictly 1 chain step (chainDepth === 0 -> 1)
    if (chainDepth === 0 && p.buildId === 'power' && p.buildLv >= 3 && newlyDestroyed.length > 0) {
      for (let i = 0; i < newlyDestroyed.length; i++) {
        const nb = newlyDestroyed[i];
        this.triggerPowerAreaExplosion(nb.x + nb.w / 2, nb.y + nb.h / 2, 1, nb.id, false);
      }
    }
  }

  // Power Exclusive: Ignition (ember hit to lowest-HP remaining block, no re-trigger)
  private triggerIgnition(src: BlockEntity, fromSpOvercharge = false): void {
    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);
    const lv = build.skills.ignition;
    if (lv <= 0) return;

    let lowest: BlockEntity | null = null;
    for (let i = 0; i < this.blocks.length; i++) {
      const cand = this.blocks[i];
      if (cand.hp <= 0 || cand.id === src.id) continue;
      if (!lowest || cand.hp < lowest.hp) {
        lowest = cand;
      }
    }
    if (!lowest) return;

    const advMult = this.getActiveAdversityMult(pIdx);
    const dmg = Math.max(
      1,
      Math.round(this.getEffectiveBallBaseAtk(pIdx) * (0.4 + (lv - 1) * 0.2) * advMult)
    );
    const actual = Math.min(lowest.hp, dmg);
    lowest.hp -= actual;
    lowest.flash = 1.0;
    p.score += Math.max(1, Math.round(actual * this.getScoreMultiplier(pIdx)));

    const scx = src.x + src.w / 2;
    const scy = src.y + src.h / 2;
    const tcx = lowest.x + lowest.w / 2;
    const tcy = lowest.y + lowest.h / 2;

    this.lasers.push({
      x1: scx,
      y1: scy,
      x2: tcx,
      y2: tcy,
      life: 1.0,
      color: 'rgba(251, 146, 60, 0.55)',
      coreColor: '#fef08a'
    });
    this.spawnParticles(tcx, tcy, '#fb923c', 6);
    this.spawnFloatingText(tcx, tcy - 8, `火種 -${actual}`, '#fdba74');

    if (lowest.hp <= 0) {
      // Preserve fromSpOvercharge & pass fromIgnition = true to guarantee no mutual recursion
      this.awardBlockDestructionRewards(lowest, false, true, fromSpOvercharge);
    }
  }

  // Common: SP Overcharge (own SP block broken -> 4-way shockwave, 80% * Lv of base ATK)
  private triggerSpOvercharge(src: BlockEntity, fromIgnition: boolean): void {
    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);
    const lv = build.skills.sp_boost;
    if (lv <= 0) return;

    const wideMult = this.getWideBlastMult(pIdx);
    const advMult = this.getActiveAdversityMult(pIdx);
    const dmg = Math.max(1, Math.round(this.getEffectiveBallBaseAtk(pIdx) * (0.8 * lv) * advMult));
    // Base radius CELL * 1.15 hits the exact 4 orthogonal neighbors (dist = CELL) and scales with wide_blast
    const radius = CELL * 1.15 * wideMult;
    const scoreMult = this.getScoreMultiplier(pIdx);
    const scx = src.x + src.w / 2;
    const scy = src.y + src.h / 2;

    sound.playExplosion();
    this.effects.push({
      type: 'shockwave',
      x: scx,
      y: scy,
      r: 10,
      maxR: radius,
      color: PLAYER_THEME[pIdx].color,
      life: 1.0
    });
    this.spawnFloatingText(scx, scy + 10, `SP衝撃波 -${dmg}!`, PLAYER_THEME[pIdx].color);

    for (let i = 0; i < this.blocks.length; i++) {
      const target = this.blocks[i];
      if (target.hp <= 0 || target.id === src.id) continue;
      const tcx = target.x + target.w / 2;
      const tcy = target.y + target.h / 2;
      const hitByRadius =
        wideMult > 1.0
          ? Math.hypot(tcx - scx, tcy - scy) <= radius
          : Math.abs(target.row - src.row) + Math.abs(target.col - src.col) === 1;
      if (hitByRadius) {
        const actual = Math.min(target.hp, dmg);
        target.hp -= actual;
        target.flash = 1.0;
        p.score += Math.max(1, Math.round(actual * scoreMult));
        this.spawnParticles(tcx, tcy, PLAYER_THEME[pIdx].color, 5);
        if (target.hp <= 0) {
          this.awardBlockDestructionRewards(target, false, fromIgnition, true);
        }
      }
    }
  }

  // Sabotage Passive: 4-way Shockwave on Turncoat Block Destruction (Lv3 1-step 50% Chain Detonation)
  private triggerDisruptShockwave(src: BlockEntity, chainDepth: number): void {
    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);
    const lvIdx = clamp(p.buildLv - 1, 0, 4);
    const baseFloat = this.getEffectiveBallBaseAtkFloat(pIdx);
    const lvMult = DISRUPT_SHOCKWAVE_MULT[lvIdx];
    const blastLv = build.skills.convert_blast;
    const blastMult = blastLv > 0 ? 1 + 0.3 + (blastLv - 1) * 0.2 : 1.0;
    const odMult = this.shotOverdriveActive && p.buildId === 'disrupt' ? 1.5 : 1.0;
    const chainMult = chainDepth > 0 ? 0.5 : 1.0;
    const advMult = this.getActiveAdversityMult(pIdx);

    const dmg = Math.max(
      1,
      Math.round(baseFloat * lvMult * blastMult * odMult * chainMult * advMult)
    );
    const radius = CELL * 1.15;
    const scoreMult = this.getScoreMultiplier(pIdx);
    const scx = src.x + src.w / 2;
    const scy = src.y + src.h / 2;

    sound.playExplosion();
    this.effects.push({
      type: 'crosswave',
      x: scx,
      y: scy,
      r: 10,
      maxR: radius,
      color: chainDepth > 0 ? '#f0abfc' : this.shotOverdriveActive ? '#facc15' : '#a855f7',
      life: 1.0
    });
    this.spawnGorillaShockParticles(scx, scy, 8, this.shotOverdriveActive);
    if (chainDepth > 0) {
      this.spawnFloatingText(scx, scy - 8, `連鎖起爆 -${dmg}!`, '#f0abfc');
    } else if (odMult > 1.0) {
      this.spawnFloatingText(scx, scy - 8, `ウエイト衝撃波 -${dmg}`, '#facc15');
    }

    const chainedTurncoats: BlockEntity[] = [];
    for (let i = 0; i < this.blocks.length; i++) {
      const target = this.blocks[i];
      if (target.hp <= 0 || target.id === src.id) continue;
      const distRow = Math.abs(target.row - src.row);
      const distCol = Math.abs(target.col - src.col);
      if (distRow + distCol === 1) {
        const actual = Math.min(target.hp, dmg);
        target.hp -= actual;
        target.flash = 1.0;
        p.score += Math.max(1, Math.round(actual * scoreMult));
        this.spawnGorillaShockParticles(target.x + target.w / 2, target.y + target.h / 2, 4, false);
        if (target.hp <= 0) {
          this.awardBlockDestructionRewards(target, false, false, false, false, false, 0, true);
          if (target.convertedBy === pIdx) {
            chainedTurncoats.push(target);
          }
        }
      }
    }

    // Sabotage Lv3 Chain Detonation: strictly 1-step 50% chain on destroyed Turncoat blocks
    if (chainDepth === 0 && p.buildId === 'disrupt' && p.buildLv >= 3 && chainedTurncoats.length > 0) {
      for (let i = 0; i < chainedTurncoats.length; i++) {
        this.triggerDisruptShockwave(chainedTurncoats[i], 1);
      }
    }
  }

  // Rush Passive / Skill: Lightweight Shard Scatter (capped at MAX_SHARDS, zero shadowBlur)
  private spawnRushShards(
    cx: number,
    cy: number,
    count: number,
    chainDepth: number,
    ignoreBlockId: string | null
  ): void {
    if (count <= 0) return;
    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);
    const lvIdx = clamp(p.buildLv - 1, 0, 4);
    const baseFloat = this.getEffectiveBallBaseAtkFloat(pIdx);
    const extraLv = build.skills.extra_shard;
    const extraDmgMult = extraLv > 0 ? 1 + 0.2 + (extraLv - 1) * 0.15 : 1.0;
    const tempoMult = this.getTempoDriveDmgMult(pIdx, this.turnShotNumber);
    const advMult = this.getActiveAdversityMult(pIdx);
    const shardDmg = Math.max(
      1,
      Math.round(baseFloat * RUSH_SHARD_DMG_MULT[lvIdx] * extraDmgMult * tempoMult * advMult)
    );

    // Nearest living blocks prioritized deterministically
    const candidates: Array<{ block: BlockEntity; distSq: number }> = [];
    for (let i = 0; i < this.blocks.length; i++) {
      const cand = this.blocks[i];
      if (cand.hp <= 0 || cand.id === ignoreBlockId) continue;
      const dx = cand.x + cand.w * 0.5 - cx;
      const dy = cand.y + cand.h * 0.5 - cy;
      candidates.push({ block: cand, distSq: dx * dx + dy * dy });
    }
    candidates.sort((a, b) => a.distSq - b.distSq);

    const shardSpeed = 12.6 * this.getZoneMult();
    const shardColor =
      this.shotOverdriveActive
        ? '#a3e635'
        : chainDepth > 0
          ? '#a3e635'
          : '#6ee7b7';

    for (let i = 0; i < count; i++) {
      if (this.shards.length >= MAX_SHARDS) this.shards.shift();

      let ang: number;
      if (candidates.length > 0) {
        const pick = candidates[i % candidates.length].block;
        const tx = pick.x + pick.w * 0.5;
        const ty = pick.y + pick.h * 0.5;
        const spread = i >= candidates.length ? (this.gameRng() - 0.5) * 0.28 : 0;
        ang = Math.atan2(ty - cy, tx - cx) + spread;
      } else {
        ang = this.gameRng() * Math.PI * 2;
      }

      this.shards.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * shardSpeed,
        vy: Math.sin(ang) * shardSpeed,
        r: 3.6,
        dmg: shardDmg,
        color: shardColor,
        life: 1.15,
        bouncesLeft: 1,
        isChaser: false,
        targetId: null,
        chainDepth,
        ignoreBlockId
      });
    }
  }

  // Rush Exclusive: Chaser Projectile (homing small bullet to lowest-HP block, no re-trigger)
  private spawnRushChaser(src: BlockEntity): void {
    const pIdx = this.currentPlayer;
    const build = this.getBuild(pIdx);
    const lv = build.skills.rush_chase;
    if (lv <= 0) return;

    let lowest: BlockEntity | null = null;
    for (let i = 0; i < this.blocks.length; i++) {
      const cand = this.blocks[i];
      if (cand.hp <= 0 || cand.id === src.id) continue;
      if (!lowest || cand.hp < lowest.hp) lowest = cand;
    }
    if (!lowest) return;

    const scx = src.x + src.w * 0.5;
    const scy = src.y + src.h * 0.5;
    const tcx = lowest.x + lowest.w * 0.5;
    const tcy = lowest.y + lowest.h * 0.5;
    const ang = Math.atan2(tcy - scy, tcx - scx);
    const chaserSpeed = 13.8 * this.getZoneMult();

    const baseFloat = this.getEffectiveBallBaseAtkFloat(pIdx);
    const tempoMult = this.getTempoDriveDmgMult(pIdx, this.turnShotNumber);
    const advMult = this.getActiveAdversityMult(pIdx);
    const dmg = Math.max(
      1,
      Math.round(baseFloat * (0.6 + (lv - 1) * 0.25) * tempoMult * advMult)
    );

    if (this.shards.length >= MAX_SHARDS) this.shards.shift();
    this.shards.push({
      x: scx,
      y: scy,
      vx: Math.cos(ang) * chaserSpeed,
      vy: Math.sin(ang) * chaserSpeed,
      r: 4.3,
      dmg,
      color: '#a3e635',
      life: 1.4,
      bouncesLeft: 1,
      isChaser: true,
      targetId: lowest.id,
      chainDepth: 1,
      ignoreBlockId: src.id
    });
  }

  private awardBlockDestructionRewards(
    b: BlockEntity,
    fromPreDestroy: boolean,
    fromIgnition = false,
    fromSpOvercharge = false,
    fromShard = false,
    fromChaser = false,
    shardChainDepth = 0,
    fromConvertShockwave = false
  ): void {
    if (this.rewardDepth >= 14) return;
    this.rewardDepth++;
    try {
      const pIdx = this.currentPlayer;
      const enemyIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
      const p = this.players[pIdx];
      const build = this.getBuild(pIdx);
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;

      if (!fromPreDestroy) {
        const breakSoundKind =
          b.convertedBy !== -1 ? 'turncoat' : b.owner !== -1 ? 'sp' : 'normal';
        sound.playBlockBreak(breakSoundKind);
        this.hitstopFrames = Math.max(this.hitstopFrames, fromShard ? 1 : 2);
        this.triggerShake(fromShard ? 2.2 : 3.8, fromShard ? 4 : 6);
      }

      // Wooden crate splinters + accent burst (within MAX_PARTICLES cap)
      const accentCol =
        b.convertedBy !== -1
          ? '#e879f9'
          : b.owner === 0
            ? '#22d3ee'
            : b.owner === 1
              ? '#fb7185'
              : '#d6a46b';
      this.spawnParticles(cx, cy, '#b37540', fromShard ? 3 : 5);
      if (p.buildId === 'rush') {
        this.spawnRushSparkleParticles(cx, cy, fromShard ? 3 : 6);
      } else if (p.buildId === 'trick') {
        this.spawnFoxSpiritParticles(cx, cy, 5, this.shotOverdriveActive);
      } else {
        this.spawnParticles(cx, cy, accentCol, fromShard ? 2 : 4);
      }

      if (b.convertedBy === pIdx) {
        // Sabotage Turncoat Block destroyed by converter
        if (!b.convertedSpAwarded) {
          b.convertedSpAwarded = true;
          const spGain = this.getConvertedSpGain(pIdx, b.convertedOriginalOwner);
          build.sp = Math.round((build.sp + spGain) * 100) / 100;
          this.spawnFloatingText(cx, cy - 8, `SP +${spGain}`, '#e879f9');
        }

        // Sabotage Lv4 Turncoat Score Bonus (+30%)
        if (p.buildId === 'disrupt' && p.buildLv >= 4) {
          const bonusPts = Math.max(1, Math.round(b.maxHp * 0.3 * this.getScoreMultiplier(pIdx)));
          p.score += bonusPts;
          this.spawnFloatingText(cx, cy + 8, `寝返り +${bonusPts}`, '#f0abfc');
        }

        // Sabotage Exclusive: Paint Spread (guarded against chained shockwaves)
        if (!fromPreDestroy && !fromConvertShockwave && build.skills.paint_spread > 0) {
          this.triggerPaintSpread(b, pIdx);
        }
      } else if (b.convertedBy === enemyIdx) {
        // Turncoat block destroyed by opponent
        if (b.convertedOriginalOwner === pIdx) {
          // Sabotage Lv2 SP Lock: opponent cannot gain SP from their own SP block if converted by Lv2+ Disrupt
          if (this.players[enemyIdx].buildId === 'disrupt' && this.players[enemyIdx].buildLv >= 2) {
            this.spawnFloatingText(cx, cy - 8, 'SP LOCK!', '#c084fc');
          } else {
            build.sp = Math.round((build.sp + 1) * 100) / 100;
            this.spawnFloatingText(cx, cy - 8, 'SP +1', PLAYER_THEME[pIdx].color);
            if (!fromSpOvercharge && build.skills.sp_boost > 0) {
              this.triggerSpOvercharge(b, fromIgnition);
            }
          }
        }
      } else if (b.owner === pIdx) {
        build.sp = Math.round((build.sp + 1) * 100) / 100;
        this.spawnFloatingText(cx, cy - 8, 'SP +1', PLAYER_THEME[pIdx].color);
        if (!fromSpOvercharge && build.skills.sp_boost > 0) {
          this.triggerSpOvercharge(b, fromIgnition);
        }
      } else if (b.owner === enemyIdx) {
        p.score += DENY_BONUS_SCORE;
        this.spawnFloatingText(cx, cy - 8, `DENY +${DENY_BONUS_SCORE}`, '#fde047');
      }

      // Power Exclusive: Ignition follow-up ember (no infinite loop via fromIgnition + fromSpOvercharge)
      if (!fromIgnition && build.skills.ignition > 0) {
        this.triggerIgnition(b, fromSpOvercharge);
      }

      // Rush Lv3+ Chain Boost: if a primary shard (chainDepth === 0) destroys a block, spawn 1 chained shard ONCE
      if (
        !fromPreDestroy &&
        p.buildId === 'rush' &&
        p.buildLv >= 3 &&
        fromShard &&
        !fromChaser &&
        shardChainDepth === 0
      ) {
        this.spawnRushShards(cx, cy, 1, 1, b.id);
        this.spawnFloatingText(cx, cy + 10, 'CHAIN!', '#fde047');
      }

      // Rush Exclusive: Chaser projectile (no infinite loop via fromChaser flag)
      if (!fromPreDestroy && !fromChaser && build.skills.rush_chase > 0) {
        this.spawnRushChaser(b);
      }
    } finally {
      this.rewardDepth = Math.max(0, this.rewardDepth - 1);
    }
  }

  private handleBlockDestroyed(b: BlockEntity, fromPreDestroy: boolean): void {
    this.awardBlockDestructionRewards(b, fromPreDestroy, false, false, false, false, 0, false);
    if (fromPreDestroy) return;

    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);
    if (p.buildId === 'power') {
      // Power build passive: explosion around destroyed block from Lv1+
      this.triggerPowerAreaExplosion(b.x + b.w / 2, b.y + b.h / 2, 0, b.id, false);
    } else if (p.buildId === 'rush') {
      // Rush passive: Break Split (+ extra_shard + Meteor Stream +2)
      const lvIdx = clamp(p.buildLv - 1, 0, 4);
      const baseShards = RUSH_SHARD_COUNT[lvIdx];
      const extraBonus = Math.min(3, build.skills.extra_shard);
      const odBonus = this.shotOverdriveActive ? 2 : 0;
      this.spawnRushShards(b.x + b.w / 2, b.y + b.h / 2, baseShards + extraBonus + odBonus, 0, b.id);
    } else if (p.buildId === 'disrupt' && b.convertedBy === pIdx) {
      // Sabotage passive: Turncoat block destruction triggers 4-way shockwave (Lv1+)
      this.triggerDisruptShockwave(b, 0);
    }
  }

  // ==========================================
  // ALL CLEAR & Turn Progression
  // ==========================================
  private checkAllClear(fromFinishShot = false): void {
    if (this.allClearTriggered) return;
    if (this.blocks.some((b) => b.hp > 0)) return;

    this.allClearTriggered = true;
    this.totalAllClears++;
    this.turnAllClearCount++;

    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    p.allClears++;

    // Grant +1 shot immediately on ALL CLEAR (capped at MAX_SHOTS_PER_TURN = 2)
    this.shotsLeft = Math.min(MAX_SHOTS_PER_TURN, this.shotsLeft + 1);

    this.screenFlashColor = '#ffffff';
    this.screenFlashAlpha = 0.5;
    sound.playClear();
    this.triggerShake(6, 12);

    const celebrateColors = ['#fde047', '#22d3ee', '#fb7185', '#fb923c', '#34d399'];
    for (let i = 0; i < 28; i++) {
      this.spawnParticles(
        LOGICAL_W * (0.18 + Math.random() * 0.64),
        LOGICAL_H * (0.18 + Math.random() * 0.42),
        celebrateColors[i % celebrateColors.length],
        1
      );
    }

    // Auto-collect remaining +1 items (respecting build maxBalls cap)
    let autoCount = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.collected) {
        it.collected = true;
        autoCount++;
        this.tryAddBall(pIdx, it.x, it.y, '+1 AUTO!');
      }
    }
    if (autoCount > 0) sound.playItem();

    // Mind Hack ALL CLEAR fallback: collect SP from any un-awarded Turncoat blocks on board
    if (p.buildId === 'disrupt' && this.shotOverdriveActive) {
      let bonusSp = 0;
      for (let i = 0; i < this.blocks.length; i++) {
        const blk = this.blocks[i];
        if (blk.convertedBy === pIdx && !blk.convertedSpAwarded) {
          blk.convertedSpAwarded = true;
          bonusSp += this.getConvertedSpGain(pIdx, blk.convertedOriginalOwner);
        }
      }
      if (bonusSp > 0) {
        const build = this.getBuild(pIdx);
        bonusSp = Math.round(bonusSp * 100) / 100;
        build.sp = Math.round((build.sp + bonusSp) * 100) / 100;
        this.spawnFloatingText(
          LOGICAL_W / 2,
          LOGICAL_H * 0.28,
          `MIND HACK 回収 SP +${bonusSp}`,
          '#f0abfc'
        );
      }
    }

    // Level progression (personal +1, global milestones 2->Lv2, 5->Lv3, 8->Lv4, 10->Lv5)
    const prevLv = p.buildLv;
    if (p.buildLv < 5) p.buildLv++;
    p.overdriveReady = true;

    let promotedLv = 0;
    if (this.totalAllClears >= 10) promotedLv = 5;
    else if (this.totalAllClears >= 8) promotedLv = 4;
    else if (this.totalAllClears >= 5) promotedLv = 3;
    else if (this.totalAllClears >= 2) promotedLv = 2;

    let milestoneTriggered = false;
    if (promotedLv > 0) {
      for (let i = 0; i < 2; i++) {
        if (this.players[i].buildLv < promotedLv) {
          this.players[i].buildLv = promotedLv;
          milestoneTriggered = true;
        }
      }
    }

    const ultName = BUILD_DEFS[p.buildId].ultimateName;
    if (milestoneTriggered) {
      this.spawnFloatingText(
        LOGICAL_W / 2,
        LOGICAL_H * 0.36,
        `合計${this.totalAllClears}一掃！全員Lv.${promotedLv}昇格！`,
        '#fde047'
      );
    } else if (p.buildLv > prevLv) {
      this.spawnFloatingText(
        LOGICAL_W / 2,
        LOGICAL_H * 0.36,
        `ALL CLEAR! +1射 & Lv.${p.buildLv} & ${ultName}!`,
        '#fde047'
      );
    } else {
      this.spawnFloatingText(
        LOGICAL_W / 2,
        LOGICAL_H * 0.36,
        `ALL CLEAR! +1射 & ${ultName} READY!`,
        '#fde047'
      );
    }

    if (this.turnAllClearCount >= 2) {
      const zLv = this.getZoneLevel();
      const zMult = this.getZoneMult();
      sound.playZone(zLv);
      this.spawnFloatingText(
        LOGICAL_W / 2,
        LOGICAL_H * 0.44,
        `⚡ ZONE Lv.${zLv}! 狙う${this.getAimTimeLimit()}秒 / x${zMult.toFixed(1)}`,
        zLv >= 3 ? '#facc15' : '#22d3ee'
      );
    }

    // Promote pre-generated next wave and roll the following wave preview
    const nextPlan = this.nextWave ?? this.generateNextWavePlan(this.totalAllClears, this.hpMultiplier);
    this.applyWavePlan(nextPlan);
    this.nextWave = this.generateNextWavePlan(this.totalAllClears + 1, this.hpMultiplier);
    if (!fromFinishShot) {
      this.finishShot();
    }
  }

  private finishShot(): void {
    if (this.shotFinished) return;
    this.shotFinished = true;
    this.balls = [];
    this.shards = [];
    this.shotBlockHitCounts.clear();
    this.fireQueueCount = 0;

    // End-of-shot simultaneous mark detonation (Trick Build) + leak-proof ALL CLEAR check
    if (!this.allClearTriggered) {
      this.detonateAllMarkedBlocks();
      this.blocks = this.blocks.filter((b) => b.hp > 0);
      this.checkAllClear(true);
    } else {
      this.blocks = this.blocks.filter((b) => b.hp > 0);
    }

    if (this.shotHitCombo > 0) this.triggerComboPopup(this.shotHitCombo);

    const afterUpgrade = () => {
      if (this.shotsLeft > 0) {
        this.enterAimPhase();
      } else {
        // Clear any leftover marks on turn switch
        for (let i = 0; i < this.blocks.length; i++) {
          this.blocks[i].markedBy = -1;
          this.blocks[i].markPowerMult = 0;
          this.blocks[i].markTwoPieceBonus = false;
        }

        // Sabotage Exclusive: Sabotage Trap check before passing turn (2+ living Turncoat blocks)
        const outgoingIdx = this.currentPlayer;
        const incomingIdx: 0 | 1 = outgoingIdx === 0 ? 1 : 0;
        const outgoingBuild = this.getBuild(outgoingIdx);
        if (outgoingBuild.skills.sabotage_debuff > 0) {
          let turncoatCount = 0;
          for (let i = 0; i < this.blocks.length; i++) {
            if (this.blocks[i].hp > 0 && this.blocks[i].convertedBy === outgoingIdx) {
              turncoatCount++;
            }
          }
          if (turncoatCount >= 2) {
            const debuffRate = Math.min(0.35, 0.2 + (outgoingBuild.skills.sabotage_debuff - 1) * 0.05);
            this.turnFirstBallDebuffPlayer = incomingIdx;
            this.turnFirstBallDebuffRate = debuffRate;
            const debuffDmg = Math.max(
              1,
              Math.ceil(this.getEffectiveBallBaseAtkFloat(incomingIdx) * debuffRate - 1e-9)
            );
            this.spawnFloatingText(
              LOGICAL_W / 2,
              LOGICAL_H * 0.42,
              `妨害トラップ設置! 次初弾-${debuffDmg}`,
              '#e879f9'
            );
          }
        }

        if (this.turn >= MAX_TURNS) {
          this.endGame();
          return;
        }

        this.turn++;
        this.currentPlayer = incomingIdx;
        this.shotsLeft = BASE_SHOTS_PER_TURN;
        this.turnShotNumber = 0;
        this.turnAllClearCount = 0;
        this.spawnTurnItem();
        this.triggerTurnStartScoreSteal(this.currentPlayer);
        this.enterAimPhase();
        const round = Math.ceil(this.turn / 2);
        const maxRounds = Math.ceil(MAX_TURNS / 2);
        const debuffNote =
          this.turnFirstBallDebuffPlayer === this.currentPlayer && this.turnFirstBallDebuffRate > 0
            ? ` · 妨害トラップ初弾-${Math.max(1, Math.ceil(this.getEffectiveBallBaseAtkFloat(this.currentPlayer) * this.turnFirstBallDebuffRate - 1e-9))}`
            : '';
        this.showBanner(
          `${PLAYER_THEME[this.currentPlayer].name} TURN`,
          `ROUND ${round}/${maxRounds} · ${BUILD_DEFS[this.players[this.currentPlayer].buildId].name} Lv.${this.players[this.currentPlayer].buildLv}${debuffNote}`,
          this.currentPlayer
        );
      }
      this.markHudDirty();
    };

    // On ALL CLEAR, wait 1.0s (deterministic 60Hz ticks) before opening Skill Modal so celebration & new board read cleanly
    if (this.allClearTriggered && this.hasPendingUpgrade(this.currentPlayer)) {
      this.waitingSkillDelay = true;
      this.pendingSkillDelayTimer = 1.0;
      this.pendingSkillDelayPlayer = this.currentPlayer;
      this.pendingSkillDelayCallback = afterUpgrade;
      this.markHudDirty();
    } else {
      this.checkAndProcessUpgrade(this.currentPlayer, afterUpgrade);
    }
  }

  private triggerComboPopup(count: number): void {
    let color = '#e2e8f0';
    let label = `${count} Combo`;
    if (count >= 50) {
      color = '#fde047';
      label = `${count} COMBO!!`;
      sound.playClear();
    } else if (count >= 25) {
      color = '#fb923c';
      label = `${count} Combo!`;
      sound.playTone(783.99, 'triangle', 0.16, 0.09);
    } else if (count >= 10) {
      color = '#38bdf8';
      sound.playTone(587.33, 'triangle', 0.12, 0.07);
    }
    this.comboPopup = { text: label, color, life: 1.25, maxLife: 1.25 };
  }

  // ==========================================
  // Skill Upgrade Modal (Build 5 + Common 5 = 10 pool)
  // ==========================================
  private getAvailableSkills(pIdx: 0 | 1): SkillDefinition[] {
    const myBuild = this.getBuild(pIdx);
    const pBuildId = this.players[pIdx].buildId;
    return SKILL_DEFS.filter((def) => {
      if (def.buildOnly && def.buildOnly !== pBuildId) return false;
      if (myBuild.skills[def.id] >= def.maxLv) return false;
      return true;
    });
  }

  private drawRandomSkillChoices(eligible: SkillDefinition[]): SkillDefinition[] {
    const pool = eligible.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.gameRng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, 3);
  }

  private hasPendingUpgrade(pIdx: 0 | 1): boolean {
    const build = this.getBuild(pIdx);
    const need = this.getRequiredSp(build.upgradeCount);
    if (build.sp + 0.001 < need) return false;
    return this.getAvailableSkills(pIdx).length > 0;
  }

  private checkAndProcessUpgrade(pIdx: 0 | 1, onDone: () => void): void {
    const build = this.getBuild(pIdx);
    const need = this.getRequiredSp(build.upgradeCount);
    if (build.sp + 0.001 < need) {
      onDone();
      return;
    }

    const eligible = this.getAvailableSkills(pIdx);
    if (eligible.length === 0) {
      onDone();
      return;
    }

    this.gameState = 'SKILL';
    this.skillPendingPlayer = pIdx;
    this.skillPendingCallback = onDone;
    this.skillRerollsLeft = MAX_REROLLS;
    this.skillTimer = SKILL_TIME_INITIAL;
    this.skillTimerMax = SKILL_TIME_INITIAL;
    this.oppSkillGraceTimer = 0;
    this.skillAutoSent = false;
    this.currentSkillChoices = this.drawRandomSkillChoices(eligible);
    this.markHudDirty();
  }

  private executeSkillReroll(): void {
    const pIdx = this.skillPendingPlayer;
    const eligible = this.getAvailableSkills(pIdx);
    if (eligible.length <= 3) return;

    if (this.online.isOnline) {
      const cost = Math.ceil(this.players[pIdx].score * REROLL_COST_RATE);
      if (this.skillRerollsLeft <= 0 || this.players[pIdx].score <= 0) return;

      this.players[pIdx].score = Math.max(0, this.players[pIdx].score - cost);
      this.skillRerollsLeft--;
      this.skillTimer = SKILL_TIME_REROLL;
      this.skillTimerMax = SKILL_TIME_REROLL;
      this.oppSkillGraceTimer = 0;
      this.skillAutoSent = false;
    }

    sound.playTone(440, 'triangle', 0.08, 0.07, 660);

    this.currentSkillChoices = this.drawRandomSkillChoices(eligible);
    this.markHudDirty();
  }

  private executeSelectSkill(def: SkillDefinition): void {
    const pIdx = this.skillPendingPlayer;
    const build = this.getBuild(pIdx);
    if (def.buildOnly && def.buildOnly !== this.players[pIdx].buildId) return;
    if (build.skills[def.id] >= def.maxLv) return;

    const need = this.getRequiredSp(build.upgradeCount);
    build.sp = Math.max(0, Math.round((build.sp - need) * 100) / 100);
    build.upgradeCount++;
    if (def.instantMax) {
      build.skills[def.id] = def.maxLv;
    } else {
      build.skills[def.id]++;
    }

    sound.playItem();
    this.trajectoryDirty = true;
    this.markHudDirty();

    const cb = this.skillPendingCallback;
    this.skillPendingCallback = null;
    if (cb) this.checkAndProcessUpgrade(pIdx, cb);
  }

  private endGame(): void {
    this.gameState = 'GAMEOVER';
    this.online.stopHeartbeat();
    this.online.markFinished();
    sound.playClear();
    this.markHudDirty();
  }

  // ==========================================
  // Online Action Queue Processing
  // ==========================================
  private processIncomingActionQueue(): void {
    if (!this.online.isOnline || this.incomingActionQueue.length === 0) return;
    const next = this.incomingActionQueue[0];
    if (!next || next.seq <= this.processedSeq) {
      this.incomingActionQueue.shift();
      return;
    }

    if (next.type === 'FIRE' && this.gameState === 'AIM' && next.player === this.currentPlayer) {
      this.incomingActionQueue.shift();
      this.processedSeq = next.seq;
      this.setAimTilt(Number(next.angle) || 0);
      this.executeFireShot();
    } else if (next.type === 'REROLL' && this.gameState === 'SKILL' && next.player === this.skillPendingPlayer) {
      this.incomingActionQueue.shift();
      this.processedSeq = next.seq;
      this.executeSkillReroll();
    } else if (
      next.type === 'SELECT_SKILL' &&
      this.gameState === 'SKILL' &&
      next.player === this.skillPendingPlayer &&
      next.skillId
    ) {
      this.incomingActionQueue.shift();
      this.processedSeq = next.seq;
      const def = SKILL_MAP[next.skillId];
      if (def) this.executeSelectSkill(def);
    }
  }

  // ==========================================
  // Fixed 60Hz Simulation Step
  // ==========================================
  private stepSimulation(): void {
    if (this.gameState === 'TITLE') return;

    this.processIncomingActionQueue();

    if (this.bannerTimer > 0) {
      this.bannerTimer -= FIXED_DT;
      if (this.bannerTimer <= 0) {
        this.banner = null;
        this.markHudDirty();
      }
    }

    const animScale = this.gameState === 'FIRING' ? this.getZoneMult() : 1.0;

    const recoilDecay = (this.players[this.currentPlayer].buildId === 'rush' ? 1.35 : 0.8) * animScale;
    if (this.recoilOffset > 0) this.recoilOffset = Math.max(0, this.recoilOffset - recoilDecay);
    if (this.rapidRecoilJitter !== 0) {
      this.rapidRecoilJitter *= 0.62;
      if (Math.abs(this.rapidRecoilJitter) < 0.08) this.rapidRecoilJitter = 0;
    }
    if (this.shakeFrames > 0) this.shakeFrames--;
    if (this.screenFlashAlpha > 0) this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - 0.04 * animScale);

    if (this.comboPopup) {
      this.comboPopup.life -= FIXED_DT * animScale;
      if (this.comboPopup.life <= 0) this.comboPopup = null;
    }

    for (let i = 0; i < this.blocks.length; i++) {
      if (this.blocks[i].flash > 0) this.blocks[i].flash = Math.max(0, this.blocks[i].flash - 0.12 * animScale);
    }
    if (this.lasers.length > 16) {
      this.lasers.splice(0, this.lasers.length - 16);
    }
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      this.lasers[i].life -= (FIXED_DT / 0.25) * animScale;
      if (this.lasers[i].life <= 0) this.lasers.splice(i, 1);
    }
    if (this.effects.length > 40) {
      this.effects.splice(0, this.effects.length - 40);
    }
    const efLerp = Math.min(0.65, 0.24 * animScale);
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.life -= (ef.type === 'megaton' ? 0.042 : 0.06) * animScale;
      if (
        ef.type === 'ripple' ||
        ef.type === 'shockwave' ||
        ef.type === 'crosswave' ||
        ef.type === 'explosion' ||
        ef.type === 'megaton'
      ) {
        ef.r += (ef.maxR - ef.r) * efLerp;
      }
      if (ef.life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * animScale;
      pt.y += pt.vy * animScale;
      pt.life -= 0.045 * animScale;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 0.68 * animScale;
      ft.life -= 0.022 * animScale;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    if (this.gameState === 'SKILL' && this.online.isOnline) {
      if (this.skillTimer > 0) this.skillTimer = Math.max(0, this.skillTimer - FIXED_DT);
      const skillTenth = Math.ceil(this.skillTimer * 10);
      if (skillTenth !== this.lastEmittedSkillTenth) {
        this.lastEmittedSkillTenth = skillTenth;
        this.markHudDirty();
      }
      if (this.skillTimer <= 0) {
        if (this.isMyControlTurn(this.skillPendingPlayer)) {
          if (!this.skillAutoSent && this.currentSkillChoices.length > 0) {
            this.skillAutoSent = true;
            const autoDef = this.currentSkillChoices[Math.floor(this.gameRng() * this.currentSkillChoices.length)];
            this.requestSelectSkill(autoDef.id);
          }
        } else {
          this.oppSkillGraceTimer += FIXED_DT;
          if (this.oppSkillGraceTimer >= OPP_SKILL_GRACE_SEC && this.currentSkillChoices.length > 0) {
            this.oppSkillGraceTimer = 0;
            this.processedSeq++;
            const autoDef = this.currentSkillChoices[Math.floor(this.gameRng() * this.currentSkillChoices.length)];
            this.spawnFloatingText(LOGICAL_W / 2, LOGICAL_H * 0.35, '相手タイムアウト：自動選択', '#fcd34d');
            this.executeSelectSkill(autoDef);
          }
        }
      }
    }

    if (this.gameState === 'AIM' && this.bannerTimer <= 0 && !this.detailModalOpen) {
      if (this.aimTimer > 0) {
        this.aimTimer = Math.max(0, this.aimTimer - FIXED_DT);
        if (this.aimTimer <= AIM_COUNTDOWN_START && this.aimTimer > 0) {
          const sec = Math.ceil(this.aimTimer);
          if (sec < this.lastAimBeepSec) {
            this.lastAimBeepSec = sec;
            sound.playTick(true);
          }
        }
      }
      // Emit HUD timer at 5Hz when calm, 10Hz during last 5s countdown to halve React GC load
      const aimStep = this.aimTimer <= AIM_COUNTDOWN_START ? Math.ceil(this.aimTimer * 10) : Math.ceil(this.aimTimer * 5) * 2;
      if (aimStep !== this.lastEmittedTimerTenth) {
        this.lastEmittedTimerTenth = aimStep;
        this.markHudDirty();
      }
      if (this.aimTimer <= 0) {
        if (this.isMyControlTurn(this.currentPlayer)) {
          this.requestFireShot();
        } else {
          this.oppAimGraceTimer += FIXED_DT;
          if (this.oppAimGraceTimer >= OPP_AIM_GRACE_SEC) {
            this.oppAimGraceTimer = 0;
            this.processedSeq++;
            this.setAimTilt(0.0);
            this.spawnFloatingText(LOGICAL_W / 2, LOGICAL_H * 0.38, '相手タイムアウト：自動発射', '#fb7185');
            this.executeFireShot();
          }
        }
      }
    }

    if (this.gameState === 'FIRING') {
      if (this.waitingSkillDelay) {
        this.pendingSkillDelayTimer -= FIXED_DT;
        if (this.pendingSkillDelayTimer <= 0) {
          this.waitingSkillDelay = false;
          this.pendingSkillDelayTimer = 0;
          const cb = this.pendingSkillDelayCallback;
          this.pendingSkillDelayCallback = null;
          if (cb) this.checkAndProcessUpgrade(this.pendingSkillDelayPlayer, cb);
          this.markHudDirty();
        }
        return;
      }
      if (this.hitstopFrames > 0) {
        this.hitstopFrames--;
        return;
      }
      for (let l = 0; l < this.speedLevel; l++) {
        if (this.gameState !== 'FIRING' || this.waitingSkillDelay) break;
        this.updateFiringTick();
      }
    }
  }

  private updateFiringTick(): void {
    const zoneMult = this.getZoneMult();
    const scaledDt = FIXED_DT * zoneMult;
    const shotLimit = this.getShotTimeLimit();
    this.shotElapsed += scaledDt;
    const remain = shotLimit - this.shotElapsed;
    if (remain <= SHOT_COUNTDOWN_START && remain > 0) {
      const sec = Math.ceil(remain);
      if (sec < this.lastShotBeepSec) {
        this.lastShotBeepSec = sec;
        sound.playTick(false);
      }
    }

    const remainStep =
      remain <= SHOT_COUNTDOWN_START
        ? Math.max(0, Math.ceil(remain * 10))
        : Math.max(0, Math.ceil(remain * 5) * 2);
    if (remainStep !== this.lastEmittedTimerTenth) {
      this.lastEmittedTimerTenth = remainStep;
      this.markHudDirty();
    }

    const pIdx = this.currentPlayer;
    const p = this.players[pIdx];
    const build = this.getBuild(pIdx);

    if (this.fireQueueCount > 0) {
      if (this.fireQueueTimer <= 0) {
        this.spawnOneBall();
        this.fireQueueCount--;
        this.fireQueueTimer += BUILD_DEFS[p.buildId].fireIntervalSec;
      }
      this.fireQueueTimer -= scaledDt;
    }

    // Scale substeps with zone timeScale & ballSpeedMult to prevent tunneling at high speed
    const ballSubsteps = Math.max(SUBSTEPS, Math.ceil(SUBSTEPS * zoneMult * zoneMult));
    const ballStepScale = zoneMult / ballSubsteps;

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      const br = ball.r || BASE_BALL_R;
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > TRAIL_LEN) ball.trail.shift();

      for (let s = 0; s < ballSubsteps; s++) {
        ball.vy += GRAVITY * ballStepScale;
        ball.x += ball.vx * ballStepScale;
        ball.y += ball.vy * ballStepScale;

        let wallHit = false;
        if (ball.x - br < 0) {
          ball.x = br;
          ball.vx = Math.abs(ball.vx);
          wallHit = true;
        } else if (ball.x + br > LOGICAL_W) {
          ball.x = LOGICAL_W - br;
          ball.vx = -Math.abs(ball.vx);
          wallHit = true;
        }
        if (ball.y - br < TOP_OFFSET) {
          ball.y = TOP_OFFSET + br;
          ball.vy = Math.abs(ball.vy);
          wallHit = true;
        }

        if (wallHit) {
          ball.hasHitWall = true;
          ball.wallBounceCount = (ball.wallBounceCount || 0) + 1;
          this.applyAccelBounce(ball);
          this.applyPrecisionCornerCorrection(ball, pIdx, false);
          this.applyTrickWallPierceRule(ball, pIdx);

          // Rush Exclusive: Split Bound (1st ball hitting wall a 2nd time scatters shards)
          if (
            ball.isFirstBall &&
            !ball.wallSplitSkillUsed &&
            ball.wallBounceCount === 2 &&
            build.skills.wall_split > 0
          ) {
            ball.wallSplitSkillUsed = true;
            const splitCount = 1 + build.skills.wall_split;
            this.spawnRushShards(ball.x, ball.y, splitCount, 1, null);
            this.effects.push({
              type: 'shockwave',
              x: ball.x,
              y: ball.y,
              r: 6,
              maxR: 28,
              color: '#34d399',
              life: 1.0
            });
            this.spawnFloatingText(ball.x, ball.y + 12, `スプリット×${splitCount}!`, '#a3e635');
          }

          // Rush Lv5 Barrage Overdrive: last ball splits into 3 small balls on its 2nd wall bounce
          if (
            p.buildId === 'rush' &&
            p.buildLv >= 5 &&
            ball.isLastBall &&
            !ball.rushOverdriveSplitUsed &&
            ball.wallBounceCount === 2
          ) {
            ball.rushOverdriveSplitUsed = true;
            ball.isLastBall = false;
            const smallR = Math.max(4.6, br * 0.74);
            ball.r = smallR;
            ball.dmgScale = 0.75;
            const baseAng = Math.atan2(ball.vy, ball.vx);
            const spd = Math.hypot(ball.vx, ball.vy);
            const offsets = [(-18 * Math.PI) / 180, (18 * Math.PI) / 180];
            for (let k = 0; k < offsets.length; k++) {
              const ang = baseAng + offsets[k];
              this.balls.push({
                x: ball.x,
                y: ball.y,
                r: smallR,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                hasHitWall: true,
                wallBounceCount: ball.wallBounceCount,
                wallExplosionUsed: true,
                heavyBoundBuff: false,
                heavyPierceUsed: true,
                megatonReady: false,
                gigaBuster: false,
                ceilingBoosted: ball.ceilingBoosted,
                mirrorSplitUsed: true,
                bounceCount: ball.bounceCount,
                pierceLeft: 0,
                pierceNormalLeft: 0,
                pierceSelfSpLeft: 0,
                pierceOppSpLeft: 0,
                phantomLine: false,
                sniperMark: false,
                marksAppliedCount: 0,
                paintActive: false,
                paintLeft: 0,
                mindHackUnlimited: false,
                sabotageDebuffMult: 1.0,
                canSplitOnHit: false,
                isFirstBall: false,
                isLastBall: false,
                slipstreamApplied: true,
                wallSplitSkillUsed: true,
                rushOverdriveSplitUsed: true,
                drillCharge: ball.drillCharge,
                dmgScale: 0.75,
                insideBlocks: new Set<string>(),
                trail: []
              });
            }
            this.effects.push({
              type: 'shockwave',
              x: ball.x,
              y: ball.y,
              r: 6,
              maxR: 32,
              color: '#a3e635',
              life: 1.0
            });
            this.spawnFloatingText(ball.x, ball.y + 14, '3分裂オーバードライブ!', '#a3e635');
          }

          // Power build passive: 1st wall hit per ball causes explosion (Giga Buster explodes EVERY wall hit!)
          if (p.buildId === 'power' && (!ball.wallExplosionUsed || ball.gigaBuster)) {
            ball.wallExplosionUsed = true;
            this.triggerPowerAreaExplosion(ball.x, ball.y, 0, null, ball.gigaBuster);
            // Power Lv4 Heavy Bound: next direct block hit deals 1.3x
            if (p.buildLv >= 4) {
              ball.heavyBoundBuff = true;
              this.effects.push({
                type: 'shockwave',
                x: ball.x,
                y: ball.y,
                r: 8,
                maxR: 32,
                color: '#fde047',
                life: 1.0
              });
            }
          }
        }

        // +1 item collection (respects build maxBalls cap)
        for (let j = 0; j < this.items.length; j++) {
          const it = this.items[j];
          if (it.collected) continue;
          if (Math.hypot(ball.x - it.x, ball.y - it.y) < br + it.r) {
            it.collected = true;
            this.tryAddBall(pIdx, it.x, it.y, '+1 BALL!');
            sound.playItem();
            this.markHudDirty();
          }
        }

        this.resolveBlockCollisions(ball, this.blocks, false, pIdx, (b, pierced, heavyArmorPierced) => {
          this.handleBallHitBlock(ball, b, pierced, heavyArmorPierced);
        });
      }

      if (
        !Number.isFinite(ball.x) ||
        !Number.isFinite(ball.y) ||
        !Number.isFinite(ball.vx) ||
        !Number.isFinite(ball.vy) ||
        ball.y - br > LOGICAL_H
      ) {
        this.balls.splice(i, 1);
      }
    }

    // Update lightweight Rush Shards & Homing Chasers (scaled by Zone timeScale & substeps)
    const shardSubsteps = Math.max(2, Math.ceil(2 * zoneMult * zoneMult));
    const shardStepScale = zoneMult / shardSubsteps;
    const scoreMult = this.getScoreMultiplier(pIdx);
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.life -= scaledDt;
      if (sh.life <= 0) {
        this.shards.splice(i, 1);
        continue;
      }

      if (sh.isChaser) {
        let tgt: BlockEntity | null = null;
        if (sh.targetId) {
          for (let k = 0; k < this.blocks.length; k++) {
            const cb = this.blocks[k];
            if (cb.hp > 0 && cb.id === sh.targetId) {
              tgt = cb;
              break;
            }
          }
        }
        if (!tgt) {
          for (let k = 0; k < this.blocks.length; k++) {
            const cb = this.blocks[k];
            if (cb.hp <= 0 || cb.id === sh.ignoreBlockId) continue;
            if (!tgt || cb.hp < tgt.hp) tgt = cb;
          }
          sh.targetId = tgt ? tgt.id : null;
        }
        if (tgt) {
          const dx = tgt.x + tgt.w * 0.5 - sh.x;
          const dy = tgt.y + tgt.h * 0.5 - sh.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.1) {
            const spd = Math.hypot(sh.vx, sh.vy) || 13.8 * zoneMult;
            sh.vx = (dx / dist) * spd;
            sh.vy = (dy / dist) * spd;
          }
        }
      }

      let removed = false;
      for (let sub = 0; sub < shardSubsteps && !removed; sub++) {
        sh.x += sh.vx * shardStepScale;
        sh.y += sh.vy * shardStepScale;

        let hitWall = false;
        if (sh.x - sh.r < 0) {
          sh.x = sh.r;
          sh.vx = Math.abs(sh.vx);
          hitWall = true;
        } else if (sh.x + sh.r > LOGICAL_W) {
          sh.x = LOGICAL_W - sh.r;
          sh.vx = -Math.abs(sh.vx);
          hitWall = true;
        }
        if (sh.y - sh.r < TOP_OFFSET) {
          sh.y = TOP_OFFSET + sh.r;
          sh.vy = Math.abs(sh.vy);
          hitWall = true;
        }

        if (hitWall) {
          if (sh.bouncesLeft > 0) {
            sh.bouncesLeft--;
          } else {
            this.shards.splice(i, 1);
            removed = true;
            break;
          }
        }

        if (sh.y - sh.r > LOGICAL_H) {
          this.shards.splice(i, 1);
          removed = true;
          break;
        }

        // Check block impact
        for (let k = 0; k < this.blocks.length; k++) {
          const b = this.blocks[k];
          if (b.hp <= 0 || b.id === sh.ignoreBlockId) continue;
          const cx = clamp(sh.x, b.x, b.x + b.w);
          const cy = clamp(sh.y, b.y, b.y + b.h);
          const dx = sh.x - cx;
          const dy = sh.y - cy;
          if (dx * dx + dy * dy <= sh.r * sh.r) {
            const actual = Math.min(b.hp, sh.dmg);
            b.hp -= actual;
            b.flash = 1.0;
            this.shotHitCombo++;
            build.totalCombo++;
            if (this.shotHitCombo > p.maxShotCombo) p.maxShotCombo = this.shotHitCombo;
            p.score += Math.max(1, Math.round(actual * scoreMult));
            if (p.buildId === 'rush') {
              this.spawnRushSparkleParticles(sh.x, sh.y, 3);
            } else {
              this.spawnParticles(sh.x, sh.y, sh.color, 2);
            }
            if (sh.isChaser) {
              this.spawnFloatingText(b.x + b.w * 0.5, b.y + 8, `追撃 -${actual}`, '#a3e635');
            }
            this.shards.splice(i, 1);
            removed = true;
            if (b.hp <= 0) {
              this.awardBlockDestructionRewards(
                b,
                false,
                false,
                false,
                true,
                sh.isChaser,
                sh.chainDepth
              );
            }
            this.markHudDirty();
            break;
          }
        }
      }
    }

    this.blocks = this.blocks.filter((b) => b.hp > 0);
    this.checkAllClear();
    if (this.shotFinished) return;

    if (
      this.shotElapsed >= shotLimit ||
      (this.fireQueueCount === 0 && this.balls.length === 0 && this.shards.length === 0)
    ) {
      if (this.shotElapsed >= shotLimit) {
        for (let i = 0; i < this.balls.length; i++) {
          this.spawnParticles(this.balls[i].x, this.balls[i].y, '#94a3b8', 4);
        }
      }
      this.finishShot();
    }
  }

  // ==========================================
  // Lightweight Canvas 2D Render (No shadowBlur/filter)
  // ==========================================
  private render(): void {
    if (this.gameState === 'TITLE' || !this.ctx) return;
    const ctx = this.ctx;

    ctx.save();
    if (this.shakeFrames > 0) {
      ctx.translate(
        (Math.random() - 0.5) * this.shakePower * 2,
        (Math.random() - 0.5) * this.shakePower * 2
      );
    }

    // Pre-cached Tactical Arena Background (zero per-frame gradient/path cost)
    if (this.bgCacheCanvas) {
      ctx.drawImage(this.bgCacheCanvas, 0, 0, LOGICAL_W, LOGICAL_H);
    } else {
      ctx.fillStyle = '#09101f';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    const showAim = this.gameState === 'AIM' && this.isMyControlTurn(this.currentPlayer);
    if (showAim && this.trajectoryDirty) this.computeTrajectory();
    const predictMap = showAim && this.trajectoryCache ? this.trajectoryCache.predictMap : null;

    // Blocks (pre-cached wooden crates + dynamic cracks, zero shadowBlur)
    if (!this.crateSprites) {
      this.buildCrateSprites(Math.min(window.devicePixelRatio || 1, 2));
    }

    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      if (b.hp <= 0) continue;

      const vx = b.x + VISUAL_PAD;
      const vy = b.y + VISUAL_PAD;
      const vw = b.w - VISUAL_PAD * 2;
      const vh = b.h - VISUAL_PAD * 2;

      const isTurncoat = b.convertedBy !== -1;
      const crateKey = isTurncoat
        ? 'turncoat'
        : b.owner === 0
          ? 'p1'
          : b.owner === 1
            ? 'p2'
            : 'normal';
      const barCol = isTurncoat
        ? '#f0abfc'
        : b.owner === 0
          ? '#67e8f9'
          : b.owner === 1
            ? '#fda4af'
            : '#f3d19c';

      // Subtle grounded drop offset (no shadowBlur)
      drawRoundRect(ctx, vx, vy + 2.2, vw, vh, CORNER_R);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
      ctx.fill();

      // Main wooden crate sprite or crisp impact flash
      if (b.flash > 0.2) {
        drawRoundRect(ctx, vx, vy, vw, vh, CORNER_R);
        ctx.fillStyle = '#fff7ed';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#fde68a';
        ctx.stroke();
      } else if (this.crateSprites) {
        ctx.drawImage(this.crateSprites[crateKey], vx, vy, vw, vh);
      } else {
        drawRoundRect(ctx, vx, vy, vw, vh, CORNER_R);
        ctx.fillStyle = '#915a2d';
        ctx.fill();
      }

      // Dynamic wood cracks & top HP damage bar
      const hpRatio = clamp(b.hp / b.maxHp, 0, 1);
      if (hpRatio < 1 && b.flash <= 0.2) {
        ctx.strokeStyle = 'rgba(28, 12, 4, 0.72)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        if (hpRatio < 0.75) {
          ctx.moveTo(vx + vw * 0.24, vy + 6);
          ctx.lineTo(vx + vw * 0.38, vy + vh * 0.34);
          ctx.lineTo(vx + vw * 0.31, vy + vh * 0.52);
        }
        if (hpRatio < 0.42) {
          ctx.moveTo(vx + vw * 0.74, vy + vh - 6);
          ctx.lineTo(vx + vw * 0.62, vy + vh * 0.64);
          ctx.lineTo(vx + vw * 0.72, vy + vh * 0.45);
          ctx.moveTo(vx + vw * 0.38, vy + vh * 0.34);
          ctx.lineTo(vx + vw * 0.52, vy + vh * 0.42);
        }
        ctx.stroke();

        ctx.fillStyle = 'rgba(12, 8, 4, 0.75)';
        ctx.fillRect(vx + 5, vy + 3, vw - 10, 3);
        ctx.fillStyle = barCol;
        ctx.fillRect(vx + 5, vy + 3, (vw - 10) * hpRatio, 3);
      }

      if (b.convertedBy !== -1) {
        // Purple & magenta hijacked paint frame + corner paint splashes (zero shadowBlur)
        drawRoundRect(ctx, vx - 1.3, vy - 1.3, vw + 2.6, vh + 2.6, CORNER_R + 1.2);
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(147, 51, 234, 0.42)';
        ctx.stroke();

        drawRoundRect(ctx, vx - 0.4, vy - 0.4, vw + 0.8, vh + 0.8, CORNER_R + 0.4);
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = '#d946ef';
        ctx.stroke();

        // Corner paint splash triangles & splatter dots
        ctx.fillStyle = '#9333ea';
        ctx.beginPath();
        ctx.moveTo(vx + vw - 13, vy + vh);
        ctx.lineTo(vx + vw, vy + vh - 13);
        ctx.lineTo(vx + vw, vy + vh);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#d946ef';
        ctx.beginPath();
        ctx.moveTo(vx, vy + vh - 10);
        ctx.lineTo(vx + 10, vy + vh);
        ctx.lineTo(vx, vy + vh);
        ctx.closePath();
        ctx.fill();

        // Small paint splatter droplets near corners
        ctx.fillStyle = '#e879f9';
        ctx.beginPath();
        ctx.arc(vx + vw - 14.5, vy + vh - 4.5, 2.0, 0, Math.PI * 2);
        ctx.arc(vx + vw - 5.2, vy + vh - 14.2, 1.6, 0, Math.PI * 2);
        ctx.arc(vx + 11.5, vy + vh - 4.2, 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f5d0fe';
        ctx.font = '700 9px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(b.convertedBy === 0 ? 'P1寝' : 'P2寝', vx + 6, vy + 6.5);

        if (
          b.convertedOriginalOwner !== -1 &&
          b.convertedOriginalOwner !== b.convertedBy &&
          this.players[b.convertedBy].buildLv >= 2
        ) {
          ctx.fillStyle = '#fda4af';
          ctx.font = '700 8px "Chakra Petch", sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'top';
          ctx.fillText('LOCK', vx + vw - 5, vy + 6.5);
        }
      } else if (b.owner !== -1) {
        ctx.fillStyle = b.owner === 0 ? '#a5f3fc' : '#fecdd3';
        ctx.font = '700 9px "Chakra Petch", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(b.owner === 0 ? 'P1' : 'P2', vx + 6, vy + 6.5);
      }

      const hasPred = Boolean(predictMap && predictMap.has(b.id));
      const hpY = b.y + b.h / 2 - (hasPred ? 4 : -1);
      // Subtle dark backing plaque behind HP digits for crisp readability over wood grain/brace
      if (b.flash <= 0.2) {
        const plaqueW = b.hp >= 1000 ? 40 : b.hp >= 100 ? 34 : 28;
        drawRoundRect(ctx, b.x + b.w / 2 - plaqueW / 2, hpY - 9.5, plaqueW, 18, 4);
        ctx.fillStyle = 'rgba(15, 9, 5, 0.56)';
        ctx.fill();
      }
      ctx.font = b.hp >= 1000 ? '700 15px "JetBrains Mono", monospace' : '700 17px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (b.flash <= 0.2) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
        ctx.fillText(String(b.hp), b.x + b.w / 2 + 1, hpY + 1);
      }
      ctx.fillStyle = b.flash > 0.2 ? '#451a03' : '#fffbeb';
      ctx.fillText(String(b.hp), b.x + b.w / 2, hpY);

      // Fox Onmyoji Mark indicator (cyan/gold outer glow border + top-right diamond yin-yang badge, zero shadowBlur)
      if (b.markedBy !== -1) {
        const isSuperMark = b.markPowerMult >= 1.5;
        const markStroke = isSuperMark ? '#facc15' : '#22d3ee';
        const markInner = isSuperMark ? '#38bdf8' : '#ffffff';

        drawRoundRect(ctx, vx - 1.5, vy - 1.5, vw + 3, vh + 3, CORNER_R + 1.5);
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = isSuperMark ? 'rgba(250, 204, 21, 0.34)' : 'rgba(34, 211, 238, 0.34)';
        ctx.stroke();

        drawRoundRect(ctx, vx - 0.8, vy - 0.8, vw + 1.6, vh + 1.6, CORNER_R + 0.8);
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = markStroke;
        ctx.stroke();

        // Top-right diamond frame + mini yin-yang motif badge
        const dx = vx + vw - 9.5;
        const dy = vy + 9.5;
        const dr = 6.2;
        ctx.beginPath();
        ctx.moveTo(dx, dy - dr);
        ctx.lineTo(dx + dr, dy);
        ctx.lineTo(dx, dy + dr);
        ctx.lineTo(dx - dr, dy);
        ctx.closePath();
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = markStroke;
        ctx.stroke();

        // Mini dual-tone yin-yang core inside diamond
        ctx.beginPath();
        ctx.arc(dx, dy, 3.1, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fillStyle = markStroke;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dx, dy, 3.1, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fillStyle = markInner;
        ctx.fill();
      }

      if (predictMap && predictMap.has(b.id)) {
        const rem = predictMap.get(b.id) ?? 0;
        drawRoundRect(ctx, vx - 1, vy - 1, vw + 2, vh + 2, CORNER_R + 1);
        ctx.strokeStyle = rem === 0 ? '#f43f5e' : '#fde047';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        const badgeY = b.y + b.h - 11;
        if (rem === 0) {
          drawRoundRect(ctx, b.x + 7, badgeY - 7, b.w - 14, 14, 3);
          ctx.fillStyle = '#e11d48';
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.fillText('BREAK', b.x + b.w / 2, badgeY + 0.5);
        } else {
          ctx.fillStyle = '#fde047';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.fillText(`→${rem}`, b.x + b.w / 2, badgeY + 0.5);
        }
      }
    }

    // +1 Items (crisp double-ring emerald orb with micro-ticks)
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.collected) continue;
      it.pulse += 0.08;
      const pr = it.r + Math.sin(it.pulse) * 1.3;

      ctx.beginPath();
      ctx.arc(it.x, it.y, pr + 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(it.x, it.y, pr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6, 78, 59, 0.72)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#34d399';
      ctx.stroke();

      // Rotating cardinal ticks
      const rot = it.pulse * 0.35;
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let t = 0; t < 4; t++) {
        const a = rot + (t * Math.PI) / 2;
        ctx.moveTo(it.x + Math.cos(a) * (pr + 1), it.y + Math.sin(a) * (pr + 1));
        ctx.lineTo(it.x + Math.cos(a) * (pr + 4.5), it.y + Math.sin(a) * (pr + 4.5));
      }
      ctx.stroke();

      ctx.fillStyle = '#d1fae5';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+1', it.x, it.y + 0.5);
    }

    // Trajectory Line + Precision End Marker
    if (showAim && this.trajectoryCache && this.trajectoryCache.points.length > 1) {
      const pts = this.trajectoryCache.points;
      const odReady = this.players[this.currentPlayer].overdriveReady;
      const baseLineCol = odReady ? '#fbbf24' : PLAYER_THEME[this.currentPlayer].color;
      ctx.lineWidth = odReady ? 2.8 : 2.1;
      ctx.setLineDash([6, 5]);
      for (let i = 1; i < pts.length; i++) {
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = pts[i].pierced ? '#22d3ee' : baseLineCol;
        ctx.stroke();
      }
      ctx.setLineDash([]);

      const lastPt = pts[pts.length - 1];
      ctx.beginPath();
      ctx.arc(lastPt.x, lastPt.y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = baseLineCol;
      ctx.fill();
    }

    // Lasers (0.25s thin beam + translucent impact circle, zero shadowBlur)
    for (let i = 0; i < this.lasers.length; i++) {
      const lz = this.lasers[i];
      const alpha = Math.max(0, lz.life);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(lz.x1, lz.y1);
      ctx.lineTo(lz.x2, lz.y2);
      ctx.strokeStyle = lz.color;
      ctx.lineWidth = 4.2 * alpha;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(lz.x1, lz.y1);
      ctx.lineTo(lz.x2, lz.y2);
      ctx.strokeStyle = lz.coreColor;
      ctx.lineWidth = 1.6 * alpha;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(lz.x2, lz.y2, 8 + (1 - alpha) * 10, 0, Math.PI * 2);
      ctx.fillStyle = lz.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // Lightweight Shockwaves & Explosions
    for (let i = 0; i < this.effects.length; i++) {
      const ef = this.effects[i];
      const alpha = Math.max(0, ef.life);
      ctx.globalAlpha = alpha;
      if (ef.type === 'megaton') {
        // Ice & Snow Blizzard Shockwave (dual ice-blue + white rings, zero shadowBlur)
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 5 * alpha;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * 0.74, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.2 * alpha;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * 0.45, 0, Math.PI * 2);
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 2 * alpha;
        ctx.stroke();
      } else if (ef.type === 'explosion') {
        // Ice & Snow Dual Expanding Ring (ice blue #38bdf8 + white #ffffff)
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.fill();
        ctx.strokeStyle = ef.color || '#38bdf8';
        ctx.lineWidth = 3.8 * alpha;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * 0.72, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4 * alpha;
        ctx.stroke();
      } else if (ef.type === 'crosswave') {
        // 4-directional purple shockwave ripples toward adjacent up/down/left/right cells (zero shadowBlur)
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(147, 51, 234, 0.14)';
        ctx.fill();
        ctx.strokeStyle = ef.color || '#a855f7';
        ctx.lineWidth = 3.2 * alpha;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * 0.68, 0, Math.PI * 2);
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2.0 * alpha;
        ctx.stroke();

        // Cardinal 4-way directional wave arcs (Up, Right, Down, Left)
        ctx.strokeStyle = '#d946ef';
        ctx.lineWidth = 3.4 * alpha;
        for (let d = 0; d < 4; d++) {
          const dir = d * (Math.PI * 0.5);
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, ef.r * 0.96, dir - 0.36, dir + 0.36);
          ctx.stroke();
        }
      } else if (ef.type === 'ripple' || ef.type === 'shockwave') {
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = ef.type === 'ripple' ? 3 : 2.5;
        ctx.stroke();
      } else if (ef.type === 'lockon') {
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * alpha + 8, 0, Math.PI * 2);
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (ef.type === 'slash' && ef.ang !== undefined) {
        const len = 26;
        ctx.beginPath();
        ctx.moveTo(ef.x - Math.cos(ef.ang) * len, ef.y - Math.sin(ef.ang) * len);
        ctx.lineTo(ef.x + Math.cos(ef.ang) * len, ef.y + Math.sin(ef.ang) * len);
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 3.5 * alpha;
        ctx.stroke();
      } else if (ef.type === 'cross') {
        const s = 18;
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 4 * alpha;
        ctx.beginPath();
        ctx.moveTo(ef.x - s, ef.y - s);
        ctx.lineTo(ef.x + s, ef.y + s);
        ctx.moveTo(ef.x + s, ef.y - s);
        ctx.lineTo(ef.x - s, ef.y + s);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1.0;

    this.visualTick += 0.06;

    // Balls
    const curBuildId = this.players[this.currentPlayer].buildId;
    const isPowerTurn = curBuildId === 'power';
    const isRushTurn = curBuildId === 'rush';
    const isTrickTurn = curBuildId === 'trick';
    const isDisruptTurn = curBuildId === 'disrupt';
    const baseBallColor = PLAYER_THEME[this.currentPlayer].color;

    for (let i = 0; i < this.balls.length; i++) {
      const ball = this.balls[i];
      const br = ball.r || BASE_BALL_R;

      if (isPowerTurn) {
        // Polar Bear Giant Snowball & Giga Snowbuster
        const drawR = ball.gigaBuster ? br * 1.12 : br * 1.04;

        // Lightweight Snow Speck Trail behind snowball
        for (let t = 0; t < ball.trail.length; t++) {
          const tp = ball.trail[t];
          const ratio = (t + 1) / (ball.trail.length + 1);
          const scatterX = Math.sin((t + i * 3) * 2.4) * (1 - ratio) * 4.5;
          const scatterY = Math.cos((t + i * 3) * 1.9) * (1 - ratio) * 4.5;
          ctx.globalAlpha = ratio * 0.62;
          ctx.fillStyle = t % 2 === 0 ? '#f8fafc' : '#bae6fd';
          ctx.beginPath();
          ctx.arc(tp.x + scatterX, tp.y + scatterY, Math.max(1.4, drawR * ratio * 0.34), 0, Math.PI * 2);
          ctx.fill();
          if (t >= 2) {
            ctx.globalAlpha = ratio * 0.38;
            ctx.beginPath();
            ctx.arc(tp.x - scatterX * 0.9, tp.y - scatterY * 0.9, Math.max(1.1, drawR * ratio * 0.2), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1.0;

        // Rotating Giga Snowbuster Outer Rings (#fb923c orange + #22d3ee cyan, zero shadowBlur)
        if (ball.gigaBuster) {
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, drawR + 6.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.fill();

          const rotA = this.visualTick * 2.2;
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = '#fb923c';
          for (let s = 0; s < 3; s++) {
            const a0 = rotA + (s * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, drawR + 5.2, a0, a0 + 1.15);
            ctx.stroke();
          }

          const rotB = -this.visualTick * 1.7;
          ctx.lineWidth = 2.0;
          ctx.strokeStyle = '#22d3ee';
          for (let s = 0; s < 3; s++) {
            const a0 = rotB + (s * Math.PI * 2) / 3 + 0.5;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, drawR + 2.6, a0, a0 + 1.1);
            ctx.stroke();
          }
        } else if (ball.heavyBoundBuff) {
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, drawR + 3.6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(251, 146, 60, 0.26)';
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = '#fb923c';
          ctx.stroke();
        }

        // Main Snowball Sphere (#f8fafc base + #bae6fd ice rim)
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, drawR, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.lineWidth = ball.gigaBuster ? 2.6 : 2.1;
        ctx.strokeStyle = ball.gigaBuster ? '#38bdf8' : '#bae6fd';
        ctx.stroke();

        // Subtle icy lower shade + glossy snow highlight
        ctx.beginPath();
        ctx.arc(ball.x + drawR * 0.14, ball.y + drawR * 0.16, drawR * 0.62, 0.15, Math.PI - 0.15);
        ctx.fillStyle = 'rgba(125, 211, 252, 0.34)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ball.x - drawR * 0.32, ball.y - drawR * 0.32, drawR * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Tiny crisp snowflake crystal emblem on the snowball
        const cr = drawR * 0.42;
        ctx.strokeStyle = ball.gigaBuster ? '#38bdf8' : '#7dd3fc';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(ball.x - cr, ball.y);
        ctx.lineTo(ball.x + cr, ball.y);
        ctx.moveTo(ball.x, ball.y - cr);
        ctx.lineTo(ball.x, ball.y + cr);
        const cd = cr * 0.68;
        ctx.moveTo(ball.x - cd, ball.y - cd);
        ctx.lineTo(ball.x + cd, ball.y + cd);
        ctx.moveTo(ball.x + cd, ball.y - cd);
        ctx.lineTo(ball.x - cd, ball.y + cd);
        ctx.stroke();
        continue;
      }

      if (isRushTurn) {
        // White Snake High-Speed Scale Bullet & 千鱗弾幕 (Meteor Stream)
        const isOd = this.shotOverdriveActive;
        const charge = ball.drillCharge || 0;
        const ang = Math.atan2(ball.vy, ball.vx);
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);

        // Color progression: normal white x emerald -> drill lime/yellow -> Overdrive neon-lime x gold
        const rimCol = isOd
          ? '#facc15'
          : charge >= 0.65
            ? '#facc15'
            : charge >= 0.3
              ? '#a3e635'
              : '#34d399';
        const bodyCol = isOd
          ? '#a3e635'
          : charge >= 0.65
            ? '#fef08a'
            : charge >= 0.3
              ? '#d9f99d'
              : '#f8fafc';
        const streakCol = isOd ? '#a3e635' : charge >= 0.35 ? '#bef264' : '#6ee7b7';

        // Crisp thin speed streak trail (zero shadowBlur)
        if (ball.trail.length > 0) {
          ctx.lineCap = 'round';
          const n = ball.trail.length;
          for (let t = 0; t < n; t++) {
            const p0 = ball.trail[t];
            const p1 = t + 1 < n ? ball.trail[t + 1] : ball;
            const ratio = (t + 1) / (n + 1);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = streakCol;
            ctx.lineWidth = (isOd ? 3.2 : 2.1) * ratio;
            ctx.globalAlpha = (isOd ? 0.72 : 0.5) * ratio;
            ctx.stroke();

            if (isOd && t >= n - 2) {
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 1.4 * ratio;
              ctx.globalAlpha = 0.85 * ratio;
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1.0;
          ctx.lineCap = 'butt';
        }

        // Translucent glow / drill speed ring (replaces shadowBlur cleanly)
        if (isOd || charge > 0.08) {
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, br + (isOd ? 4.2 : 2.8 + charge * 2.0), 0, Math.PI * 2);
          ctx.fillStyle = isOd
            ? 'rgba(163, 230, 53, 0.24)'
            : charge >= 0.65
              ? 'rgba(250, 204, 21, 0.24)'
              : 'rgba(163, 230, 53, 0.2)';
          ctx.fill();

          if (charge >= 0.25 || isOd) {
            const ringR = br + (isOd ? 3.8 : 2.6 + charge * 1.4);
            const spin = this.visualTick * 3.0 + i;
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = isOd || charge >= 0.65 ? '#facc15' : '#a3e635';
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, ringR, spin, spin + Math.PI * 1.25);
            ctx.stroke();
          }
        } else {
          // Subtle lightweight emerald aura halo
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, br + 2.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(52, 211, 153, 0.2)';
          ctx.fill();
        }

        // Velocity-aligned diamond/teardrop hard scale bullet
        const tipLen = br * 1.62;
        const tailLen = br * 1.18;
        const sideW = br * 0.92;
        const fx = ball.x + cos * tipLen;
        const fy = ball.y + sin * tipLen;
        const bx = ball.x - cos * tailLen;
        const by = ball.y - sin * tailLen;
        const lx = ball.x - sin * sideW - cos * (br * 0.12);
        const ly = ball.y + cos * sideW - sin * (br * 0.12);
        const rrx = ball.x + sin * sideW - cos * (br * 0.12);
        const rry = ball.y - cos * sideW - sin * (br * 0.12);

        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(lx, ly);
        ctx.lineTo(bx, by);
        ctx.lineTo(rrx, rry);
        ctx.closePath();
        ctx.fillStyle = bodyCol;
        ctx.fill();
        ctx.lineWidth = isOd ? 2.2 : 1.8;
        ctx.strokeStyle = rimCol;
        ctx.stroke();

        // Bright inner scale glint ridge
        const innerTipX = ball.x + cos * (br * 0.85);
        const innerTipY = ball.y + sin * (br * 0.85);
        const innerTailX = ball.x - cos * (br * 0.55);
        const innerTailY = ball.y - sin * (br * 0.55);
        ctx.beginPath();
        ctx.moveTo(innerTipX, innerTipY);
        ctx.lineTo(innerTailX, innerTailY);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        continue;
      }

      if (isTrickTurn) {
        // Fox Yin-Yang Spirit Orb (陰陽玉) & Sniper Mark Overdrive Orb
        const isSniper = ball.sniperMark;
        const canPierce =
          isSniper ||
          ball.phantomLine ||
          ball.pierceLeft > 0 ||
          ball.pierceNormalLeft > 0 ||
          ball.pierceSelfSpLeft > 0 ||
          ball.pierceOppSpLeft > 0;
        const isInsideBlock = ball.insideBlocks.size > 0;
        const drawR = isSniper ? br * 1.15 : br * 1.06;

        // Cyan (or gold x cyan) light trail behind orb (zero shadowBlur)
        if (ball.trail.length > 0) {
          ctx.lineCap = 'round';
          const n = ball.trail.length;
          for (let t = 0; t < n; t++) {
            const p0 = ball.trail[t];
            const p1 = t + 1 < n ? ball.trail[t + 1] : ball;
            const ratio = (t + 1) / (n + 1);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = isSniper ? '#38bdf8' : '#22d3ee';
            ctx.lineWidth = (isSniper ? 5.2 : 3.6) * ratio;
            ctx.globalAlpha = (isSniper ? 0.58 : 0.42) * ratio;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = isSniper ? '#facc15' : '#ffffff';
            ctx.lineWidth = (isSniper ? 2.1 : 1.4) * ratio;
            ctx.globalAlpha = (isSniper ? 0.8 : 0.55) * ratio;
            ctx.stroke();
          }
          ctx.globalAlpha = 1.0;
          ctx.lineCap = 'butt';
        }

        // Piercing Cyan Halo Ring (visibly shows active piercing state)
        if (canPierce || isInsideBlock) {
          const haloR = drawR + (isInsideBlock ? 5.6 : 3.6);
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, haloR, 0, Math.PI * 2);
          ctx.fillStyle = isInsideBlock
            ? 'rgba(34, 211, 238, 0.34)'
            : 'rgba(34, 211, 238, 0.18)';
          ctx.fill();
          ctx.lineWidth = isInsideBlock ? 2.2 : 1.5;
          ctx.strokeStyle = '#22d3ee';
          ctx.stroke();
        }

        // Sniper Mark Overdrive Rotating Gold & Cyan Outer Spirit Ring
        if (isSniper) {
          const spin = this.visualTick * 2.6;
          ctx.lineWidth = 2.3;
          ctx.strokeStyle = '#facc15';
          for (let s = 0; s < 2; s++) {
            const a0 = spin + s * Math.PI;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, drawR + 5.6, a0, a0 + 1.8);
            ctx.stroke();
          }
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = '#38bdf8';
          for (let s = 0; s < 2; s++) {
            const a0 = -spin * 0.9 + s * Math.PI + 0.6;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, drawR + 3.0, a0, a0 + 1.5);
            ctx.stroke();
          }
        }

        // Rotating Yin-Yang / Magatama Dual-Tone Spirit Orb
        const orbRot = this.visualTick * 2.1 + i * 1.1;
        const lightHalf = isSniper ? '#facc15' : '#ffffff';
        const darkHalf = isSniper ? '#38bdf8' : '#22d3ee';

        ctx.save();
        ctx.translate(ball.x, ball.y);
        ctx.rotate(orbRot);

        // Full base circle (dark/cyan half)
        ctx.beginPath();
        ctx.arc(0, 0, drawR, 0, Math.PI * 2);
        ctx.fillStyle = darkHalf;
        ctx.fill();

        // Light/white (or gold) half
        ctx.beginPath();
        ctx.arc(0, 0, drawR, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.closePath();
        ctx.fillStyle = lightHalf;
        ctx.fill();

        // Yin-yang S-curve lobes
        const halfR = drawR * 0.5;
        ctx.beginPath();
        ctx.arc(0, -halfR, halfR, 0, Math.PI * 2);
        ctx.fillStyle = lightHalf;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, halfR, halfR, 0, Math.PI * 2);
        ctx.fillStyle = darkHalf;
        ctx.fill();

        // Opposing magatama eye dots
        const dotR = Math.max(1.3, drawR * 0.2);
        ctx.beginPath();
        ctx.arc(0, -halfR, dotR, 0, Math.PI * 2);
        ctx.fillStyle = darkHalf;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, halfR, dotR, 0, Math.PI * 2);
        ctx.fillStyle = lightHalf;
        ctx.fill();

        // Crisp outer rim
        ctx.beginPath();
        ctx.arc(0, 0, drawR, 0, Math.PI * 2);
        ctx.lineWidth = isSniper ? 2.1 : 1.6;
        ctx.strokeStyle = isSniper ? '#fef08a' : '#06b6d4';
        ctx.stroke();

        ctx.restore();
        continue;
      }

      if (isDisruptTurn) {
        // Intelligent Gorilla Barbell Weight Plate & Mega Weight Hack Overdrive
        const isMegaWeight = ball.mindHackUnlimited;
        const drawR = isMegaWeight ? br * 1.24 : br * 1.06;

        // Short purple ink / gravity-wave trail behind flying weight plate
        for (let t = 0; t < ball.trail.length; t++) {
          const tp = ball.trail[t];
          const ratio = (t + 1) / (ball.trail.length + 1);
          ctx.globalAlpha = ratio * (isMegaWeight ? 0.48 : 0.38);
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, drawR * (0.45 + ratio * 0.42), 0, Math.PI * 2);
          ctx.fillStyle = isMegaWeight && t % 2 === 1 ? '#facc15' : '#9333ea';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(tp.x, tp.y, drawR * (0.62 + ratio * 0.36), 0, Math.PI * 2);
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = isMegaWeight ? '#e879f9' : '#a855f7';
          ctx.stroke();
        }
        ctx.globalAlpha = 1.0;

        // Mega Weight Hack Overdrive dual rotating aura rings (magenta #e879f9 + gold #facc15, zero shadowBlur)
        if (isMegaWeight) {
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, drawR + 5.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(232, 121, 249, 0.22)';
          ctx.fill();

          const spin = this.visualTick * 2.5 + i;
          ctx.lineWidth = 2.3;
          ctx.strokeStyle = '#facc15';
          for (let s = 0; s < 2; s++) {
            const a0 = spin + s * Math.PI;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, drawR + 5.6, a0, a0 + 1.85);
            ctx.stroke();
          }
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = '#e879f9';
          for (let s = 0; s < 2; s++) {
            const a0 = -spin * 0.85 + s * Math.PI + 0.5;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, drawR + 2.8, a0, a0 + 1.65);
            ctx.stroke();
          }
        }

        // Rotating 20kg Iron Gym Barbell Weight Plate (#1e293b x #a855f7)
        const plateRot = this.visualTick * 2.0 + i * 1.2;
        ctx.save();
        ctx.translate(ball.x, ball.y);
        ctx.rotate(plateRot);

        // Outer heavy iron rim
        ctx.beginPath();
        ctx.arc(0, 0, drawR, 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.lineWidth = isMegaWeight ? 2.4 : 1.9;
        ctx.strokeStyle = isMegaWeight ? '#e879f9' : '#a855f7';
        ctx.stroke();

        // Recessed plate face
        ctx.beginPath();
        ctx.arc(0, 0, drawR * 0.76, 0, Math.PI * 2);
        ctx.fillStyle = '#334155';
        ctx.fill();
        ctx.lineWidth = 1.0;
        ctx.strokeStyle = isMegaWeight ? '#facc15' : '#c084fc';
        ctx.stroke();

        // 4 gym-plate grip grooves / notches evoking 20kg barbell plate
        ctx.strokeStyle = isMegaWeight ? '#facc15' : '#a855f7';
        ctx.lineWidth = isMegaWeight ? 2.1 : 1.6;
        for (let g = 0; g < 4; g++) {
          const ga = g * (Math.PI * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, drawR * 0.56, ga - 0.34, ga + 0.34);
          ctx.stroke();
        }

        // Crisp metallic rim highlight arc
        ctx.beginPath();
        ctx.arc(0, 0, drawR * 0.88, -Math.PI * 0.78, -Math.PI * 0.22);
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Center barbell spindle hole + steel collar
        const holeR = Math.max(2.1, drawR * 0.28);
        ctx.beginPath();
        ctx.arc(0, 0, holeR, 0, Math.PI * 2);
        ctx.fillStyle = '#090d18';
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = isMegaWeight ? '#facc15' : '#94a3b8';
        ctx.stroke();

        ctx.restore();
        continue;
      }

      const trailCol = ball.gigaBuster
        ? '#f97316'
        : ball.mindHackUnlimited
          ? '#d946ef'
          : ball.sniperMark
            ? '#e879f9'
            : ball.phantomLine
              ? '#c084fc'
              : ball.sabotageDebuffMult < 1.0
                ? '#9333ea'
                : ball.heavyBoundBuff
                  ? '#fde047'
                  : this.shotOverdriveActive
                    ? '#fb923c'
                    : this.shotAdversityActive
                      ? '#f43f5e'
                      : baseBallColor;

      for (let t = 0; t < ball.trail.length; t++) {
        const tp = ball.trail[t];
        const ratio = (t + 1) / (ball.trail.length + 1);
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, br * ratio * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = trailCol;
        ctx.globalAlpha = ratio * 0.36;
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;

      // Soft outer halo ring for Giga Buster / Mind Hack / Sniper Mark / Heavy Bound (no shadowBlur!)
      if (ball.gigaBuster || ball.mindHackUnlimited || ball.sniperMark || ball.heavyBoundBuff) {
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, br + 4.5, 0, Math.PI * 2);
        ctx.fillStyle = ball.gigaBuster
          ? 'rgba(249, 115, 22, 0.28)'
          : ball.mindHackUnlimited
            ? 'rgba(217, 70, 239, 0.3)'
            : ball.sniperMark
              ? 'rgba(232, 121, 249, 0.28)'
              : 'rgba(250, 204, 21, 0.26)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(ball.x, ball.y, br, 0, Math.PI * 2);
      ctx.fillStyle = ball.gigaBuster
        ? '#fef08a'
        : ball.mindHackUnlimited || ball.sniperMark
          ? '#f5d0fe'
          : '#ffffff';
      ctx.fill();
      ctx.lineWidth = ball.gigaBuster || ball.mindHackUnlimited || ball.sniperMark ? 3.5 : 2.5;
      ctx.strokeStyle = trailCol;
      ctx.stroke();
    }

    // Lightweight Rush Shards & Chasers (fill-only mint-green small scale triangles/diamonds, zero shadowBlur)
    for (let i = 0; i < this.shards.length; i++) {
      const sh = this.shards[i];
      const ang = Math.atan2(sh.vy, sh.vx);
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      ctx.fillStyle = sh.color;
      if (sh.isChaser) {
        // Sleek homing scale dart (fill-only)
        const f = sh.r * 1.55;
        const b = sh.r * 1.1;
        const w = sh.r * 0.95;
        ctx.beginPath();
        ctx.moveTo(sh.x + cos * f, sh.y + sin * f);
        ctx.lineTo(sh.x - sin * w - cos * (sh.r * 0.3), sh.y + cos * w - sin * (sh.r * 0.3));
        ctx.lineTo(sh.x - cos * b, sh.y - sin * b);
        ctx.lineTo(sh.x + sin * w - cos * (sh.r * 0.3), sh.y - cos * w - sin * (sh.r * 0.3));
        ctx.closePath();
        ctx.fill();
      } else if (i % 2 === 0) {
        // Mint-green small diamond scale (fill-only)
        const f = sh.r * 1.45;
        const b = sh.r * 1.1;
        const w = sh.r * 0.8;
        ctx.beginPath();
        ctx.moveTo(sh.x + cos * f, sh.y + sin * f);
        ctx.lineTo(sh.x - sin * w, sh.y + cos * w);
        ctx.lineTo(sh.x - cos * b, sh.y - sin * b);
        ctx.lineTo(sh.x + sin * w, sh.y - cos * w);
        ctx.closePath();
        ctx.fill();
      } else {
        // Mint-green small triangle scale (fill-only)
        const f = sh.r * 1.5;
        const b = sh.r * 0.95;
        const w = sh.r * 0.95;
        ctx.beginPath();
        ctx.moveTo(sh.x + cos * f, sh.y + sin * f);
        ctx.lineTo(sh.x - cos * b - sin * w, sh.y - sin * b + cos * w);
        ctx.lineTo(sh.x - cos * b + sin * w, sh.y - sin * b - cos * w);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Launcher Turret (Polar Bear for Power, White Snake for Rush, tactical railgun for others)
    const rad = (-90 + this.aimTilt) * (Math.PI / 180);
    const rx = this.launcherX - Math.cos(rad) * this.recoilOffset;
    const ry = LAUNCH_Y - Math.sin(rad) * this.recoilOffset;
    const odReady = this.players[this.currentPlayer].overdriveReady;
    const turretAccent = odReady ? '#fbbf24' : PLAYER_THEME[this.currentPlayer].color;

    if (showAim) {
      ctx.beginPath();
      ctx.arc(
        this.launcherX,
        LAUNCH_Y,
        isPowerTurn || isRushTurn || isTrickTurn || isDisruptTurn ? 31 : 27,
        -Math.PI + 0.2,
        -0.2
      );
      ctx.strokeStyle = isPowerTurn
        ? 'rgba(56, 189, 248, 0.32)'
        : isRushTurn
          ? 'rgba(16, 185, 129, 0.36)'
          : isTrickTurn
            ? 'rgba(34, 211, 238, 0.38)'
            : isDisruptTurn
              ? 'rgba(168, 85, 247, 0.4)'
              : 'rgba(148, 163, 184, 0.26)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if (isPowerTurn) {
      this.drawPolarBearLauncher(ctx, this.launcherX, LAUNCH_Y, rad, this.recoilOffset, odReady);
    } else if (isRushTurn) {
      this.drawWhiteSnakeLauncher(
        ctx,
        this.launcherX,
        LAUNCH_Y,
        rad,
        this.recoilOffset,
        this.rapidRecoilJitter,
        odReady
      );
    } else if (isTrickTurn) {
      this.drawFoxLauncher(ctx, this.launcherX, LAUNCH_Y, rad, this.recoilOffset, odReady);
    } else if (isDisruptTurn) {
      this.drawGorillaLauncher(ctx, this.launcherX, LAUNCH_Y, rad, this.recoilOffset, odReady);
    } else {
      if (odReady) {
        ctx.beginPath();
        ctx.arc(rx, ry, 23, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
        ctx.stroke();
      }

      // Dual-layer barrel
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + Math.cos(rad) * 26, ry + Math.sin(rad) * 26);
      ctx.lineWidth = odReady ? 7 : 6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + Math.cos(rad) * 25, ry + Math.sin(rad) * 25);
      ctx.lineWidth = odReady ? 4.4 : 3.6;
      ctx.strokeStyle = odReady ? '#fde047' : '#f8fafc';
      ctx.stroke();
      ctx.lineCap = 'butt';

      // Turret chassis + inner rotor core
      ctx.beginPath();
      ctx.arc(rx, ry, odReady ? 15.5 : 13.5, 0, Math.PI * 2);
      ctx.fillStyle = odReady ? '#451a03' : '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = turretAccent;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = turretAccent;
      ctx.fill();
    }

    // Particles (capped at 150; supports circle snowflakes + diamond/triangle ice shards)
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'diamond') {
        const ang = pt.rot ?? 0;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const rxLen = pt.r * 1.45;
        const ryLen = pt.r * 0.85;
        ctx.beginPath();
        ctx.moveTo(pt.x + c * rxLen, pt.y + s * rxLen);
        ctx.lineTo(pt.x - s * ryLen, pt.y + c * ryLen);
        ctx.lineTo(pt.x - c * rxLen, pt.y - s * rxLen);
        ctx.lineTo(pt.x + s * ryLen, pt.y - c * ryLen);
        ctx.closePath();
        ctx.fill();
      } else if (pt.shape === 'triangle') {
        const ang = pt.rot ?? 0;
        const radT = pt.r * 1.35;
        ctx.beginPath();
        ctx.moveTo(pt.x + Math.cos(ang) * radT, pt.y + Math.sin(ang) * radT);
        ctx.lineTo(pt.x + Math.cos(ang + 2.094) * radT, pt.y + Math.sin(ang + 2.094) * radT);
        ctx.lineTo(pt.x + Math.cos(ang + 4.188) * radT, pt.y + Math.sin(ang + 4.188) * radT);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1.0;

    // Floating Texts (capped at 30)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = '800 13px "Noto Sans JP", sans-serif';
      ctx.fillStyle = '#020617';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1.0;

    // Translucent Countdown Watermarks (Aim: last 5s, <=2s highlighted in gold->red; Shot: last 3s)
    if (
      this.gameState === 'AIM' &&
      this.aimTimer <= AIM_COUNTDOWN_START &&
      this.aimTimer > 0 &&
      this.bannerTimer <= 0 &&
      !this.detailModalOpen
    ) {
      ctx.fillStyle =
        this.aimTimer <= 1.0
          ? 'rgba(244, 63, 94, 0.48)'
          : this.aimTimer <= 2.0
            ? 'rgba(250, 204, 21, 0.44)'
            : 'rgba(251, 113, 133, 0.34)';
      ctx.font = '700 132px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.ceil(this.aimTimer)), LOGICAL_W / 2, LOGICAL_H * 0.5);
    }

    if (this.gameState === 'FIRING' && !this.allClearTriggered) {
      const remain = this.getShotTimeLimit() - this.shotElapsed;
      if (remain <= SHOT_COUNTDOWN_START && remain > 0) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
        ctx.font = '700 116px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.ceil(remain)), LOGICAL_W / 2, LOGICAL_H * 0.5);
      }
    }

    // Combo Popup
    if (this.comboPopup) {
      const t = this.comboPopup.life / this.comboPopup.maxLife;
      const scale = t > 0.8 ? 1 + (1 - t) * 1.15 : 1.0;
      ctx.save();
      ctx.translate(LOGICAL_W / 2, LOGICAL_H * 0.44);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.min(1, t * 2.2);
      ctx.font = '700 32px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#020617';
      ctx.fillText(this.comboPopup.text, 2, 2);
      ctx.fillStyle = this.comboPopup.color;
      ctx.fillText(this.comboPopup.text, 0, 0);
      ctx.restore();
    }

    // ALL CLEAR 1.0s celebratory transition banner before Skill Modal opens
    if (this.waitingSkillDelay) {
      const progress = clamp(1 - this.pendingSkillDelayTimer, 0, 1);
      const alpha = progress < 0.15 ? progress / 0.15 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      drawRoundRect(ctx, LOGICAL_W * 0.12, LOGICAL_H * 0.56, LOGICAL_W * 0.76, 54, 10);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fbbf24';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 20px "Chakra Petch", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText('ALL CLEAR!', LOGICAL_W / 2, LOGICAL_H * 0.56 + 21);

      ctx.font = '700 11px "Noto Sans JP", sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('スキル選択を準備中...', LOGICAL_W / 2, LOGICAL_H * 0.56 + 40);
      ctx.restore();
    }

    // Zone Mode Lightweight Arena Frame Overlay (no shadowBlur)
    const activeZoneLv = this.getZoneLevel();
    if (activeZoneLv >= 1) {
      const pulse = 0.58 + 0.32 * Math.sin(performance.now() * 0.008);
      const isGoldTier = activeZoneLv >= 3;
      const frameColor = isGoldTier ? '#facc15' : '#22d3ee';
      const innerColor = isGoldTier ? '#fb923c' : '#38bdf8';

      ctx.globalAlpha = pulse;
      ctx.strokeStyle = frameColor;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(2, 2, LOGICAL_W - 4, LOGICAL_H - 4);

      ctx.globalAlpha = pulse * 0.35;
      ctx.strokeStyle = innerColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(6, 6, LOGICAL_W - 12, LOGICAL_H - 12);

      // Corner energy brackets
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = frameColor;
      ctx.lineWidth = 2.5;
      const bLen = 18;
      ctx.beginPath();
      ctx.moveTo(4, 4 + bLen);
      ctx.lineTo(4, 4);
      ctx.lineTo(4 + bLen, 4);
      ctx.moveTo(LOGICAL_W - 4 - bLen, 4);
      ctx.lineTo(LOGICAL_W - 4, 4);
      ctx.lineTo(LOGICAL_W - 4, 4 + bLen);
      ctx.moveTo(4, LOGICAL_H - 4 - bLen);
      ctx.lineTo(4, LOGICAL_H - 4);
      ctx.lineTo(4 + bLen, LOGICAL_H - 4);
      ctx.moveTo(LOGICAL_W - 4 - bLen, LOGICAL_H - 4);
      ctx.lineTo(LOGICAL_W - 4, LOGICAL_H - 4);
      ctx.lineTo(LOGICAL_W - 4, LOGICAL_H - 4 - bLen);
      ctx.stroke();
      ctx.globalAlpha = 1.0;
    }

    // Screen Flash
    if (this.screenFlashAlpha > 0) {
      ctx.fillStyle = this.screenFlashColor;
      ctx.globalAlpha = this.screenFlashAlpha;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      ctx.globalAlpha = 1.0;
    }

    ctx.restore();
  }

  private drawPolarBearLauncher(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rad: number,
    recoil: number,
    odReady: boolean
  ): void {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // Bear recoils softly along firing axis; Ice Bazooka kicks back stronger
    const bx = cx - cos * (recoil * 0.45);
    const by = cy - sin * (recoil * 0.45);
    const gx = cx - cos * recoil;
    const gy = cy - sin * recoil;

    // Giga Snowbuster Ready Aura (rotating orange + cyan ring, zero shadowBlur)
    if (odReady) {
      ctx.beginPath();
      ctx.arc(bx, by + 2, 26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fill();

      const rot = this.visualTick * 1.4;
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#fb923c';
      for (let s = 0; s < 3; s++) {
        const a0 = rot + (s * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(bx, by + 2, 25.5, a0, a0 + 1.05);
        ctx.stroke();
      }
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#22d3ee';
      for (let s = 0; s < 3; s++) {
        const a0 = -rot * 0.8 + (s * Math.PI * 2) / 3 + 0.4;
        ctx.beginPath();
        ctx.arc(bx, by + 2, 22, a0, a0 + 1.0);
        ctx.stroke();
      }
    }

    // --- 1. Polar Bear Body & Head (cute deformed white bear, left-of-center behind bazooka) ---
    const bearX = bx - 5;
    const bearY = by + 7;

    // Soft snow-white chubby shoulders
    ctx.beginPath();
    ctx.ellipse(bearX, bearY + 11, 14.5, 9.5, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#94a3b8';
    ctx.stroke();

    // Cute orange winter scarf tail fluttering to the left
    ctx.beginPath();
    ctx.moveTo(bearX - 9, bearY + 5);
    ctx.lineTo(bearX - 18, bearY + 9);
    ctx.lineTo(bearX - 15.5, bearY + 13.5);
    ctx.lineTo(bearX - 7.5, bearY + 9);
    ctx.closePath();
    ctx.fillStyle = '#fb923c';
    ctx.fill();
    ctx.strokeStyle = '#c2410c';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Round ears
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(bearX - 8.5, bearY - 9.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bearX - 8.5, bearY - 9.5, 1.9, 0, Math.PI * 2);
    ctx.fillStyle = '#bae6fd';
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(bearX + 8.5, bearY - 9.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bearX + 8.5, bearY - 9.5, 1.9, 0, Math.PI * 2);
    ctx.fillStyle = '#bae6fd';
    ctx.fill();

    // Round snow-white head
    ctx.beginPath();
    ctx.ellipse(bearX, bearY - 2, 12.2, 10.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    // Orange winter goggles on forehead
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(bearX - 11.2, bearY - 6.8);
    ctx.lineTo(bearX + 11.2, bearY - 6.8);
    ctx.stroke();

    drawRoundRect(ctx, bearX - 8.2, bearY - 9.8, 6.8, 4.6, 1.8);
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#fb923c';
    ctx.stroke();

    drawRoundRect(ctx, bearX + 1.4, bearY - 9.8, 6.8, 4.6, 1.8);
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();
    ctx.stroke();

    // Cute beady dark eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(bearX - 4.4, bearY - 1.5, 1.55, 0, Math.PI * 2);
    ctx.arc(bearX + 4.4, bearY - 1.5, 1.55, 0, Math.PI * 2);
    ctx.fill();
    // Tiny white catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bearX - 4.9, bearY - 2.0, 0.55, 0, Math.PI * 2);
    ctx.arc(bearX + 3.9, bearY - 2.0, 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Pale icy snout + black button nose
    ctx.beginPath();
    ctx.ellipse(bearX, bearY + 2.4, 4.6, 3.1, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(bearX, bearY + 1.3, 2.2, 1.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    // Snug orange winter scarf around neck
    drawRoundRect(ctx, bearX - 10.5, bearY + 5.2, 21, 4.8, 2.4);
    ctx.fillStyle = '#fb923c';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ea580c';
    ctx.stroke();

    // --- 2. Ice Bazooka (rotates smoothly with aim angle along exact firing center) ---
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rad);

    // Rear exhaust / breech cap (#475569 slate gray)
    drawRoundRect(ctx, -12, -6.2, 10, 12.4, 3);
    ctx.fillStyle = '#475569';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    // Main thick bazooka barrel (#38bdf8 ice blue + #475569 casing)
    drawRoundRect(ctx, -5, -5.5, 29, 11, 2.8);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    // Slate metallic grip sleeve in middle
    ctx.fillStyle = '#475569';
    ctx.fillRect(2, -5.5, 9, 11);

    // Bright icy highlight stripe along top of barrel
    ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
    ctx.fillRect(-3.5, -3.8, 25, 2.2);

    // Orange tactical stripe near muzzle (#fb923c)
    ctx.fillStyle = odReady ? '#fde047' : '#fb923c';
    ctx.fillRect(16, -5.3, 3.6, 10.6);

    // Flared icy muzzle ring
    drawRoundRect(ctx, 22, -7.2, 6.2, 14.4, 2.4);
    ctx.fillStyle = odReady ? '#fb923c' : '#e0f2fe';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#0284c7';
    ctx.stroke();

    // Cute polar bear paw holding the Ice Bazooka
    ctx.beginPath();
    ctx.arc(6.5, 5.2, 4.1, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#64748b';
    ctx.stroke();

    ctx.restore();
  }

  private drawWhiteSnakeLauncher(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rad: number,
    recoil: number,
    jitter: number,
    odReady: boolean
  ): void {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // Rapid-fire vibration: snappy recoil along barrel + micro transverse rattle
    const sx = cx - cos * (recoil * 0.35);
    const sy = cy - sin * (recoil * 0.35);
    const gx = cx - cos * recoil - sin * jitter;
    const gy = cy - sin * recoil + cos * jitter;

    // 千鱗弾幕 Ready Aura (rotating neon-lime + gold rings, zero shadowBlur)
    if (odReady) {
      ctx.beginPath();
      ctx.arc(sx, sy + 2, 26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
      ctx.fill();

      const rot = this.visualTick * 1.8;
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#a3e635';
      for (let s = 0; s < 3; s++) {
        const a0 = rot + (s * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(sx, sy + 2, 25.5, a0, a0 + 1.05);
        ctx.stroke();
      }
      ctx.lineWidth = 1.7;
      ctx.strokeStyle = '#facc15';
      for (let s = 0; s < 3; s++) {
        const a0 = -rot * 0.9 + (s * Math.PI * 2) / 3 + 0.45;
        ctx.beginPath();
        ctx.arc(sx, sy + 2, 22, a0, a0 + 0.95);
        ctx.stroke();
      }
    }

    // --- 1. Cute Deformed White Snake (シロヘビ) coiled beside launcher ---
    const snakeX = sx - 6;
    const snakeY = sy + 6;

    // Coiled tail curving behind on the left (#f8fafc + #6ee7b7 mint scales)
    ctx.beginPath();
    ctx.ellipse(snakeX - 5.5, snakeY + 10.5, 12.5, 6.2, -0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#10b981';
    ctx.stroke();

    // Cute upturned tail tip on far left
    ctx.beginPath();
    ctx.moveTo(snakeX - 15.5, snakeY + 9.5);
    ctx.quadraticCurveTo(snakeX - 21.5, snakeY + 4, snakeX - 17, snakeY - 1.5);
    ctx.quadraticCurveTo(snakeX - 14.5, snakeY + 4, snakeX - 11.5, snakeY + 7);
    ctx.closePath();
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#10b981';
    ctx.stroke();

    // Pale mint-green diamond scale patterns on coiled body
    ctx.fillStyle = '#6ee7b7';
    for (let k = 0; k < 3; k++) {
      const dx = snakeX - 11 + k * 5.2;
      const dy = snakeY + 10.5;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 2.3);
      ctx.lineTo(dx + 2.2, dy);
      ctx.lineTo(dx, dy + 2.3);
      ctx.lineTo(dx - 2.2, dy);
      ctx.closePath();
      ctx.fill();
    }

    // Cute rounded white snake head
    ctx.beginPath();
    ctx.ellipse(snakeX, snakeY - 1.2, 11.2, 9.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#10b981';
    ctx.stroke();

    // Pale mint-green diamond scale marks on forehead & cheeks (#6ee7b7)
    ctx.fillStyle = '#6ee7b7';
    ctx.beginPath();
    ctx.moveTo(snakeX, snakeY - 8.6);
    ctx.lineTo(snakeX + 2.5, snakeY - 6.0);
    ctx.lineTo(snakeX, snakeY - 3.4);
    ctx.lineTo(snakeX - 2.5, snakeY - 6.0);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(snakeX - 6.8, snakeY + 1.8, 1.8, 0, Math.PI * 2);
    ctx.arc(snakeX + 6.8, snakeY + 1.8, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Energetic dark eyes + bright white catchlights
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(snakeX - 4.2, snakeY - 1.4, 2.0, 0, Math.PI * 2);
    ctx.arc(snakeX + 4.2, snakeY - 1.4, 2.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(snakeX - 4.8, snakeY - 2.1, 0.72, 0, Math.PI * 2);
    ctx.arc(snakeX + 3.6, snakeY - 2.1, 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Cute smile + tiny red forked tongue flicking gently
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(snakeX - 3.2, snakeY + 3.4);
    ctx.quadraticCurveTo(snakeX, snakeY + 5.2, snakeX + 3.2, snakeY + 3.4);
    ctx.stroke();

    const tongueFlick = Math.sin(this.visualTick * 2.4) * 0.9;
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(snakeX, snakeY + 4.5);
    ctx.lineTo(snakeX + tongueFlick * 0.4, snakeY + 8.1);
    ctx.lineTo(snakeX - 1.5 + tongueFlick * 0.5, snakeY + 9.6);
    ctx.moveTo(snakeX + tongueFlick * 0.4, snakeY + 8.1);
    ctx.lineTo(snakeX + 1.5 + tongueFlick * 0.5, snakeY + 9.6);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // --- 2. Scale Machine Gun (aim-rotating sharp emerald & dark-gray rapid launcher) ---
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rad);

    // Compact rear receiver block (#334155 dark slate)
    drawRoundRect(ctx, -10.5, -5.2, 12, 10.4, 2.6);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    // Main emerald rapid-fire shroud (#10b981) with sharp tapered front silhouette
    ctx.beginPath();
    ctx.moveTo(-2, -5.4);
    ctx.lineTo(22.5, -3.6);
    ctx.lineTo(28.5, 0);
    ctx.lineTo(22.5, 3.6);
    ctx.lineTo(-2, 5.4);
    ctx.closePath();
    ctx.fillStyle = '#10b981';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#064e3b';
    ctx.stroke();

    // Dark-gray twin barrel rib & vents (#334155)
    ctx.fillStyle = '#334155';
    ctx.fillRect(1, -2.0, 21.5, 4.0);

    // Sharp neon-lime energy line & scale chevrons along barrel (#a3e635 / gold when OD ready)
    ctx.fillStyle = odReady ? '#facc15' : '#a3e635';
    ctx.fillRect(3, -1.1, 18, 2.2);

    // Sharp metallic side fins near muzzle tip
    ctx.fillStyle = '#6ee7b7';
    ctx.beginPath();
    ctx.moveTo(15, -4.4);
    ctx.lineTo(22, -6.2);
    ctx.lineTo(25, -3.2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(15, 4.4);
    ctx.lineTo(22, 6.2);
    ctx.lineTo(25, 3.2);
    ctx.closePath();
    ctx.fill();

    // Rapid-fire muzzle flash spark on recoil
    if (recoil > 1.8) {
      const fLen = 5 + recoil * 1.4;
      ctx.beginPath();
      ctx.moveTo(27.5, 0);
      ctx.lineTo(27.5 + fLen, -3.2);
      ctx.lineTo(27.5 + fLen * 1.35, 0);
      ctx.lineTo(27.5 + fLen, 3.2);
      ctx.closePath();
      ctx.fillStyle = odReady ? '#facc15' : '#a3e635';
      ctx.fill();
    }

    ctx.restore();
  }

  private drawFoxLauncher(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rad: number,
    recoil: number,
    odReady: boolean
  ): void {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // Fox pulls back softly with recoil; Onmyoji launcher kicks along firing axis
    const fx = cx - cos * (recoil * 0.4);
    const fy = cy - sin * (recoil * 0.4);
    const gx = cx - cos * recoil;
    const gy = cy - sin * recoil;

    // Sniper Mark Ready Aura (rotating gold + cyan spirit rings, zero shadowBlur)
    if (odReady) {
      ctx.beginPath();
      ctx.arc(fx, fy + 2, 26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.fill();

      const rot = this.visualTick * 1.5;
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#facc15';
      for (let s = 0; s < 3; s++) {
        const a0 = rot + (s * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(fx, fy + 2, 25.5, a0, a0 + 1.05);
        ctx.stroke();
      }
      ctx.lineWidth = 1.7;
      ctx.strokeStyle = '#22d3ee';
      for (let s = 0; s < 3; s++) {
        const a0 = -rot * 0.85 + (s * Math.PI * 2) / 3 + 0.5;
        ctx.beginPath();
        ctx.arc(fx, fy + 2, 22, a0, a0 + 0.95);
        ctx.stroke();
      }
    }

    // --- 1. Cute Deformed Fox (キツネ) left-of-center behind launcher ---
    const foxX = fx - 6;
    const foxY = fy + 6;

    // Fluffy amber-gold curled tail with cream-white tip on the left
    ctx.beginPath();
    ctx.moveTo(foxX - 8, foxY + 11);
    ctx.quadraticCurveTo(foxX - 24, foxY + 9, foxX - 21, foxY - 2);
    ctx.quadraticCurveTo(foxX - 15, foxY - 5, foxX - 11, foxY + 4);
    ctx.closePath();
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = '#92400e';
    ctx.stroke();

    // Fluffy cream-white tail tip (#fffbeb)
    ctx.beginPath();
    ctx.moveTo(foxX - 21.5, foxY + 1.5);
    ctx.quadraticCurveTo(foxX - 22.5, foxY - 4.5, foxX - 16.2, foxY - 3.6);
    ctx.quadraticCurveTo(foxX - 15.8, foxY + 0.6, foxX - 19.2, foxY + 2.2);
    ctx.closePath();
    ctx.fillStyle = '#fffbeb';
    ctx.fill();

    // Rounded fox body/shoulders
    ctx.beginPath();
    ctx.ellipse(foxX, foxY + 11, 12.5, 8.5, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#92400e';
    ctx.stroke();

    // Perky pointed fox ears (amber outer + vermilion/coral inner)
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#0e7490';
    ctx.lineWidth = 1.25;
    // Left ear
    ctx.beginPath();
    ctx.moveTo(foxX - 9.2, foxY - 4.5);
    ctx.lineTo(foxX - 11.4, foxY - 15.8);
    ctx.lineTo(foxX - 2.6, foxY - 9.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(foxX - 8.4, foxY - 6.6);
    ctx.lineTo(foxX - 9.8, foxY - 13.0);
    ctx.lineTo(foxX - 4.6, foxY - 9.0);
    ctx.closePath();
    ctx.fillStyle = '#fb7185';
    ctx.fill();

    // Right ear
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(foxX + 9.2, foxY - 4.5);
    ctx.lineTo(foxX + 11.4, foxY - 15.8);
    ctx.lineTo(foxX + 2.6, foxY - 9.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(foxX + 8.4, foxY - 6.6);
    ctx.lineTo(foxX + 9.8, foxY - 13.0);
    ctx.lineTo(foxX + 4.6, foxY - 9.0);
    ctx.closePath();
    ctx.fillStyle = '#fb7185';
    ctx.fill();

    // Rounded golden-amber fox head
    ctx.beginPath();
    ctx.ellipse(foxX, foxY - 2, 11.5, 9.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = '#22d3ee';
    ctx.stroke();

    // Cream-white lower cheeks & fluffy snout (#fffbeb)
    ctx.beginPath();
    ctx.moveTo(foxX - 10.6, foxY - 0.5);
    ctx.quadraticCurveTo(foxX - 5.5, foxY - 2.2, foxX, foxY + 1.2);
    ctx.quadraticCurveTo(foxX + 5.5, foxY - 2.2, foxX + 10.6, foxY - 0.5);
    ctx.quadraticCurveTo(foxX + 9.2, foxY + 6.8, foxX, foxY + 7.4);
    ctx.quadraticCurveTo(foxX - 9.2, foxY + 6.8, foxX - 10.6, foxY - 0.5);
    ctx.closePath();
    ctx.fillStyle = '#fffbeb';
    ctx.fill();

    // Vermilion forehead diamond kitsune crest (#fb7185)
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.moveTo(foxX, foxY - 9.2);
    ctx.lineTo(foxX + 2.1, foxY - 6.8);
    ctx.lineTo(foxX, foxY - 4.4);
    ctx.lineTo(foxX - 2.1, foxY - 6.8);
    ctx.closePath();
    ctx.fill();

    // Cool intelligent big eyes with bright cyan glint
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(foxX - 4.4, foxY - 2.2, 2.0, 1.75, -0.12, 0, Math.PI * 2);
    ctx.ellipse(foxX + 4.4, foxY - 2.2, 2.0, 1.75, 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(foxX - 4.9, foxY - 2.8, 0.72, 0, Math.PI * 2);
    ctx.arc(foxX + 3.9, foxY - 2.8, 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Tiny sharp fox nose
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(foxX - 1.6, foxY + 1.4);
    ctx.lineTo(foxX + 1.6, foxY + 1.4);
    ctx.lineTo(foxX, foxY + 3.2);
    ctx.closePath();
    ctx.fill();

    // Cyan Japanese scarf / onmyoji collar (#22d3ee) + gold medallion knot (#facc15)
    drawRoundRect(ctx, foxX - 10, foxY + 5.4, 20, 4.4, 2.2);
    ctx.fillStyle = '#22d3ee';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#0891b2';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(foxX, foxY + 7.6, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = '#b45309';
    ctx.stroke();

    // --- 2. Onmyoji Spirit Launcher (陰陽ランチャー, aim-rotating) ---
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rad);

    // Dark-navy spirit chamber rear (#1e293b) with gold endcap (#f59e0b)
    drawRoundRect(ctx, -11, -5.4, 11, 10.8, 3);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#06b6d4';
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-10.5, -4.4, 2.6, 8.8);

    // Sleek twin-rail cyan & navy spirit barrel (#06b6d4 & #1e293b)
    drawRoundRect(ctx, -2, -4.8, 25, 9.6, 2.4);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#06b6d4';
    ctx.stroke();

    // Luminous cyan core conduit
    ctx.fillStyle = odReady ? '#facc15' : '#22d3ee';
    ctx.fillRect(0, -1.8, 22.5, 3.6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, -0.7, 19, 1.4);

    // Ceremonial gold collar bands (#f59e0b / #facc15)
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(5.5, -5.4, 2.8, 10.8);
    ctx.fillRect(16.5, -5.4, 2.8, 10.8);

    // Split sacred focusing prongs at muzzle
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(21, -5.4);
    ctx.lineTo(28.5, -3.4);
    ctx.lineTo(25.5, -1.8);
    ctx.lineTo(21, -2.6);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(21, 5.4);
    ctx.lineTo(28.5, 3.4);
    ctx.lineTo(25.5, 1.8);
    ctx.lineTo(21, 2.6);
    ctx.closePath();
    ctx.fill();

    // Spirit muzzle glow flash (cyan + white 霊光) on fire recoil
    if (recoil > 0.6) {
      const glowScale = Math.min(1.4, recoil / 4.2);
      ctx.beginPath();
      ctx.arc(27.5, 0, 6.2 * glowScale, 0, Math.PI * 2);
      ctx.fillStyle = odReady ? 'rgba(250, 204, 21, 0.36)' : 'rgba(34, 211, 238, 0.38)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(27.5, 0, 3.3 * glowScale, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Tiny 4-point spirit star spark
      const sLen = 8.5 * glowScale;
      ctx.strokeStyle = odReady ? '#facc15' : '#22d3ee';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(27.5 - sLen * 0.5, 0);
      ctx.lineTo(27.5 + sLen, 0);
      ctx.moveTo(27.5, -sLen * 0.65);
      ctx.lineTo(27.5, sLen * 0.65);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawGorillaLauncher(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rad: number,
    recoil: number,
    odReady: boolean
  ): void {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // Gorilla braces against heavy weight plate push; Plate Launcher kicks back strongly
    const gxChar = cx - cos * (recoil * 0.42);
    const gyChar = cy - sin * (recoil * 0.42);
    const lx = cx - cos * (recoil * 1.15);
    const ly = cy - sin * (recoil * 1.15);

    // Mega Weight Hack Ready Aura (rotating magenta + gold rings, zero shadowBlur)
    if (odReady) {
      ctx.beginPath();
      ctx.arc(gxChar, gyChar + 2, 27, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(168, 85, 247, 0.18)';
      ctx.fill();

      const rot = this.visualTick * 1.45;
      ctx.lineWidth = 2.3;
      ctx.strokeStyle = '#e879f9';
      for (let s = 0; s < 3; s++) {
        const a0 = rot + (s * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(gxChar, gyChar + 2, 26.5, a0, a0 + 1.05);
        ctx.stroke();
      }
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#facc15';
      for (let s = 0; s < 3; s++) {
        const a0 = -rot * 0.8 + (s * Math.PI * 2) / 3 + 0.5;
        ctx.beginPath();
        ctx.arc(gxChar, gyChar + 2, 22.8, a0, a0 + 0.95);
        ctx.stroke();
      }
    }

    // --- 1. Cute Intelligent Gorilla (インテリゴリラ) left-of-center behind launcher ---
    const gorX = gxChar - 6;
    const gorY = gyChar + 6;

    // Broad muscular shoulders in white lab coat (#f8fafc) over charcoal fur
    ctx.beginPath();
    ctx.ellipse(gorX, gorY + 12, 15, 9.5, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#94a3b8';
    ctx.stroke();

    // Lab coat V-neck inner shirt + purple necktie (#a855f7)
    ctx.beginPath();
    ctx.moveTo(gorX - 5.2, gorY + 5.2);
    ctx.lineTo(gorX, gorY + 11.8);
    ctx.lineTo(gorX + 5.2, gorY + 5.2);
    ctx.closePath();
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(gorX, gorY + 6.2);
    ctx.lineTo(gorX + 2.2, gorY + 9.4);
    ctx.lineTo(gorX, gorY + 13.4);
    ctx.lineTo(gorX - 2.2, gorY + 9.4);
    ctx.closePath();
    ctx.fillStyle = '#a855f7';
    ctx.fill();
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = '#e879f9';
    ctx.stroke();

    // Rounded gorilla ears (#334155)
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(gorX - 11.2, gorY - 2.2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gorX + 11.2, gorY - 2.2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rounded charcoal gorilla head with cute dome crest (#1e293b / #334155)
    ctx.beginPath();
    ctx.ellipse(gorX, gorY - 2.2, 11.2, 10.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = '#a855f7';
    ctx.stroke();

    // Subtle charcoal brow highlight
    ctx.beginPath();
    ctx.ellipse(gorX, gorY - 7.8, 6.2, 2.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();

    // Slate lower face & snout mask (#475569 / #64748b)
    ctx.beginPath();
    ctx.ellipse(gorX, gorY + 0.8, 8.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#475569';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(gorX, gorY + 2.8, 5.8, 3.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#64748b';
    ctx.fill();

    // Calm intelligent eyes behind glasses
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(gorX - 4.0, gorY - 2.6, 1.45, 0, Math.PI * 2);
    ctx.arc(gorX + 4.0, gorY - 2.6, 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Round thin-frame intellectual glasses (#f8fafc frame + soft lavender lens glint)
    ctx.fillStyle = 'rgba(232, 121, 249, 0.18)';
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(gorX - 4.0, gorY - 2.6, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gorX + 4.0, gorY - 2.6, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glasses bridge & diagonal lens sparkle
    ctx.beginPath();
    ctx.moveTo(gorX - 0.7, gorY - 2.6);
    ctx.lineTo(gorX + 0.7, gorY - 2.6);
    ctx.stroke();

    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(gorX - 5.6, gorY - 4.1);
    ctx.lineTo(gorX - 4.3, gorY - 4.7);
    ctx.moveTo(gorX + 2.4, gorY - 4.1);
    ctx.lineTo(gorX + 3.7, gorY - 4.7);
    ctx.stroke();

    // Gorilla nostrils & calm confident smirk
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(gorX - 1.5, gorY + 2.1, 0.85, 0, Math.PI * 2);
    ctx.arc(gorX + 1.5, gorY + 2.1, 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(gorX - 2.4, gorY + 4.4);
    ctx.quadraticCurveTo(gorX, gorY + 5.6, gorX + 2.4, gorY + 4.4);
    ctx.stroke();

    // --- 2. Heavy Plate Launcher (重量射出機, aim-rotating) ---
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rad);

    // Peeking iron barbell plate edge loaded inside the wide muzzle
    ctx.beginPath();
    ctx.arc(23.5, 0, 7.6, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = odReady ? '#facc15' : '#a855f7';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(23.5, 0, 5.2, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Heavy rear counterweight piston housing (#475569 gunmetal + #1e293b)
    drawRoundRect(ctx, -13, -7.2, 13, 14.4, 3);
    ctx.fillStyle = '#475569';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    // Purple reinforcement collar on rear
    ctx.fillStyle = '#9333ea';
    ctx.fillRect(-11.5, -5.8, 3.6, 11.6);

    // Chunky main plate-launcher barrel (#9333ea royal purple + #475569 gunmetal rails)
    drawRoundRect(ctx, -2, -6.8, 25, 13.6, 2.5);
    ctx.fillStyle = '#475569';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    // Royal purple armored side plates (#9333ea)
    ctx.fillStyle = '#9333ea';
    ctx.fillRect(0, -5.8, 20.5, 3.6);
    ctx.fillRect(0, 2.2, 20.5, 3.6);

    // Central high-torque rail groove
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(1, -2.0, 21.5, 4.0);
    ctx.fillStyle = odReady ? '#facc15' : '#e879f9';
    ctx.fillRect(3, -0.8, 17.5, 1.6);

    // Heavy gunmetal muzzle clamp jaws
    drawRoundRect(ctx, 18.5, -8.0, 6.2, 16.0, 1.8);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = odReady ? '#facc15' : '#e879f9';
    ctx.stroke();

    // Heavy recoil purple gravity impulse arc at muzzle on fire
    if (recoil > 0.7) {
      const kickScale = Math.min(1.5, recoil / 6.0);
      ctx.beginPath();
      ctx.arc(28.5, 0, 7.5 * kickScale, -1.05, 1.05);
      ctx.strokeStyle = odReady ? '#facc15' : '#e879f9';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(31.5, 0, 10.5 * kickScale, -0.85, 0.85);
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    ctx.restore();
  }

  // ==========================================
  // Particles, FX & HUD Snapshot
  // ==========================================
  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 3.6;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2 + Math.random() * 2.3,
        color,
        life: 1.0,
        shape: 'circle'
      });
    }
  }

  private spawnIceExplosionParticles(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.2;
      const roll = i % 3;
      const shape: 'circle' | 'diamond' | 'triangle' =
        roll === 0 ? 'circle' : roll === 1 ? 'diamond' : 'triangle';
      const color =
        roll === 0
          ? '#ffffff'
          : roll === 1
            ? i % 2 === 0
              ? '#38bdf8'
              : '#7dd3fc'
            : '#bae6fd';
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: roll === 0 ? 1.8 + Math.random() * 2.1 : 2.3 + Math.random() * 2.4,
        color,
        life: 1.0,
        shape,
        rot: Math.random() * Math.PI * 2
      });
    }
  }

  private spawnRushSparkleParticles(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 4.4;
      const roll = i % 3;
      const shape: 'circle' | 'diamond' | 'triangle' =
        roll === 0 ? 'diamond' : roll === 1 ? 'circle' : 'triangle';
      const color =
        roll === 0
          ? '#34d399'
          : roll === 1
            ? '#ffffff'
            : this.shotOverdriveActive
              ? '#facc15'
              : '#a3e635';
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: roll === 1 ? 1.5 + Math.random() * 1.7 : 2.0 + Math.random() * 2.1,
        color,
        life: 1.0,
        shape,
        rot: Math.random() * Math.PI * 2
      });
    }
  }

  private spawnFoxSpiritParticles(x: number, y: number, count: number, isSuper: boolean): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.7 + Math.random() * 4.1;
      const roll = i % 3;
      const shape: 'circle' | 'diamond' | 'triangle' =
        roll === 0 ? 'diamond' : roll === 1 ? 'circle' : 'diamond';
      const color =
        roll === 0
          ? '#22d3ee'
          : roll === 1
            ? '#ffffff'
            : isSuper
              ? '#facc15'
              : '#67e8f9';
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: roll === 1 ? 1.6 + Math.random() * 1.8 : 2.2 + Math.random() * 2.1,
        color,
        life: 1.0,
        shape,
        rot: Math.random() * Math.PI * 2
      });
    }
  }

  private spawnGorillaShockParticles(x: number, y: number, count: number, isSuper: boolean): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.0;
      const roll = i % 3;
      const shape: 'circle' | 'diamond' | 'triangle' =
        roll === 0 ? 'circle' : roll === 1 ? 'diamond' : 'circle';
      const color =
        roll === 0
          ? '#a855f7'
          : roll === 1
            ? '#e879f9'
            : isSuper
              ? '#facc15'
              : '#9333ea';
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: roll === 1 ? 2.1 + Math.random() * 2.0 : 1.7 + Math.random() * 2.1,
        color,
        life: 1.0,
        shape,
        rot: Math.random() * Math.PI * 2
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color = '#ffffff'): void {
    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) this.floatingTexts.shift();
    this.floatingTexts.push({
      x: clamp(x, 56, LOGICAL_W - 56),
      y,
      text,
      color,
      life: 1.0
    });
  }

  private triggerShake(power: number, frames: number): void {
    this.shakePower = Math.max(this.shakePower, power);
    this.shakeFrames = Math.max(this.shakeFrames, frames);
  }

  private showBanner(title: string, sub: string, playerIdx: 0 | 1): void {
    this.banner = { title, sub, playerIdx };
    this.bannerTimer = 1.0;
    this.markHudDirty();
  }

  private markHudDirty(): void {
    this.hudDirty = true;
  }

  private buildPlayerHudSnapshot(pIdx: 0 | 1): PlayerHudSnapshot {
    const p = this.players[pIdx];
    const b = this.getBuild(pIdx);
    const effectiveAtk = this.getEffectiveBallBaseAtk(pIdx);
    return {
      buildId: p.buildId,
      buildLv: p.buildLv,
      overdriveReady: p.overdriveReady,
      score: p.score,
      sp: b.sp,
      requiredSp: this.getRequiredSp(b.upgradeCount),
      ballCount: b.ballCount,
      effectiveAtk,
      adversityBonusPct: this.getAdversityBonusPct(pIdx),
      sabotageDebuffPct:
        this.turnFirstBallDebuffPlayer === pIdx && this.turnFirstBallDebuffRate > 0
          ? Math.round(this.turnFirstBallDebuffRate * 100)
          : 0,
      totalCombo: b.totalCombo,
      maxShotCombo: p.maxShotCombo,
      allClears: p.allClears,
      skills: { ...b.skills }
    };
  }

  public getSnapshot(): HudSnapshot {
    let skillModal: HudSnapshot['skillModal'] = null;
    if (this.gameState === 'SKILL') {
      const pIdx = this.skillPendingPlayer;
      const eligibleCount = this.getAvailableSkills(pIdx).length;
      const isLocal = !this.online.isOnline;
      const score = this.players[pIdx].score;
      const cost = isLocal ? 0 : Math.ceil(score * REROLL_COST_RATE);
      const canReroll = isLocal
        ? eligibleCount > 3
        : this.skillRerollsLeft > 0 && score > 0 && eligibleCount > 3;
      let rerollDisabledReason = '';
      if (eligibleCount <= 3) rerollDisabledReason = '候補3種以下のため不可';
      else if (!isLocal && this.skillRerollsLeft <= 0) rerollDisabledReason = 'リロール終了 (残0回)';
      else if (!isLocal && score <= 0) rerollDisabledReason = 'スコア不足';

      skillModal = {
        playerIdx: pIdx,
        choices: this.currentSkillChoices.map((c) => c.id),
        rerollsLeft: this.skillRerollsLeft,
        rerollCost: cost,
        canReroll,
        rerollDisabledReason,
        timer: this.skillTimer,
        timerMax: this.skillTimerMax,
        hasTimeLimit: !isLocal,
        isUnlimitedFreeReroll: isLocal,
        isMyChoice: this.isMyControlTurn(pIdx)
      };
    }

    return {
      gameState: this.gameState,
      turn: this.turn,
      maxTurns: MAX_TURNS,
      round: Math.ceil(this.turn / 2),
      maxRounds: Math.ceil(MAX_TURNS / 2),
      isAllClearDelay: this.waitingSkillDelay,
      currentPlayer: this.currentPlayer,
      shotsLeft: this.shotsLeft,
      totalAllClears: this.totalAllClears,
      turnAllClearCount: this.turnAllClearCount,
      zoneLevel: this.getZoneLevel(),
      zoneMult: this.getZoneMult(),
      isAccelerated: this.turnAllClearCount >= 2,
      hpMultiplier: this.hpMultiplier,
      currentBlockHp: this.currentBlockHp,
      nextWave: this.nextWave,
      aimTimeLimit: this.getAimTimeLimit(),
      shotTimeLimit: this.getShotTimeLimit(),
      aimTimer: this.aimTimer,
      shotElapsed: this.shotElapsed,
      aimTilt: this.aimTilt,
      speedLevel: this.speedLevel,
      shareMode: this.shareMode,
      isOnline: this.online.isOnline,
      myPlayerIdx: this.online.myPlayerIdx,
      roomCode: this.online.roomCode,
      canControlCurrent: this.isMyControlTurn(this.currentPlayer),
      hintDismissed: this.hintDismissed,
      players: [this.buildPlayerHudSnapshot(0), this.buildPlayerHudSnapshot(1)],
      banner: this.banner,
      skillModal,
      opponentLeftReason: this.opponentLeftReason
    };
  }

  private flushHudIfDirty(): void {
    if (!this.hudDirty) return;
    this.hudDirty = false;
    this.onHudUpdate(this.getSnapshot());
  }
}
