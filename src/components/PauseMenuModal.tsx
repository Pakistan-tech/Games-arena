import React from 'react';
import { Play, RotateCcw, Home, Settings, X } from 'lucide-react';

interface PauseMenuModalProps {
  isOpen: boolean;
  stageName: string;
  timeLeft: number;
  lives: number;
  snakesLeft: number;
  onResume: () => void;
  onRestartStage: () => void;
  onMainMenu: () => void;
  onOpenSettings: () => void;
}

export const PauseMenuModal: React.FC<PauseMenuModalProps> = ({
  isOpen,
  stageName,
  timeLeft,
  lives,
  snakesLeft,
  onResume,
  onRestartStage,
  onMainMenu,
  onOpenSettings
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Game Paused
            </span>
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
              {stageName}
            </h3>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {snakesLeft} snakes left · {timeLeft.toFixed(1)}s · {lives} lives
            </p>
          </div>
          <button
            onClick={onResume}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Resume game"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            onClick={onResume}
            className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
          >
            <Play size={16} className="fill-white" />
            <span>Resume Game</span>
          </button>

          <button
            onClick={onRestartStage}
            className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw size={16} />
            <span>Restart Stage</span>
          </button>

          <button
            onClick={onMainMenu}
            className="w-full min-h-[46px] px-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home size={16} />
            <span>Main Menu (Save &amp; Pause)</span>
          </button>

          <button
            onClick={onOpenSettings}
            className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Settings size={16} />
            <span>Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
};
