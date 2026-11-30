import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { Heart, Clock, Zap, Lightbulb, RotateCcw, Pause, Play, ZoomIn, ZoomOut, Trophy, AlertTriangle, Bomb, Snowflake, Menu, Tv, Compass } from 'lucide-react';
import { BombType } from '../types/game';
import { BOMB_CONFIGS, COMBO_WINDOW_MS, getComboRemainingMs } from '../services/bombEngine';
import { getStageClockSnapshot, subscribeStageClock } from '../services/stageClockStore';
import { BombArtwork } from './BombArtwork';

export interface BombSecuredNotice {
  id: number;
  bombType: BombType;
  title: string;
  subtitle: string;
}

interface HUDProps {
  lives: number;
  maxLives: number;
  arrowsRemaining: number;
  totalArrows: number;
  totalStageTime: number;
  timeAlertLevel: 'normal' | 'warning' | 'critical';
  score: number;
  coins: number;
  isCoinBouncing?: boolean;
  praiseText?: string | null;
  bombSecuredNotice?: BombSecuredNotice | null;
  frostBonusActive?: boolean;
  isComboCracking?: boolean;
  isCrackedHeart?: boolean;
  rainbowModeActive?: boolean;
  blockedNotice?: string | null;
  combo: number;
  comboLastClearMs: number | null;
  getPlayClockMs: () => number;
  isPausedOrModal: boolean;
  awardedMilestones?: number[];
  activeBombCarriersCount?: number;
  hintsRemaining: number;
  onUseHint: () => void;
  onRestart: () => void;
  isPaused: boolean;
  onTogglePause: () => void;
  onOpenPauseMenu?: () => void;
  zoomLevel: number;
  onZoomChange: (zoom: number) => void;
  onOpenScorecard: () => void;
  onOpenBrainTraining?: () => void;
  hasPrincess?: boolean;
  isPrincessFree?: boolean;
  isQueenStage?: boolean;
  difficultyLabel?: string;
  chapterLabel?: string;
  strategicAssistActive?: boolean;
  onOpenAssist?: () => void;
}

const formatTimeMinutes = (sec: number) => {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${mins}:${s < 10 ? '0' : ''}${s}`;
};

const StageEmergencyBanner: React.FC<{ lives: number }> = ({ lives }) => {
  const { timeLeft, totalStageTime } = useSyncExternalStore(
    subscribeStageClock,
    getStageClockSnapshot
  );
  const timeRatio = totalStageTime > 0 ? timeLeft / totalStageTime : 1;
  const isTimeWarning = timeRatio <= 0.20 && timeLeft > 0;
  const isTimeCritical = (timeRatio <= 0.10 || timeLeft <= 10) && timeLeft > 0;
  const isLivesEmergency = lives === 1;

  if (!isTimeWarning && !isLivesEmergency) return null;

  return (
    <div className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-300 ${
      isTimeCritical && isLivesEmergency
        ? 'bg-rose-600 text-white border-2 border-rose-400 shadow-lg shadow-rose-600/30 animate-pulse'
        : isTimeCritical
        ? 'bg-rose-500/20 border border-rose-500 text-rose-700 dark:text-rose-300 animate-pulse shadow-md'
        : isTimeWarning
        ? 'bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 animate-pulse'
        : 'bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 animate-pulse'
    }`}>
      <div className="flex items-center gap-2">
        <AlertTriangle size={16} className={`shrink-0 ${
          isTimeCritical ? 'text-rose-400 animate-bounce' : 'text-amber-500'
        }`} />
        <div>
          {isTimeCritical && isLivesEmergency ? (
            <span>CRITICAL DANGER: 1 Life Remaining &amp; Only {timeLeft.toFixed(1)}s Left!</span>
          ) : isTimeCritical ? (
            <span>CRITICAL TIME ALERT: Only {timeLeft.toFixed(1)}s Remaining! Clear open paths immediately!</span>
          ) : isTimeWarning ? (
            <span>EMERGENCY TIME WARNING: {timeLeft.toFixed(1)}s Remaining! Look for rapid exit angles.</span>
          ) : (
            <span>EMERGENCY WARNING: 1 Life Remaining! Scan carefully or trigger a Bomb Snake.</span>
          )}
        </div>
      </div>
      <span className="text-[10px] uppercase font-mono tracking-wider opacity-90 hidden sm:inline ml-2 whitespace-nowrap">
        {isTimeCritical ? 'ACT NOW' : 'SCAN CAREFULLY'}
      </span>
    </div>
  );
};

