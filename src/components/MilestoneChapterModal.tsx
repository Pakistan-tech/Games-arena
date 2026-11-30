import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Copy,
  Check,
  Gift,
  Sparkles,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { MilestoneStageId } from '../types/game';
import { MilestoneClaimRecord } from '../types/player';
import { StageCelebrationCheck } from '../services/strategyEngine';

interface MilestoneChapterModalProps {
  isOpen: boolean;
  stageId: number;
  celebration: StageCelebrationCheck | null;
  claimedRecord: MilestoneClaimRecord | null;
  isClaiming: boolean;
  claimError: string | null;
  isPreviewOnly?: boolean;
  onClaimMilestone: (milestoneStage: MilestoneStageId) => void;
  onContinue: () => void;
}

export const MilestoneChapterModal: React.FC<MilestoneChapterModalProps> = ({
  isOpen,
  stageId,
  celebration,
  claimedRecord,
  isClaiming,
  claimError,
  isPreviewOnly = false,
  onClaimMilestone,
  onContinue
}) => {
  const [copied, setCopied] = useState<boolean>(false);

  if (!isOpen || !celebration || !celebration.hasCelebration) return null;

  const milestone = celebration.milestone;
  const isGrandFinale = Boolean(milestone?.isFinalGrandCelebration || stageId === 2000);

  const handleCopyCode = async () => {
    if (!claimedRecord?.code) return;
    try {
      await navigator.clipboard.writeText(claimedRecord.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div
        className={`relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border p-6 sm:p-7 text-center shadow-2xl ${
          isGrandFinale
            ? 'border-amber-400 ring-4 ring-amber-400/50'
            : milestone
            ? 'border-indigo-400 ring-4 ring-indigo-500/30'
            : 'border-emerald-400 ring-2 ring-emerald-500/25'
        }`}
      >
        {/* Top Celebration Badge */}
        <div
          className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wider mb-3 shadow-md ${
            isGrandFinale
              ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-purple-600 text-white'
              : milestone
              ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white'
              : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white'
          }`}
        >
          <Sparkles size={14} />
          <span>
            {isGrandFinale
              ? 'FINAL VICTORY · ALL 2,000 STAGES!'
              : milestone
              ? `MAJOR MILESTONE · STAGE ${milestone.milestoneStage}`
              : `CHAPTER ${celebration.completedChapter} COMPLETED`}
          </span>
        </div>

        {/* Title */}
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 mb-1">
          {milestone
            ? `${milestone.badgeIcon} ${milestone.title}`
            : `Chapter ${celebration.completedChapter} Complete!`}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          {milestone
            ? milestone.subtitle
            : `All 100 puzzles of Chapter ${celebration.completedChapter} cleared cleanly!`}
        </p>

        {/* Overall 2,000-Stage Campaign Progress */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 mb-4 text-left">
          <div className="flex items-center justify-between text-xs font-bold mb-1.5">
            <span className="text-slate-700 dark:text-slate-200">
              Campaign Progress
            </span>
            <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
              {stageId.toLocaleString()} / 2,000 ({celebration.overallProgressPct}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                isGrandFinale
                  ? 'bg-gradient-to-r from-amber-400 via-pink-500 to-purple-600'
                  : 'bg-gradient-to-r from-emerald-500 to-blue-600'
              }`}
              style={{ width: `${celebration.overallProgressPct}%` }}
            />
          </div>

          {celebration.nextChapter && celebration.nextChapterName && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">Next Chapter Preview:</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-300">
                Ch.{celebration.nextChapter}: {celebration.nextChapterName} (Higher Difficulty)
              </span>
            </div>
          )}
        </div>

        {/* Verified Major Milestone Reward Claim Panel (100, 500, 1000, 1500, 2000) */}
        {milestone && (
          <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-indigo-500/10 to-purple-500/15 border border-amber-400/60 text-left mb-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-400 text-amber-950 flex items-center justify-center shrink-0 shadow-sm">
                  <Gift size={20} />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {milestone.rewardTitle}
                  </div>
                  <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    {milestone.rewardSummary}
                  </div>
                </div>
              </div>
              <ShieldCheck size={18} className="text-emerald-500 shrink-0" />
            </div>

            {claimError && !claimedRecord && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{claimError}</span>
              </div>
            )}

            {claimedRecord ? (
              <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-emerald-500/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 size={13} /> Reward Claimed &amp; Verified
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Expires {new Date(claimedRecord.expiresAtMs).toLocaleDateString()}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <code className="font-mono text-sm font-black tracking-wider text-slate-900 dark:text-amber-300 select-all">
                    {claimedRecord.code}
                  </code>
                  <button
                    onClick={handleCopyCode}
                    className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copied ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {claimedRecord.instructions}
                </p>
              </div>
            ) : isPreviewOnly ? (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs font-semibold text-amber-800 dark:text-amber-200 text-center">
                Admin Preview Mode · Real reward claims require clearing Stage {milestone.milestoneStage} cleanly on a linked account.
              </div>
            ) : (
              <button
                onClick={() => onClaimMilestone(milestone.milestoneStage)}
                disabled={isClaiming}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Award size={18} />
                <span>
                  {isClaiming
                    ? 'Verifying Milestone & Generating Code...'
                    : `Claim Reward (+${milestone.bonusCoins.toLocaleString()} Coins & Code)`}
                </span>
              </button>
            )}
          </div>
        )}

        <button
          onClick={onContinue}
          className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>
            {celebration.nextChapter
              ? `Continue to Chapter ${celebration.nextChapter} (Stage ${stageId + 1})`
              : 'Continue to Home Dashboard'}
          </span>
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  );
};
