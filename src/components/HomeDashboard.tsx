import React from 'react';
import {
  Play,
  Trophy,
  User,
  Bomb,
  Layers,
  Settings,
  Flame,
  Target,
  Clock,
  Award,
  Sparkles,
  Calendar,
  Shapes,
  ChevronRight,
  RotateCcw
} from 'lucide-react';
import splashHeroImg from '../assets/images/snakes_puzzle_splash_hero_1795159044319.jpg';
import { DEFAULT_AVATAR_URL } from '../services/avatarAssets';
import { PausedRunState, PlayerSessionProfile } from '../types/player';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeDashboardProps {
  session: PlayerSessionProfile;
  globalRank: number | null;
  coins: number;
  savedBombsCount: number;
  pausedRun: PausedRunState | null;
  currentStageId: number;
  onPlayGame: () => void;
  onResumePausedGame: () => void;
  onOpenLeaderboard: () => void;
  onOpenProfile: () => void;
  onOpenSavedBombs: () => void;
  onOpenStages: () => void;
  onOpenDailyChallenge: () => void;
  onOpenPictures: () => void;
  onOpenSettings: () => void;
  onOpenUpgradeAuth: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  session,
  globalRank,
  coins,
  savedBombsCount,
  pausedRun,
  currentStageId,
  onPlayGame,
  onResumePausedGame,
  onOpenLeaderboard,
  onOpenProfile,
  onOpenSavedBombs,
  onOpenStages,
  onOpenDailyChallenge,
  onOpenPictures,
  onOpenSettings,
  onOpenUpgradeAuth
}) => {
  const pub = session.publicProfile;
  const accuracy =
    session.privateData.totalCleanTaps + session.privateData.totalMistakes > 0
      ? Math.round(
          (session.privateData.totalCleanTaps /
            (session.privateData.totalCleanTaps + session.privateData.totalMistakes)) *
            100
        )
      : 100;

  const formatBestTime = (sec: number) => {
    if (!sec || sec <= 0) return '—';
    return `${sec.toFixed(1)}s`;
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* Player Identity Hero Card */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b1936] via-[#132955] to-[#1a376f] text-white p-4 sm:p-6 shadow-xl border border-white/10">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none bg-cover bg-center"
          style={{ backgroundImage: `url(${splashHeroImg})` }}
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button
              onClick={onOpenProfile}
              className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-amber-400/80 shadow-lg shrink-0 bg-slate-900 cursor-pointer group"
              aria-label="Open player profile"
            >
              <img
                src={pub.avatarUrl || DEFAULT_AVATAR_URL}
                alt={pub.displayName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR_URL;
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                  {pub.displayName}
                </h1>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/15 text-amber-300 border border-white/15">
                  Lv. {pub.level} · {pub.rankTitle}
                </span>
              </div>

              <p className="text-xs text-sky-100/80 mt-0.5 line-clamp-1">
                {pub.bio || 'Snakes Puzzle Challenger'}
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-mono">
                <span className="font-bold text-amber-300 tabular-nums">
                  Score: {pub.totalScore.toLocaleString()}
                </span>
                <span className="text-white/40">|</span>
                <span className="font-bold text-emerald-300 tabular-nums">
                  Rank: {globalRank ? `#${globalRank}` : 'Live Syncing'}
                </span>
                <span className="text-white/40">|</span>
                <span className="font-bold text-yellow-200 tabular-nums">
                  {coins.toLocaleString()} Coins
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pub.authProvider === 'guest' && (
              <button
                onClick={onOpenUpgradeAuth}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Link Google / FB
              </button>
            )}
            <PWAInstallButton compact />
          </div>
        </div>
      </section>

      {/* Active Paused Game Resume Banner (if returning cleanly from Gameplay via Home Menu) */}
      {pausedRun && (
        <section className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-white/20 shrink-0">
              <RotateCcw size={22} />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Paused Game Ready
              </div>
              <div className="text-base font-extrabold leading-tight">
                {pausedRun.stageName}
              </div>
              <div className="text-xs text-emerald-50/90 font-mono tabular-nums mt-0.5">
                {pausedRun.activeArrowIds.length} snakes left · {pausedRun.timeLeft.toFixed(1)}s left · {pausedRun.lives} lives
              </div>
            </div>
          </div>

          <button
            onClick={onResumePausedGame}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
          >
            <Play size={17} className="fill-emerald-700" />
            <span>Resume Game</span>
          </button>
        </section>
      )}

      {/* Primary Play CTA + Quick Navigation Buttons */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={pausedRun ? onResumePausedGame : onPlayGame}
          className="min-h-[72px] p-4 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white shadow-lg flex items-center justify-between gap-3 transition-transform active:scale-[0.98] cursor-pointer text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Play size={24} className="fill-white ml-0.5" />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-tight">
                {pausedRun ? 'RESUME PLAY' : 'PLAY GAME'}
              </div>
              <div className="text-xs text-blue-100 font-medium">
                {pausedRun
                  ? `Continue Stage ${pausedRun.stageId} cleanly`
                  : `Jump into Stage ${currentStageId} of 2000`}
              </div>
            </div>
          </div>
          <ChevronRight size={22} className="opacity-80 shrink-0" />
        </button>

        <button
          onClick={onOpenLeaderboard}
          className="min-h-[72px] p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500 text-slate-900 dark:text-slate-100 shadow-sm flex items-center justify-between gap-3 transition-all active:scale-[0.98] cursor-pointer text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
              <Trophy size={24} />
            </div>
            <div>
              <div className="text-base font-extrabold tracking-tight">LEADERBOARD</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Live Global · Weekly · Friends Ranks
              </div>
            </div>
          </div>
          <ChevronRight size={20} className="text-slate-400 shrink-0" />
        </button>
      </section>

      {/* Core Navigation Tile Grid (Large Mobile Touch Targets >= 44px) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          onClick={onOpenProfile}
          className="min-h-[68px] p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 flex flex-col items-start justify-between gap-2 text-left cursor-pointer transition-colors shadow-2xs"
        >
          <User size={20} className="text-blue-500" />
          <div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">MY PROFILE</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Avatar, Name &amp; Bio</div>
          </div>
        </button>

        <button
          onClick={onOpenSavedBombs}
          className="min-h-[68px] p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-orange-400 flex flex-col items-start justify-between gap-2 text-left cursor-pointer transition-colors shadow-2xs"
        >
          <Bomb size={20} className="text-orange-500" />
          <div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
              STAGE BOMBS ({pub.totalBombsUsed || savedBombsCount})
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Chain Blast Guide</div>
          </div>
        </button>

        <button
          onClick={onOpenStages}
          className="min-h-[68px] p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-400 flex flex-col items-start justify-between gap-2 text-left cursor-pointer transition-colors shadow-2xs"
        >
          <Layers size={20} className="text-purple-500" />
          <div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">STAGES</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {pub.highestStageCompleted}/2000 Cleared
            </div>
          </div>
        </button>

        <button
          onClick={onOpenSettings}
          className="min-h-[68px] p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 flex flex-col items-start justify-between gap-2 text-left cursor-pointer transition-colors shadow-2xs"
        >
          <Settings size={20} className="text-slate-600 dark:text-slate-300" />
          <div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">SETTINGS</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Sound, Theme &amp; Install</div>
          </div>
        </button>
      </section>

      {/* Extra Play Modes Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          onClick={onOpenDailyChallenge}
          className="min-h-[54px] px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 flex items-center justify-between cursor-pointer text-left"
        >
          <div className="flex items-center gap-3">
            <Calendar size={18} className="text-emerald-500 shrink-0" />
            <div>
              <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">Daily Challenge</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Today&apos;s seeded 20×28 serpent knot</div>
            </div>
          </div>
          <ChevronRight size={16} className="text-slate-400" />
        </button>

        <button
          onClick={onOpenPictures}
          className="min-h-[54px] px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 flex items-center justify-between cursor-pointer text-left"
        >
          <div className="flex items-center gap-3">
            <Shapes size={18} className="text-indigo-500 shrink-0" />
            <div>
              <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">Shape Silhouettes</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Solve animal &amp; icon snake formations</div>
            </div>
          </div>
          <ChevronRight size={16} className="text-slate-400" />
        </button>
      </section>

      {/* Player Dashboard Statistics (10 Key Metrics) */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Award size={17} className="text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Player Career Stats
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {accuracy}% Accuracy · {pub.achievementsCount} Badges
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {[
            { label: 'Total Score', val: pub.totalScore.toLocaleString(), icon: <Trophy size={13} className="text-amber-500" /> },
            { label: 'Highest Stage', val: `${pub.highestStageCompleted}/2000`, icon: <Layers size={13} className="text-purple-500" /> },
            { label: 'Snakes Cleared', val: pub.totalSnakesCleared.toLocaleString(), icon: <Sparkles size={13} className="text-emerald-500" /> },
            { label: 'Highest Combo', val: `${pub.highestCombo}x`, icon: <Flame size={13} className="text-orange-500" /> },
            { label: 'Global Rank', val: globalRank ? `#${globalRank}` : '—', icon: <Award size={13} className="text-blue-500" /> },
            { label: 'Bombs Collected', val: pub.totalBombsCollected.toLocaleString(), icon: <Bomb size={13} className="text-amber-500" /> },
            { label: 'Bombs Used', val: pub.totalBombsUsed.toLocaleString(), icon: <Target size={13} className="text-rose-500" /> },
            { label: 'Games Played', val: pub.gamesPlayed.toLocaleString(), icon: <Play size={13} className="text-indigo-500" /> },
            { label: 'Games Won', val: pub.gamesWon.toLocaleString(), icon: <Trophy size={13} className="text-teal-500" /> },
            { label: 'Best Clear Time', val: formatBestTime(pub.bestCompletionTimeSec), icon: <Clock size={13} className="text-sky-500" /> }
          ].map((stat) => (
            <div
              key={stat.label}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/80"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {stat.icon}
                <span className="truncate">{stat.label}</span>
              </div>
              <div className="text-base font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {stat.val}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
