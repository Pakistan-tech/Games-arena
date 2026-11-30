import React, { useEffect, useMemo, useState } from 'react';
import { X, Lock, Star, Zap, Crown, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { MAX_STAGE_ID, getStageConfig } from '../services/puzzleEngine';
import { DifficultyBand, StageRecord } from '../types/game';
import {
  CHAPTER_NAMES,
  DIFFICULTY_BAND_LABELS,
  STAGES_PER_CHAPTER,
  TOTAL_CHAPTERS
} from '../services/strategyEngine';

interface StageSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectStage: (stageId: number) => void;
  currentStageId: number;
  stageProgress: Record<number, StageRecord>;
  isAdmin?: boolean;
}

type StageFilterMode = 'all' | DifficultyBand | 'queen';

const QUEEN_PAGE_SIZE = 20;
const TOTAL_QUEEN_PAGES = Math.ceil(MAX_STAGE_ID / (10 * QUEEN_PAGE_SIZE)); // 10 pages

const BAND_BADGE_CLASSES: Record<DifficultyBand, string> = {
  very_easy: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  easy: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  medium: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  hard: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  extreme: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
};

export const StageSelectModal: React.FC<StageSelectModalProps> = ({
  isOpen,
  onClose,
  onSelectStage,
  currentStageId,
  stageProgress,
  isAdmin = false
}) => {
  const [chapter, setChapter] = useState<number>(() =>
    Math.floor((Math.max(1, Math.min(MAX_STAGE_ID, currentStageId)) - 1) / STAGES_PER_CHAPTER)
  );
  const [filterMode, setFilterMode] = useState<StageFilterMode>('all');
  const [queenPage, setQueenPage] = useState<number>(0);
  const [jumpInput, setJumpInput] = useState<string>(String(currentStageId));
  const [jumpError, setJumpError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const clamped = Math.max(1, Math.min(MAX_STAGE_ID, currentStageId));
      setChapter(Math.floor((clamped - 1) / STAGES_PER_CHAPTER));
      setQueenPage(Math.floor((clamped - 1) / (10 * QUEEN_PAGE_SIZE)));
      setJumpInput(String(clamped));
      setJumpError(null);
    }
  }, [isOpen, currentStageId]);

  const visibleStages = useMemo(() => {
    if (filterMode === 'queen') {
      const startQueenIdx = queenPage * QUEEN_PAGE_SIZE;
      const list = [];
      for (let i = 0; i < QUEEN_PAGE_SIZE; i++) {
        const sid = (startQueenIdx + i + 1) * 10;
        if (sid > MAX_STAGE_ID) break;
        list.push(getStageConfig(sid));
      }
      return list;
    }

    const startId = chapter * STAGES_PER_CHAPTER + 1;
    const endId = Math.min(MAX_STAGE_ID, startId + STAGES_PER_CHAPTER - 1);
    const list = [];
    for (let id = startId; id <= endId; id++) {
      const cfg = getStageConfig(id);
      if (filterMode === 'all' || cfg.difficultyBand === filterMode) {
        list.push(cfg);
      }
    }
    return list;
  }, [chapter, filterMode, queenPage]);

  if (!isOpen) return null;

  const isStageUnlocked = (id: number): boolean =>
    isAdmin || id === 1 || Boolean(stageProgress[id]) || Boolean(stageProgress[id - 1]?.completed);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setJumpError(null);
    const parsed = Math.floor(Number(jumpInput));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > MAX_STAGE_ID) {
      setJumpError(`Enter a valid stage between 1 and ${MAX_STAGE_ID}.`);
      return;
    }
    if (!isStageUnlocked(parsed)) {
      setJumpError(`Stage #${parsed} is locked — clear Stage #${parsed - 1} first.`);
      setChapter(Math.floor((parsed - 1) / STAGES_PER_CHAPTER));
      return;
    }
    onSelectStage(parsed);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Zap size={20} />
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                20 Chapters · 2,000 Stages Campaign
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAdmin
                  ? 'Admin Review: All 2,000 stages unlocked across 20 chapters'
                  : '100 stages per chapter (Very Easy to Extreme) · Milestones at 100, 500, 1000, 1500 & 2000'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close Stage Selector"
          >
            <X size={20} />
          </button>
        </div>

        {/* Filter, Direct Jump & 100-Stage Chapter Pagination */}
        <div className="px-5 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Difficulty Band & Queen Filter Chips */}
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'very_easy', label: 'Very Easy' },
                  { id: 'easy', label: 'Easy' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'hard', label: 'Hard' },
                  { id: 'extreme', label: 'Extreme' },
                  { id: 'queen', label: '👑 Queens' }
                ] as const
              ).map((chip) => {
                const active = filterMode === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setFilterMode(chip.id);
                      setJumpError(null);
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer border ${
                      active
                        ? chip.id === 'queen'
                          ? 'bg-gradient-to-r from-amber-500 to-pink-500 text-white border-amber-400'
                          : 'bg-blue-600 text-white border-blue-500'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* Direct Stage Jump */}
            <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={MAX_STAGE_ID}
                value={jumpInput}
                onChange={(e) => {
                  setJumpInput(e.target.value);
                  setJumpError(null);
                }}
                placeholder="Stage #"
                aria-label="Jump to stage number"
                className="w-24 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="min-h-[38px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <span>Go</span>
                <ArrowRight size={14} />
              </button>
            </form>
          </div>

          {jumpError && (
            <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              {jumpError}
            </div>
          )}

          {/* Chapter / Queen Page Stepper */}
          {filterMode !== 'queen' ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setChapter((c) => Math.max(0, c - 1))}
                disabled={chapter <= 0}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft size={15} />
                <span className="hidden sm:inline">Prev Ch.</span>
              </button>

              <select
                value={chapter}
                onChange={(e) => setChapter(Number(e.target.value))}
                aria-label="Select stage chapter"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {Array.from({ length: TOTAL_CHAPTERS }).map((_, idx) => {
                  const s = idx * STAGES_PER_CHAPTER + 1;
                  const e = Math.min(MAX_STAGE_ID, s + STAGES_PER_CHAPTER - 1);
                  const chName = CHAPTER_NAMES[idx % CHAPTER_NAMES.length];
                  return (
                    <option key={idx} value={idx}>
                      Chapter {idx + 1}: {chName} (Stages {s}–{e})
                    </option>
                  );
                })}
              </select>

              <button
                type="button"
                onClick={() => setChapter((c) => Math.min(TOTAL_CHAPTERS - 1, c + 1))}
                disabled={chapter >= TOTAL_CHAPTERS - 1}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <span className="hidden sm:inline">Next Ch.</span>
                <ChevronRight size={15} />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setQueenPage((p) => Math.max(0, p - 1))}
                disabled={queenPage <= 0}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft size={15} />
                <span className="hidden sm:inline">Prev</span>
              </button>

              <select
                value={queenPage}
                onChange={(e) => setQueenPage(Number(e.target.value))}
                aria-label="Select Queen stages range"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-amber-400/50 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-amber-700 dark:text-amber-300 cursor-pointer"
              >
                {Array.from({ length: TOTAL_QUEEN_PAGES }).map((_, idx) => {
                  const firstSid = (idx * QUEEN_PAGE_SIZE + 1) * 10;
                  const lastSid = Math.min(MAX_STAGE_ID, (idx + 1) * QUEEN_PAGE_SIZE * 10);
                  return (
                    <option key={idx} value={idx}>
                      Queen Bosses {idx + 1}/{TOTAL_QUEEN_PAGES}: Stages {firstSid}–{lastSid}
                    </option>
                  );
                })}
              </select>

              <button
                type="button"
                onClick={() => setQueenPage((p) => Math.min(TOTAL_QUEEN_PAGES - 1, p + 1))}
                disabled={queenPage >= TOTAL_QUEEN_PAGES - 1}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>

        {/* Stage Grid */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visibleStages.map((stage) => {
              const record = stageProgress[stage.id];
              const isUnlocked = isStageUnlocked(stage.id);
              const stars = record?.stars || 0;
              const isCurrent = stage.id === currentStageId;
              const isQueen = Boolean(stage.isQueenStage || stage.id % 10 === 0);
              const band = stage.difficultyBand || 'medium';
              const bandLabel = stage.difficultyLabel || DIFFICULTY_BAND_LABELS[band];

              return (
                <button
                  type="button"
                  key={stage.id}
                  onClick={() => {
                    if (isUnlocked) {
                      onSelectStage(stage.id);
                      onClose();
                    }
                  }}
                  disabled={!isUnlocked}
                  className={`p-3.5 rounded-xl border text-left transition-all w-full ${
                    isUnlocked
                      ? isQueen
                        ? 'cursor-pointer hover:border-amber-400 hover:shadow-md bg-gradient-to-br from-amber-50/70 via-white to-pink-50/60 dark:from-amber-950/30 dark:via-slate-900 dark:to-pink-950/20 border-amber-400/50'
                        : 'cursor-pointer hover:border-blue-500 dark:hover:border-blue-400 hover:shadow-md bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      : 'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/60'
                  } ${isCurrent ? 'ring-2 ring-blue-500' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          isQueen
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        #{stage.id}
                      </span>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {stage.name}
                      </h4>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${BAND_BADGE_CLASSES[band]}`}
                      >
                        Ch.{stage.chapter || 1} · {bandLabel}
                      </span>
                      {isQueen && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-gradient-to-r from-amber-500 to-pink-500 text-white shadow-2xs">
                          <Crown size={10} className="inline mr-0.5" />
                          Queen +50¢
                        </span>
                      )}
                    </div>

                    {!isUnlocked ? (
                      <Lock size={14} className="text-slate-400 shrink-0" />
                    ) : (
                      <div className="flex items-center text-amber-400 text-xs font-bold shrink-0">
                        {Array.from({ length: 3 }).map((_, idx) => (
                          <Star
                            key={idx}
                            size={13}
                            className={idx < stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mb-2">
                    {stage.description}
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums border-t border-slate-100 dark:border-slate-800/60 pt-2">
                    <span>Grid {stage.w}×{stage.h}</span>
                    <span className="text-slate-500 dark:text-slate-400">{bandLabel}</span>
                    {record?.bestScore ? (
                      <span className="text-blue-600 dark:text-blue-400 font-semibold">
                        {record.bestScore.toLocaleString()} pts
                      </span>
                    ) : isUnlocked ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">Ready</span>
                    ) : (
                      <span>Locked</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Showing {visibleStages.length} of {MAX_STAGE_ID.toLocaleString()} stages
          </span>
          <button
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
