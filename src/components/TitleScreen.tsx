import { useState } from 'react';
import { BUILD_DEFS, BUILD_ORDER } from '../game/constants';
import type { BuildId } from '../game/types';
import { BuildIcon, VolumeIcon } from './Icons';

interface TitleScreenProps {
  selectedBuilds: [BuildId, BuildId];
  shareMode: boolean;
  lobbyView: 'main' | 'online' | 'waiting';
  lobbyStatus: { msg: string; tone: 'neutral' | 'ok' | 'err' };
  waitingRoomCode: string | null;
  muted: boolean;
  onSelectBuild: (playerIdx: 0 | 1, buildId: BuildId) => void;
  onToggleShareMode: () => void;
  onToggleMute: () => void;
  onStartLocal: () => void;
  onOpenOnline: () => void;
  onBackToMain: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onCancelWaiting: () => void;
  onOpenCodex: () => void;
}

export function TitleScreen({
  selectedBuilds,
  shareMode,
  lobbyView,
  lobbyStatus,
  waitingRoomCode,
  muted,
  onSelectBuild,
  onToggleShareMode,
  onToggleMute,
  onStartLocal,
  onOpenOnline,
  onBackToMain,
  onCreateRoom,
  onJoinRoom,
  onCancelWaiting,
  onOpenCodex
}: TitleScreenProps) {
  const [activeTab, setActiveTab] = useState<0 | 1>(0);
  const [roomInput, setRoomInput] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');

  const activeBuildId = selectedBuilds[activeTab];
  const activeBuild = BUILD_DEFS[activeBuildId];

  const handleCopyCode = () => {
    if (!waitingRoomCode) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(waitingRoomCode).then(
        () => setCopiedMsg(`コード ${waitingRoomCode} をコピーしました`),
        () => {}
      );
    } else {
      const ta = document.createElement('textarea');
      ta.value = waitingRoomCode;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopiedMsg(`コード ${waitingRoomCode} をコピーしました`);
      } catch {
        // ignore
      }
      document.body.removeChild(ta);
    }
  };

  return (
    <div className="fixed inset-0 z-50 arena-backdrop overflow-y-auto touch-pan-y">
      <div className="min-h-full w-full max-w-5xl mx-auto px-4 py-6 sm:py-8 flex flex-col justify-center">
        {/* Header Brand */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2.5 border-b border-slate-800/90 pb-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-amber-400 mb-1">
              2人対戦ローグライク・ブロック崩し · 全5ラウンド制（各5ターン）
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              バズローグ <span className="text-cyan-400">BUZZ ROGUE</span>
            </h1>
          </div>
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>盤面 8×7（上段5×7生成）</span>
              <span aria-hidden="true">·</span>
              <span>通常 15秒 / 8秒</span>
              <span aria-hidden="true">·</span>
              <span>連続一掃加速 7秒 / 4秒</span>
              <span aria-hidden="true">·</span>
              <span>HP 17の倍数（初期85）</span>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'サウンドOFF（タップでON）' : 'サウンドON（タップでOFF）'}
              aria-pressed={!muted}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                muted
                  ? 'bg-slate-900 hover:bg-slate-800 text-slate-400 border-slate-700'
                  : 'bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border-cyan-500/40'
              }`}
            >
              <VolumeIcon muted={muted} className="w-3.5 h-3.5" />
              <span>{muted ? 'SE OFF' : 'SE ON'}</span>
            </button>
          </div>
        </div>

        {lobbyView === 'main' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Build Selection + Build Details */}
            <div className="lg:col-span-7 panel-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-100 tracking-wide">ビルド選択</h2>
                <div className="flex items-center gap-1 p-1 panel-inset rounded-lg">
                  <button
                    type="button"
                    onClick={() => setActiveTab(0)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === 0
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    P1 / オンライン: {BUILD_DEFS[selectedBuilds[0]].short}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab(1)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === 1
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/50'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    P2（ローカル）: {BUILD_DEFS[selectedBuilds[1]].short}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {BUILD_ORDER.map((bid) => {
                  const def = BUILD_DEFS[bid];
                  const isSelected = activeBuildId === bid;
                  const isPolar = bid === 'power';
                  const isSnake = bid === 'rush';
                  const isFox = bid === 'trick';
                  const isGorilla = bid === 'disrupt';
                  const cardCls = isSelected
                    ? isPolar
                      ? 'border-sky-400/85 bg-[#0c2033]'
                      : isSnake
                        ? 'border-emerald-400/85 bg-[#09241e]'
                        : isFox
                          ? 'border-cyan-400/85 bg-[#0a212a]'
                          : isGorilla
                            ? 'border-purple-400/85 bg-[#1a102b]'
                            : activeTab === 0
                              ? 'border-cyan-400/80 bg-[#0d1f30]'
                              : 'border-rose-400/80 bg-[#25121e]'
                    : isPolar
                      ? 'border-sky-900/70 bg-[#0b1524] hover:border-sky-700/80'
                      : isSnake
                        ? 'border-emerald-900/70 bg-[#091817] hover:border-emerald-700/80'
                        : isFox
                          ? 'border-cyan-900/70 bg-[#091620] hover:border-cyan-700/80'
                          : isGorilla
                            ? 'border-purple-900/70 bg-[#120d22] hover:border-purple-700/80'
                            : 'border-slate-800 bg-[#0b1220] hover:border-slate-700';

                  return (
                    <button
                      key={bid}
                      type="button"
                      onClick={() => onSelectBuild(activeTab, bid)}
                      className={`relative overflow-hidden text-left p-3 pt-3.5 rounded-xl border transition-colors cursor-pointer ${cardCls}`}
                    >
                      <div
                        className={`absolute inset-x-0 top-0 h-[2.5px] ${
                          isSelected
                            ? isPolar
                              ? 'bg-gradient-to-r from-[#38bdf8] via-[#7dd3fc] to-[#fb923c]'
                              : isSnake
                                ? 'bg-gradient-to-r from-[#10b981] via-[#34d399] to-[#a3e635]'
                                : isFox
                                  ? 'bg-gradient-to-r from-[#22d3ee] via-[#67e8f9] to-[#f59e0b]'
                                  : isGorilla
                                    ? 'bg-gradient-to-r from-[#a855f7] via-[#c084fc] to-[#e879f9]'
                                    : activeTab === 0
                                      ? 'bg-cyan-400'
                                      : 'bg-rose-400'
                            : 'bg-transparent'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <span className="flex items-center gap-1.5 font-bold text-sm text-white min-w-0">
                          <BuildIcon id={bid} className="w-5 h-5 shrink-0" />
                          <span
                            className={`truncate ${
                              isPolar
                                ? 'text-sky-100'
                                : isSnake
                                  ? 'text-emerald-100'
                                  : isFox
                                    ? 'text-cyan-100'
                                    : isGorilla
                                      ? 'text-purple-100'
                                      : 'text-white'
                            }`}
                          >
                            {def.name}
                          </span>
                        </span>
                        {isSelected && (
                          <span
                            className={`text-[11px] font-bold whitespace-nowrap shrink-0 ${
                              isPolar
                                ? 'text-orange-400'
                                : isSnake
                                  ? 'text-lime-400'
                                  : isFox
                                    ? 'text-amber-400'
                                    : isGorilla
                                      ? 'text-fuchsia-300'
                                      : 'text-amber-300'
                            }`}
                          >
                            選択中
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">{def.basicSummary}</p>
                    </button>
                  );
                })}
              </div>

              {/* Active Build Detailed Spec */}
              <div className="border-t border-slate-800/90 pt-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BuildIcon id={activeBuild.id} className="w-6 h-6" />
                    <span
                      className={`text-sm font-bold ${
                        activeBuild.id === 'power'
                          ? 'text-sky-200'
                          : activeBuild.id === 'rush'
                            ? 'text-emerald-200'
                            : activeBuild.id === 'trick'
                              ? 'text-cyan-200'
                              : activeBuild.id === 'disrupt'
                                ? 'text-purple-200'
                                : 'text-white'
                      }`}
                    >
                      {activeBuild.name}
                    </span>
                    <span className="text-xs font-mono-num text-slate-400">
                      · 火力倍率 {activeBuild.levelAtkMults.map((m) => `${m}x`).join(' → ')}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{activeBuild.concept}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div
                    className={`rounded-xl p-3 ${
                      activeBuild.id === 'power'
                        ? 'bg-[#091726] border border-sky-500/35'
                        : activeBuild.id === 'rush'
                          ? 'bg-[#081a17] border border-emerald-500/40'
                          : activeBuild.id === 'trick'
                            ? 'bg-[#081a24] border border-cyan-500/40'
                            : activeBuild.id === 'disrupt'
                              ? 'bg-[#140d24] border border-purple-500/45'
                              : 'panel-inset'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-bold mb-1 ${
                        activeBuild.id === 'power'
                          ? 'text-sky-300'
                          : activeBuild.id === 'rush'
                            ? 'text-emerald-300'
                            : activeBuild.id === 'trick'
                              ? 'text-cyan-300'
                              : activeBuild.id === 'disrupt'
                                ? 'text-purple-300'
                                : 'text-slate-400'
                      }`}
                    >
                      パッシブ性能
                    </div>
                    <p className="text-slate-200 leading-relaxed">{activeBuild.passiveSummary}</p>
                  </div>
                  <div
                    className={`rounded-xl p-3 ${
                      activeBuild.id === 'power'
                        ? 'bg-[#0c1624] border border-orange-400/45'
                        : activeBuild.id === 'rush'
                          ? 'bg-[#0d1a14] border border-lime-400/45'
                          : activeBuild.id === 'trick'
                            ? 'bg-[#16140c] border border-amber-400/45'
                            : activeBuild.id === 'disrupt'
                              ? 'bg-[#1b0e26] border border-fuchsia-400/45'
                              : 'bg-[#0b101d] border border-amber-500/35'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-bold mb-1 ${
                        activeBuild.id === 'power'
                          ? 'text-orange-300'
                          : activeBuild.id === 'rush'
                            ? 'text-lime-300'
                            : activeBuild.id === 'disrupt'
                              ? 'text-fuchsia-300'
                              : 'text-amber-300'
                      }`}
                    >
                      一掃必殺弾【{activeBuild.ultimateName}】
                    </div>
                    <p className="text-slate-200 leading-relaxed">{activeBuild.ultimateDesc}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Match Modes & Rules Summary */}
            <div className="lg:col-span-5 panel-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800/90">
                <div>
                  <div className="text-sm font-bold text-slate-100">スキル共通化モード</div>
                  <div className="text-xs text-slate-400 mt-0.5">ONで両者が同じスキル構成で対戦</div>
                </div>
                <button
                  type="button"
                  onClick={onToggleShareMode}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                    shareMode
                      ? 'bg-emerald-950/70 border-emerald-500/70 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  共通化: {shareMode ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onStartLocal}
                  className="w-full py-3.5 px-4 rounded-xl font-bold text-sm text-white bg-cyan-600 hover:bg-cyan-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
                >
                  1台で対戦スタート（ローカル2人対戦）
                </button>

                <button
                  type="button"
                  onClick={onOpenOnline}
                  className="w-full py-3 px-4 rounded-xl font-bold text-sm text-white bg-rose-600 hover:bg-rose-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
                >
                  オンライン対戦（4桁ルームコード）
                </button>

                <button
                  type="button"
                  onClick={onOpenCodex}
                  className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-amber-200 bg-[#1a1612] border border-amber-500/40 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  ルール・ビルド・スキル図鑑を開く
                </button>
              </div>

              <div className="border-t border-slate-800/90 pt-3 space-y-1.5 text-xs text-slate-400">
                <div className="font-bold text-slate-200">対戦ルール早見表</div>
                <p>・全5ラウンド（各5ターン）、基本1ターン2射。一掃（ALL CLEAR）で即座に新盤面＋発射回数+1（上限2回）。</p>
                <p>・同一ターン2回目の一掃から「ZONE MODE」突入：狙う時間が 4秒→2秒→1秒（実時間）へ半減、全体速度＆弾速が x1.1〜x1.5 へ上昇。</p>
                <p>・初期HP 85（17×5倍）。一掃ごとに 5→10→12→14→+1〜4倍へインフレ。</p>
                <p>・自色SPブロック破壊でSP獲得、3択スキルで強化（ローカルは時間無制限＆リロール無料・無制限 / オンラインは初回5秒・リロール4秒）。</p>
              </div>
            </div>
          </div>
        )}

        {lobbyView === 'online' && (
          <div className="max-w-md w-full mx-auto panel-surface rounded-2xl p-5 flex flex-col gap-4">
            <div>
              <h2 className="text-base font-bold text-white">オンライン対戦（4桁ルーム）</h2>
              <p className="text-xs text-slate-400 mt-1">
                使用ビルド: <span className="text-amber-300 font-bold">{BUILD_DEFS[selectedBuilds[0]].name}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={onCreateRoom}
              className="w-full py-3 px-4 rounded-xl font-bold text-sm text-white bg-cyan-600 hover:bg-cyan-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors cursor-pointer"
            >
              ルームを作成（あなたが P1）
            </button>

            <div className="text-center text-xs text-slate-500">または 4桁コードで参加（あなたが P2）</div>

            <div className="flex gap-2">
              <input
                type="tel"
                inputMode="numeric"
                maxLength={4}
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="0000"
                className="flex-1 panel-inset focus:border-cyan-400 rounded-xl px-3 py-2.5 text-center font-mono-num text-xl font-bold tracking-[0.25em] text-white outline-none"
              />
              <button
                type="button"
                onClick={() => onJoinRoom(roomInput)}
                className="px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-rose-600 hover:bg-rose-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                参加
              </button>
            </div>

            <p
              className={`text-xs text-center font-medium min-h-4 ${
                lobbyStatus.tone === 'err'
                  ? 'text-rose-400'
                  : lobbyStatus.tone === 'ok'
                    ? 'text-emerald-400'
                    : 'text-slate-400'
              }`}
            >
              {lobbyStatus.msg}
            </p>

            <button
              type="button"
              onClick={onBackToMain}
              className="w-full py-2.5 rounded-xl text-xs font-bold text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer"
            >
              タイトルへ戻る
            </button>
          </div>
        )}

        {lobbyView === 'waiting' && (
          <div className="max-w-md w-full mx-auto panel-surface rounded-2xl p-5 flex flex-col gap-4 text-center">
            <div className="panel-inset border-cyan-500/40 rounded-xl p-5">
              <div className="text-xs font-bold text-slate-400">ルームコード（相手に伝えてください）</div>
              <div className="font-mono-num text-4xl font-bold tracking-[0.25em] text-cyan-300 my-3 pl-[0.25em]">
                {waitingRoomCode || '----'}
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-4 py-2 rounded-lg text-xs font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-500/50 hover:bg-cyan-900/60 transition-colors cursor-pointer"
              >
                コードをコピー
              </button>
            </div>
            <p className="text-xs font-bold text-emerald-400">
              {copiedMsg || '対戦相手（P2）の参加を待機しています...'}
            </p>
            <button
              type="button"
              onClick={onCancelWaiting}
              className="w-full py-2.5 rounded-xl text-xs font-bold text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer"
            >
              キャンセルして戻る
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
