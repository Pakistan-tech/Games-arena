import {
  AdaptiveDifficultyOffset,
  Arrow,
  BombCharge,
  GameMode,
  MatchRecord,
  MilestoneStageId,
  RewardedAssistType,
  StageRecord
} from './game';

export type AuthProviderType = 'google' | 'facebook' | 'guest';

export type LeaderboardTab = 'global' | 'friends' | 'weekly' | 'monthly' | 'all_time';

export interface AdaptivePerformanceProfile {
  winStreak: number;
  failStreak: number;
  recentOutcomes: Array<{ won: boolean; timeRatio: number; mistakes: number }>;
  stageFailCounts: Record<number, number>;
  adaptiveOffset: AdaptiveDifficultyOffset;
  totalRuns: number;
  totalWins: number;
  updatedAtMs: number;
}

export interface MilestoneClaimRecord {
  uid: string;
  milestoneStage: MilestoneStageId;
  code: string;
  serverSignature: string;
  rewardTitle: string;
  rewardSummary: string;
  bonusCoins: number;
  instructions: string;
  claimedAtMs: number;
  expiresAtMs: number;
  redeemed: boolean;
}

export interface StageAnalyticsEntry {
  stageId: number;
  attempts: number;
  wins: number;
  fails: number;
  totalTimeSec: number;
}

export interface PlayerAnalyticsState {
  completedStagesCount: number;
  totalFailedAttempts: number;
  totalCompletedTimeSec: number;
  stageStats: Record<number, StageAnalyticsEntry>;
  rewardedAdsOffered: number;
  rewardedAdsCompleted: number;
  rewardedAdsFailed: number;
  assistSelectionsByType: Record<RewardedAssistType, number>;
  interstitialImpressions: number;
  completedSinceLastInterstitial: number;
  firstSeenAtMs: number;
  lastActiveAtMs: number;
  retentionMilestones: {
    d1: boolean;
    d7: boolean;
    d30: boolean;
  };
  dropOffStageId: number;
}

export interface PlayerPublic {
  uid: string;
  displayName: string;
  displayNameLower: string;
  avatarUrl: string;
  bio: string;
  authProvider: AuthProviderType;
  level: number;
  rankTitle: string;
  totalScore: number;
  weeklyScore: number;
  monthlyScore: number;
  weekBucket: string;
  monthBucket: string;
  highestStageCompleted: number;
  totalSnakesCleared: number;
  highestCombo: number;
  totalBombsCollected: number;
  totalBombsUsed: number;
  gamesPlayed: number;
  gamesWon: number;
  bestCompletionTimeSec: number;
  achievementsCount: number;
  friendCode: string;
  lastSubmissionId?: string;
  scoreAchievedAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PlayerPrivate {
  uid: string;
  email: string;
  authProvider: AuthProviderType;
  currentStageId: number;
  coins: number;
  savedBombs: BombCharge[];
  stageProgress: Record<number, StageRecord>;
  achievements: string[];
  friendUids: string[];
  recentMatches: MatchRecord[];
  totalPlayTimeSec: number;
  totalCleanTaps: number;
  totalMistakes: number;
  highestSingleScore: number;
  claimedMilestones?: Record<number, MilestoneClaimRecord>;
  adaptiveProfile?: AdaptivePerformanceProfile;
  analytics?: PlayerAnalyticsState;
  updatedAtMs: number;
}

export interface PlayerSessionProfile {
  publicProfile: PlayerPublic;
  privateData: PlayerPrivate;
  isCloudBacked: boolean;
  isGuestLocalFallback: boolean;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'mythic';
}

export interface StageRunSubmissionInput {
  submissionId?: string;
  runToken?: string;
  mode: GameMode;
  stageId: number;
  stageName: string;
  won: boolean;
  score: number;
  stars: number;
  timeSec: number;
  mistakes: number;
  arrowsCleared: number;
  totalArrows: number;
  maxCombo: number;
  bombsCollectedDelta: number;
  bombsUsedDelta: number;
  coinsEarnedInRun?: number;
}

export interface VerificationResult {
  verified: boolean;
  submissionId: string;
  awardedDelta: number;
  verificationDigest: string;
  reviewOnly?: boolean;
  rejectedReason?: string;
}

export interface PausedRunState {
  runToken?: string;
  mode: GameMode;
  stageId: number;
  stageName: string;
  picIndex: number;
  freeDiffIndex: number;
  gridW: number;
  gridH: number;
  arrows: Arrow[];
  activeArrowIds: number[];
  depthRounds: number;
  lives: number;
  hints: number;
  hintsUsed: number;
  mistakes: number;
  cleanTaps: number;
  score: number;
  elapsedSec: number;
  totalStageTime: number;
  timeLeft: number;
  parTimeSec: number;
  maxComboRun: number;
  comboAtPause: number;
  comboRemainingMsAtPause: number;
  comboExpiresAtWallMs: number | null;
  pausedAtWallMs: number;
}
