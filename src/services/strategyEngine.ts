import {
  AdaptiveDifficultyOffset,
  DifficultyBand,
  MilestoneStageId,
  RewardedAssistType
} from '../types/game';
import {
  AdaptivePerformanceProfile,
  PlayerAnalyticsState,
  StageAnalyticsEntry
} from '../types/player';

export const TOTAL_CHAPTERS = 20;
export const STAGES_PER_CHAPTER = 100;
export const INTERSTITIAL_STAGE_INTERVAL = 5;
export const MILESTONE_STAGES: MilestoneStageId[] = [100, 500, 1000, 1500, 2000];

export const REWARDED_ASSIST_PROMPT_COPY =
  'Need a little help? Watch an advertisement to receive assistance and continue your journey!';

export interface ChapterDifficultyProfile {
  stageId: number;
  chapter: number; // 1..20
  stageInChapter: number; // 1..100
  band: DifficultyBand;
  bandLabel: string;
  chapterName: string;
  targetChainRatio: number; // >= 0.30 (easy/normal) .. >= 0.55 (hard/extreme)
  turnBias: number;
  coilBias: number;
  minLineBias: number;
  extraGridCols: number;
  extraGridRows: number;
  baseMinLen: number;
  baseMaxLen: number;
  isHardGeneration: boolean;
  adaptiveOffsetApplied: AdaptiveDifficultyOffset;
  baselineDifficultyIndex: number; // Monotonically increases by chapter & band
}

export const CHAPTER_NAMES: string[] = [
  'Emerald Awakening',
  'Sunlit Currents',
  'Coral Tides',
  'Amber Groves',
  'Whispering Canals',
  'Jade Labyrinth',
  'Crimson Ruins',
  'Cobalt Rapids',
  'Obsidian Vault',
  'Gilded Horizon',
  'Astral Spire',
  'Saffron Citadel',
  'Twilight Sanctum',
  'Aether Rift',
  'Chrono Bastion',
  'Starlight Abyss',
  'Celestial Crown',
  'Vortex Crucible',
  'Sovereign Reach',
  'Eternal Dragon Apex'
];

export const DIFFICULTY_BAND_LABELS: Record<DifficultyBand, string> = {
  very_easy: 'Very Easy',
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  extreme: 'Extreme'
};

/**
 * Maps any stage 1..2000 into its 100-stage chapter and 5-tier difficulty band:
 *  1-10:   Very Easy
 *  11-30:  Easy
 *  31-70:  Medium
 *  71-90:  Hard
 *  91-100: Extreme
 *
 * Difficulty depends strictly on stage progression + performance-only adaptiveOffset.
 * Advertisements NEVER influence difficulty parameters.
 */
export function getDifficultyBandForStage(stageId: number): DifficultyBand {
  const safeId = Math.max(1, Math.min(2000, Math.floor(Number.isFinite(stageId) ? stageId : 1)));
  const stageInChapter = ((safeId - 1) % STAGES_PER_CHAPTER) + 1;
  if (stageInChapter <= 10) return 'very_easy';
  if (stageInChapter <= 30) return 'easy';
  if (stageInChapter <= 70) return 'medium';
  if (stageInChapter <= 90) return 'hard';
  return 'extreme';
}