const StageCountdownBadge: React.FC<{ frostBonusActive: boolean }> = ({ frostBonusActive }) => {
  const { timeLeft, totalStageTime } = useSyncExternalStore(
    subscribeStageClock,
    getStageClockSnapshot
  );
  const timeRatio = totalStageTime > 0 ? timeLeft / totalStageTime : 1;
  const isTimeWarning = timeRatio <= 0.20 && timeLeft > 0;
  const isTimeCritical = (timeRatio <= 0.10 || timeLeft <= 10) && timeLeft > 0;

  return (
    <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${
      frostBonusActive
        ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-700 dark:text-cyan-300 ring-2 ring-cyan-400/40'
        : isTimeCritical
        ? 'bg-rose-500/20 border border-rose-500 text-rose-600 dark:text-rose-400 animate-pulse'
        : isTimeWarning
        ? 'bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-400'
        : 'bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800'
    }`}>
      {frostBonusActive ? (
        <Snowflake size={14} className="text-cyan-500 animate-spin" />
      ) : (
        <Clock size={14} className={
          isTimeCritical
            ? 'text-rose-600 dark:text-rose-400 animate-spin'
            : isTimeWarning
            ? 'text-amber-500'
            : 'text-blue-500'
        } />
      )}
      <div className="flex items-baseline gap-1 font-mono tabular-nums">
        <span className={`text-sm sm:text-base font-bold ${
          frostBonusActive
            ? 'text-cyan-700 dark:text-cyan-300 font-extrabold'
            : isTimeCritical
            ? 'text-rose-600 dark:text-rose-400 font-extrabold'
            : isTimeWarning
            ? 'text-amber-600 dark:text-amber-400 font-bold'
            : 'text-slate-900 dark:text-slate-100'
        }`}>
          {timeLeft.toFixed(1)}s
        </span>
        {frostBonusActive ? (
          <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-300 uppercase">
            +6s FROST
          </span>
        ) : (
          <span className="text-[11px] text-slate-400 font-normal hidden sm:inline">
            ({formatTimeMinutes(timeLeft)} / {totalStageTime.toFixed(1)}s)
          </span>
        )}
      </div>
    </div>
  );
};

const ComboTimerWidget: React.FC<{
  combo: number;
  comboLastClearMs: number | null;
  getPlayClockMs: () => number;
  isPausedOrModal: boolean;
  isComboCracking: boolean;
}> = ({ combo, comboLastClearMs, getPlayClockMs, isPausedOrModal, isComboCracking }) => {
  const barRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const applyVisual = (remMs: number) => {
      const frac = combo > 0 ? Math.max(0, Math.min(1, remMs / COMBO_WINDOW_MS)) : 0;
      if (barRef.current) {
        barRef.current.style.transform = `scaleY(${frac.toFixed(4)})`;
        const nextColor =
          frac <= 0.3
            ? 'bg-rose-500 animate-pulse shadow-[0_0_8px_rgba(244,63,94,0.8)]'
            : frac <= 0.6
            ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.6)]'
            : 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]';
        barRef.current.className = `absolute inset-x-0 bottom-0 h-full w-full ${nextColor}`;
      }
      if (textRef.current) {
        textRef.current.textContent = combo > 0 ? `${(remMs / 1000).toFixed(1)}s window` : '3.0s rule';
        textRef.current.className = `text-[9px] tabular-nums mt-0.5 ${
          combo >= 5
            ? 'text-white/90'
            : combo > 0 && frac <= 0.3
            ? 'text-rose-600 dark:text-rose-400 font-bold'
            : 'opacity-75'
        }`;
      }
      if (progressRef.current) {
        progressRef.current.setAttribute('aria-valuenow', String(Math.round(remMs)));
      }
    };

    if (combo <= 0) {
      applyVisual(0);
      return;
    }

    const initialRem = getComboRemainingMs(
      { combo, lastClearMs: comboLastClearMs, inventory: [], awardedMilestones: [] },
      getPlayClockMs(),
      COMBO_WINDOW_MS
    );
    applyVisual(initialRem);

    if (isPausedOrModal) return;

    let rafId = 0;
    const tick = () => {
      const rem = getComboRemainingMs(
        { combo, lastClearMs: comboLastClearMs, inventory: [], awardedMilestones: [] },
        getPlayClockMs(),
        COMBO_WINDOW_MS
      );
      applyVisual(rem);
      if (rem > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [combo, comboLastClearMs, getPlayClockMs, isPausedOrModal]);

  return (
    <div
      className="flex items-center gap-1.5 select-none"
      title="Clear another snake within 3.0s to build your combo! Bomb explosions preserve your combo."
    >
      {/* Combo Readout Pill */}
      <div
        className={`relative flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono text-xs font-bold tracking-tight shadow-sm transition-colors ${
          isComboCracking
            ? 'glass-cracking bg-rose-500 text-white'
            : combo >= 15
            ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white ring-2 ring-sky-400/50'
            : combo >= 10
            ? 'bg-gradient-to-r from-rose-500 to-red-600 text-white ring-2 ring-rose-400/50'
            : combo >= 5
            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white ring-2 ring-amber-400/40'
            : combo > 0
            ? 'bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300'
            : 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
        }`}
      >
        <Zap size={13} className={combo >= 5 ? 'fill-white' : 'text-amber-500'} />
        <div className="flex flex-col leading-none">
          <span className="tabular-nums font-extrabold">{combo}x COMBO</span>
          <span ref={textRef} className="text-[9px] tabular-nums mt-0.5 opacity-75">
            {combo > 0 ? '3.0s window' : '3.0s rule'}
          </span>
        </div>
      </div>

      {/* Dedicated Vertical Combo Timer Bar (Drains TOP TO BOTTOM via GPU scaleY ref) */}
      <div
        ref={progressRef}
        className="relative w-3 h-9 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 overflow-hidden shadow-inner"
        role="progressbar"
        aria-label="Combo timer remaining"
        aria-valuemin={0}
        aria-valuemax={COMBO_WINDOW_MS}
        aria-valuenow={0}
      >
        <div
          ref={barRef}
          className="absolute inset-x-0 bottom-0 h-full w-full bg-emerald-500"
          style={{
            transformOrigin: 'bottom center',
            transform: 'scaleY(0)',
            willChange: 'transform'
          }}
        />
      </div>
    </div>
  );
};

const HUDInner: React.FC<HUDProps> = ({
  lives,
  maxLives,
  arrowsRemaining,
  totalArrows,
  timeAlertLevel,
  score,
  coins,
  isCoinBouncing = false,
  praiseText = null,
  bombSecuredNotice = null,
  frostBonusActive = false,
  isComboCracking = false,
  isCrackedHeart = false,
  rainbowModeActive = false,
  blockedNotice = null,
  combo,
  comboLastClearMs,
  getPlayClockMs,
  isPausedOrModal,
  awardedMilestones = [],
  activeBombCarriersCount = 0,
  hintsRemaining,
  onUseHint,
  onRestart,
  isPaused,
  onTogglePause,
  onOpenPauseMenu,
  zoomLevel,
  onZoomChange,
  onOpenScorecard,
  onOpenBrainTraining,
  hasPrincess = false,
  isPrincessFree = false,
  isQueenStage = false,
  difficultyLabel,
  chapterLabel,
  strategicAssistActive = false,
  onOpenAssist
}) => {
  const isTimeCritical = timeAlertLevel === 'critical';
  const isTimeWarning = timeAlertLevel !== 'normal';
  const isLivesEmergency = lives === 1;

  // Next milestone computation
  const nextMilestone = combo < 5 ? 5 : combo < 10 ? 10 : combo < 15 ? 15 : null;
  const milestonePct = Math.min(100, Math.round((combo / 15) * 100));

  return (
    <div className="w-full flex flex-col gap-2 mb-2.5">
      {/* Escalating Emergency Warning Banners */}
      <StageEmergencyBanner lives={lives} />

      {/* Top HUD bar with tabular metrics */}
      <div className={`flex flex-wrap items-center justify-between gap-2.5 p-2.5 sm:px-4 sm:py-2.5 rounded-xl bg-white dark:bg-slate-900 border transition-all ${
        isTimeCritical
          ? 'border-rose-500 shadow-rose-500/20 shadow-md ring-1 ring-rose-500/40'
          : isTimeWarning || isLivesEmergency
          ? 'border-amber-400/60 shadow-amber-500/10 shadow-sm'
          : 'border-slate-200 dark:border-slate-800 shadow-sm'
      }`}>
        {/* 3-Life Container Display */}
        <div className="flex items-center gap-1.5 min-w-[92px]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Lives</span>
          <div className="flex items-center gap-1">
            {Array.from({ length: maxLives }).map((_, i) => {
              const isCrackTarget = isCrackedHeart && i === lives;
              return (
                <div key={i} className={`relative transition-all duration-200 ${isCrackTarget ? 'animate-bounce' : ''}`}>
                  <Heart
                    size={17}
                    className={`transition-all duration-200 ${
                      i < lives
                        ? 'fill-rose-500 text-rose-500 scale-100 drop-shadow-sm'
                        : isCrackTarget
                        ? 'fill-rose-400 text-rose-600 scale-110 drop-shadow-md'
                        : 'fill-slate-200 dark:fill-slate-800 text-slate-300 dark:text-slate-700 scale-90 opacity-60'
                    }`}
                  />
                  {isCrackTarget && (
                    <span className="absolute -top-1 -right-1 text-[10px] animate-ping text-rose-500">💔</span>
                  )}
                </div>
              );
            })}
          </div>
          <span className={`text-xs font-mono font-bold tabular-nums ${
            isLivesEmergency ? 'text-rose-600 dark:text-rose-400 font-extrabold animate-pulse' : 'text-slate-700 dark:text-slate-300'
          }`}>
            ({lives}/{maxLives})
          </span>
        </div>

        {/* Snakes Remaining & Princess Win Goal */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Snakes</span>
            <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {arrowsRemaining} <span className="text-xs font-normal text-slate-400">/ {totalArrows}</span>
            </span>
          </div>

          {hasPrincess && (
            <div
              className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-extrabold transition-all ${
                isQueenStage
                  ? isPrincessFree
                    ? 'bg-gradient-to-r from-amber-500 to-pink-500 text-white border-amber-300 shadow-md shadow-amber-500/30 animate-pulse'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-400/50'
                  : isPrincessFree
                  ? 'bg-pink-500 text-white border-pink-400 shadow-md shadow-pink-500/30 animate-pulse'
                  : 'bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-400/40'
              }`}
              title={
                isQueenStage
                  ? 'Free the Giant Royal Queen Snake in the center for +2,500 pts & +50¢ High Reward!'
                  : 'Free the White Princess Snake in the center to win the level!'
              }
            >
              <span>{isQueenStage ? '👑✨' : '👑'}</span>
              <span className="whitespace-nowrap">
                {isQueenStage
                  ? isPrincessFree
                    ? 'Tap Queen to Win! (+50¢)'
                    : 'Free Royal Queen (+50¢)'
                  : isPrincessFree
                  ? 'Tap Princess to Win!'
                  : 'Free White Princess'}
              </span>
            </div>
          )}
        </div>

        {/* Countdown Timer (+Frost freeze indicator, isolated 10Hz subscription) */}
        <StageCountdownBadge frostBonusActive={frostBonusActive} />

        {/* Interactive Coin Counter */}
        <div
          id="hud-coin-counter"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-500/15 to-yellow-500/10 border border-amber-400/50 text-amber-700 dark:text-amber-300 font-mono text-xs font-bold transition-transform select-none ${
            isCoinBouncing ? 'coin-bouncing ring-2 ring-amber-400' : ''
          }`}
          title="Earned puzzle coins"
        >
          <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 border border-amber-400 shadow-sm flex items-center justify-center text-[10px] text-amber-950 font-black">
            🪙
          </div>
          <div className="flex flex-col items-start leading-tight">
            <span className="text-[9px] uppercase font-bold text-amber-500/80">Coins</span>
            <span className="text-xs sm:text-sm font-extrabold tabular-nums">{coins.toLocaleString()}</span>
          </div>
          {rainbowModeActive && (
            <span className="text-[9px] font-black uppercase px-1 py-0.5 rounded bg-gradient-to-r from-red-500 via-green-500 to-blue-500 text-white animate-pulse">
              2x
            </span>
          )}
        </div>

        {/* Score + Prominent Combo Counter + Dedicated Vertical 1-Second Draining Combo Timer Bar */}
        <div className="flex items-center gap-2.5">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Score</span>
            <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-blue-600 dark:text-blue-400">
              {score.toLocaleString()}
            </span>
          </div>

          <ComboTimerWidget
            combo={combo}
            comboLastClearMs={comboLastClearMs}
            getPlayClockMs={getPlayClockMs}
            isPausedOrModal={isPausedOrModal}
            isComboCracking={isComboCracking}
          />
        </div>

        {/* Scorecard & Brain Training Buttons */}
        <div className="flex items-center gap-1.5">
          {onOpenBrainTraining && (
            <button
              onClick={onOpenBrainTraining}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title="Mental skills encouraged by this game"
            >
              Brain Training
            </button>
          )}

          <button
            onClick={onOpenScorecard}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            title="Open Career Scorecard & Bomb Guide"
          >
            <Trophy size={14} className="text-amber-500" />
            <span className="hidden sm:inline">Scorecard</span>
          </button>
        </div>
      </div>

      {/* 3s Speed Combo & In-Stage Bomb Snake Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 text-[11px]">
        <div className="flex items-center flex-wrap gap-2 shrink-0 font-mono">
          {difficultyLabel && (
            <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
              {chapterLabel ? `${chapterLabel} · ` : ''}
              {difficultyLabel}
            </span>
          )}
          <Bomb size={13} className="text-amber-500 shrink-0" />
          <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
            Bomb Snakes in Stage: {activeBombCarriersCount}
          </span>
          <span className="hidden md:inline text-slate-400">
            · Clear one to detonate nearby snakes!
          </span>
        </div>

        <div className="flex-1 max-w-xs h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden hidden sm:block">
          <div
            className="h-full bg-gradient-to-r from-amber-400 via-rose-500 to-sky-400 transition-all duration-150"
            style={{ width: `${milestonePct}%` }}
          />
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[10px]">
          <span className="text-slate-500 dark:text-slate-400 hidden lg:inline">
            {nextMilestone ? `Next bonus ${combo}/${nextMilestone}x:` : `Max Streak (${combo}x):`}
          </span>
          {[
            { m: 5, label: '5x +Bonus', activeCls: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40' },
            { m: 10, label: '10x +Mega', activeCls: 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40' },
            { m: 15, label: '15x Fever', activeCls: 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/40' }
          ].map((item) => {
            const unlocked = awardedMilestones.includes(item.m) || combo >= item.m;
            return (
              <span
                key={item.m}
                className={`px-1.5 py-0.5 rounded border font-bold whitespace-nowrap ${
                  unlocked
                    ? item.activeCls
                    : 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 border-slate-200 dark:border-slate-700'
                }`}
              >
                {unlocked ? '✓ ' : ''}
                {item.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Glowing Non-Blocking Bomb Collection Notification */}
      {bombSecuredNotice && (
        <div className="w-full flex items-center justify-center pointer-events-none z-30">
          <div
            key={bombSecuredNotice.id}
            className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white border-2 shadow-xl animate-bounce"
            style={{
              borderColor: BOMB_CONFIGS[bombSecuredNotice.bombType].primaryColor,
              boxShadow: `0 0 22px ${BOMB_CONFIGS[bombSecuredNotice.bombType].glowColor}`
            }}
          >
            <BombArtwork type={bombSecuredNotice.bombType} size={32} active />
            <div className="flex flex-col leading-tight">
              <span className="text-xs sm:text-sm font-black tracking-wide text-amber-300">
                {bombSecuredNotice.title}
              </span>
              <span className="text-[11px] font-semibold text-slate-100">
                {bombSecuredNotice.subtitle} · {BOMB_CONFIGS[bombSecuredNotice.bombType].name} ({BOMB_CONFIGS[bombSecuredNotice.bombType].tier})
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Praise Pop Banner */}
      {praiseText && (
        <div className="w-full flex items-center justify-center -mt-1 -mb-1 pointer-events-none z-30">
          <div className="praise-anim flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-purple-600 text-white font-black text-sm tracking-wider shadow-xl border border-white/40 drop-shadow-lg">
            <span>✨</span>
            <span>{praiseText}</span>
            <span>✨</span>
          </div>
        </div>
      )}

      {/* Informative Blocked Note */}
      {blockedNotice && (
        <div className="w-full flex items-center justify-center pointer-events-none">
          <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2 shadow-sm animate-pulse">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            <span>{blockedNotice}</span>
          </div>
        </div>
      )}

      {/* Control Actions Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onUseHint}
            disabled={hintsRemaining <= 0 || isPaused}
            className="flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-400 dark:hover:border-blue-500 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer font-medium"
          >
            <Lightbulb size={14} className="text-amber-500" />
            <span>Hint ({hintsRemaining})</span>
          </button>

          {onOpenAssist && (
            <button
              onClick={onOpenAssist}
              disabled={isPaused}
              className={`flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border transition-colors cursor-pointer font-bold disabled:opacity-40 disabled:pointer-events-none ${
                strategicAssistActive
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 animate-pulse'
                  : 'border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
              }`}
              title="Optional assistance via rewarded advertisement (+1 Life, Undo, Hint, or Path Guide)"
            >
              {strategicAssistActive ? <Compass size={14} /> : <Tv size={14} />}
              <span>{strategicAssistActive ? 'Path Guide Active' : 'Get Help'}</span>
            </button>
          )}

          <button
            onClick={onRestart}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600 transition-colors cursor-pointer font-medium"
            title="Restart current stage from the beginning"
          >
            <RotateCcw size={14} />
            <span>Restart Stage</span>
          </button>

          <button
            onClick={onTogglePause}
            className="flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600 transition-colors cursor-pointer font-medium"
          >
            {isPaused ? <Play size={14} className="text-emerald-500" /> : <Pause size={14} />}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          {onOpenPauseMenu && (
            <button
              onClick={onOpenPauseMenu}
              className="flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer font-bold"
              title="Open Pause Menu / Return to Home"
            >
              <Menu size={14} />
              <span>Menu</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <button
            onClick={() => onZoomChange(Math.max(12, zoomLevel - 3))}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <input
            type="range"
            min={12}
            max={38}
            value={zoomLevel}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="w-20 sm:w-28 accent-blue-600 cursor-pointer"
          />
          <button
            onClick={() => onZoomChange(Math.min(38, zoomLevel + 3))}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export const HUD = React.memo(HUDInner);
