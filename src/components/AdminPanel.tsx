import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Zap,
  Skull,
  Tv,
  Trophy,
  Eye,
  Heart,
  ChevronDown,
  ChevronUp,
  Crown,
  Layers,
  Shapes,
  Calendar,
  Clock,
  Flame,
  Coins,
  Sparkles,
  Bomb
} from 'lucide-react';
import { MAX_STAGE_ID } from '../services/puzzleEngine';
import { AdaptiveDifficultyOffset, MilestoneStageId } from '../types/game';
import { AnalyticsSummary } from '../services/strategyEngine';
import { BarChart3, Award, Compass } from 'lucide-react';

interface AdminPanelProps {
  isAdmin: boolean;
  onToggleAdmin: () => void;
  currentStageId: number;
  onSelectStage: (stageId: number) => void;
  onOpenStageSelect?: () => void;
  onOpenPictureSelect?: () => void;
  onLaunchDaily?: () => void;
  onLaunchFreeMaster?: () => void;
  onSimulateDefeat: () => void;
  onSimulateAdContinue: () => void;
  onSimulateVictory: () => void;
  onClearToRoyal?: () => void;
  onTriggerTestCombo?: () => void;
  onGrantCoins?: () => void;
  unlimitedLives: boolean;
  onToggleUnlimitedLives: () => void;
  revealFreeArrows: boolean;
  onToggleRevealFreeArrows: () => void;
  freezeTimer?: boolean;
  onToggleFreezeTimer?: () => void;
  onGrantTestBombs?: () => void;
  analyticsSummary?: AnalyticsSummary;
  adaptiveOffset?: AdaptiveDifficultyOffset;
  simulateAdFailure?: boolean;
  onToggleSimulateAdFailure?: () => void;
  onPreviewAssist?: () => void;
  onPreviewInterstitial?: () => void;
  onPreviewMilestone?: (stage: MilestoneStageId) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isAdmin,
  onToggleAdmin,
  currentStageId,
  onSelectStage,
  onOpenStageSelect,
  onOpenPictureSelect,
  onLaunchDaily,
  onLaunchFreeMaster,
  onSimulateDefeat,
  onSimulateAdContinue,
  onSimulateVictory,
  onClearToRoyal,
  onTriggerTestCombo,
  onGrantCoins,
  unlimitedLives,
  onToggleUnlimitedLives,
  revealFreeArrows,
  onToggleRevealFreeArrows,
  freezeTimer = false,
  onToggleFreezeTimer,
  onGrantTestBombs,
  analyticsSummary,
  adaptiveOffset = 0,
  simulateAdFailure = false,
  onToggleSimulateAdFailure,
  onPreviewAssist,
  onPreviewInterstitial,
  onPreviewMilestone
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [showAnalytics, setShowAnalytics] = useState<boolean>(false);
  const [jumpStageInput, setJumpStageInput] = useState<string>(String(currentStageId));

  useEffect(() => {
    setJumpStageInput(String(currentStageId));
  }, [currentStageId]);

