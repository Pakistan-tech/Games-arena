import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Sparkles,
  CheckCircle2,
  FastForward,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  Gift
} from 'lucide-react';
import adBannerImg from '../assets/images/black_snake_maze_1794178833431.jpg';
import { RewardedAssistType } from '../types/game';
import {
  REWARDED_ASSIST_CATALOG,
  REWARDED_ASSIST_PROMPT_COPY,
  claimAdOfferNonceOnce
} from '../services/strategyEngine';

interface AdModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  mode?: 'rewarded' | 'interstitial';
  rewardType?: RewardedAssistType;
  adOfferNonce: string;
  simulateAdFailure?: boolean;
  onAdCompleted: (rewardType?: RewardedAssistType, nonce?: string) => void;
  onAdFailed?: () => void;
  onCancel: () => void;
}

type AdLoadStatus = 'loading' | 'playing' | 'ready' | 'failed';

export const AdModal: React.FC<AdModalProps> = ({
  isOpen,
  isAdmin,
  mode = 'rewarded',
  rewardType = 'continue_run',
  adOfferNonce,
  simulateAdFailure = false,
  onAdCompleted,
  onAdFailed,
  onCancel
}) => {
  const isInterstitial = mode === 'interstitial';
  const totalSeconds = isInterstitial ? 3 : 5;

  const [status, setStatus] = useState<AdLoadStatus>('loading');
  const [secondsLeft, setSecondsLeft] = useState<number>(totalSeconds);
  const [attemptSeed, setAttemptSeed] = useState<number>(0);
  const completedNonceRef = useRef<string | null>(null);
  const failedReportedRef = useRef<number>(-1);

  const assistInfo = REWARDED_ASSIST_CATALOG[rewardType] || REWARDED_ASSIST_CATALOG.continue_run;

  useEffect(() => {
    if (!isOpen) {
      setStatus('loading');
      setSecondsLeft(totalSeconds);
      completedNonceRef.current = null;
      failedReportedRef.current = -1;
      return;
    }

    setStatus('loading');
    setSecondsLeft(totalSeconds);
    completedNonceRef.current = null;

    let countdownTimer: number | undefined;
    const loadTimer = window.setTimeout(() => {
      if (simulateAdFailure) {
        setStatus('failed');
        if (failedReportedRef.current !== attemptSeed) {
          failedReportedRef.current = attemptSeed;
          onAdFailed?.();
        }
        return;
      }

      setStatus('playing');
      countdownTimer = window.setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            if (countdownTimer) clearInterval(countdownTimer);
            setStatus('ready');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }, 320);

    return () => {
      clearTimeout(loadTimer);
      if (countdownTimer) clearInterval(countdownTimer);
    };
  }, [isOpen, totalSeconds, simulateAdFailure, attemptSeed, adOfferNonce, onAdFailed]);

  if (!isOpen) return null;

  const handleClaimOnce = () => {
    if (!adOfferNonce) return;
    if (completedNonceRef.current === adOfferNonce) return;
    if (!claimAdOfferNonceOnce(adOfferNonce)) return;
    completedNonceRef.current = adOfferNonce;
    onAdCompleted(isInterstitial ? undefined : rewardType, adOfferNonce);
  };

  const progressPercent =
    status === 'loading'
      ? 5
      : status === 'ready'
      ? 100
      : Math.min(100, ((totalSeconds - secondsLeft) / totalSeconds) * 100);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-7 text-center overflow-hidden transition-colors">
        {/* Top Ad Sponsor Header */}
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-400">
          <div className="flex items-center gap-1.5 font-medium">
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold text-[10px]">
              {isInterstitial ? 'BREAK' : 'REWARDED AD'}
            </span>
            <span>{isInterstitial ? 'Brief Stage Intermission' : 'Optional Assistance Partner'}</span>
          </div>

          {/* Admin Instant Skip */}
          {isAdmin && status !== 'ready' && status !== 'failed' && (
            <button
              onClick={handleClaimOnce}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <FastForward size={12} />
              <span>Skip (Admin)</span>
            </button>
          )}
        </div>

        {/* Rewarded Prompt & Single-Benefit Pill */}
        {!isInterstitial ? (
          <div className="mb-3 text-left p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug mb-1.5">
              {REWARDED_ASSIST_PROMPT_COPY}
            </p>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-extrabold">
              <Gift size={12} />
              <span>Single Reward: {assistInfo.title} ({assistInfo.rewardBadge})</span>
            </div>
          </div>
        ) : (
          <div className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Enjoy a short break before your next Snakes Puzzle stage!
          </div>
        )}

        {/* Ad Video Preview Simulator / Error Fallback */}
        {status === 'failed' ? (
          <div className="h-44 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col items-center justify-center p-4 text-center mb-4">
            <AlertCircle size={32} className="text-rose-500 mb-2" />
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Advertisement Unavailable
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-xs">
              We could not load a sponsored video right now. No lives or progress were lost.
            </p>
          </div>
        ) : (
          <div className="relative h-40 rounded-xl overflow-hidden flex flex-col items-center justify-center p-4 text-white shadow-inner mb-4">
            <img
              src={adBannerImg}
              alt="Sponsored Preview"
              className="absolute inset-0 w-full h-full object-cover brightness-75"
            />
            <div className="absolute inset-0 bg-black/45 backdrop-blur-[1px]" />

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-10 h-10 rounded-full bg-slate-800/80 border border-amber-500/50 flex items-center justify-center mb-1.5 animate-pulse">
                <Sparkles size={20} className="text-amber-400" />
              </div>
              <h4 className="font-bold text-sm sm:text-base tracking-wide text-white drop-shadow-md">
                {isInterstitial ? 'Snakes Puzzle Odyssey' : 'Black Serpent Labyrinth'}
              </h4>
              <p className="text-[11px] text-emerald-100 mt-0.5 max-w-[260px] drop-shadow-sm">
                {status === 'loading'
                  ? 'Connecting to sponsored partner...'
                  : 'Sharpen your spatial strategy across 2,000 handcrafted stages.'}
              </p>
            </div>

            <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-[11px] font-mono font-bold text-white flex items-center gap-1.5">
              {status === 'loading' ? (
                <span>Loading...</span>
              ) : status !== 'ready' ? (
                <span>{isInterstitial ? `Continue in ${secondsLeft}s` : `Reward in ${secondsLeft}s`}</span>
              ) : (
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 size={12} /> Ready
                </span>
              )}
            </div>
          </div>
        )}

        {/* Progress bar */}
        {status !== 'failed' && (
          <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mb-4">
            <div
              className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}

        {/* Action Buttons */}
        {status === 'failed' ? (
          <div className="flex flex-col gap-2">
            <button
              onClick={() => setAttemptSeed((s) => s + 1)}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw size={15} />
              <span>Retry Advertisement</span>
            </button>
            <button
              onClick={onCancel}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Continue Without Watching
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {status === 'ready' ? (
              <button
                onClick={handleClaimOnce}
                className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {isInterstitial ? <ArrowRight size={16} /> : <Play size={16} className="fill-white" />}
                <span>
                  {isInterstitial
                    ? 'Continue to Next Stage'
                    : `Claim ${assistInfo.title} (${assistInfo.rewardBadge})`}
                </span>
              </button>
            ) : (
              <button
                disabled
                className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 font-semibold text-sm cursor-not-allowed"
              >
                {status === 'loading'
                  ? 'Loading advertisement...'
                  : isInterstitial
                  ? `Next stage ready in ${secondsLeft}s...`
                  : `Unlocks ${assistInfo.shortLabel} in ${secondsLeft}s...`}
              </button>
            )}

            <button
              onClick={onCancel}
              className="min-h-[38px] py-1.5 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer font-medium"
            >
              {isInterstitial ? 'Skip Intermission' : 'No Thanks, Continue Without Ad'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