export function getChapterDifficultyProfile(
  stageId: number,
  adaptiveOffset: AdaptiveDifficultyOffset = 0
): ChapterDifficultyProfile {
  const safeId = Math.max(1, Math.min(2000, Math.floor(Number.isFinite(stageId) ? stageId : 1)));
  const chapter = Math.floor((safeId - 1) / STAGES_PER_CHAPTER) + 1; // 1..20
  const stageInChapter = ((safeId - 1) % STAGES_PER_CHAPTER) + 1; // 1..100
  const band = getDifficultyBandForStage(safeId);
  const chapterProgress = (chapter - 1) / (TOTAL_CHAPTERS - 1); // 0..1 across chapters 1..20

  let baseChainRatio = 0.32;
  let baseTurnBias = 2.6;
  let baseCoilBias = 2.0;
  let baseMinLineBias = 1.6;
  let bandScore = 10;

  if (band === 'very_easy') {
    baseChainRatio = 0.30 + chapterProgress * 0.14;
    baseTurnBias = 2.2 + chapterProgress * 1.1;
    baseCoilBias = 1.8 + chapterProgress * 0.9;
    baseMinLineBias = 1.5 + chapterProgress * 0.7;
    bandScore = 10;
  } else if (band === 'easy') {
    baseChainRatio = 0.36 + chapterProgress * 0.16;
    baseTurnBias = 2.8 + chapterProgress * 1.2;
    baseCoilBias = 2.2 + chapterProgress * 1.0;
    baseMinLineBias = 1.9 + chapterProgress * 0.8;
    bandScore = 25;
  } else if (band === 'medium') {
    baseChainRatio = 0.45 + chapterProgress * 0.16;
    baseTurnBias = 3.3 + chapterProgress * 1.2;
    baseCoilBias = 2.5 + chapterProgress * 1.0;
    baseMinLineBias = 2.3 + chapterProgress * 0.9;
    bandScore = 50;
  } else if (band === 'hard') {
    baseChainRatio = 0.56 + chapterProgress * 0.12;
    baseTurnBias = 3.7 + chapterProgress * 1.1;
    baseCoilBias = 2.8 + chapterProgress * 1.0;
    baseMinLineBias = 2.6 + chapterProgress * 0.9;
    bandScore = 75;
  } else {
    // Extreme (91-100)
    baseChainRatio = 0.62 + chapterProgress * 0.12;
    baseTurnBias = 4.1 + chapterProgress * 1.2;
    baseCoilBias = 3.1 + chapterProgress * 1.1;
    baseMinLineBias = 2.9 + chapterProgress * 1.0;
    bandScore = 95;
  }

  // Performance-based adaptive adjustment (never touches ads, strictly bounded)
  const clampedAdaptive: AdaptiveDifficultyOffset =
    adaptiveOffset < 0 ? -1 : adaptiveOffset > 0 ? 1 : 0;
  const adaptiveChainShift = clampedAdaptive * 0.05;
  const isHardBand = band === 'hard' || band === 'extreme';
  const minLegalChain = isHardBand ? 0.55 : 0.30;
  const targetChainRatio = Math.max(
    minLegalChain,
    Math.min(0.78, Number((baseChainRatio + adaptiveChainShift).toFixed(3)))
  );

  // Escalate grid footprint and snake lengths smoothly across chapters 1..20
  const extraGridCols = Math.min(8, Math.floor((chapter - 1) / 3) + (band === 'extreme' ? 2 : band === 'hard' ? 1 : 0));
  const extraGridRows = Math.min(10, Math.floor((chapter - 1) / 2.5) + (band === 'extreme' ? 2 : band === 'hard' ? 1 : 0));

  const baseMinLen = Math.min(
    8,
    3 + (band === 'medium' ? 1 : band === 'hard' ? 2 : band === 'extreme' ? 2 : 0) + Math.floor((chapter - 1) / 7)
  );
  const baseMaxLen = Math.min(
    26,
    7 +
      (band === 'very_easy'
        ? 2
        : band === 'easy'
        ? 4
        : band === 'medium'
        ? 7
        : band === 'hard'
        ? 10
        : 12) +
      Math.floor((chapter - 1) / 3) +
      (clampedAdaptive > 0 ? 1 : clampedAdaptive < 0 ? -1 : 0)
  );

  const baselineDifficultyIndex = Number(
    (chapter * 100 + bandScore + targetChainRatio * 100).toFixed(2)
  );

  return {
    stageId: safeId,
    chapter,
    stageInChapter,
    band,
    bandLabel: DIFFICULTY_BAND_LABELS[band],
    chapterName: CHAPTER_NAMES[(chapter - 1) % CHAPTER_NAMES.length],
    targetChainRatio,
    turnBias: Math.max(1.8, baseTurnBias + clampedAdaptive * 0.35),
    coilBias: Math.max(1.5, baseCoilBias + clampedAdaptive * 0.3),
    minLineBias: Math.max(1.2, baseMinLineBias + clampedAdaptive * 0.25),
    extraGridCols,
    extraGridRows,
    baseMinLen,
    baseMaxLen: Math.max(baseMinLen + 3, baseMaxLen),
    isHardGeneration:
      isHardBand || chapter >= 3 || (band === 'medium' && clampedAdaptive >= 0),
    adaptiveOffsetApplied: clampedAdaptive,
    baselineDifficultyIndex
  };
}

