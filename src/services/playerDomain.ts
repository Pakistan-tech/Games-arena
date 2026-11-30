import { BombCharge, StageRecord } from '../types/game';
import {
  AchievementDefinition,
  AuthProviderType,
  LeaderboardTab,
  MilestoneClaimRecord,
  PlayerPrivate,
  PlayerPublic,
  PlayerSessionProfile,
  StageRunSubmissionInput,
  VerificationResult
} from '../types/player';
import {
  createInitialAdaptiveProfile,
  createInitialAnalyticsState
} from './strategyEngine';

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'first_clear',
    title: 'First Escape',
    description: 'Clear your very first Snakes Puzzle stage.',
    icon: '🐍',
    tier: 'bronze'
  },
  {
    id: 'combo_5x',
    title: 'Blast Striker',
    description: 'Chain a 5x combo to unlock the Blast Bomb.',
    icon: '💣',
    tier: 'bronze'
  },
  {
    id: 'combo_10x',
    title: 'Mega Master',
    description: 'Reach a 10x combo within the speed window.',
    icon: '🔥',
    tier: 'silver'
  },
  {
    id: 'combo_15x',
    title: 'Thunder Reflex',
    description: 'Reach a 15x combo to unlock Lightning Bomb.',
    icon: '⚡',
    tier: 'gold'
  },
  {
    id: 'flawless_stage',
    title: 'Perfectionist',
    description: 'Complete a stage with 3 stars and 0 mistakes.',
    icon: '⭐',
    tier: 'silver'
  },
  {
    id: 'bomb_collector',
    title: 'Arsenal Builder',
    description: 'Collect 5 bombs across gameplay.',
    icon: '🎒',
    tier: 'silver'
  },
  {
    id: 'bomb_tactician',
    title: 'Bomb Tactician',
    description: 'Deploy 5 tactical bombs on the board.',
    icon: '🎯',
    tier: 'gold'
  },
  {
    id: 'stage_10',
    title: 'Shape Solver',
    description: 'Complete Stage 10.',
    icon: '🧩',
    tier: 'silver'
  },
  {
    id: 'stage_25',
    title: 'Midpoint Sovereign',
    description: 'Complete Stage 25.',
    icon: '👑',
    tier: 'gold'
  },
  {
    id: 'stage_50',
    title: 'Snakes Puzzle Legend',
    description: 'Complete Stage 50 of the Grand Campaign.',
    icon: '🏆',
    tier: 'mythic'
  },
  {
    id: 'stage_100',
    title: 'Century Sovereign',
    description: 'Clear 100 stages and topple the 10th Queen Boss.',
    icon: '💎',
    tier: 'gold'
  },
  {
    id: 'stage_500',
    title: 'Citadel Conqueror',
    description: 'Clear Stage 500 of the 2,000-stage odyssey.',
    icon: '🛡️',
    tier: 'gold'
  },
  {
    id: 'stage_1000',
    title: 'Millennium Master',
    description: 'Reach the halfway summit by clearing Stage 1000.',
    icon: '🌟',
    tier: 'mythic'
  },
  {
    id: 'stage_2000',
    title: 'Eternal Dragon Monarch',
    description: 'Conquer all 2,000 campaign stages and rescue every Queen.',
    icon: '🐉',
    tier: 'mythic'
  }
];

const PROFANITY_AND_BLOCKED_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'cunt',
  'dick',
  'pussy',
  'nigger',
  'faggot',
  'whore',
  'slut',
  'bastard',
  'retard',
  'nazi',
  'hitler',
  'admin',
  'moderator',
  'gamemaster',
  'officialstaff'
];

export function validatePlayerName(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim().replace(/\s+/g, ' ');
  if (normalized.length < 3) {
    return { valid: false, normalized, error: 'Name must be at least 3 characters long.' };
  }
  if (normalized.length > 20) {
    return { valid: false, normalized, error: 'Name must be 20 characters or fewer.' };
  }
  if (!/^[a-zA-Z0-9_ .-]+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use only letters, numbers, spaces, dots, hyphens, or underscores.'
    };
  }
  const compactLower = normalized.toLowerCase().replace(/[\s_.-]/g, '');
  for (const term of PROFANITY_AND_BLOCKED_TERMS) {
    if (compactLower.includes(term)) {
      return {
        valid: false,
        normalized,
        error: 'That name contains a restricted or inappropriate word.'
      };
    }
  }
  return { valid: true, normalized };
}

