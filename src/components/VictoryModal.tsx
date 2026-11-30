import React, { useEffect, useRef, useState } from 'react';
import { Star, RotateCcw, ArrowRight, Heart, Sparkles, Gift, Play } from 'lucide-react';
import { generateStageCompletionFeedback, generateDefeatFeedback } from '../services/motivationalMessages';
import { sound } from '../services/sound';
import defeatClashImg from '../assets/images/snake_bite_clash_1794177603279.jpg';

interface VictoryModalProps {
  isOpen: boolean;
  won: boolean;
  stageId: number;
  stageName: string;
  score: number;
  stars: number;
  timeSec: number;
  parTimeSec: number;
  mistakes: number;
  hintsUsed: number;
  arrowsRemaining: number;
  totalArrows: number;
  livesRemaining: number;
  maxCombo: number;
  isNewHighRecord: boolean;
  hasNextStage: boolean;
  onNextStage: () => void;
  onRestart: () => void;
  onContinueWithAd?: () => void;
  onOpenScorecard: () => void;
  onMainMenu?: () => void;
  onAddCoins?: (amount: number) => void;
  wonByPrincess?: boolean;
  isQueenStage?: boolean;
  queenBonusCoins?: number;
  preCreditedHeartCoins?: boolean;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  isOpen,
  won,
  stageId,
  stageName,
  score,
  stars,
  timeSec,
  parTimeSec: _parTimeSec,
  mistakes,
  hintsUsed: _hintsUsed,
  arrowsRemaining,
  totalArrows,
  livesRemaining,
  maxCombo,
  isNewHighRecord: _isNewHighRecord,
  hasNextStage,
  onNextStage,
  onRestart,
  onContinueWithAd,
  onOpenScorecard,
  onMainMenu,
  onAddCoins,
  wonByPrincess = false,
  isQueenStage = false,
  queenBonusCoins = 0,
  preCreditedHeartCoins = false
}) => {
  // Choreographed step sequence (0.0s -> 0.35s -> 0.85s -> 1.45s -> 1.95s)
  const [seqStep, setSeqStep] = useState<number>(0);
  const [visibleStars, setVisibleStars] = useState<number>(0);
  const [animatedScore, setAnimatedScore] = useState<number>(0);
  const [convertedHeartCount, setConvertedHeartCount] = useState<number>(0);
  const [chestOpened, setChestOpened] = useState<boolean>(false);

  // Stabilize callback & guard one-shot coin/score animation so parent coin state updates NEVER re-trigger the effect!
  const onAddCoinsRef = useRef(onAddCoins);
  useEffect(() => {
    onAddCoinsRef.current = onAddCoins;
  }, [onAddCoins]);

  const sequenceStartedKeyRef = useRef<string | null>(null);
  const isFlawless = won && mistakes === 0;
  const isQueenVictory = won && (isQueenStage || stageId % 10 === 0);

  useEffect(() => {
    if (!isOpen) {
      sequenceStartedKeyRef.current = null;
      setSeqStep(0);
      setVisibleStars(0);
      setAnimatedScore(0);
      setConvertedHeartCount(0);
      setChestOpened(false);
      return;
    }

    if (!won) return;

    const runKey = `${stageId}:${score}:${stars}:${livesRemaining}:${isQueenStage}`;
    if (sequenceStartedKeyRef.current === runKey) {
      return;
    }
    sequenceStartedKeyRef.current = runKey;

    const timeoutIds: number[] = [];
    const intervalIds: number[] = [];

    // 0.0s: Initial flash/confetti start
    setSeqStep(0);
    setVisibleStars(0);
    setAnimatedScore(0);
    setConvertedHeartCount(0);

    // 0.35s: Stars pop in one-by-one with rising chord (do, re, mi)
    const starTimer = window.setTimeout(() => {
      setSeqStep(1);
      for (let s = 1; s <= stars; s++) {
        const subId = window.setTimeout(() => {
          setVisibleStars(s);
          sound.playStarPop(s - 1);
          sound.haptic(20);
        }, (s - 1) * 160);
        timeoutIds.push(subId);
      }
    }, 350);
    timeoutIds.push(starTimer);

    // 0.85s: Score counts up smoothly once and locks at exact final score
    const scoreTimer = window.setTimeout(() => {
      setSeqStep(2);
      const targetScore = score;
      const steps = 15;
      let curStep = 0;
      const scoreInterval = window.setInterval(() => {
        curStep++;
        if (curStep >= steps) {
          window.clearInterval(scoreInterval);
          setAnimatedScore(targetScore);
          return;
        }
        const current = Math.round((curStep / steps) * targetScore);
        setAnimatedScore(current);
        sound.playScoreTick();
      }, 32);
      intervalIds.push(scoreInterval);
    }, 850);
    timeoutIds.push(scoreTimer);

    // 1.45s: Remaining hearts convert to coins (5 coins each) without causing loop re-runs
    const heartTimer = window.setTimeout(() => {
      setSeqStep(3);
      for (let h = 1; h <= livesRemaining; h++) {
        const heartSubId = window.setTimeout(() => {
          setConvertedHeartCount(h);
          sound.playHeartToCoin(h - 1);
          sound.haptic(15);
          if (!preCreditedHeartCoins && onAddCoinsRef.current) onAddCoinsRef.current(5);
        }, (h - 1) * 200);
        timeoutIds.push(heartSubId);
      }
    }, 1450);
    timeoutIds.push(heartTimer);

    // 2.05s: "Advance Stage" button finalizes in glowing ready state
    const buttonTimer = window.setTimeout(() => {
      setAnimatedScore(score);
      setVisibleStars(stars);
      setSeqStep(4);
    }, 2050);
    timeoutIds.push(buttonTimer);

    return () => {
      timeoutIds.forEach((id) => window.clearTimeout(id));
      intervalIds.forEach((id) => window.clearInterval(id));
    };
  }, [isOpen, won, stageId, score, stars, livesRemaining, isQueenStage, preCreditedHeartCoins]);

  if (!isOpen) return null;

  // Generate dynamic motivational messages based on player's actual performance
  const completionFeedback = won
    ? generateStageCompletionFeedback(stageId, timeSec, totalArrows, livesRemaining, isQueenVictory)
    : null;

  const defeatFeedback = !won
    ? generateDefeatFeedback(stageId, arrowsRemaining, totalArrows)
    : null;

  const handleOpenChest = () => {
    if (chestOpened) return;
    setChestOpened(true);
    sound.playCoinDing(5);
    sound.haptic([30, 20, 30]);
    if (onAddCoinsRef.current) onAddCoinsRef.current(25);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in">
      <div
        className={`relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border p-6 sm:p-7 text-center transition-all duration-300 shadow-2xl ${
          isQueenVictory
            ? 'border-amber-400 ring-4 ring-amber-400/40'
            : isFlawless
            ? 'border-amber-400 ring-4 ring-amber-400/30'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        {won && completionFeedback ? (
          <>
            {/* Queen Milestone Banner or Flawless Level Banner */}
            {isQueenVictory ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 via-pink-500 to-rose-500 text-white font-black text-xs uppercase tracking-wider mb-2 shadow-md">
                <Sparkles size={13} className="fill-white" />
                <span>ROYAL QUEEN MILESTONE · HIGH REWARD!</span>
              </div>
            ) : (
              isFlawless && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 text-amber-950 font-black text-xs uppercase tracking-wider mb-2 shadow-md animate-bounce">
                  <Sparkles size={13} className="fill-amber-950" />
                  <span>FLAWLESS RUN · 0 BLOCKS!</span>
                </div>
              )
            )}

            {/* Stars popping in sequence (0.35s) */}
            <div className="flex items-center justify-center gap-1.5 mb-2 text-amber-400">
              {Array.from({ length: 3 }).map((_, i) => (
                <Star
                  key={i}
                  size={32}
                  className={`transition-all duration-300 ${
                    i < visibleStars
                      ? 'fill-amber-400 text-amber-400 scale-110 drop-shadow-md'
                      : 'text-slate-300 dark:text-slate-700 scale-90 opacity-40'
                  }`}
                />
              ))}
            </div>

            {/* Title */}
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mb-0.5">
              {isQueenVictory
                ? '👑 Royal Queen Rescued!'
                : wonByPrincess
                ? '👑 Princess Rescued!'
                : `Stage ${stageId} Completed!`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              {stageName}
            </p>
            {(wonByPrincess || isQueenVictory) && (
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-[11px] font-bold mb-3 border ${
                  isQueenVictory
                    ? 'bg-amber-500/15 border-amber-400/60 text-amber-700 dark:text-amber-300'
                    : 'bg-pink-500/15 border-pink-400/50 text-pink-700 dark:text-pink-300'
                }`}
              >
                <span>
                  {isQueenVictory ? 'Giant Royal Queen Freed' : 'White Princess Freed'} · Cleared{' '}
                  {Math.max(1, totalArrows - arrowsRemaining)} of {totalArrows} snakes
                </span>
              </div>
            )}

            {/* Queen High Reward Banner */}
            {isQueenVictory && (
              <div className="mb-3 p-2.5 rounded-xl bg-gradient-to-r from-amber-500/20 via-pink-500/15 to-yellow-500/20 border border-amber-400/60 flex items-center justify-between text-left">
                <div>
                  <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                    👑 Queen High Treasury Reward
                  </div>
                  <div className="text-[11px] text-amber-800/90 dark:text-amber-300/90">
                    Every 10th Stage Boss Victory Bonus
                  </div>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-xs font-black">
                  <span className="px-2 py-1 rounded-lg bg-amber-400 text-amber-950 shadow-xs">
                    +2,500 pts
                  </span>
                  {queenBonusCoins > 0 && (
                    <span className="px-2 py-1 rounded-lg bg-pink-500 text-white shadow-xs">
                      +{queenBonusCoins}¢
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Score & Best Combo Bonus Clustered */}
            <div className="flex items-center justify-center gap-4 mb-3.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-bold uppercase text-slate-400">Score</span>
                <span className="font-mono text-base font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
                  {animatedScore.toLocaleString()}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-bold uppercase text-slate-400">Best Combo</span>
                <span className="font-mono text-base font-extrabold text-amber-600 dark:text-amber-400">
                  {maxCombo > 1 ? `x${maxCombo}` : 'x1'}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-bold uppercase text-slate-400">Time</span>
                <span className="font-mono text-base font-bold text-slate-800 dark:text-slate-200">
                  {timeSec}s
                </span>
              </div>
            </div>

            {/* Hearts to Coins conversion sequence (1.6s) */}
            <div className="mb-3.5 p-3 rounded-xl bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-amber-500/10 border border-amber-300 dark:border-amber-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-left">
                <Heart size={16} className="fill-rose-500 text-rose-500" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Hearts to Coins (+5¢ each):
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                {Array.from({ length: livesRemaining }).map((_, i) => (
                  <span
                    key={i}
                    className={`px-1.5 py-0.5 rounded transition-all duration-200 ${
                      i < convertedHeartCount
                        ? 'bg-amber-400 text-amber-950 scale-110 shadow-sm animate-pulse'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                    }`}
                  >
                    🪙 +5
                  </span>
                ))}
              </div>
            </div>

            {/* Flawless Mystery Chest (if 0 mistakes) */}
            {isFlawless && (
              <div className="mb-3.5 p-3 rounded-xl bg-gradient-to-r from-amber-500/20 to-yellow-500/20 border border-amber-400 flex items-center justify-between">
                <div className="flex items-center gap-2 text-left">
                  <Gift size={18} className="text-amber-500 animate-bounce" />
                  <div>
                    <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Flawless Mystery Chest!
                    </div>
                    <div className="text-[10px] text-amber-700 dark:text-amber-300">
                      Zero blocked taps bonus reward
                    </div>
                  </div>
                </div>
                <button
                  onClick={handleOpenChest}
                  disabled={chestOpened}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black shadow-sm transition-transform cursor-pointer ${
                    chestOpened
                      ? 'bg-emerald-600 text-white'
                      : 'bg-gradient-to-r from-amber-500 to-yellow-400 text-amber-950 hover:scale-105 active:scale-95'
                  }`}
                >
                  {chestOpened ? 'Opened (+25¢)!' : 'Claim +25¢'}
                </button>
              </div>
            )}

            {/* Motivational Quote Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-2.5 mb-4 text-xs italic text-slate-600 dark:text-slate-300 leading-relaxed">
              "{completionFeedback.quote}"
            </div>

            {/* Sequential Bouncy "Next Level" Button (2.2s) */}
            <div className="flex flex-col gap-2">
              {hasNextStage ? (
                <button
                  onClick={onNextStage}
                  className={`w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:to-indigo-800 text-white font-bold text-sm shadow-lg shadow-blue-500/20 cursor-pointer transition-all duration-300 ${
                    seqStep >= 4 ? 'scale-100 animate-pulse' : 'scale-95 opacity-90'
                  }`}
                >
                  <span>Advance to Stage {stageId + 1}</span>
                  <ArrowRight size={17} />
                </button>
              ) : (
                <button
                  onClick={onRestart}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-all shadow-md cursor-pointer"
                >
                  <span>Replay Stage</span>
                  <RotateCcw size={16} />
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={onRestart}
                  className="flex-1 min-h-[44px] py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Retry Stage
                </button>
                <button
                  onClick={onOpenScorecard}
                  className="flex-1 min-h-[44px] py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-blue-600 dark:text-blue-400 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Scorecard
                </button>
                {onMainMenu && (
                  <button
                    onClick={onMainMenu}
                    className="flex-1 min-h-[44px] py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Home
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          /* Fast Defeat (< 1s retry with progress message) */
          defeatFeedback && (
            <>
              <div className="w-16 h-16 mx-auto rounded-2xl overflow-hidden border border-rose-500/40 shadow-lg mb-2">
                <img
                  src={defeatClashImg}
                  alt="Venom Clash"
                  className="w-full h-full object-cover"
                />
              </div>

              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mb-1">
                Try Again!
              </h2>
              {/* Informative Progress e.g. "Cleared 8 of 11 snakes" */}
              <div className="inline-block px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold mb-3 border border-slate-200 dark:border-slate-700">
                Cleared {totalArrows - arrowsRemaining} of {totalArrows} snakes
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                {defeatFeedback.summary}
              </p>

              {/* Motivational Tip Card */}
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 p-3 mb-3 text-left">
                <span className="font-bold text-xs text-amber-900 dark:text-amber-300 block mb-0.5">
                  Mindset & Strategy:
                </span>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  "{defeatFeedback.tip}"
                </p>
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-2.5">
                {onContinueWithAd && (
                  <button
                    onClick={onContinueWithAd}
                    className="w-full flex items-center justify-between p-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold text-sm transition-all shadow-md cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                        <Play size={16} className="fill-white" />
                      </div>
                      <div>
                        <div className="text-xs font-bold leading-tight">Continue Playing</div>
                        <div className="text-[11px] font-normal text-white/80">
                          Watch Ad · Resume exact state with 3 Lives &amp; Full Timer
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 uppercase font-mono font-bold tracking-wider">
                      AD
                    </span>
                  </button>
                )}

                <button
                  onClick={onRestart}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs hover:bg-slate-800 dark:hover:bg-white transition-all shadow-md cursor-pointer"
                >
                  <RotateCcw size={14} />
                  <span>Instant Retry Stage {stageId} (3 Lives)</span>
                </button>

                <div className="flex items-center justify-center gap-4 pt-1">
                  <button
                    onClick={onOpenScorecard}
                    className="min-h-[40px] px-2 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors cursor-pointer font-semibold"
                  >
                    Career Scorecard
                  </button>
                  {onMainMenu && (
                    <button
                      onClick={onMainMenu}
                      className="min-h-[40px] px-2 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors cursor-pointer font-semibold"
                    >
                      Main Menu
                    </button>
                  )}
                </div>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
};