// ============================================================================
// Adaptive Difficulty System (Strictly Performance-Based Only)
// ============================================================================

export function createInitialAdaptiveProfile(nowMs: number = Date.now()): AdaptivePerformanceProfile {
  return {
    winStreak: 0,
    failStreak: 0,
    recentOutcomes: [],
    stageFailCounts: {},
    adaptiveOffset: 0,
    totalRuns: 0,
    totalWins: 0,
    updatedAtMs: nowMs
  };
}

/**
 * Updates performance metrics after a completed or failed run and computes
 * adaptiveOffset (-1 = ease slightly, 0 = planned progression, +1 = extra challenge).
 * Applies ONLY to future stage generation; never mutates an active puzzle.
 */
export function evaluateAdaptiveProfileUpdate(
  current: AdaptivePerformanceProfile | undefined,
  run: {
    stageId: number;
    won: boolean;
    timeSec: number;
    parTimeSec: number;
    mistakes: number;
  },
  nowMs: number = Date.now()
): AdaptivePerformanceProfile {
  const base = current || createInitialAdaptiveProfile(nowMs);
  const timeRatio = run.parTimeSec > 0 ? run.timeSec / run.parTimeSec : 1;

  const recentOutcomes = [
    ...base.recentOutcomes,
    { won: run.won, timeRatio: Number(timeRatio.toFixed(2)), mistakes: run.mistakes }
  ].slice(-12);

  const winStreak = run.won ? base.winStreak + 1 : 0;
  const failStreak = run.won ? 0 : base.failStreak + 1;

  const nextStageFails = { ...base.stageFailCounts };
  if (run.stageId >= 1) {
    if (run.won) {
      delete nextStageFails[run.stageId];
    } else {
      nextStageFails[run.stageId] = (nextStageFails[run.stageId] || 0) + 1;
    }
  }

  // Keep map compact (last 80 active stage keys)
  const keys = Object.keys(nextStageFails);
  if (keys.length > 80) {
    for (const k of keys.slice(0, keys.length - 80)) {
      delete nextStageFails[Number(k)];
    }
  }

  const recentCount = recentOutcomes.length;
  const recentWins = recentOutcomes.filter((r) => r.won).length;
  const recentWinRate = recentCount > 0 ? recentWins / recentCount : 0.5;
  const avgMistakes =
    recentCount > 0
      ? recentOutcomes.reduce((sum, r) => sum + r.mistakes, 0) / recentCount
      : 0;
  const fastCleanWins = recentOutcomes.filter(
    (r) => r.won && r.mistakes <= 1 && r.timeRatio <= 0.65
  ).length;

  let adaptiveOffset: AdaptiveDifficultyOffset = 0;

  // Struggling player -> slightly ease subsequent puzzles
  if (
    failStreak >= 2 ||
    (recentCount >= 4 && recentWinRate <= 0.35) ||
    (nextStageFails[run.stageId] || 0) >= 2
  ) {
    adaptiveOffset = -1;
  }
  // Strong player -> slightly elevate strategic challenge
  else if (
    winStreak >= 4 ||
    (recentCount >= 5 && recentWinRate >= 0.85 && avgMistakes <= 1.2) ||
    fastCleanWins >= 3
  ) {
    adaptiveOffset = 1;
  }

  return {
    winStreak,
    failStreak,
    recentOutcomes,
    stageFailCounts: nextStageFails,
    adaptiveOffset,
    totalRuns: base.totalRuns + 1,
    totalWins: base.totalWins + (run.won ? 1 : 0),
    updatedAtMs: nowMs
  };
}

export function getEffectiveAdaptiveOffsetForStage(
  profile: AdaptivePerformanceProfile | undefined,
  stageId: number
): AdaptiveDifficultyOffset {
  if (!profile) return 0;
  const failsOnStage = profile.stageFailCounts[stageId] || 0;
  if (failsOnStage >= 2 || profile.failStreak >= 2) return -1;
  return profile.adaptiveOffset;
}

// ============================================================================
// Single-Benefit Rewarded Ad Assistance System
// ============================================================================

export interface RewardedAssistDefinition {
  type: RewardedAssistType;
  title: string;
  shortLabel: string;
  description: string;
  rewardBadge: string;
}