  if (!isAdmin) return null;

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.floor(Number(jumpStageInput));
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= MAX_STAGE_ID) {
      onSelectStage(parsed);
    }
  };

  const adaptiveText =
    adaptiveOffset < 0
      ? '-1 (Eased)'
      : adaptiveOffset > 0
      ? '+1 (Challenging)'
      : '0 (Balanced)';

  return (
    <div className="fixed bottom-3 right-3 left-3 sm:left-auto sm:w-[410px] z-40 bg-slate-900/95 text-white border border-amber-500/60 rounded-2xl shadow-2xl backdrop-blur-md overflow-hidden text-xs transition-all">
      {/* Admin Panel Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-gradient-to-r from-amber-500/25 via-amber-500/15 to-pink-500/15 border-b border-amber-500/30">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck size={15} className="text-amber-400 shrink-0" />
          <span className="font-extrabold text-amber-300 tracking-wide font-mono uppercase text-[11px] truncate">
            Admin Review · Stage {currentStageId}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1.5 rounded-lg text-amber-300 hover:text-white hover:bg-white/10 cursor-pointer"
            title={isCollapsed ? 'Expand Admin Dock' : 'Collapse Admin Dock'}
            aria-label={isCollapsed ? 'Expand Admin Dock' : 'Collapse Admin Dock'}
          >
            {isCollapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          <button
            onClick={onToggleAdmin}
            className="text-[10px] font-bold px-2 py-1 rounded-lg bg-rose-500/25 text-rose-200 hover:bg-rose-500/45 border border-rose-500/30 cursor-pointer"
            title="Turn off Admin Review Mode"
          >
            Exit
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="p-3 space-y-2.5 max-h-[70vh] overflow-y-auto">
          {/* Stage Fast Switching */}
          <div>
            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
              <span>All {MAX_STAGE_ID.toLocaleString()} Stages Unlocked</span>
              <span className="text-amber-400 font-mono">Every 10th = Queen</span>
            </div>
            <div className="grid grid-cols-5 gap-1 mb-2">
              {[
                { id: 1, label: 'Stg 1', activeCls: 'bg-blue-600 border-blue-400 text-white' },
                { id: 2, label: 'Stg 2', activeCls: 'bg-purple-600 border-purple-400 text-white' },
                { id: 10, label: '👑 10', activeCls: 'bg-amber-500 border-amber-300 text-slate-950' },
                { id: 100, label: '👑 100', activeCls: 'bg-pink-600 border-pink-400 text-white' },
                { id: 2000, label: '👑 2000', activeCls: 'bg-indigo-600 border-indigo-400 text-white' }
              ].map((btn) => (
                <button
                  key={btn.id}
                  onClick={() => onSelectStage(btn.id)}
                  className={`py-1.5 px-1 rounded-lg border font-bold text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    currentStageId === btn.id
                      ? btn.activeCls
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* Direct Jump to Any Stage 1-2000 */}
            <form
              onSubmit={handleJump}
              className="flex items-center gap-2 bg-slate-800/80 p-1.5 rounded-xl border border-slate-700"
            >
              <span className="text-[10px] text-slate-400 shrink-0 pl-1">
                Jump (1–{MAX_STAGE_ID}):
              </span>
              <input
                type="number"
                min={1}
                max={MAX_STAGE_ID}
                value={jumpStageInput}
                onChange={(e) => setJumpStageInput(e.target.value)}
                aria-label="Jump to stage 1 through 2000"
                className="bg-slate-900 text-amber-300 text-xs rounded-lg px-2 py-1 font-mono font-bold tabular-nums border border-slate-700 w-full"
              />
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer shrink-0"
              >
                Go
              </button>
            </form>
          </div>

          {/* Mode & Modal Launchers */}
          <div>
            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
              Review Modes &amp; Pickers
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {onOpenStageSelect && (
                <button
                  onClick={onOpenStageSelect}
                  className="py-1.5 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Layers size={12} />
                  <span>Stages</span>
                </button>
              )}
              {onOpenPictureSelect && (
                <button
                  onClick={onOpenPictureSelect}
                  className="py-1.5 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-purple-300 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Shapes size={12} />
                  <span>Shapes</span>
                </button>
              )}
              {onLaunchDaily && (
                <button
                  onClick={onLaunchDaily}
                  className="py-1.5 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Calendar size={12} />
                  <span>Daily</span>
                </button>
              )}
              {onLaunchFreeMaster && (
                <button
                  onClick={onLaunchFreeMaster}
                  className="py-1.5 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Zap size={12} />
                  <span>Master</span>
                </button>
              )}
            </div>
          </div>

          {/* Feature & Flow Simulators */}
          <div>
            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
              Feature &amp; Reward Simulators
            </div>
            <div className="grid grid-cols-3 gap-1.5 mb-1.5">
              <button
                onClick={onSimulateVictory}
                className="py-1.5 px-1.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/40 text-emerald-200 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                title="Preview Victory screen, stars, and stage advance"
              >
                <Trophy size={12} />
                <span>Test Win</span>
              </button>

              <button
                onClick={onSimulateDefeat}
                className="py-1.5 px-1.5 rounded-lg bg-rose-600/30 hover:bg-rose-600/50 border border-rose-500/40 text-rose-200 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                title="Trigger 0-lives Try Again / Ad Continue prompt"
              >
                <Skull size={12} />
                <span>Test Defeat</span>
              </button>

              <button
                onClick={onSimulateAdContinue}
                className="py-1.5 px-1.5 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/40 text-indigo-200 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                title="Open Rewarded Ad Continue modal with Admin Skip"
              >
                <Tv size={12} />
                <span>Test Ad</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 mb-1.5">
              {onClearToRoyal && (
                <button
                  onClick={onClearToRoyal}
                  className="py-1.5 px-2 rounded-lg bg-pink-500/25 hover:bg-pink-500/40 border border-pink-400/50 text-pink-100 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Clear blocking snakes so you can tap the Princess/Queen directly"
                >
                  <Crown size={12} className="text-amber-300" />
                  <span>Unblock Royal Snake</span>
                </button>
              )}

              {onGrantTestBombs && (
                <button
                  onClick={onGrantTestBombs}
                  className="py-1.5 px-2 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-500/40 text-amber-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Bomb size={12} className="text-amber-300" />
                  <span>Spawn Bomb Snakes</span>
                </button>
              )}

              {onTriggerTestCombo && (
                <button
                  onClick={onTriggerTestCombo}
                  className="py-1.5 px-2 rounded-lg bg-orange-500/25 hover:bg-orange-500/40 border border-orange-400/40 text-orange-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Flame size={12} className="text-orange-300" />
                  <span>Test 15x Combo</span>
                </button>
              )}

              {onGrantCoins && (
                <button
                  onClick={onGrantCoins}
                  className="py-1.5 px-2 rounded-lg bg-yellow-500/20 hover:bg-yellow-500/35 border border-yellow-400/40 text-yellow-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Coins size={12} className="text-yellow-300" />
                  <span>+5,000 Coins</span>
                </button>
              )}
            </div>

            {/* Strategy & Ad Previews */}
            <div className="grid grid-cols-3 gap-1.5">
              {onPreviewAssist && (
                <button
                  onClick={onPreviewAssist}
                  className="py-1.5 px-1.5 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/45 border border-cyan-400/40 text-cyan-200 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Compass size={12} />
                  <span>Assist</span>
                </button>
              )}
              {onPreviewInterstitial && (
                <button
                  onClick={onPreviewInterstitial}
                  className="py-1.5 px-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/45 border border-violet-400/40 text-violet-200 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Tv size={12} />
                  <span>Interstitial</span>
                </button>
              )}
              {onToggleSimulateAdFailure && (
                <button
                  onClick={onToggleSimulateAdFailure}
                  className={`py-1.5 px-1.5 rounded-lg border font-semibold text-[11px] cursor-pointer ${
                    simulateAdFailure
                      ? 'bg-rose-600 text-white border-rose-400'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  {simulateAdFailure ? 'Fail Ad: ON' : 'Fail Ad: OFF'}
                </button>
              )}
            </div>

            {onPreviewMilestone && (
              <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                {([100, 1000, 2000] as MilestoneStageId[]).map((ms) => (
                  <button
                    key={ms}
                    onClick={() => onPreviewMilestone(ms)}
                    className="py-1.5 px-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Award size={12} />
                    <span>M{ms}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Strategy, Ads & Retention Analytics Collapsible */}
          <div className="pt-2 border-t border-slate-800">
            <button
              onClick={() => setShowAnalytics((s) => !s)}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-sky-300 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <BarChart3 size={13} />
                <span>Strategy, Ads &amp; Retention Analytics</span>
              </span>
              <span>{showAnalytics ? 'Hide' : 'View'}</span>
            </button>

            {showAnalytics && analyticsSummary && (
              <div className="mt-2 p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2 text-[11px] font-mono">
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <div className="text-slate-400">
                    Adaptive Offset:{' '}
                    <span className="text-amber-300 font-bold">{adaptiveText}</span>
                  </div>
                  <div className="text-slate-400">
                    Stages Won:{' '}
                    <span className="text-emerald-300 font-bold">
                      {analyticsSummary.completedStagesCount}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    Avg Stage Time:{' '}
                    <span className="text-sky-300 font-bold">
                      {analyticsSummary.averageStageTimeSec}s
                    </span>
                  </div>
                  <div className="text-slate-400">
                    Failed Runs:{' '}
                    <span className="text-rose-300 font-bold">
                      {analyticsSummary.totalFailedAttempts}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    Rewarded Ads:{' '}
                    <span className="text-indigo-300 font-bold">
                      {analyticsSummary.rewardedAdsCompleted}/{analyticsSummary.rewardedAdsOffered} ({analyticsSummary.rewardedCompletionRatePct}%)
                    </span>
                  </div>
                  <div className="text-slate-400">
                    Ad Errors / Interst:{' '}
                    <span className="text-slate-200 font-bold">
                      {analyticsSummary.rewardedAdsFailed} / {analyticsSummary.interstitialImpressions}
                    </span>
                  </div>
                </div>

                <div className="text-[10px] text-slate-400 border-t border-slate-800 pt-1.5">
                  Assists: +Life {analyticsSummary.assistBreakdown.extra_life} · Undo{' '}
                  {analyticsSummary.assistBreakdown.undo_move} · Hint{' '}
                  {analyticsSummary.assistBreakdown.helpful_hint} · Path{' '}
                  {analyticsSummary.assistBreakdown.strategic_assistance} · Revive{' '}
                  {analyticsSummary.assistBreakdown.continue_run}
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-800 pt-1.5">
                  <span>
                    Retention: {analyticsSummary.retentionFlags.d1 ? 'D1✓' : 'D1-'}{' '}
                    {analyticsSummary.retentionFlags.d7 ? 'D7✓' : 'D7-'}{' '}
                    {analyticsSummary.retentionFlags.d30 ? 'D30✓' : 'D30-'}
                  </span>
                  <span>Drop-off Stage: #{analyticsSummary.dropOffStageId}</span>
                </div>

                {analyticsSummary.topStruggleStages.length > 0 && (
                  <div className="text-[10px] text-rose-300/90 border-t border-slate-800 pt-1.5">
                    Struggle Stages:{' '}
                    {analyticsSummary.topStruggleStages
                      .map((s) => `#${s.stageId}(${s.fails}F)`)
                      .join(', ')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Inspector Toggles */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800 text-[11px]">
            <button
              onClick={onToggleUnlimitedLives}
              className={`flex-1 min-w-[110px] flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors cursor-pointer ${
                unlimitedLives
                  ? 'bg-rose-500 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Heart size={12} className={unlimitedLives ? 'fill-white' : ''} />
              <span>Lives: {unlimitedLives ? '∞ ON' : '3'}</span>
            </button>

            <button
              onClick={onToggleRevealFreeArrows}
              className={`flex-1 min-w-[110px] flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors cursor-pointer ${
                revealFreeArrows
                  ? 'bg-emerald-600 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Eye size={12} />
              <span>God Mode: {revealFreeArrows ? 'ON' : 'OFF'}</span>
            </button>

            {onToggleFreezeTimer && (
              <button
                onClick={onToggleFreezeTimer}
                className={`flex-1 min-w-[110px] flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  freezeTimer
                    ? 'bg-cyan-600 text-white font-bold'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Clock size={12} />
                <span>Clock: {freezeTimer ? 'FROZEN' : 'LIVE'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
