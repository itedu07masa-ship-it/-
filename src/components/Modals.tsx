import { useState } from 'react';
import { BUILD_DEFS, BUILD_ORDER, CAT_META, PLAYER_THEME, SKILL_DEFS, SKILL_MAP } from '../game/constants';
import type { HudSnapshot, SkillCategory } from '../game/types';
import { BuildIcon, SkillIcon } from './Icons';

export function CodexModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'builds' | 'rules' | 'all' | SkillCategory>('builds');
  if (!open) return null;

  const filteredSkills =
    tab === 'all' ? SKILL_DEFS : SKILL_DEFS.filter((d) => d.cat === tab);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-3">
      <div className="relative overflow-hidden w-full max-w-xl max-h-[88dvh] panel-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 animate-modal-pop">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-amber-400/90" />
        <div className="flex items-start justify-between gap-3 pt-0.5">
          <div>
            <h2 className="text-base font-bold text-amber-300">バズローグ 図鑑・ルールガイド</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              全5ラウンド制 · HP 17×倍率（5→10→12→14→+1〜4） · 全体一掃2/5/8/10でLv2/3/4/5昇格
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer whitespace-nowrap"
          >
            閉じる
          </button>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-1 shrink-0">
          {(
            [
              ['builds', '4ビルド'],
              ['rules', '対戦ルール'],
              ['all', '全スキル(25)'],
              ['power', 'シロクマ固有(5)'],
              ['trick', 'キツネ固有(5)'],
              ['rush', 'シロヘビ固有(5)'],
              ['disrupt', 'ゴリラ固有(5)'],
              ['common', '共通(5)']
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                tab === key
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/50'
                  : 'panel-inset text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto touch-pan-y space-y-3 pr-1">
          {tab === 'rules' && (
            <div className="space-y-3 text-xs text-slate-300">
              <div className="panel-inset rounded-xl p-3.5 space-y-1.5">
                <div className="font-bold text-white text-sm">対戦とラウンド進行</div>
                <p>・2人対戦（全5ラウンド制・各5ターン）で基本は1ターン2射。発射回数が0になると相手ターンへ交代します。</p>
                <p>・通常時：狙う制限時間 15秒（残り5秒から盤面に透けカウントダウン）、弾の盤面持続時間 8秒（残り3秒からカウントダウン）。</p>
                <p>・全5ラウンド終了時点で、合計スコアが高いプレイヤーの勝利です。</p>
              </div>
              <div className="panel-inset rounded-xl p-3.5 space-y-1.5">
                <div className="font-bold text-white text-sm">盤面・ブロックHPとインフレ</div>
                <p>・縦8マス×横7マスのうち、上段縦5マス×横7マスにノーマル4個・P1 SP 3個・P2 SP 3個（計10個）をランダム配置。</p>
                <p>・ブロックHPは17の倍数。初期倍率5倍（HP 85）から始まり、全体一掃（ALL CLEAR）ごとに 5 → 10 → 12 → 14倍、以降は前回倍率＋1〜4のランダム増加。</p>
              </div>
              <div className="bg-[#0b101d] border border-amber-500/35 rounded-xl p-3.5 space-y-1.5">
                <div className="font-bold text-amber-300 text-sm">一掃（ALL CLEAR）とゾーンモード（ZONE MODE）</div>
                <p>・盤面のブロックを全破壊すると、残存「+1」アイテムを自動回収して即座に新盤面へ移行し、発射回数が+1（上限2回）されます。</p>
                <p>・同一ターン内で2回目の一掃を達成すると「ゾーンモード（ZONE Lv.1〜）」に突入！狙う時間が 4秒→2秒→最短1秒（実時間）へ半減し、ゲーム速度と弾速が x1.1〜上限x1.5 まで段階上昇します（ターン交代で解除）。</p>
                <p>・自分の一掃でビルドLv+1＆次ショット必殺弾が待機。全体合計一掃 2回→Lv2 / 5回→Lv3 / 8回→Lv4 / 10回→Lv5 へ両者昇格します。</p>
              </div>
            </div>
          )}

          {tab === 'builds' &&
            BUILD_ORDER.map((bid) => {
              const bd = BUILD_DEFS[bid];
              return (
                <div
                  key={bid}
                  className="panel-inset rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-sm text-white">
                      <BuildIcon id={bid} className="w-5 h-5" />
                      <span>{bd.name}</span>
                    </div>
                    <span className="text-xs font-mono-num text-amber-300 font-bold">
                      {bd.levelAtkMults.map((m) => `${m}x`).join(' / ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{bd.concept}</p>
                  <div className="text-xs text-slate-400">
                    <span className="text-slate-200 font-bold">基本性能:</span> {bd.basicSummary}
                  </div>
                  <div className="text-xs text-slate-400">
                    <span className="text-slate-200 font-bold">パッシブ:</span> {bd.passiveSummary}
                  </div>
                  <div className="space-y-1 pt-1">
                    {bd.levels.map((desc, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs bg-[#11192b] rounded-lg px-2.5 py-1.5">
                        <span className="font-mono-num font-bold text-amber-300 shrink-0">Lv.{idx + 1}</span>
                        <span className="text-slate-200 leading-snug">{desc}</span>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs bg-amber-950/35 border border-amber-500/35 rounded-lg px-2.5 py-2 text-amber-100">
                    <span className="font-bold text-amber-300">一掃必殺弾【{bd.ultimateName}】: </span>
                    {bd.ultimateDesc}
                  </div>
                </div>
              );
            })}

          {tab !== 'builds' &&
            tab !== 'rules' &&
            filteredSkills.map((def) => {
              const cat = CAT_META[def.cat];
              return (
                <div key={def.id} className="panel-inset rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <SkillIcon id={def.id} className="w-5 h-5" />
                      <span>{def.name}</span>
                      <span className={`text-xs font-bold ${cat.colorClass}`}>· {cat.label}</span>
                    </div>
                    <span className="text-xs font-mono-num font-bold text-amber-300">最大 Lv.{def.maxLv}</span>
                  </div>
                  <div className="space-y-1">
                    {def.levels.map((lvText, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs bg-[#11192b] rounded-lg px-2.5 py-1.5">
                        <span className="font-mono-num font-bold text-amber-300 shrink-0">
                          {def.instantMax ? 'Lv.5' : `Lv.${idx + 1}`}
                        </span>
                        <span className="text-slate-200">{lvText}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

export function SkillUpgradeModal({
  hud,
  onSelect,
  onReroll
}: {
  hud: HudSnapshot;
  onSelect: (id: HudSnapshot['skillModal'] extends null ? never : NonNullable<HudSnapshot['skillModal']>['choices'][number]) => void;
  onReroll: () => void;
}) {
  const modal = hud.skillModal;
  if (!modal || !modal.isMyChoice) return null;

  const pIdx = modal.playerIdx;
  const playerSnap = hud.players[pIdx];
  const oppSnap = hud.players[1 - pIdx];
  const skillCtx = {
    buildId: playerSnap.buildId,
    buildLv: playerSnap.buildLv,
    ballCount: playerSnap.ballCount,
    effectiveAtk: playerSnap.effectiveAtk,
    oppEffectiveAtk: oppSnap.effectiveAtk
  };
  const pct = Math.max(0, Math.min(100, (modal.timer / modal.timerMax) * 100));
  const urgent = modal.timer <= 2.0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-3">
      <div className="relative overflow-hidden w-full max-w-md panel-surface border-amber-500/60 rounded-2xl p-4 sm:p-5 animate-modal-pop">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-amber-400" />
        <div className="text-center mb-3 pt-0.5">
          <div className="font-display text-xs font-bold tracking-[0.18em] text-amber-300">SKILL UPGRADE</div>
          <h2 className="text-lg font-bold text-white mt-0.5">
            {hud.shareMode ? '共通スキルを強化' : `${PLAYER_THEME[pIdx].name} スキル選択`}
          </h2>
          <p className="text-xs mt-0.5" style={{ color: PLAYER_THEME[pIdx].color }}>
            {hud.shareMode ? '両プレイヤー共通で強化されます' : `${PLAYER_THEME[pIdx].name} のみ強化されます`}
          </p>
        </div>

        {modal.hasTimeLimit && (
          <div className="mb-3.5">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-slate-400">制限時間（0秒でランダム選択）</span>
              <span className={`font-mono-num font-bold ${urgent ? 'text-rose-400 animate-urgent' : 'text-amber-300'}`}>
                {Math.max(0, modal.timer).toFixed(1)}s
              </span>
            </div>
            <div className="w-full h-2 bg-[#070b14] border border-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${pct}%`,
                  backgroundColor: urgent ? '#fb7185' : '#fbbf24'
                }}
              />
            </div>
          </div>
        )}

        <div className="space-y-2 mb-3.5">
          {modal.choices.map((skillId) => {
            const def = SKILL_MAP[skillId];
            const curLv = playerSnap.skills[skillId] || 0;
            const nextLv = def.instantMax ? def.maxLv : curLv + 1;
            const cat = CAT_META[def.cat];
            const lvBadge = def.instantMax
              ? `Lv.${def.maxLv} MAX`
              : curLv > 0
                ? `Lv.${curLv} → Lv.${nextLv}`
                : `NEW · Lv.1`;
            return (
              <button
                key={skillId}
                type="button"
                onClick={() => onSelect(skillId)}
                className="w-full text-left bg-[#090f1d] hover:bg-[#131e33] active:scale-[0.985] border border-slate-700/90 hover:border-amber-400/80 rounded-xl p-3 transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 font-bold text-sm text-white min-w-0">
                    <SkillIcon id={skillId} className="w-5 h-5 shrink-0" />
                    <span className="truncate">{def.name}</span>
                    <span className={`text-xs shrink-0 ${cat.colorClass}`}>· {cat.label}</span>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0 whitespace-nowrap">
                    {lvBadge}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-snug">{def.desc(nextLv, skillCtx)}</p>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!modal.canReroll}
          onClick={onReroll}
          className="w-full py-2.5 px-3 rounded-xl text-xs font-bold bg-indigo-950/85 hover:bg-indigo-900 border border-indigo-500/60 text-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
        >
          {modal.canReroll
            ? modal.isUnlimitedFreeReroll
              ? 'リロール（無料・無制限）'
              : `リロール（残${modal.rerollsLeft}回 / -${modal.rerollCost}pt / 4秒）`
            : `リロール不可（${modal.rerollDisabledReason}）`}
        </button>
      </div>
    </div>
  );
}

export function PlayerDetailModal({
  playerIdx,
  hud,
  onClose
}: {
  playerIdx: 0 | 1 | null;
  hud: HudSnapshot;
  onClose: () => void;
}) {
  if (playerIdx === null) return null;
  const p = hud.players[playerIdx];
  const opp = hud.players[1 - playerIdx];
  const skillCtx = {
    buildId: p.buildId,
    buildLv: p.buildLv,
    ballCount: p.ballCount,
    effectiveAtk: p.effectiveAtk,
    oppEffectiveAtk: opp.effectiveAtk
  };
  const bDef = BUILD_DEFS[p.buildId];
  const ownedSkills = SKILL_DEFS.filter((d) => p.skills[d.id] > 0);
  const accentBg = playerIdx === 0 ? 'bg-cyan-400' : 'bg-rose-400';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-3">
      <div className="relative overflow-hidden w-full max-w-md max-h-[85dvh] panel-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 animate-modal-pop">
        <div className={`absolute inset-x-0 top-0 h-[3px] ${accentBg}`} />
        <div className="flex items-start justify-between gap-3 pt-0.5">
          <div>
            <h2 className="text-base font-bold" style={{ color: PLAYER_THEME[playerIdx].color }}>
              {PLAYER_THEME[playerIdx].name} · {bDef.name} Lv.{p.buildLv}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              累計COMBO {p.totalCombo} · 最大ショットCOMBO {p.maxShotCombo} · 一掃 {p.allClears}回
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer whitespace-nowrap"
          >
            閉じる
          </button>
        </div>

        <div className="flex-1 overflow-y-auto touch-pan-y space-y-2.5 pr-1">
          <div className="bg-[#0b101d] border border-amber-500/40 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-amber-300">
              <span>{bDef.name} 成長ツリー（現在 Lv.{p.buildLv}/5）</span>
              {p.overdriveReady && <span className="text-amber-200">{bDef.ultimateName} READY</span>}
            </div>
            {bDef.levels.map((lvText, idx) => {
              const unlocked = idx + 1 <= p.buildLv;
              return (
                <div
                  key={idx}
                  className={`text-xs leading-snug ${unlocked ? 'text-amber-100' : 'text-slate-500'}`}
                >
                  <span className="font-mono-num font-bold mr-1.5">{unlocked ? '✓' : '−'} Lv.{idx + 1}:</span>
                  <span>{lvText}</span>
                </div>
              );
            })}
          </div>

          {ownedSkills.length === 0 ? (
            <div className="text-center text-xs text-slate-500 py-4">まだ追加スキルを所持していません</div>
          ) : (
            ownedSkills.map((def) => {
              const lv = p.skills[def.id];
              const cat = CAT_META[def.cat];
              return (
                <div key={def.id} className="panel-inset rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <SkillIcon id={def.id} className="w-4 h-4" />
                      <span>{def.name}</span>
                      <span className={cat.colorClass}>· {cat.label}</span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-amber-300">
                      Lv.{lv}/{def.maxLv}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{def.desc(lv, skillCtx)}</p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function LeaveConfirmModal({
  open,
  onCancel,
  onConfirm
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
      <div className="relative overflow-hidden w-full max-w-sm panel-surface rounded-2xl p-5 text-center animate-modal-pop">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-rose-500" />
        <h2 className="text-base font-bold text-rose-400 mb-2 pt-0.5">対戦から退出しますか？</h2>
        <p className="text-xs text-slate-300 mb-5">退出すると相手の不戦勝となり、タイトル画面へ戻ります。</p>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
          >
            退出する
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameOverModal({
  hud,
  onRetry,
  onTitle
}: {
  hud: HudSnapshot;
  onRetry: () => void;
  onTitle: () => void;
}) {
  if (hud.gameState !== 'GAMEOVER') return null;

  if (hud.opponentLeftReason) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
        <div className="relative overflow-hidden w-full max-w-sm panel-surface border-emerald-500/60 rounded-2xl p-5 text-center animate-modal-pop">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-emerald-400" />
          <div className="font-display text-xs font-bold text-emerald-400 tracking-wider mb-1 pt-0.5">
            ONLINE MATCH ENDED
          </div>
          <h2 className="text-lg font-bold text-emerald-300 mb-2">相手が切断・退出しました（不戦勝）</h2>
          <p className="text-xs text-slate-300 mb-5">{hud.opponentLeftReason}</p>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-3 rounded-xl text-sm font-bold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer"
          >
            タイトルへ戻る
          </button>
        </div>
      </div>
    );
  }

  const p1 = hud.players[0];
  const p2 = hud.players[1];
  const winnerText =
    p1.score > p2.score ? 'PLAYER 1 WIN' : p2.score > p1.score ? 'PLAYER 2 WIN' : 'DRAW GAME';
  const winnerColor =
    p1.score > p2.score ? 'text-cyan-300' : p2.score > p1.score ? 'text-rose-300' : 'text-amber-300';
  const winnerBar =
    p1.score > p2.score ? 'bg-cyan-400' : p2.score > p1.score ? 'bg-rose-400' : 'bg-amber-400';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
      <div className="relative overflow-hidden w-full max-w-md panel-surface rounded-2xl p-5 text-center animate-modal-pop">
        <div className={`absolute inset-x-0 top-0 h-[3px] ${winnerBar}`} />
        <div className="font-display text-xs font-bold text-amber-300 tracking-wider mb-1 pt-0.5">
          ALL {hud.maxRounds} ROUNDS FINISHED · 共通化: {hud.shareMode ? 'ON' : 'OFF'}
        </div>
        <h2 className={`font-display text-3xl font-bold tracking-tight ${winnerColor}`}>{winnerText}</h2>
        <p className="text-xs text-slate-400 mt-1">
          合計 ALL CLEAR: {hud.totalAllClears}回 · 到達HP: {hud.currentBlockHp}（×{hud.hpMultiplier}）
        </p>

        <div className="grid grid-cols-2 gap-3 my-4">
          {[0, 1].map((idx) => {
            const p = hud.players[idx];
            const owned = SKILL_DEFS.filter((d) => p.skills[d.id] > 0);
            const isWin =
              (idx === 0 && p1.score > p2.score) || (idx === 1 && p2.score > p1.score);
            return (
              <div
                key={idx}
                className={`relative overflow-hidden panel-inset rounded-xl p-3 border ${
                  idx === 0
                    ? isWin
                      ? 'border-cyan-400/75'
                      : 'border-cyan-500/30'
                    : isWin
                      ? 'border-rose-400/75'
                      : 'border-rose-500/30'
                }`}
              >
                <div
                  className={`text-xs font-bold ${idx === 0 ? 'text-cyan-300' : 'text-rose-300'}`}
                >
                  PLAYER {idx + 1}
                  {isWin ? ' · WIN' : ''}
                </div>
                <div className="font-mono-num text-2xl font-bold text-white my-1 tracking-tight">
                  {p.score.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 leading-relaxed">
                  {BUILD_DEFS[p.buildId].name} Lv.{p.buildLv}
                  <br />
                  最大COMBO {p.maxShotCombo} · 一掃 {p.allClears}回
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1 mt-2 min-h-5">
                  {owned.length === 0 ? (
                    <span className="text-[10px] text-slate-600">スキルなし</span>
                  ) : (
                    owned.map((def) => (
                      <span
                        key={def.id}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#0c1322] border border-slate-800 text-[10px] font-mono-num font-bold text-amber-200"
                      >
                        <SkillIcon id={def.id} className="w-3.5 h-3.5 shrink-0" />
                        <span>Lv.{p.skills[def.id]}</span>
                      </span>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onTitle}
            className="flex-1 py-3 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
          >
            タイトルへ
          </button>
          {!hud.isOnline && (
            <button
              type="button"
              onClick={onRetry}
              className="flex-[1.4] py-3 rounded-xl text-sm font-bold bg-cyan-600 hover:bg-cyan-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] text-white cursor-pointer"
            >
              もう一度遊ぶ
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
