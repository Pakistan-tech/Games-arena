import React from 'react';
import { Heart, Undo2, Lightbulb, Compass, X, Tv } from 'lucide-react';
import { RewardedAssistType } from '../types/game';
import {
  REWARDED_ASSIST_CATALOG,
  REWARDED_ASSIST_PROMPT_COPY
} from '../services/strategyEngine';

interface RewardedAssistModalProps {
  isOpen: boolean;
  availableOptions: RewardedAssistType[];
  stageId: number;
  onSelectAssist: (assistType: RewardedAssistType) => void;
  onClose: () => void;
}

const ICON_BY_TYPE: Record<RewardedAssistType, React.ReactNode> = {
  extra_life: <Heart size={18} className="text-rose-500 fill-rose-500" />,
  undo_move: <Undo2 size={18} className="text-amber-500" />,
  helpful_hint: <Lightbulb size={18} className="text-yellow-500" />,
  strategic_assistance: <Compass size={18} className="text-cyan-500" />,
  continue_run: <Heart size={18} className="text-emerald-500" />
};

export const RewardedAssistModal: React.FC<RewardedAssistModalProps> = ({
  isOpen,
  availableOptions,
  stageId,
  onSelectAssist,
  onClose
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Tv size={18} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                Optional Assistance · Stage {stageId}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Choose 1 single reward per rewarded advertisement
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close Assistance Prompt"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
            {REWARDED_ASSIST_PROMPT_COPY}
          </div>

          <div className="space-y-2">
            {availableOptions.map((type) => {
              const def = REWARDED_ASSIST_CATALOG[type];
              return (
                <button
                  key={type}
                  onClick={() => onSelectAssist(type)}
                  className="w-full min-h-[56px] p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 transition-all flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-2xs">
                      {ICON_BY_TYPE[type]}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        {def.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {def.description}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-extrabold uppercase whitespace-nowrap shrink-0">
                    Watch Ad
                  </span>
                </button>
              );
            })}
          </div>

          <button
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Keep Playing Without Help
          </button>
        </div>
      </div>
    </div>
  );
};
