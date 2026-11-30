export type Direction = 0 | 1 | 2 | 3; // 0: Up, 1: Right, 2: Down, 3: Left

export type SnakeSpecies = 'coral' | 'green' | 'gold' | 'grey';

export type BombType = 'blast' | 'mega' | 'lightning' | 'frost' | 'vortex' | 'solar';

export type BombTier = 'Standard' | 'Rare' | 'Epic' | 'Mythic';

export type BombSource = 'combo' | 'collectible';

export interface Arrow {
  id: number;
  c: [number, number][]; // coordinates [x, y] of snake body segments (tail at c[0], head at c[c.length-1])
  d: Direction;          // direction snake head faces / slithers
  isPrincess?: boolean;
  isQueen?: boolean;
  species?: SnakeSpecies;
  color?: string;
  pattern?: 'striped' | 'spotted' | 'viper' | 'cobra';
  carriedBomb?: BombType;
  carriedBombCollected?: boolean;
}

export type Snake = Arrow;

export type BombChargeState =
  | 'AVAILABLE'
  | 'SELECTED'
  | 'DRAGGING'
  | 'THROWN'
  | 'DETONATING'
  | 'EFFECT_COMPLETED'
  | 'CANCELLED';

export interface BombCharge {
  id: string;
  type: BombType;
  state: BombChargeState;
  source: BombSource;
  earnedAtCombo?: number;
  collectedStageId?: number;
  collectedStageName?: string;
  collectedAt?: number;
}

export interface BombConfig {
  type: BombType;
  name: string;
  tier: BombTier;
  tierLevel: number;
  milestone: number | null; // null if collectible-only high-tier bomb
  radiusCells: number;
  maxTargets: number; // Infinity for unlimited
  corridorHalfWidthCells?: number; // cross-board rays for Solar Flare
  timerFreezeBonusSec?: number; // bonus time/freeze for Frost Nova
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  abilityLabel: string;
  description: string;
}

export interface BombTargetingResult {
  bombType: BombType;
  centerX: number; // grid coords
  centerY: number; // grid coords
  snakesInRange: number[];
  targetSnakeIds: number[];
  distances: Record<number, number>;
  maxTargets: number;
  lightningLinks: Array<{ fromX: number; fromY: number; toX: number; toY: number; snakeId: number }>;
}

export interface BiteEvent {
  attackerId: number;
  targetId: number;
  biteX: number;
  biteY: number;
  attackerHead: [number, number];
  timestamp: number;
  remainingLives?: number;
}

export type GameMode = 'stage' | 'picture' | 'free' | 'daily';

export type DifficultyBand = 'very_easy' | 'easy' | 'medium' | 'hard' | 'extreme';

export type AdaptiveDifficultyOffset = -1 | 0 | 1;

export type RewardedAssistType =
  | 'extra_life'
  | 'undo_move'
  | 'helpful_hint'
  | 'strategic_assistance'
  | 'continue_run';

export type MilestoneStageId = 100 | 500 | 1000 | 1500 | 2000;

export interface StageConfig {
  id: number;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
  tierName: string;
  chapter?: number;
  stageInChapter?: number;
  difficultyBand?: DifficultyBand;
  difficultyLabel?: string;
  w: number;
  h: number;
  minLen: number;
  maxLen: number;
  parTime: number; // in seconds
  lives: number;
  hints: number;
  description: string;
  isSpecialStage?: 'easy' | 'difficult';
  isQueenStage?: boolean;
  shapeMask?: string;
}

export interface GameSnapshot {
  stageId: number;
  stageName: string;
  mode: GameMode;
  activeArrowIds: number[];
  arrows: Arrow[];
  w: number;
  h: number;
  elapsedSec: number;
  totalStageTime?: number;
  timeLeft?: number;
  score: number;
  mistakes: number;
  hints: number;
  combo: number;
}

export interface MatchRecord {
  id: string;
  timestamp: number;
  mode: GameMode;
  stageName: string;
  won: boolean;
  score: number;
  stars: number;
  timeSec: number;
  mistakes: number;
  arrowsCleared: number;
  totalArrows: number;
  maxCombo: number;
}

export interface StageRecord {
  stageId: number;
  completed: boolean;
  stars: number;
  bestScore: number;
  bestTimeSec: number;
}

export interface CareerScoreCard {
  totalGamesPlayed: number;
  totalGamesWon: number;
  totalArrowsEscaped: number;
  lifetimeScore: number;
  highestSingleScore: number;
  bestComboStreak: number;
  totalPlayTimeSec: number;
  totalCleanTaps: number;
  totalMistakes: number;
  stageProgress: Record<number, StageRecord>;
  recentMatches: MatchRecord[];
}

export interface PictureShape {
  n: string;
  w: number;
  h: number;
  o: (string | number)[][];
}

export interface FreeConfig {
  id: string;
  w: number;
  h: number;
  a: number;
  b: number;
  name: string;
}
