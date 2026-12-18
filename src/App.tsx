import { Component, memo, useCallback, useEffect, useRef, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { BuildIcon, SkillIcon, VolumeIcon } from './components/Icons';
import {
  CodexModal,
  GameOverModal,
  LeaveConfirmModal,
  PlayerDetailModal,
  SkillUpgradeModal
} from './components/Modals';
import { TitleScreen } from './components/TitleScreen';
import { sound } from './game/audio';
import {
  AIM_COUNTDOWN_START,
  BASE_SHOTS_PER_TURN,
  BUILD_DEFS,
  COLS,
  PLAYER_THEME,
  SKILL_DEFS,
  SPAWN_ROWS
} from './game/constants';
import { BuzzRogueEngine } from './game/engine';
import type { BuildId, HudSnapshot, NextWavePreview, PlayerHudSnapshot, SkillId } from './game/types';

function formatSp(val: number): string {
  const r = Math.round(val * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r);
}

interface PlayerCardProps {
  playerIdx: 0 | 1;
  player: PlayerHudSnapshot;
  isCurrent: boolean;
  shotsLeft: number;
  isYou: boolean;
  compact?: boolean;
  onInspect: (pIdx: 0 | 1) => void;
}

function arePlayerCardPropsEqual(prev: PlayerCardProps, next: PlayerCardProps): boolean {
  if (
    prev.playerIdx !== next.playerIdx ||
    prev.isCurrent !== next.isCurrent ||
    prev.isYou !== next.isYou ||
    prev.compact !== next.compact ||
    prev.onInspect !== next.onInspect
  ) {
    return false;
  }
  if (next.isCurrent && prev.shotsLeft !== next.shotsLeft) return false;
  const a = prev.player;
  const b = next.player;
  if (
    a.buildId !== b.buildId ||
    a.buildLv !== b.buildLv ||
    a.score !== b.score ||
    a.sp !== b.sp ||
    a.requiredSp !== b.requiredSp ||
    a.effectiveAtk !== b.effectiveAtk ||
    a.ballCount !== b.ballCount ||
    a.adversityBonusPct !== b.adversityBonusPct ||
    a.sabotageDebuffPct !== b.sabotageDebuffPct ||
    a.overdriveReady !== b.overdriveReady
  ) {
    return false;
  }
  for (let i = 0; i < SKILL_DEFS.length; i++) {
    const id = SKILL_DEFS[i].id;
    if (a.skills[id] !== b.skills[id]) return false;
  }
  return true;
}

const PlayerCard = memo(function PlayerCard({
  playerIdx,
  player,
  isCurrent,
  shotsLeft,
  isYou,
  compact = false,
  onInspect
}: PlayerCardProps) {
  const bDef = BUILD_DEFS[player.buildId];
  const isP1 = playerIdx === 0;
  const spReady = player.sp >= player.requiredSp;
  const activeSurface = isCurrent
    ? isP1
      ? 'border-cyan-400/80 bg-[#0d1d2d]'
      : 'border-rose-400/80 bg-[#23111c]'
    : 'border-slate-800/90 panel-surface hover:border-slate-700';

  const ownedSkills = SKILL_DEFS.filter((d) => player.skills[d.id] > 0);
  const dotCount = isCurrent ? Math.max(0, shotsLeft) : BASE_SHOTS_PER_TURN;
  const spPct = Math.min(100, (player.sp / Math.max(1, player.requiredSp)) * 100);

  return (
    <button
      type="button"
      onClick={() => onInspect(playerIdx)}
      className={`relative overflow-hidden w-full text-left rounded-xl border transition-colors cursor-pointer ${activeSurface} ${
        compact ? 'px-2.5 py-1.5 pt-2' : 'p-3.5 pt-4'
      }`}
    >
      {/* Top Active Turn Accent Bar */}
      <div
        className={`absolute inset-x-0 top-0 h-[3px] transition-opacity ${
          isCurrent
            ? isP1
              ? 'bg-cyan-400 opacity-100'
              : 'bg-rose-400 opacity-100'
            : 'bg-slate-700/40 opacity-50'
        }`}
      />

      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`font-display font-bold ${compact ? 'text-xs' : 'text-sm'} ${
              isP1 ? 'text-cyan-300' : 'text-rose-300'
            }`}
          >
            P{playerIdx + 1}
          </span>
          <BuildIcon
            id={player.buildId}
            className={compact ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'}
          />
          <span
            className={`font-bold truncate ${compact ? 'text-[11px]' : 'text-xs'} ${
              player.buildId === 'power'
                ? 'text-sky-300'
                : player.buildId === 'rush'
                  ? 'text-emerald-300'
                  : player.buildId === 'trick'
                    ? 'text-cyan-300'
                    : 'text-purple-300'
            }`}
          >
            {!compact ? bDef.name : bDef.short} Lv.{player.buildLv}
          </span>
          {isCurrent && (
            <span
              className={`font-bold whitespace-nowrap ${
                compact ? 'text-[9px]' : 'text-[10px] tracking-wide'
              } ${isP1 ? 'text-cyan-200' : 'text-rose-200'}`}
            >
              · {compact ? '操作中' : 'TURN'}
            </span>
          )}
          {isYou && (
            <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">· YOU</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0" aria-label={`残り発射回数 ${dotCount}`}>
          {Array.from({ length: Math.min(6, dotCount) }).map((_, i) => (
            <span
              key={i}
              className={`rounded-full ${compact ? 'w-2 h-2' : 'w-2.5 h-2.5'} ${
                isCurrent ? (isP1 ? 'bg-cyan-400' : 'bg-rose-400') : 'bg-slate-700'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2 mt-1.5">
        <span
          className={`font-mono-num font-bold text-white leading-none tracking-tight ${
            compact ? 'text-lg' : 'text-[26px]'
          }`}
        >
          {player.score.toLocaleString()}
        </span>
        <span
          className={`font-mono-num font-bold whitespace-nowrap ${compact ? 'text-[10px]' : 'text-xs'} ${
            spReady ? 'text-amber-300' : isP1 ? 'text-cyan-200' : 'text-rose-200'
          }`}
        >
          SP {formatSp(player.sp)}/{player.requiredSp}
        </span>
      </div>

      <div className="w-full h-1.5 bg-[#070b14] border border-slate-800/80 rounded-full overflow-hidden mt-1.5">
        <div
          className={`h-full transition-[width] duration-150 ${
            spReady ? 'bg-amber-400' : isP1 ? 'bg-cyan-400' : 'bg-rose-400'
          }`}
          style={{ width: `${spPct}%` }}
        />
      </div>

      <div className={`flex items-center justify-between gap-2 mt-1.5 ${compact ? 'text-[10px]' : 'text-xs'}`}>
        <div className="font-mono-num font-bold text-slate-200 flex items-center gap-2 whitespace-nowrap">
          <span>
            <span className="text-slate-400 font-sans font-bold mr-0.5">火力</span>
            <span className="text-amber-200">{player.effectiveAtk}</span>
          </span>
          <span>
            <span className="text-slate-400 font-sans font-bold mr-0.5">弾数</span>
            <span className="text-white">{player.ballCount}</span>
          </span>
          {player.adversityBonusPct > 0 && (
            <span className="text-rose-400">
              逆境+{Math.max(1, Math.ceil(player.effectiveAtk * (player.adversityBonusPct / 100) - 1e-9))}
            </span>
          )}
          {player.sabotageDebuffPct > 0 && (
            <span className="text-fuchsia-300">
              妨害-{Math.max(1, Math.ceil(player.effectiveAtk * (player.sabotageDebuffPct / 100) - 1e-9))}
            </span>
          )}
        </div>
        {player.overdriveReady && (
          <span
            className={`font-bold whitespace-nowrap truncate ${
              player.buildId === 'power'
                ? 'text-orange-300'
                : player.buildId === 'rush'
                  ? 'text-lime-300'
                  : player.buildId === 'disrupt'
                    ? 'text-fuchsia-300'
                    : 'text-amber-300'
            }`}
          >
            {bDef.ultimateName}待機
          </span>
        )}
      </div>

      <div
        className={`flex items-center justify-between gap-1.5 border-t border-slate-800/80 ${
          compact ? 'mt-1.5 pt-1' : 'mt-2.5 pt-2'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1 min-h-[18px]">
          {ownedSkills.length === 0 ? (
            <span className={compact ? 'text-[9px] text-slate-500' : 'text-[11px] text-slate-500'}>
              {compact ? 'スキルなし' : 'スキル未取得（タップで詳細）'}
            </span>
          ) : (
            ownedSkills.map((def) => (
              <span
                key={def.id}
                className={`inline-flex items-center gap-0.5 rounded bg-[#080d18] border border-slate-700/75 font-mono-num font-bold text-amber-200 ${
                  compact ? 'px-1 py-0.5 text-[9px] leading-none' : 'px-1.5 py-0.5 text-[10px] leading-none'
                }`}
                title={`${def.name} Lv.${player.skills[def.id]}`}
              >
                <SkillIcon id={def.id} className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                <span>Lv.{player.skills[def.id]}</span>
              </span>
            ))
          )}
        </div>
        {!compact && <span className="text-[10px] text-slate-500 shrink-0">詳細</span>}
      </div>
    </button>
  );
}, arePlayerCardPropsEqual);

const GLOBAL_CLEAR_MILESTONES: ReadonlyArray<{ count: number; lv: number }> = [
  { count: 2, lv: 2 },
  { count: 5, lv: 3 },
  { count: 8, lv: 4 },
  { count: 10, lv: 5 }
];

const TotalAllClearPanel = memo(function TotalAllClearPanel({
  totalAllClears
}: {
  totalAllClears: number;
}) {
  const nextMilestone = GLOBAL_CLEAR_MILESTONES.find((m) => totalAllClears < m.count);

  return (
    <div
      className="flex items-center gap-2.5 panel-surface rounded-xl px-3 py-1.5 shrink-0"
      aria-label={`全体一掃回数 ${totalAllClears}回`}
    >
      <div className="flex flex-col items-start justify-center leading-none">
        <span className="text-[10px] font-bold tracking-wider text-slate-400">全体一掃</span>
        <div className="flex items-baseline gap-1 mt-1">
          <span className="font-mono-num text-base sm:text-lg font-bold text-amber-300 leading-none">
            {totalAllClears}
          </span>
          <span className="text-[10px] font-bold text-slate-300">回</span>
        </div>
        <span className="font-mono-num text-[10px] font-bold text-slate-400 mt-0.5 whitespace-nowrap">
          {nextMilestone
            ? `Lv.${nextMilestone.lv}昇格 あと${nextMilestone.count - totalAllClears}`
            : '全員Lv.5達成'}
        </span>
      </div>
    </div>
  );
});

const NextBoardPreview = memo(function NextBoardPreview({ nextWave }: { nextWave: NextWavePreview }) {
  const grid: Array<-1 | 0 | 1 | null> = new Array(SPAWN_ROWS * COLS).fill(null);
  for (let i = 0; i < nextWave.cells.length; i++) {
    const c = nextWave.cells[i];
    if (c.row >= 0 && c.row < SPAWN_ROWS && c.col >= 0 && c.col < COLS) {
      grid[c.row * COLS + c.col] = c.owner;
    }
  }

  return (
    <div
      className="flex items-center gap-2.5 panel-surface rounded-xl px-2.5 py-1.5 shrink-0"
      aria-label={`次回盤面図 HP ${nextWave.hp}`}
    >
      <div className="flex flex-col items-end justify-center leading-none">
        <span className="text-[10px] font-bold tracking-wider text-slate-400">NEXT BOARD</span>
        <span className="font-mono-num text-xs font-bold text-amber-300 mt-1">
          HP {nextWave.hp}
        </span>
        <span className="font-mono-num text-[10px] font-bold text-slate-400 mt-0.5">
          ×{nextWave.hpMultiplier}
        </span>
      </div>
      <div className="grid grid-cols-7 gap-[2px] panel-inset p-1 rounded-lg">
        {grid.map((owner, idx) => {
          const cellClass =
            owner === 0
              ? 'bg-[#136b8a] border-[#22d3ee]'
              : owner === 1
                ? 'bg-[#942843] border-[#fb7185]'
                : owner === -1
                  ? 'bg-[#915a2d] border-[#d6a46b]'
                  : 'bg-[#0a1120] border-slate-800/60';
          return (
            <span
              key={idx}
              className={`block w-[8px] h-[8px] sm:w-[9px] sm:h-[9px] rounded-[2px] border ${cellClass}`}
            />
          );
        })}
      </div>
    </div>
  );
});

interface ErrorBoundaryState {
  hasError: boolean;
}

class GameErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Prevent unhandled UI render crash from locking the viewport
  }

  private handleRecover = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-dvh arena-backdrop text-slate-100 flex items-center justify-center p-4">
          <div className="panel-surface rounded-2xl border border-slate-700/90 max-w-sm w-full p-6 text-center space-y-4">
            <h1 className="font-display text-lg font-bold text-amber-300">
              画面の描画を一時中断しました
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              ブラウザのメモリ不足や一時的なエラーが発生しました。下のボタンからタイトル画面へ復帰できます。
            </p>
            <button
              type="button"
              onClick={this.handleRecover}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer transition-colors"
            >
              タイトルへ復帰する
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function BuzzRogueApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const vernierRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BuzzRogueEngine | null>(null);

  const [selectedBuilds, setSelectedBuilds] = useState<[BuildId, BuildId]>(['power', 'power']);
  const [titleShareMode, setTitleShareMode] = useState(false);
  const [lobbyView, setLobbyView] = useState<'main' | 'online' | 'waiting'>('main');
  const [lobbyStatus, setLobbyStatus] = useState<{ msg: string; tone: 'neutral' | 'ok' | 'err' }>({
    msg: '接続状態を確認中...',
    tone: 'neutral'
  });
  const [waitingRoomCode, setWaitingRoomCode] = useState<string | null>(null);

  const [codexOpen, setCodexOpen] = useState(false);
  const [detailPlayer, setDetailPlayer] = useState<0 | 1 | null>(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [muted, setMuted] = useState(false);

  const [hud, setHud] = useState<HudSnapshot | null>(null);

  // Initialize Engine once
  useEffect(() => {
    const engine = new BuzzRogueEngine(
      (snap) => {
        setHud(snap);
      },
      {
        onLobbyStatus: (msg, tone) => setLobbyStatus({ msg, tone }),
        onWaitingRoom: (code) => {
          setWaitingRoomCode(code);
          setLobbyView('waiting');
        }
      }
    );

    engineRef.current = engine;
    engine.attachCanvas(canvasRef.current);
    setHud(engine.getSnapshot());
    engine.initOnline();
    engine.startLoop();

    const handleBeforeUnload = () => engine.notifyBeforeUnload();
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const isTitleState = !hud || hud.gameState === 'TITLE';

  // Responsive Canvas Resizing via single-mount ResizeObserver (rAF-coalesced)
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    let rafId = 0;
    const scheduleResize = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const engine = engineRef.current;
        if (!engine) return;
        const rect = stageEl.getBoundingClientRect();
        engine.resizeCanvas(rect.width - 4, rect.height - 4);
      });
    };

    scheduleResize();
    window.addEventListener('resize', scheduleResize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleResize);
      ro.observe(stageEl);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleResize);
      if (ro) ro.disconnect();
    };
  }, []);

  // Ensure crisp canvas fit once when transitioning from title to match
  useEffect(() => {
    if (isTitleState) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rafId = requestAnimationFrame(() => {
      const rect = stageEl.getBoundingClientRect();
      engineRef.current?.resizeCanvas(rect.width - 4, rect.height - 4);
    });
    return () => cancelAnimationFrame(rafId);
  }, [isTitleState]);

  // Passive:false Touch & Pointer Events on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let dragging = false;

    const onPointerDown = (e: PointerEvent) => {
      sound.unlock();
      dragging = true;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      engineRef.current?.aimFromCanvasPoint(e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      engineRef.current?.aimFromCanvasPoint(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const preventTouch = (e: TouchEvent) => {
      e.preventDefault();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('touchstart', preventTouch, { passive: false });
    canvas.addEventListener('touchmove', preventTouch, { passive: false });

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('touchstart', preventTouch);
      canvas.removeEventListener('touchmove', preventTouch);
    };
  }, []);

  // Passive:false Vernier Precision Slider
  useEffect(() => {
    const vernier = vernierRef.current;
    if (!vernier) return;

    let dragging = false;
    let lastX = 0;
    let bgPos = 0;

    const onPointerDown = (e: PointerEvent) => {
      sound.unlock();
      dragging = true;
      lastX = e.clientX;
      try {
        vernier.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      bgPos += dx;
      vernier.style.backgroundPosition = `${bgPos}px 0px`;
      engineRef.current?.nudgeAimTilt(dx * 0.025);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const preventTouch = (e: TouchEvent) => {
      e.preventDefault();
    };

    vernier.addEventListener('pointerdown', onPointerDown);
    vernier.addEventListener('pointermove', onPointerMove);
    vernier.addEventListener('pointerup', onPointerUp);
    vernier.addEventListener('pointercancel', onPointerUp);
    vernier.addEventListener('touchstart', preventTouch, { passive: false });
    vernier.addEventListener('touchmove', preventTouch, { passive: false });

    return () => {
      vernier.removeEventListener('pointerdown', onPointerDown);
      vernier.removeEventListener('pointermove', onPointerMove);
      vernier.removeEventListener('pointerup', onPointerUp);
      vernier.removeEventListener('pointercancel', onPointerUp);
      vernier.removeEventListener('touchstart', preventTouch);
      vernier.removeEventListener('touchmove', preventTouch);
    };
  }, [hud?.gameState, hud?.canControlCurrent]);

  const hudGameState = hud?.gameState;
  const hudCanControl = hud?.canControlCurrent ?? false;

  // Desktop Keyboard Shortcuts for Precision Aiming & Firing
  useEffect(() => {
    if (hudGameState !== 'AIM' || !hudCanControl || codexOpen || detailPlayer !== null) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        engineRef.current?.nudgeAimTilt(e.shiftKey ? -0.01 : -0.5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        engineRef.current?.nudgeAimTilt(e.shiftKey ? 0.01 : 0.5);
      } else if (e.key === '0') {
        e.preventDefault();
        engineRef.current?.resetAimTilt();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        engineRef.current?.requestFireShot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hudGameState, hudCanControl, codexOpen, detailPlayer]);

  const handleSelectBuild = useCallback((pIdx: 0 | 1, buildId: BuildId) => {
    sound.unlock();
    setSelectedBuilds((prev) => {
      const next: [BuildId, BuildId] = [prev[0], prev[1]];
      next[pIdx] = buildId;
      engineRef.current?.setSelectedBuilds(next);
      return next;
    });
  }, []);

  const handleOpenDetail = useCallback((pIdx: 0 | 1) => {
    sound.unlock();
    setDetailPlayer(pIdx);
    engineRef.current?.setDetailModalOpen(true);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setDetailPlayer(null);
    engineRef.current?.setDetailModalOpen(false);
  }, []);

  const handleReturnTitle = useCallback(() => {
    sound.unlock();
    setLeaveConfirmOpen(false);
    setDetailPlayer(null);
    setLobbyView('main');
    setWaitingRoomCode(null);
    engineRef.current?.returnToTitle();
  }, []);

  const activeTimerVal = hud
    ? hud.gameState === 'FIRING'
      ? Math.max(0, hud.shotTimeLimit - hud.shotElapsed)
      : hud.aimTimer
    : 15.0;
  const activeTimerMax = hud
    ? hud.gameState === 'FIRING'
      ? hud.shotTimeLimit
      : hud.aimTimeLimit
    : 15.0;
  const timerPct = Math.max(0, Math.min(100, (activeTimerVal / Math.max(0.1, activeTimerMax)) * 100));
  const aimCriticalRed = hud ? hud.gameState === 'AIM' && hud.aimTimer <= 1.0 : false;
  const aimCriticalGold = hud ? hud.gameState === 'AIM' && hud.aimTimer > 1.0 && hud.aimTimer <= 2.0 : false;
  const timerUrgent = hud
    ? (hud.gameState === 'AIM' && hud.aimTimer <= AIM_COUNTDOWN_START) ||
      (hud.gameState === 'FIRING' && activeTimerVal <= 3.0)
    : false;
  const zoneLv = hud?.zoneLevel ?? 0;
  const zoneMult = hud?.zoneMult ?? 1.0;

  const isTitle = !hud || hud.gameState === 'TITLE';
  const curPIdx = hud ? hud.currentPlayer : 0;
  const curOdReady = hud ? hud.players[curPIdx].overdriveReady : false;
  const curBuildId = hud ? hud.players[curPIdx].buildId : 'power';

  return (
    <div className="w-screen h-dvh overflow-hidden arena-backdrop text-slate-100 relative">
      {/* Title Screen & Online Lobby */}
      {isTitle && (
        <TitleScreen
          selectedBuilds={selectedBuilds}
          shareMode={titleShareMode}
          lobbyView={lobbyView}
          lobbyStatus={lobbyStatus}
          waitingRoomCode={waitingRoomCode}
          onSelectBuild={handleSelectBuild}
          onToggleShareMode={() => {
            sound.unlock();
            setTitleShareMode((v) => !v);
          }}
          onStartLocal={() => {
            engineRef.current?.startLocalMatch(selectedBuilds, titleShareMode);
          }}
          onOpenOnline={() => {
            sound.unlock();
            setLobbyView('online');
          }}
          onBackToMain={() => setLobbyView('main')}
          onCreateRoom={() => {
            engineRef.current?.createOnlineRoom(selectedBuilds[0], titleShareMode);
          }}
          onJoinRoom={(code) => {
            engineRef.current?.joinOnlineRoom(code, selectedBuilds[0]);
          }}
          onCancelWaiting={() => {
            engineRef.current?.cancelOnlineWaiting();
            setWaitingRoomCode(null);
            setLobbyView('online');
            setLobbyStatus({ msg: 'ルーム作成をキャンセルしました', tone: 'neutral' });
          }}
          onOpenCodex={() => {
            sound.unlock();
            setCodexOpen(true);
          }}
          muted={muted}
          onToggleMute={() => setMuted(sound.toggleMute())}
        />
      )}

      {/* Main Responsive Full-Viewport Arena */}
      <div
        className={`w-full h-full flex flex-col lg:grid lg:grid-cols-[276px_minmax(0,1fr)_276px] xl:grid-cols-[308px_minmax(0,1fr)_308px] ${
          isTitle ? 'invisible' : 'visible'
        }`}
      >
        {/* LEFT SIDEBAR (Desktop) + TOP HUD (Mobile/Tablet Portrait) */}
        <aside className="order-1 shrink-0 p-1.5 pb-1 lg:p-3 lg:border-r lg:border-slate-800/90 lg:bg-[#0a101e]/90 flex flex-col gap-1.5 lg:gap-3 lg:justify-between">
          {/* Top Utility / Match Bar */}
          <div className="flex flex-col gap-1.5 lg:gap-3">
            <div className="flex items-center justify-between gap-2 panel-surface rounded-xl px-2.5 py-1.5 lg:px-3 lg:py-2">
              <div className="flex items-center gap-2 min-w-0 text-xs">
                {hud?.isOnline ? (
                  <button
                    type="button"
                    onClick={() => setLeaveConfirmOpen(true)}
                    className="px-2 py-1 rounded-md text-[11px] font-bold bg-rose-950/70 border border-rose-500/50 text-rose-200 cursor-pointer whitespace-nowrap"
                  >
                    退出
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleReturnTitle}
                    className="px-2 py-1 rounded-md text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    タイトル
                  </button>
                )}

                <div className="flex items-center gap-1.5 font-mono-num font-bold text-slate-200 whitespace-nowrap">
                  <span className="text-cyan-300">
                    <span className="sm:hidden">R</span>
                    <span className="hidden sm:inline">ROUND </span>
                    {hud?.round ?? 1}/{hud?.maxRounds ?? 5}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-amber-300">
                    HP {hud?.currentBlockHp ?? 85}
                  </span>
                  <span className="text-slate-500 text-[10px] hidden sm:inline">
                    (×{hud?.hpMultiplier ?? 5})
                  </span>
                  <span className="text-slate-600 hidden sm:inline">·</span>
                  <span className="text-orange-300 hidden sm:inline">
                    一掃 {hud?.totalAllClears ?? 0}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Mobile Timer & Zone Badge Readout */}
                <div className="flex lg:hidden items-center gap-1.5">
                  {zoneLv >= 1 && (
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono-num text-[10px] font-bold whitespace-nowrap ${
                        zoneLv >= 3
                          ? 'bg-amber-500/15 border-amber-400/80 text-amber-300'
                          : 'bg-cyan-500/15 border-cyan-400/80 text-cyan-200'
                      }`}
                    >
                      ZONE Lv.{zoneLv} x{zoneMult.toFixed(1)}
                    </span>
                  )}
                  <span
                    className={`font-mono-num text-xs font-bold w-9 text-right ${
                      aimCriticalRed
                        ? 'text-[#f43f5e] animate-urgent'
                        : aimCriticalGold
                          ? 'text-[#facc15] animate-urgent'
                          : timerUrgent
                            ? 'text-rose-400 animate-urgent'
                            : 'text-slate-200'
                    }`}
                  >
                    {activeTimerVal.toFixed(1)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    sound.unlock();
                    setCodexOpen(true);
                  }}
                  className="px-2 py-1 rounded-md text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-amber-200 border border-slate-700 cursor-pointer whitespace-nowrap"
                >
                  図鑑
                </button>
                <button
                  type="button"
                  onClick={() => setMuted(sound.toggleMute())}
                  aria-label={muted ? 'サウンドOFF（タップでON）' : 'サウンドON（タップでOFF）'}
                  aria-pressed={!muted}
                  title={muted ? 'サウンド OFF' : 'サウンド ON'}
                  className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                    muted
                      ? 'bg-slate-900 hover:bg-slate-800 text-slate-500 border-slate-700'
                      : 'bg-slate-800 hover:bg-slate-700 text-cyan-200 border-cyan-500/40'
                  }`}
                >
                  <VolumeIcon muted={muted} className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Mobile Dual P1/P2 Compact Strip */}
            {hud && (
              <div className="grid grid-cols-2 gap-1.5 lg:hidden">
                <PlayerCard
                  playerIdx={0}
                  player={hud.players[0]}
                  isCurrent={hud.currentPlayer === 0}
                  shotsLeft={hud.shotsLeft}
                  isYou={hud.isOnline && hud.myPlayerIdx === 0}
                  compact
                  onInspect={handleOpenDetail}
                />
                <PlayerCard
                  playerIdx={1}
                  player={hud.players[1]}
                  isCurrent={hud.currentPlayer === 1}
                  shotsLeft={hud.shotsLeft}
                  isYou={hud.isOnline && hud.myPlayerIdx === 1}
                  compact
                  onInspect={handleOpenDetail}
                />
              </div>
            )}

            {/* Desktop Left Panel Content: Match Status + Player 1 Full Card */}
            {hud && (
              <div className="hidden lg:flex lg:flex-col gap-3">
                <div className="panel-surface rounded-xl p-3.5 space-y-2.5 text-xs">
                  {/* Round Progress Header */}
                  <div className="pb-2 border-b border-slate-800/90">
                    <div className="flex items-baseline justify-between mb-1.5">
                      <span className="font-display text-[11px] font-bold tracking-wider text-slate-400">
                        MATCH ROUND
                      </span>
                      <span className="font-mono-num text-sm font-bold text-cyan-300">
                        ROUND {hud.round} / {hud.maxRounds}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {Array.from({ length: hud.maxRounds }).map((_, idx) => {
                        const rNum = idx + 1;
                        const isDone = rNum < hud.round;
                        const isNow = rNum === hud.round;
                        return (
                          <span
                            key={rNum}
                            className={`h-1.5 rounded-full transition-colors ${
                              isNow
                                ? hud.currentPlayer === 0
                                  ? 'bg-cyan-400'
                                  : 'bg-rose-400'
                                : isDone
                                  ? 'bg-amber-400/75'
                                  : 'bg-slate-800'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">全体一掃（ALL CLEAR）</span>
                    <span className="font-mono-num font-bold text-amber-300">
                      {hud.totalAllClears} 回
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">ブロックHP倍率</span>
                    <span className="font-mono-num font-bold text-white">
                      17 × {hud.hpMultiplier} = {hud.currentBlockHp}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">進行テンポ</span>
                    <span
                      className={`font-mono-num font-bold ${
                        zoneLv >= 3
                          ? 'text-amber-300'
                          : zoneLv >= 1
                            ? 'text-cyan-300'
                            : 'text-slate-200'
                      }`}
                    >
                      {zoneLv >= 1
                        ? `ZONE Lv.${zoneLv} (x${zoneMult.toFixed(1)} / ${hud.aimTimeLimit}秒)`
                        : '通常 (15秒/8秒)'}
                    </span>
                  </div>
                  {hud.isOnline && hud.roomCode && (
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/90">
                      <span className="text-slate-400">オンラインルーム</span>
                      <span className="font-mono-num font-bold text-emerald-400">{hud.roomCode}</span>
                    </div>
                  )}
                </div>

                <PlayerCard
                  playerIdx={0}
                  player={hud.players[0]}
                  isCurrent={hud.currentPlayer === 0}
                  shotsLeft={hud.shotsLeft}
                  isYou={hud.isOnline && hud.myPlayerIdx === 0}
                  onInspect={handleOpenDetail}
                />
              </div>
            )}
          </div>

          {/* Desktop Bottom Left Controls */}
          {hud && !hud.isOnline && (
            <div className="hidden lg:flex items-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleShareModeInMatch()}
                className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  hud.shareMode
                    ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
                    : 'panel-surface text-slate-300 hover:bg-slate-800'
                }`}
              >
                共通化: {hud.shareMode ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartLocalMatch()}
                className="py-2 px-3 rounded-lg text-xs font-bold panel-surface hover:bg-slate-800 text-slate-200 cursor-pointer whitespace-nowrap"
              >
                リスタート
              </button>
            </div>
          )}
        </aside>

        {/* CENTER BOARD STAGE (Full-viewport responsive canvas + Upper Total All Clear & Next Board Preview) */}
        <main className="order-2 flex-1 min-h-0 lg:h-full relative flex flex-col p-1 sm:p-1.5 lg:p-2 overflow-hidden">
          {hud?.nextWave && (
            <div className="shrink-0 w-full flex items-center justify-between gap-2 pb-1 sm:pb-1.5">
              <TotalAllClearPanel totalAllClears={hud.totalAllClears} />
              <NextBoardPreview nextWave={hud.nextWave} />
            </div>
          )}

          <div
            ref={stageRef}
            className="flex-1 min-h-0 w-full relative flex items-center justify-center overflow-hidden"
          >
            <canvas
              ref={canvasRef}
              className={`block rounded-xl bg-[#080d1a] shadow-[0_12px_36px_rgba(2,6,23,0.65)] touch-none transition-colors ${
                zoneLv >= 3
                  ? 'border-2 border-amber-400'
                  : zoneLv >= 1
                    ? 'border-2 border-cyan-400'
                    : 'border border-slate-700/90'
              }`}
            />

            {/* First-time Aim Hint */}
            {hud && hud.gameState === 'AIM' && hud.canControlCurrent && !hud.hintDismissed && (
              <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 bg-slate-950/92 border border-cyan-500/50 text-cyan-200 text-[11px] font-bold px-3.5 py-1.5 rounded-full whitespace-nowrap">
                盤面ドラッグで狙う ／ 下バーで 0.01° 精密調整
              </div>
            )}

            {/* Turn Banner */}
            {hud && hud.banner && (
              <div className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 z-20 flex justify-center">
                <div
                  className="relative overflow-hidden w-full max-w-xs rounded-2xl border bg-[#0b1222]/95 px-5 py-3.5 text-center animate-modal-pop"
                  style={{ borderColor: PLAYER_THEME[hud.banner.playerIdx].color }}
                >
                  <div
                    className="absolute inset-x-0 top-0 h-[3px]"
                    style={{ backgroundColor: PLAYER_THEME[hud.banner.playerIdx].color }}
                  />
                  <div
                    className="font-display text-xl font-bold tracking-wide"
                    style={{ color: PLAYER_THEME[hud.banner.playerIdx].color }}
                  >
                    {hud.banner.title}
                  </div>
                  <div className="text-xs font-bold text-slate-300 mt-1">{hud.banner.sub}</div>
                </div>
              </div>
            )}

            {/* Opponent Choosing Skill Overlay */}
            {hud && hud.skillModal && !hud.skillModal.isMyChoice && (
              <div className="absolute inset-0 z-20 bg-slate-950/75 flex items-center justify-center p-4">
                <div className="relative overflow-hidden panel-surface border-amber-500/60 rounded-2xl px-6 py-4 text-center">
                  <div className="absolute inset-x-0 top-0 h-[3px] bg-amber-400" />
                  <div className="text-sm font-bold text-amber-300">相手がスキルを選択中...</div>
                  <div className="font-mono-num text-xs text-slate-300 mt-1">
                    {hud.skillModal.timer > 0
                      ? `残り目安 ${hud.skillModal.timer.toFixed(1)}秒`
                      : '通信同期中...'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* RIGHT SIDEBAR (Desktop) + BOTTOM AIM/FIRE DOCK (Mobile) */}
        <aside className="order-3 shrink-0 p-1.5 pt-1 lg:p-3 lg:border-l lg:border-slate-800/90 lg:bg-[#0a101e]/90 flex flex-col lg:justify-between gap-2 lg:gap-3">
          {/* Desktop Top Right: Player 2 Card + Live Timer */}
          {hud && (
            <div className="hidden lg:flex lg:flex-col gap-3">
              <PlayerCard
                playerIdx={1}
                player={hud.players[1]}
                isCurrent={hud.currentPlayer === 1}
                shotsLeft={hud.shotsLeft}
                isYou={hud.isOnline && hud.myPlayerIdx === 1}
                onInspect={handleOpenDetail}
              />

              <div
                className={`panel-surface rounded-xl p-3.5 transition-colors ${
                  zoneLv >= 3
                    ? 'border-amber-400/70'
                    : zoneLv >= 1
                      ? 'border-cyan-400/70'
                      : ''
                }`}
              >
                {zoneLv >= 1 && (
                  <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-800/90">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded border font-mono-num text-[11px] font-bold ${
                        zoneLv >= 3
                          ? 'bg-amber-500/15 border-amber-400/80 text-amber-300'
                          : 'bg-cyan-500/15 border-cyan-400/80 text-cyan-200'
                      }`}
                    >
                      ZONE Lv.{zoneLv}
                    </span>
                    <span
                      className={`font-mono-num text-xs font-bold ${
                        zoneLv >= 3 ? 'text-amber-300' : 'text-cyan-300'
                      }`}
                    >
                      SPEED x{zoneMult.toFixed(1)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-bold text-slate-300">
                    {hud.gameState === 'FIRING' ? '弾の盤面持続時間' : '狙う制限時間'}
                  </span>
                  <span
                    className={`font-mono-num text-sm font-bold ${
                      aimCriticalRed
                        ? 'text-[#f43f5e] animate-urgent'
                        : aimCriticalGold
                          ? 'text-[#facc15] animate-urgent'
                          : timerUrgent
                            ? 'text-rose-400 animate-urgent'
                            : 'text-white'
                    }`}
                  >
                    {activeTimerVal.toFixed(1)}s
                  </span>
                </div>
                <div className="w-full h-2 bg-[#070b14] border border-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full transition-[width] duration-75"
                    style={{
                      width: `${timerPct}%`,
                      backgroundColor: aimCriticalRed
                        ? '#f43f5e'
                        : aimCriticalGold
                          ? '#facc15'
                          : timerUrgent
                            ? '#fb7185'
                            : zoneLv >= 3
                              ? '#facc15'
                              : zoneLv >= 1
                                ? '#22d3ee'
                                : PLAYER_THEME[hud.currentPlayer].color
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                  <span>上限 {activeTimerMax.toFixed(0)}秒</span>
                  <span>
                    {hud.gameState === 'FIRING'
                      ? '残3秒からカウント'
                      : zoneLv >= 1
                        ? '実時間カウント（0秒で自動発射）'
                        : '残5秒からカウント'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Control Dock (Shared Mobile Bottom + Desktop Right Bottom) */}
          <div className="w-full">
            {hud && hud.gameState === 'AIM' && hud.canControlCurrent && (
              <div className="panel-surface rounded-xl p-2 lg:p-3 flex flex-col gap-2">
                {/* Vernier Precision Row */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.nudgeAimTilt(-0.01)}
                    className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-700 font-mono-num text-xs font-bold text-slate-200 cursor-pointer shrink-0"
                  >
                    -0.01°
                  </button>
                  <div
                    ref={vernierRef}
                    className="vernier-track relative flex-1 h-9 rounded-lg border border-slate-700/90 flex items-center justify-center cursor-ew-resize touch-none overflow-hidden"
                  >
                    <span className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-cyan-400/50" />
                    <span className="pointer-events-none text-[10px] font-bold tracking-wider text-slate-200/85 bg-[#080d1a]/70 px-1.5 rounded">
                      ◀ SLIDE 0.01° ▶
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.nudgeAimTilt(0.01)}
                    className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-700 font-mono-num text-xs font-bold text-slate-200 cursor-pointer shrink-0"
                  >
                    +0.01°
                  </button>
                </div>

                {/* Angle Reset + Fire Row */}
                <div className="flex items-stretch gap-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.resetAimTilt()}
                    title="タップで0.00°へリセット"
                    className="panel-inset hover:border-cyan-500/60 active:scale-95 rounded-xl px-2.5 py-1.5 min-w-[88px] flex flex-col items-center justify-center cursor-pointer shrink-0 transition-all"
                  >
                    <span className="text-[9px] font-bold text-slate-400 leading-none">ANGLE 0°↺</span>
                    <span
                      className="font-mono-num text-sm font-bold mt-1 leading-none"
                      style={{ color: PLAYER_THEME[curPIdx].color }}
                    >
                      {hud.aimTilt >= 0 ? '+' : ''}
                      {hud.aimTilt.toFixed(2)}°
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.requestFireShot()}
                    className={`flex-1 py-2.5 px-3 rounded-xl font-bold text-sm tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.24)] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap ${
                      curOdReady
                        ? curBuildId === 'power'
                          ? 'bg-gradient-to-r from-sky-400 via-cyan-300 to-orange-400 text-slate-950'
                          : curBuildId === 'rush'
                            ? 'bg-gradient-to-r from-emerald-400 via-lime-300 to-amber-300 text-slate-950'
                            : curBuildId === 'trick'
                              ? 'bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-400 text-slate-950'
                              : curBuildId === 'disrupt'
                                ? 'bg-gradient-to-r from-purple-500 via-fuchsia-400 to-amber-300 text-slate-950'
                                : 'bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-400 text-slate-950'
                        : curPIdx === 1
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                    }`}
                  >
                    {curOdReady
                      ? `${BUILD_DEFS[curBuildId].ultimateName} FIRE! (残${hud.shotsLeft}射)`
                      : `P${curPIdx + 1} FIRE! (残${hud.shotsLeft}射)`}
                  </button>
                </div>
              </div>
            )}

            {hud && hud.gameState === 'AIM' && !hud.canControlCurrent && (
              <div className="panel-surface rounded-xl py-3.5 px-4 text-center text-xs font-bold text-slate-300">
                {PLAYER_THEME[curPIdx].name} のショット待機中...
              </div>
            )}

            {hud && hud.gameState === 'FIRING' && hud.isAllClearDelay && (
              <div className="panel-surface border-amber-400/70 bg-amber-950/35 rounded-xl py-3 px-4 text-center text-xs font-bold text-amber-300">
                ALL CLEAR! スキル選択を準備中...
              </div>
            )}

            {hud && hud.gameState === 'FIRING' && !hud.isAllClearDelay && (
              <button
                type="button"
                onClick={() => engineRef.current?.cycleSpeed()}
                className={`w-full py-3 px-4 rounded-xl font-bold text-sm border transition-colors cursor-pointer whitespace-nowrap ${
                  hud.speedLevel === 3
                    ? 'bg-rose-900/80 border-rose-400 text-rose-100'
                    : hud.speedLevel === 2
                      ? 'bg-amber-900/80 border-amber-400 text-amber-100'
                      : 'panel-surface hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                再生速度: {hud.speedLevel}x（タップで切替）
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Modals */}
      <CodexModal open={codexOpen} onClose={() => setCodexOpen(false)} />

      {hud && (
        <>
          <SkillUpgradeModal
            hud={hud}
            onSelect={(id: SkillId) => engineRef.current?.requestSelectSkill(id)}
            onReroll={() => engineRef.current?.requestSkillReroll()}
          />
          <PlayerDetailModal
            playerIdx={detailPlayer}
            hud={hud}
            onClose={handleCloseDetail}
          />
          <LeaveConfirmModal
            open={leaveConfirmOpen}
            onCancel={() => setLeaveConfirmOpen(false)}
            onConfirm={() => {
              setLeaveConfirmOpen(false);
              engineRef.current?.leaveOnlineAndReturnToTitle();
              setLobbyView('main');
            }}
          />
          <GameOverModal
            hud={hud}
            onRetry={() => engineRef.current?.restartLocalMatch()}
            onTitle={handleReturnTitle}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <GameErrorBoundary>
      <BuzzRogueApp />
    </GameErrorBoundary>
  );
}