export const REWARDED_ASSIST_CATALOG: Record<RewardedAssistType, RewardedAssistDefinition> = {
  extra_life: {
    type: 'extra_life',
    title: 'Extra Life',
    shortLabel: '+1 Life',
    description: 'Gain +1 additional heart so you can keep solving safely.',
    rewardBadge: '+1 Heart'
  },
  undo_move: {
    type: 'undo_move',
    title: 'Undo Last Move',
    shortLabel: 'Undo Move',
    description: 'Revert your previous snake move or mistake and restore lost combo/life.',
    rewardBadge: '1 Undo'
  },
  helpful_hint: {
    type: 'helpful_hint',
    title: 'Helpful Hint',
    shortLabel: 'Reveal Hint',
    description: 'Highlight the best unblocked snake to clear next on your board.',
    rewardBadge: '1st Best Move'
  },
  strategic_assistance: {
    type: 'strategic_assistance',
    title: 'Strategic Assistance',
    shortLabel: 'Path Guide',
    description: 'Highlight safe unblocked moves and the key blocker chain toward the Royal Snake.',
    rewardBadge: 'Path Scanner'
  },
  continue_run: {
    type: 'continue_run',
    title: 'Continue Journey',
    shortLabel: 'Continue',
    description: 'Resume your exact board progress after defeat with 3 Lives & Full Timer.',
    rewardBadge: 'Full Revive'
  }
};

export function shouldOfferRewardedAssist(params: {
  stageId: number;
  lives: number;
  mistakesInRun: number;
  timeLeft: number;
  totalStageTime: number;
  stageFailsCount: number;
}): boolean {
  const { band, chapter } = getChapterDifficultyProfile(params.stageId);
  const isChallenging = band === 'hard' || band === 'extreme' || chapter >= 3;
  const isStruggling = params.stageFailsCount >= 1 || params.mistakesInRun >= 2;
  const isLowResources =
    params.lives <= 1 ||
    (params.totalStageTime > 0 && params.timeLeft / params.totalStageTime <= 0.25);

  return isStruggling || isLowResources || (isChallenging && params.mistakesInRun >= 1);
}

export function selectContextualAssistOffers(params: {
  isGameOver: boolean;
  hasUndoHistory: boolean;
  lives: number;
  maxLives: number;
  hasActiveBoard: boolean;
}): RewardedAssistType[] {
  if (params.isGameOver) {
    return ['continue_run'];
  }
  const offers: RewardedAssistType[] = [];
  if (params.lives < params.maxLives + 1) {
    offers.push('extra_life');
  }
  if (params.hasUndoHistory) {
    offers.push('undo_move');
  }
  if (params.hasActiveBoard) {
    offers.push('helpful_hint', 'strategic_assistance');
  }
  return offers;
}

const claimedAdNonces = new Set<string>();