export function validateBio(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim();
  if (normalized.length > 160) {
    return { valid: false, normalized, error: 'Bio cannot exceed 160 characters.' };
  }
  const compactLower = normalized.toLowerCase().replace(/[\s_.-]/g, '');
  for (const term of PROFANITY_AND_BLOCKED_TERMS) {
    if (term === 'admin' || term === 'moderator' || term === 'gamemaster' || term === 'officialstaff') continue;
    if (compactLower.includes(term)) {
      return { valid: false, normalized, error: 'Please keep your bio family-friendly.' };
    }
  }
  return { valid: true, normalized };
}

const GUEST_PREFIXES = [
  'SnakeMaster',
  'PuzzleKing',
  'ViperAce',
  'CobraGenius',
  'EmeraldCoil',
  'CoralStriker',
  'GoldSerpent',
  'ShadowFang'
];

export function generateUniqueGuestName(): string {
  const prefix = GUEST_PREFIXES[Math.floor(Math.random() * GUEST_PREFIXES.length)];
  const suffix = Math.floor(10 + Math.random() * 8999);
  return `${prefix}${suffix}`.slice(0, 20);
}

export function generateFriendCode(uid: string): string {
  let hash = 2166136261;
  for (let i = 0; i < uid.length; i++) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `SP-${code}`;
}

export function getCurrentWeekBucket(date: Date = new Date()): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getCurrentMonthBucket(date: Date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function computeLevelAndRank(totalScore: number, highestStageCompleted: number): {
  level: number;
  rankTitle: string;
} {
  const level = Math.max(1, Math.min(999, 1 + Math.floor(totalScore / 1500) + highestStageCompleted));
  const ranks = [
    { title: 'Hatchling', threshold: 0 },
    { title: 'Coral Scout', threshold: 2500 },
    { title: 'Pattern Tracker', threshold: 8000 },
    { title: 'Coil Tactician', threshold: 18000 },
    { title: 'Viper Strategist', threshold: 35000 },
    { title: 'Serpent Sovereign', threshold: 65000 },
    { title: 'Grandmaster Solver', threshold: 110000 },
    { title: 'Snakes Puzzle Legend', threshold: 200000 }
  ];
  let rankTitle = ranks[0].title;
  for (const r of ranks) {
    if (totalScore >= r.threshold) rankTitle = r.title;
  }
  return { level, rankTitle };
}

export function evaluateUnlockedAchievements(params: {
  existing: string[];
  highestStageCompleted: number;
  highestCombo: number;
  totalBombsCollected: number;
  totalBombsUsed: number;
  won?: boolean;
  stars?: number;
  mistakes?: number;
}): string[] {
  const unlocked = new Set(params.existing);
  if (params.highestStageCompleted >= 1 || params.won) unlocked.add('first_clear');
  if (params.highestCombo >= 5) unlocked.add('combo_5x');
  if (params.highestCombo >= 10) unlocked.add('combo_10x');
  if (params.highestCombo >= 15) unlocked.add('combo_15x');
  if (params.won && (params.stars ?? 0) === 3 && (params.mistakes ?? 1) === 0) unlocked.add('flawless_stage');
  if (params.totalBombsCollected >= 5) unlocked.add('bomb_collector');
  if (params.totalBombsUsed >= 5) unlocked.add('bomb_tactician');
  if (params.highestStageCompleted >= 10) unlocked.add('stage_10');
  if (params.highestStageCompleted >= 25) unlocked.add('stage_25');
  if (params.highestStageCompleted >= 50) unlocked.add('stage_50');
  if (params.highestStageCompleted >= 100) unlocked.add('stage_100');
  if (params.highestStageCompleted >= 500) unlocked.add('stage_500');
  if (params.highestStageCompleted >= 1000) unlocked.add('stage_1000');
  if (params.highestStageCompleted >= 2000) unlocked.add('stage_2000');
  return Array.from(unlocked);
}

/**
 * Compute deterministic digest and strict anti-cheat upper-bound validation matching firestore.rules.
 */
export function verifyRunLocally(input: StageRunSubmissionInput, uid: string): VerificationResult {
  const submissionId =
    input.submissionId ||
    `sub_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

  if (!Number.isInteger(input.totalArrows) || input.totalArrows < 1 || input.totalArrows > 160) {
    return {
      verified: false,
      submissionId,
      awardedDelta: 0,
      verificationDigest: 'INVALID_TOTAL_ARROWS',
      rejectedReason: 'Invalid puzzle arrow count.'
    };
  }
  if (!Number.isInteger(input.arrowsCleared) || input.arrowsCleared < 0 || input.arrowsCleared > input.totalArrows) {
    return {
      verified: false,
      submissionId,
      awardedDelta: 0,
      verificationDigest: 'INVALID_ARROWS_CLEARED',
      rejectedReason: 'Cleared snakes exceed total snakes.'
    };
  }
  if (!Number.isInteger(input.maxCombo) || input.maxCombo < 0 || input.maxCombo > input.arrowsCleared) {
    return {
      verified: false,
      submissionId,
      awardedDelta: 0,
      verificationDigest: 'INVALID_COMBO',
      rejectedReason: 'Combo exceeds cleared snakes.'
    };
  }
  if (typeof input.timeSec !== 'number' || !Number.isFinite(input.timeSec) || input.timeSec < 0.1 || input.timeSec > 3600) {
    return {
      verified: false,
      submissionId,
      awardedDelta: 0,
      verificationDigest: 'INVALID_TIME',
      rejectedReason: 'Invalid completion time.'
    };
  }
  if (!input.won && input.score > 0 && input.arrowsCleared === 0) {
    return {
      verified: false,
      submissionId,
      awardedDelta: 0,
      verificationDigest: 'ZERO_CLEARS_NONZERO_SCORE',
      rejectedReason: 'Score must be 0 when no snakes are cleared.'
    };
  }
  const maxLegalScore =
    input.arrowsCleared * 100 * (input.maxCombo + 1) +
    Math.max(0, input.bombsUsedDelta) * 1350 +
    (input.won ? input.totalArrows * 30 + input.maxCombo * 100 + 3000 : 0);
  if (!Number.isInteger(input.score) || input.score < 0 || input.score > maxLegalScore) {
    return {
      verified: false,
      submissionId,
      awardedDelta: 0,
      verificationDigest: 'SCORE_CEILING_EXCEEDED',
      rejectedReason: `Submitted score (${input.score}) exceeds puzzle maximum (${maxLegalScore}).`
    };
  }

  // Deterministic verifiable digest (> 16 chars)
  const payload = `${uid}|${submissionId}|${input.mode}|${input.stageId}|${input.score}|${input.arrowsCleared}|${input.totalArrows}|${input.maxCombo}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const digest = `sp_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}${input.stageId.toString(16).padStart(2, '0')}`;

  return {
    verified: true,
    submissionId,
    awardedDelta: input.won ? input.score : 0,
    verificationDigest: digest
  };
}

export function getLeaderboardSortScore(
  entry: PlayerPublic,
  tab: LeaderboardTab,
  weekBucket: string = getCurrentWeekBucket(),
  monthBucket: string = getCurrentMonthBucket()
): number {
  if (tab === 'weekly') {
    return entry.weekBucket === weekBucket ? entry.weeklyScore : 0;
  }
  if (tab === 'monthly') {
    return entry.monthBucket === monthBucket ? entry.monthlyScore : 0;
  }
  return entry.totalScore;
}

export function sortLeaderboardEntries(
  entries: PlayerPublic[],
  tab: LeaderboardTab,
  weekBucket: string = getCurrentWeekBucket(),
  monthBucket: string = getCurrentMonthBucket()
): PlayerPublic[] {
  return [...entries].sort((a, b) => {
    const scoreA = getLeaderboardSortScore(a, tab, weekBucket, monthBucket);
    const scoreB = getLeaderboardSortScore(b, tab, weekBucket, monthBucket);
    if (scoreB !== scoreA) return scoreB - scoreA;
    // Tie-breaker: player who reached the score earliest ranks higher
    if (a.scoreAchievedAtMs !== b.scoreAchievedAtMs) {
      return a.scoreAchievedAtMs - b.scoreAchievedAtMs;
    }
    return a.uid.localeCompare(b.uid);
  });
}

/**
 * Safely migrate local guest progress into an authenticated social account without
 * creating duplicate accounts or losing stages, bombs, achievements, or stats.
 */
export function mergeGuestIntoCloudSession(
  guestSession: PlayerSessionProfile,
  targetSession: PlayerSessionProfile
): PlayerSessionProfile {
  const gp = guestSession.publicProfile;
  const gpriv = guestSession.privateData;
  const tp = targetSession.publicProfile;
  const tpriv = targetSession.privateData;

  const weekBucket = getCurrentWeekBucket();
  const monthBucket = getCurrentMonthBucket();

  const mergedStageProgress: Record<number, StageRecord> = { ...tpriv.stageProgress };
  for (const [k, gRec] of Object.entries(gpriv.stageProgress)) {
    const sid = Number(k);
    const tRec = mergedStageProgress[sid];
    if (!tRec) {
      mergedStageProgress[sid] = gRec;
    } else {
      mergedStageProgress[sid] = {
        stageId: sid,
        completed: tRec.completed || gRec.completed,
        stars: Math.max(tRec.stars, gRec.stars),
        bestScore: Math.max(tRec.bestScore, gRec.bestScore),
        bestTimeSec:
          tRec.bestTimeSec === 0
            ? gRec.bestTimeSec
            : gRec.bestTimeSec === 0
            ? tRec.bestTimeSec
            : Math.min(tRec.bestTimeSec, gRec.bestTimeSec)
      };
    }
  }

  // Deduplicate saved bombs by charge id
  const bombMap = new Map<string, BombCharge>();
  for (const b of tpriv.savedBombs) {
    if (b.state !== 'EFFECT_COMPLETED') bombMap.set(b.id, b);
  }
  for (const b of gpriv.savedBombs) {
    if (b.state !== 'EFFECT_COMPLETED' && !bombMap.has(b.id)) {
      bombMap.set(b.id, b);
    }
  }
  const mergedBombs = Array.from(bombMap.values()).slice(0, 200);

  const highestStageCompleted = Math.max(tp.highestStageCompleted, gp.highestStageCompleted);
  const highestCombo = Math.max(tp.highestCombo, gp.highestCombo);
  const totalScore = tp.totalScore + gp.totalScore;
  const totalBombsCollected = Math.max(tp.totalBombsCollected, mergedBombs.length) + gp.totalBombsCollected;
  const totalBombsUsed = tp.totalBombsUsed + gp.totalBombsUsed;

  const mergedAchievements = evaluateUnlockedAchievements({
    existing: [...tpriv.achievements, ...gpriv.achievements],
    highestStageCompleted,
    highestCombo,
    totalBombsCollected,
    totalBombsUsed
  });

  const { level, rankTitle } = computeLevelAndRank(totalScore, highestStageCompleted);
  const nowMs = Date.now();

  const mergedMatches = [...tpriv.recentMatches, ...gpriv.recentMatches]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 50);

  return {
    publicProfile: {
      ...tp,
      level,
      rankTitle,
      totalScore,
      weeklyScore:
        (tp.weekBucket === weekBucket ? tp.weeklyScore : 0) +
        (gp.weekBucket === weekBucket ? gp.weeklyScore : 0),
      monthlyScore:
        (tp.monthBucket === monthBucket ? tp.monthlyScore : 0) +
        (gp.monthBucket === monthBucket ? gp.monthlyScore : 0),
      weekBucket,
      monthBucket,
      highestStageCompleted,
      totalSnakesCleared: tp.totalSnakesCleared + gp.totalSnakesCleared,
      highestCombo,
      totalBombsCollected,
      totalBombsUsed,
      gamesPlayed: tp.gamesPlayed + gp.gamesPlayed,
      gamesWon: tp.gamesWon + gp.gamesWon,
      bestCompletionTimeSec:
        tp.bestCompletionTimeSec === 0
          ? gp.bestCompletionTimeSec
          : gp.bestCompletionTimeSec === 0
          ? tp.bestCompletionTimeSec
          : Math.min(tp.bestCompletionTimeSec, gp.bestCompletionTimeSec),
      achievementsCount: mergedAchievements.length,
      updatedAtMs: nowMs
    },
    privateData: {
      ...tpriv,
      currentStageId: Math.max(tpriv.currentStageId, gpriv.currentStageId),
      coins: tpriv.coins + gpriv.coins,
      savedBombs: mergedBombs,
      stageProgress: mergedStageProgress,
      achievements: mergedAchievements,
      friendUids: Array.from(new Set([...tpriv.friendUids, ...gpriv.friendUids])),
      recentMatches: mergedMatches,
      totalPlayTimeSec: tpriv.totalPlayTimeSec + gpriv.totalPlayTimeSec,
      totalCleanTaps: tpriv.totalCleanTaps + gpriv.totalCleanTaps,
      totalMistakes: tpriv.totalMistakes + gpriv.totalMistakes,
      highestSingleScore: Math.max(tpriv.highestSingleScore, gpriv.highestSingleScore),
      claimedMilestones: {
        ...(gpriv.claimedMilestones || {}),
        ...(tpriv.claimedMilestones || {})
      } as Record<number, MilestoneClaimRecord>,
      adaptiveProfile: tpriv.adaptiveProfile || gpriv.adaptiveProfile || createInitialAdaptiveProfile(nowMs),
      analytics: tpriv.analytics || gpriv.analytics || createInitialAnalyticsState(nowMs),
      updatedAtMs: nowMs
    },
    isCloudBacked: targetSession.isCloudBacked,
    isGuestLocalFallback: false
  };
}