export function createAdOfferNonce(rewardType: RewardedAssistType | 'interstitial'): string {
  return `ad_${rewardType}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function claimAdOfferNonceOnce(nonce: string): boolean {
  if (!nonce || claimedAdNonces.has(nonce)) return false;
  claimedAdNonces.add(nonce);
  if (claimedAdNonces.size > 500) {
    const oldest = claimedAdNonces.values().next().value;
    if (oldest) claimedAdNonces.delete(oldest);
  }
  return true;
}

// ============================================================================
// Separate Interstitial Ad Pacing (Every 5 Completed Stages)
// ============================================================================

export function recordCompletedStageForInterstitial(
  completedSinceLastInterstitial: number
): { nextCount: number; shouldShowInterstitial: boolean } {
  const nextCount = Math.max(0, completedSinceLastInterstitial) + 1;
  const shouldShowInterstitial = nextCount >= INTERSTITIAL_STAGE_INTERVAL;
  return {
    nextCount,
    shouldShowInterstitial
  };
}

export function shouldShowInterstitialBetweenStages(params: {
  completedSinceLastInterstitial: number;
  lastAdWasInterstitial: boolean;
  lastInterstitialShownAtMs: number;
  nowMs?: number;
}): boolean {
  const now = params.nowMs ?? Date.now();
  if (params.lastAdWasInterstitial) return false; // Never consecutive
  if (now - params.lastInterstitialShownAtMs < 45_000) return false; // Safe minimum frequency cap
  return params.completedSinceLastInterstitial >= INTERSTITIAL_STAGE_INTERVAL;
}

// ============================================================================
// Major Milestone Rewards (100, 500, 1000, 1500, 2000) & Chapter Completions
// ============================================================================

export interface MilestoneDefinition {
  milestoneStage: MilestoneStageId;
  title: string;
  subtitle: string;
  rewardTitle: string;
  rewardSummary: string;
  bonusCoins: number;
  badgeIcon: string;
  instructions: string;
  isFinalGrandCelebration: boolean;
}

export const MILESTONE_REWARD_CATALOG: Record<MilestoneStageId, MilestoneDefinition> = {
  100: {
    milestoneStage: 100,
    title: 'Century Master Milestone!',
    subtitle: 'Stage 100 & Chapter 1 Conquered',
    rewardTitle: 'Emerald Century Vault Chest',
    rewardSummary: '+500 Bonus Coins · Emerald Century Crown Badge · Verified Gift Code',
    bonusCoins: 500,
    badgeIcon: '💎',
    instructions:
      'Keep your unique Stage 100 code safe! Enter or present it in the Snakes Puzzle Rewards & Partner Portal within 90 days to redeem your Century Champion Reward.',
    isFinalGrandCelebration: false
  },
  500: {
    milestoneStage: 500,
    title: 'Citadel Legend Milestone!',
    subtitle: '500 Stages Cleared · Quarter Odyssey',
    rewardTitle: 'Sovereign Sapphire Treasury Pack',
    rewardSummary: '+1,500 Bonus Coins · Citadel Conqueror Emblem · Verified Gift Code',
    bonusCoins: 1500,
    badgeIcon: '🛡️',
    instructions:
      'Your Stage 500 code is permanently bound to your verified Snakes Puzzle account. Redeem it in the Rewards & Partner Portal within 90 days.',
    isFinalGrandCelebration: false
  },
  1000: {
    milestoneStage: 1000,
    title: 'Millennium Summit Milestone!',
    subtitle: '1,000 Stages Cleared · Halfway Champion',
    rewardTitle: 'Astral Golden Serpent Grand Prize',
    rewardSummary: '+3,500 Bonus Coins · Millennium Monarch Crest · Verified Gift Code',
    bonusCoins: 3500,
    badgeIcon: '👑',
    instructions:
      'Halfway across all 2,000 stages! Copy and save your verified Millennium code to claim your Stage 1000 reward in the Rewards Portal.',
    isFinalGrandCelebration: false
  },
  1500: {
    milestoneStage: 1500,
    title: 'Grandmaster Odyssey Milestone!',
    subtitle: '1,500 Stages Cleared · Final Stretch',
    rewardTitle: 'Celestial Phoenix Royal Crate',
    rewardSummary: '+6,000 Bonus Coins · Celestial Vanguard Seal · Verified Gift Code',
    bonusCoins: 6000,
    badgeIcon: '🔥',
    instructions:
      'Only 500 stages remain to the summit! Save this Stage 1500 verification code to redeem your Celestial Grandmaster reward.',
    isFinalGrandCelebration: false
  },
  2000: {
    milestoneStage: 2000,
    title: 'ETERNAL GRAND CHAMPION · STAGE 2,000!',
    subtitle: 'All 20 Chapters & 2,000 Stages Completed!',
    rewardTitle: 'Mythic Eternal Dragon Grand Championship Reward',
    rewardSummary: '+15,000 Bonus Coins · Eternal Dragon Crown · Supreme Verified Champion Code',
    bonusCoins: 15000,
    badgeIcon: '🐉',
    instructions:
      'CONGRATULATIONS! You conquered all 2,000 stages of Snakes Puzzle. Your one-time Eternal Champion verification code is permanently locked to your account for supreme redemption.',
    isFinalGrandCelebration: true
  }
};

export function isMilestoneStage(stageId: number): stageId is MilestoneStageId {
  return stageId === 100 || stageId === 500 || stageId === 1000 || stageId === 1500 || stageId === 2000;
}

export interface StageCelebrationCheck {
  hasCelebration: boolean;
  completedChapter: number | null; // 1..20 when stageId % 100 === 0
  nextChapter: number | null;
  nextChapterName: string | null;
  milestone: MilestoneDefinition | null;
  overallProgressPct: number;
}

export function checkStageCelebration(stageId: number): StageCelebrationCheck {
  const isChapterEnd = stageId >= 100 && stageId <= 2000 && stageId % STAGES_PER_CHAPTER === 0;
  const completedChapter = isChapterEnd ? Math.floor(stageId / STAGES_PER_CHAPTER) : null;
  const nextChapter =
    completedChapter !== null && completedChapter < TOTAL_CHAPTERS ? completedChapter + 1 : null;
  const nextChapterName =
    nextChapter !== null ? CHAPTER_NAMES[(nextChapter - 1) % CHAPTER_NAMES.length] : null;
  const milestone = isMilestoneStage(stageId) ? MILESTONE_REWARD_CATALOG[stageId] : null;

  return {
    hasCelebration: Boolean(isChapterEnd || milestone),
    completedChapter,
    nextChapter,
    nextChapterName,
    milestone,
    overallProgressPct: Math.min(100, Math.round((stageId / 2000) * 100))
  };
}

// ============================================================================
// Player Analytics & Retention Tracking
// ============================================================================

export function createInitialAnalyticsState(nowMs: number = Date.now()): PlayerAnalyticsState {
  return {
    completedStagesCount: 0,
    totalFailedAttempts: 0,
    totalCompletedTimeSec: 0,
    stageStats: {},
    rewardedAdsOffered: 0,
    rewardedAdsCompleted: 0,
    rewardedAdsFailed: 0,
    assistSelectionsByType: {
      extra_life: 0,
      undo_move: 0,
      helpful_hint: 0,
      strategic_assistance: 0,
      continue_run: 0
    },
    interstitialImpressions: 0,
    completedSinceLastInterstitial: 0,
    firstSeenAtMs: nowMs,
    lastActiveAtMs: nowMs,
    retentionMilestones: {
      d1: true,
      d7: false,
      d30: false
    },
    dropOffStageId: 1
  };
}

export function refreshRetentionMilestones(
  analytics: PlayerAnalyticsState | undefined,
  nowMs: number = Date.now()
): PlayerAnalyticsState {
  const base = analytics || createInitialAnalyticsState(nowMs);
  const firstSeen = base.firstSeenAtMs > 0 ? base.firstSeenAtMs : nowMs;
  const daysSinceFirst = Math.max(0, (nowMs - firstSeen) / (1000 * 60 * 60 * 24));

  return {
    ...base,
    firstSeenAtMs: firstSeen,
    lastActiveAtMs: nowMs,
    retentionMilestones: {
      d1: base.retentionMilestones.d1 || daysSinceFirst >= 1,
      d7: base.retentionMilestones.d7 || daysSinceFirst >= 7,
      d30: base.retentionMilestones.d30 || daysSinceFirst >= 30
    }
  };
}

export function recordStageAttemptAnalytics(
  analytics: PlayerAnalyticsState | undefined,
  params: {
    stageId: number;
    won: boolean;
    timeSec: number;
  },
  nowMs: number = Date.now()
): PlayerAnalyticsState {
  const refreshed = refreshRetentionMilestones(analytics, nowMs);
  const existingEntry: StageAnalyticsEntry = refreshed.stageStats[params.stageId] || {
    stageId: params.stageId,
    attempts: 0,
    wins: 0,
    fails: 0,
    totalTimeSec: 0
  };

  const nextEntry: StageAnalyticsEntry = {
    stageId: params.stageId,
    attempts: existingEntry.attempts + 1,
    wins: existingEntry.wins + (params.won ? 1 : 0),
    fails: existingEntry.fails + (params.won ? 0 : 1),
    totalTimeSec: Number((existingEntry.totalTimeSec + Math.max(0, params.timeSec)).toFixed(1))
  };

  const nextStageStats: Record<number, StageAnalyticsEntry> = {
    ...refreshed.stageStats,
    [params.stageId]: nextEntry
  };
  // Trim very old stage stats only if > 250 entries to stay well within Firestore size limits
  const statKeys = Object.keys(nextStageStats).map(Number).sort((a, b) => a - b);
  if (statKeys.length > 250) {
    for (const oldKey of statKeys.slice(0, statKeys.length - 250)) {
      if (nextStageStats[oldKey].fails === 0) {
        delete nextStageStats[oldKey];
      }
    }
  }

  return {
    ...refreshed,
    completedStagesCount: refreshed.completedStagesCount + (params.won ? 1 : 0),
    totalFailedAttempts: refreshed.totalFailedAttempts + (params.won ? 0 : 1),
    totalCompletedTimeSec:
      refreshed.totalCompletedTimeSec + (params.won ? Math.max(0, params.timeSec) : 0),
    completedSinceLastInterstitial: params.won
      ? refreshed.completedSinceLastInterstitial + 1
      : refreshed.completedSinceLastInterstitial,
    stageStats: nextStageStats,
    dropOffStageId: params.won
      ? Math.min(2000, Math.max(refreshed.dropOffStageId, params.stageId + 1))
      : Math.max(1, params.stageId)
  };
}

export function recordRewardedAdAnalytics(
  analytics: PlayerAnalyticsState | undefined,
  event: 'offered' | 'completed' | 'failed',
  assistType?: RewardedAssistType,
  nowMs: number = Date.now()
): PlayerAnalyticsState {
  const refreshed = refreshRetentionMilestones(analytics, nowMs);
  const nextAssistCounts = { ...refreshed.assistSelectionsByType };
  if (event === 'completed' && assistType) {
    nextAssistCounts[assistType] = (nextAssistCounts[assistType] || 0) + 1;
  }

  return {
    ...refreshed,
    rewardedAdsOffered: refreshed.rewardedAdsOffered + (event === 'offered' ? 1 : 0),
    rewardedAdsCompleted: refreshed.rewardedAdsCompleted + (event === 'completed' ? 1 : 0),
    rewardedAdsFailed: refreshed.rewardedAdsFailed + (event === 'failed' ? 1 : 0),
    assistSelectionsByType: nextAssistCounts
  };
}

export function recordInterstitialAnalytics(
  analytics: PlayerAnalyticsState | undefined,
  nowMs: number = Date.now()
): PlayerAnalyticsState {
  const refreshed = refreshRetentionMilestones(analytics, nowMs);
  return {
    ...refreshed,
    interstitialImpressions: refreshed.interstitialImpressions + 1,
    completedSinceLastInterstitial: 0
  };
}

export interface AnalyticsSummary {
  completedStagesCount: number;
  averageStageTimeSec: number;
  totalFailedAttempts: number;
  rewardedAdsOffered: number;
  rewardedAdsCompleted: number;
  rewardedAdsFailed: number;
  rewardedCompletionRatePct: number;
  interstitialImpressions: number;
  dropOffStageId: number;
  retentionFlags: { d1: boolean; d7: boolean; d30: boolean };
  topStruggleStages: Array<{ stageId: number; fails: number; attempts: number }>;
  assistBreakdown: Record<RewardedAssistType, number>;
}

export function getAnalyticsSummary(analytics: PlayerAnalyticsState | undefined): AnalyticsSummary {
  const base = analytics || createInitialAnalyticsState();
  const avgTime =
    base.completedStagesCount > 0
      ? Number((base.totalCompletedTimeSec / base.completedStagesCount).toFixed(1))
      : 0;
  const completionRate =
    base.rewardedAdsOffered > 0
      ? Math.round((base.rewardedAdsCompleted / base.rewardedAdsOffered) * 100)
      : 0;

  const topStruggleStages = Object.values(base.stageStats)
    .filter((s) => s.fails > 0)
    .sort((a, b) => b.fails - a.fails || b.attempts - a.attempts)
    .slice(0, 5)
    .map((s) => ({ stageId: s.stageId, fails: s.fails, attempts: s.attempts }));

  return {
    completedStagesCount: base.completedStagesCount,
    averageStageTimeSec: avgTime,
    totalFailedAttempts: base.totalFailedAttempts,
    rewardedAdsOffered: base.rewardedAdsOffered,
    rewardedAdsCompleted: base.rewardedAdsCompleted,
    rewardedAdsFailed: base.rewardedAdsFailed,
    rewardedCompletionRatePct: completionRate,
    interstitialImpressions: base.interstitialImpressions,
    dropOffStageId: base.dropOffStageId,
    retentionFlags: base.retentionMilestones,
    topStruggleStages,
    assistBreakdown: base.assistSelectionsByType
  };
}