export function createInitialSessionObjects(params: {
  uid: string;
  displayName: string;
  avatarUrl: string;
  bio?: string;
  authProvider: AuthProviderType;
  email?: string;
  isCloudBacked: boolean;
  isGuestLocalFallback: boolean;
}): PlayerSessionProfile {
  const nowMs = Date.now();
  const weekBucket = getCurrentWeekBucket();
  const monthBucket = getCurrentMonthBucket();
  return {
    publicProfile: {
      uid: params.uid,
      displayName: params.displayName,
      displayNameLower: params.displayName.toLowerCase(),
      avatarUrl: params.avatarUrl,
      bio: params.bio ?? 'Untangling Snakes Puzzle grids one combo at a time.',
      authProvider: params.authProvider,
      level: 1,
      rankTitle: 'Hatchling',
      totalScore: 0,
      weeklyScore: 0,
      monthlyScore: 0,
      weekBucket,
      monthBucket,
      highestStageCompleted: 0,
      totalSnakesCleared: 0,
      highestCombo: 0,
      totalBombsCollected: 0,
      totalBombsUsed: 0,
      gamesPlayed: 0,
      gamesWon: 0,
      bestCompletionTimeSec: 0,
      achievementsCount: 0,
      friendCode: generateFriendCode(params.uid),
      scoreAchievedAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs
    },
    privateData: {
      uid: params.uid,
      email: params.email ?? '',
      authProvider: params.authProvider,
      currentStageId: 1,
      coins: 0,
      savedBombs: [],
      stageProgress: {
        1: { stageId: 1, completed: false, stars: 0, bestScore: 0, bestTimeSec: 0 }
      },
      achievements: [],
      friendUids: [],
      recentMatches: [],
      totalPlayTimeSec: 0,
      totalCleanTaps: 0,
      totalMistakes: 0,
      highestSingleScore: 0,
      claimedMilestones: {},
      adaptiveProfile: createInitialAdaptiveProfile(nowMs),
      analytics: createInitialAnalyticsState(nowMs),
      updatedAtMs: nowMs
    },
    isCloudBacked: params.isCloudBacked,
    isGuestLocalFallback: params.isGuestLocalFallback
  };
}
