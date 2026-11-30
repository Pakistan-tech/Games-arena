/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Trophy,
  Sun,
  Moon,
  Play,
  Zap,
  Sparkles,
  CheckCircle2,
  Brain,
  Layers,
  ChevronLeft,
  ChevronRight,
  Home,
  User,
  Menu,
  Settings as SettingsIcon,
  Award,
  ShieldCheck
} from 'lucide-react';
import appIconImg from './assets/images/snakes_puzzle_app_icon_1795159043411.jpg';
import { DEFAULT_AVATAR_URL } from './services/avatarAssets';
import {
  Arrow,
  Direction,
  GameMode,
  CareerScoreCard,
  GameSnapshot,
  BiteEvent,
  MilestoneStageId,
  RewardedAssistType
} from './types/game';
import {
  AdaptivePerformanceProfile,
  MilestoneClaimRecord,
  PausedRunState,
  PlayerAnalyticsState,
  PlayerSessionProfile,
  StageRunSubmissionInput
} from './types/player';
import {
  MAX_STAGE_ID,
  analyzePrincessPuzzle,
  generateGuaranteedPuzzle,
  rayHit,
  rayHitDetailed,
  getStageConfig,
  getShapeForStage,
  PICTURE_SHAPES,
  FREE_CONFIGS,
  raster,
  rasterForStage
} from './services/puzzleEngine';
import {
  StageCelebrationCheck,
  checkStageCelebration,
  createAdOfferNonce,
  createInitialAdaptiveProfile,
  createInitialAnalyticsState,
  evaluateAdaptiveProfileUpdate,
  getAnalyticsSummary,
  getChapterDifficultyProfile,
  getEffectiveAdaptiveOffsetForStage,
  recordInterstitialAnalytics,
  recordRewardedAdAnalytics,
  recordStageAttemptAnalytics,
  selectContextualAssistOffers,
  shouldOfferRewardedAssist,
  shouldShowInterstitialBetweenStages
} from './services/strategyEngine';
import {
  BOMB_CONFIGS,
  COMBO_WINDOW_MS,
  ComboBombState,
  applyComboReset,
  applyComboWindowExpired,
  applyManualClear,
  assignBombCarriers,
  getComboRemainingMs,
  isStageDifficult,
  loadComboBombState,
  resolveBombChainReaction,
  saveComboBombState
} from './services/bombEngine';
import { SNAKE_SPECIES_LIST } from './services/snakeSpriteRenderer';
import { sound } from './services/sound';
import { ScoreService } from './services/scoreService';
import {
  ACHIEVEMENTS_CATALOG,
  createInitialSessionObjects,
  generateUniqueGuestName
} from './services/playerDomain';
import {
  claimMilestoneReward,
  fetchPlayerGlobalRank,
  fetchServerSessionRole,
  loadLocalPlayerSession,
  loadPausedRunState,
  savePausedRunState,
  signOutPlayer,
  startVerifiedStageRun,
  submitVerifiedStageRun,
  subscribeAuthSession,
  syncPrivateGameInventory,
  syncStrategyTelemetry
} from './services/playerService';
import { GameBoard, BombDetonationFx } from './components/GameBoard';
import { BombSecuredNotice, HUD } from './components/HUD';
import { setStageClockSnapshot } from './services/stageClockStore';
import { ScorecardModal } from './components/ScorecardModal';
import { StageSelectModal } from './components/StageSelectModal';
import { PictureSelectModal } from './components/PictureSelectModal';
import { VictoryModal } from './components/VictoryModal';
import { AdModal } from './components/AdModal';
import { RewardedAssistModal } from './components/RewardedAssistModal';
import { MilestoneChapterModal } from './components/MilestoneChapterModal';
import { AdminPanel } from './components/AdminPanel';
import { BrainTrainingModal } from './components/BrainTrainingModal';
import { SplashScreen } from './components/SplashScreen';
import { HomeDashboard } from './components/HomeDashboard';
import { LeaderboardView } from './components/LeaderboardView';
import { ProfileView } from './components/ProfileView';
import { AuthGateModal } from './components/AuthGateModal';
import { PauseMenuModal } from './components/PauseMenuModal';
import { SettingsModal } from './components/SettingsModal';
import { OfflineStatusBanner } from './components/PWAInstallButton';

type AppScreen = 'home' | 'play' | 'leaderboard' | 'profile';

export default function App() {
  // Branded Splash Screen state
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  // Top-level Navigation Screen (Launches directly into Home Dashboard)
  const [currentScreen, setCurrentScreen] = useState<AppScreen>('home');

  // Theme & Sound state
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('ae_theme');
      if (stored) return stored === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  });

  const [isMuted, setIsMuted] = useState<boolean>(() => sound.isMuted());

  // Server-authorized Admin Testing & Reviewer State (never granted via URL params, hostnames, or localStorage)
  const [canUseAdmin, setCanUseAdmin] = useState<boolean>(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const isAdminRef = useRef<boolean>(false);
  const adminAssistUsedInRunRef = useRef<boolean>(false);
  useEffect(() => {
    isAdminRef.current = isAdmin;
    if (isAdmin) {
      adminAssistUsedInRunRef.current = true;
      activeRunIsAdminPreviewRef.current = true;
    }
  }, [isAdmin]);
  const [unlimitedLives, setUnlimitedLives] = useState<boolean>(false);
  const [revealFreeArrows, setRevealFreeArrows] = useState<boolean>(false);
  const [freezeTimer, setFreezeTimer] = useState<boolean>(false);

  // Player Auth & Cloud Session
  const [playerSession, setPlayerSession] = useState<PlayerSessionProfile | null>(() =>
    loadLocalPlayerSession()
  );
  const playerSessionRef = useRef<PlayerSessionProfile | null>(playerSession);
  const [globalRank, setGlobalRank] = useState<number | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(() => !loadLocalPlayerSession());
  const [authModalDismissible, setAuthModalDismissible] = useState<boolean>(false);
  const [achievementNotice, setAchievementNotice] = useState<string | null>(null);
  const hydratedSessionUidRef = useRef<string | null>(null);

  useEffect(() => {
    playerSessionRef.current = playerSession;
  }, [playerSession]);

  // Fallback local session object when auth dialog hasn't finished yet
  const activeSessionForUI = useMemo<PlayerSessionProfile>(() => {
    if (playerSession) return playerSession;
    return createInitialSessionObjects({
      uid: 'guest_preview',
      displayName: generateUniqueGuestName(),
      avatarUrl: DEFAULT_AVATAR_URL,
      authProvider: 'guest',
      isCloudBacked: false,
      isGuestLocalFallback: true
    });
  }, [playerSession]);

  // Game Mode State
  const [mode, setMode] = useState<GameMode>('stage');
  const [stageId, setStageId] = useState<number>(1);
  const [picIndex, setPicIndex] = useState<number>(0);
  const [freeDiffIndex, setFreeDiffIndex] = useState<number>(1);

  // Active Puzzle State
  const [gridW, setGridW] = useState<number>(22);
  const [gridH, setGridH] = useState<number>(24);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [activeArrowIds, setActiveArrowIds] = useState<Set<number>>(new Set());
  const [ownGrid, setOwnGrid] = useState<Int16Array>(new Int16Array(0));
  const [depthRounds, setDepthRounds] = useState<number>(1);

  // Gameplay Run State - Three-Life Standard System
  const [lives, setLives] = useState<number>(3);
  const [maxLives] = useState<number>(3);
  const [hints, setHints] = useState<number>(3);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [mistakes, setMistakes] = useState<number>(0);
  const [cleanTaps, setCleanTaps] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [totalStageTime, setTotalStageTime] = useState<number>(75);
  const [frozenTimeLeft, setFrozenTimeLeft] = useState<number>(75);
  const [timeAlertLevel, setTimeAlertLevel] = useState<'normal' | 'warning' | 'critical'>('normal');
  const timeLeftRef = useRef<number>(75);
  const elapsedSecRef = useRef<number>(0);
  const totalStageTimeRef = useRef<number>(75);
  const timeAlertLevelRef = useRef<'normal' | 'warning' | 'critical'>('normal');
  const [stageName, setStageName] = useState<string>('Stage 1: Harmonic Currents (Easy)');

  const computeTimeAlertLevel = (t: number, total: number): 'normal' | 'warning' | 'critical' => {
    if (t <= 0) return 'normal';
    const ratio = total > 0 ? t / total : 1;
    if (ratio <= 0.10 || t <= 10) return 'critical';
    if (ratio <= 0.20) return 'warning';
    return 'normal';
  };

  const syncStageClockRefs = useCallback((nextTimeLeft: number, nextElapsed: number, nextTotal?: number) => {
    const total = nextTotal ?? totalStageTimeRef.current;
    timeLeftRef.current = nextTimeLeft;
    elapsedSecRef.current = nextElapsed;
    if (nextTotal !== undefined) {
      totalStageTimeRef.current = nextTotal;
      setTotalStageTime(nextTotal);
    }
    setStageClockSnapshot(nextTimeLeft, nextElapsed, total);
    const nextLevel = computeTimeAlertLevel(nextTimeLeft, total);
    if (nextLevel !== timeAlertLevelRef.current) {
      timeAlertLevelRef.current = nextLevel;
      setTimeAlertLevel(nextLevel);
    }
  }, []);

  // Paused Run Snapshot preserved across Home / Profile / Leaderboard / App restarts
  const [pausedRun, setPausedRun] = useState<PausedRunState | null>(() => loadPausedRunState());

  // Ref to carry forward remaining lives to next stage upon completion
  const pendingCarryLivesRef = useRef<number | null>(null);

  // Position Remembrance Snapshot for Continue after loss
  const [lastDefeatSnapshot, setLastDefeatSnapshot] = useState<GameSnapshot | null>(null);

  // Consecutive 3-Second Combo & Bomb Inventory System
  const [comboBombState, setComboBombState] = useState<ComboBombState>(() => loadComboBombState());
  const comboBombRef = useRef<ComboBombState>(comboBombState);
  const combo = comboBombState.combo;
  const [maxComboRun, setMaxComboRun] = useState<number>(0);

  // Monotonic active-play clock excluding pause & modal dialogs
  const playClockRef = useRef<{ accMs: number; lastTickMs: number | null }>({
    accMs: 0,
    lastTickMs: null
  });
  const getPlayClockMs = useCallback(() => {
    const pc = playClockRef.current;
    if (pc.lastTickMs === null) return pc.accMs;
    return pc.accMs + Math.max(0, performance.now() - pc.lastTickMs);
  }, []);

  // Wall-clock deadline snapshot to prevent pause/menu combo-window stalling exploits
  const comboPauseSnapshotRef = useRef<{
    comboAtPause: number;
    remainingMsAtPause: number;
    expiresAtWallMs: number | null;
    pausedAtWallMs: number;
  } | null>(null);

  useEffect(() => {
    comboBombRef.current = comboBombState;
    saveComboBombState(comboBombState);
  }, [comboBombState]);

  // Run-scoped telemetry & server-issued run verification state
  const hasSubmittedRunRef = useRef<boolean>(false);
  const activeRunTokenRef = useRef<string | null>(null);
  const activeRunIsAdminPreviewRef = useRef<boolean>(false);
  const markAdminAssistUsed = useCallback(() => {
    if (isAdminRef.current) {
      adminAssistUsedInRunRef.current = true;
      activeRunIsAdminPreviewRef.current = true;
    }
  }, []);
  const coinsAtRunStartRef = useRef<number>(0);
  const adminPreviewCoinsGrantedRef = useRef<boolean>(false);
  const bombsCollectedRunRef = useRef<number>(0);
  const bombsUsedRunRef = useRef<number>(0);

  // In-Stage Bomb Chain Reaction & Detonation FX States
  const boardElementRef = useRef<HTMLDivElement | null>(null);
  const escapingSnakeIdsRef = useRef<Set<number>>(new Set());
  const claimedSnakeIdsRef = useRef<Set<number>>(new Set());
  const collectedCarrierIdsRef = useRef<Set<number>>(new Set());
  const bombWaveTimeoutsRef = useRef<number[]>([]);
  const clearBombWaveTimeouts = useCallback(() => {
    bombWaveTimeoutsRef.current.forEach((tid) => clearTimeout(tid));
    bombWaveTimeoutsRef.current = [];
  }, []);
  const victoryPendingRef = useRef<boolean>(false);
  const pendingVictoryDataRef = useRef<{
    princessId: number;
    finalTotalScore: number;
    streakPeak: number;
    clearedCount: number;
  } | null>(null);
  const princessExitFallbackRef = useRef<number | null>(null);
  const timeExpiredGuardRef = useRef<boolean>(false);
  const noticeSeqRef = useRef<number>(1);
  const [detonationsQueue, setDetonationsQueue] = useState<BombDetonationFx[]>([]);
  const [bombSecuredNotice, setBombSecuredNotice] = useState<BombSecuredNotice | null>(null);
  const [frostBonusActive, setFrostBonusActive] = useState<boolean>(false);
  const [isPrincessSlideWinning, setIsPrincessSlideWinning] = useState<boolean>(false);
  const [wonByPrincess, setWonByPrincess] = useState<boolean>(false);

  // Zoom & Modal/Pause States
  const [zoomLevel, setZoomLevel] = useState<number>(22);
  const [isPaused, setIsPaused] = useState<boolean>(true);
  const [isPauseMenuOpen, setIsPauseMenuOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [isVictory, setIsVictory] = useState<boolean>(false);
  const [isNewHighRecord, setIsNewHighRecord] = useState<boolean>(false);
  const [continueRevivedNotice, setContinueRevivedNotice] = useState<boolean>(false);

  // Recoil & Hint Visual States
  const [hintArrowId, setHintArrowId] = useState<number | null>(null);
  const [recoilArrowId, setRecoilArrowId] = useState<number | null>(null);
  const [hitBlockerId, setHitBlockerId] = useState<number | null>(null);
  const [recoilDirection, setRecoilDirection] = useState<Direction | null>(null);
  const [biteEvent] = useState<BiteEvent | null>(null);

  // Tactical Game-Feel & Juice States
  const [coins, setCoins] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('ae_coins');
        if (stored) return parseInt(stored, 10);
      } catch {
        // ignore
      }
    }
    return 0;
  });
  const coinsRef = useRef<number>(coins);
  useEffect(() => {
    coinsRef.current = coins;
    try {
      localStorage.setItem('ae_coins', coins.toString());
    } catch {
      // ignore
    }
  }, [coins]);

  const handleAddCoins = useCallback((amt: number) => {
    setCoins((c) => c + amt);
  }, []);

  const [isCoinBouncing, setIsCoinBouncing] = useState<boolean>(false);
  const [praiseText, setPraiseText] = useState<string | null>(null);
  const [isComboCracking, setIsComboCracking] = useState<boolean>(false);
  const [isCrackedHeart, setIsCrackedHeart] = useState<boolean>(false);
  const [rainbowModeActive, setRainbowModeActive] = useState<boolean>(false);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [unblockedSnakeIds, setUnblockedSnakeIds] = useState<Set<number>>(new Set());
  const [isScreenShaking, setIsScreenShaking] = useState<boolean>(false);
  const [isBombShaking, setIsBombShaking] = useState<boolean>(false);
  const [isHitStop, setIsHitStop] = useState<boolean>(false);
  const [lastSnakeSlowMo, setLastSnakeSlowMo] = useState<boolean>(false);
  const [idleHintSnakeId, setIdleHintSnakeId] = useState<number | null>(null);
  const [idleHintPhase, setIdleHintPhase] = useState<'blink' | 'wiggle' | null>(null);

  const inputLockedUntilRef = useRef<number>(0);
  const lastActionTimeRef = useRef<number>(performance.now());
  const lastClearTimeRef = useRef<number>(0);

  // Career Scorecard Data & Modals
  const [scoreCard, setScoreCard] = useState<CareerScoreCard>(() => ScoreService.getScoreCard());
  const [isScorecardOpen, setIsScorecardOpen] = useState<boolean>(false);
  const [scorecardTab, setScorecardTab] = useState<'stats' | 'bombs' | 'history'>('stats');
  const [isStageSelectOpen, setIsStageSelectOpen] = useState<boolean>(false);
  const [isPicSelectOpen, setIsPicSelectOpen] = useState<boolean>(false);
  const [isBrainTrainingOpen, setIsBrainTrainingOpen] = useState<boolean>(false);
  const [isAdOpen, setIsAdOpen] = useState<boolean>(false);
  const [adModalMode, setAdModalMode] = useState<'rewarded' | 'interstitial'>('rewarded');
  const [adRewardType, setAdRewardType] = useState<RewardedAssistType>('continue_run');
  const [adOfferNonce, setAdOfferNonce] = useState<string>(() => createAdOfferNonce('continue_run'));
  const [simulateAdFailure, setSimulateAdFailure] = useState<boolean>(false);
  const [isAssistModalOpen, setIsAssistModalOpen] = useState<boolean>(false);
  const [strategicAssistIds, setStrategicAssistIds] = useState<Set<number>>(new Set());

  // Adaptive Difficulty, Retention Analytics, Interstitial Pacing & Milestone/Chapter Modals
  const [adaptiveProfile, setAdaptiveProfile] = useState<AdaptivePerformanceProfile>(
    () => loadLocalPlayerSession()?.privateData.adaptiveProfile || createInitialAdaptiveProfile()
  );
  const adaptiveProfileRef = useRef<AdaptivePerformanceProfile>(adaptiveProfile);
  useEffect(() => {
    adaptiveProfileRef.current = adaptiveProfile;
  }, [adaptiveProfile]);

  const [analyticsState, setAnalyticsState] = useState<PlayerAnalyticsState>(
    () => loadLocalPlayerSession()?.privateData.analytics || createInitialAnalyticsState()
  );
  const analyticsStateRef = useRef<PlayerAnalyticsState>(analyticsState);
  useEffect(() => {
    analyticsStateRef.current = analyticsState;
  }, [analyticsState]);

  const moveHistoryRef = useRef<
    Array<{
      activeIds: number[];
      lives: number;
      mistakes: number;
      score: number;
      cleanTaps: number;
      collectedCarriers: number[];
    }>
  >([]);
  const assistPromptShownThisRunRef = useRef<boolean>(false);
  const analyticsRecordedRunRef = useRef<boolean>(false);
  const lastAdWasInterstitialRef = useRef<boolean>(false);
  const lastInterstitialAtRef = useRef<number>(0);

  const [isMilestoneModalOpen, setIsMilestoneModalOpen] = useState<boolean>(false);
  const [milestoneStageId, setMilestoneStageId] = useState<number>(100);
  const [milestoneIsAdminPreview, setMilestoneIsAdminPreview] = useState<boolean>(false);
  const [milestonePreviewRecord, setMilestonePreviewRecord] = useState<MilestoneClaimRecord | null>(null);
  const [isClaimingMilestone, setIsClaimingMilestone] = useState<boolean>(false);
  const [milestoneClaimError, setMilestoneClaimError] = useState<string | null>(null);

  // Precision game timer
  const gameTimerRef = useRef<number | null>(null);

  // Hydrate persistent bombs, coins, stage progress & global rank whenever player session authenticates
  const hydrateStateFromSession = useCallback((sess: PlayerSessionProfile) => {
    setPlayerSession(sess);
    playerSessionRef.current = sess;

    if (hydratedSessionUidRef.current !== sess.publicProfile.uid) {
      hydratedSessionUidRef.current = sess.publicProfile.uid;

      // Sync cloud/local saved coins & bombs into gameplay state (cloud balance is authoritative)
      setCoins((localCoins) => {
        const authoritativeCoins = sess.isCloudBacked ? sess.privateData.coins : localCoins;
        coinsRef.current = authoritativeCoins;
        return authoritativeCoins;
      });

      if (sess.privateData.savedBombs.length > 0) {
        const cleanCloudBombs = sess.privateData.savedBombs.filter(
          (b) => b.state !== 'EFFECT_COMPLETED' && b.state !== 'THROWN' && b.state !== 'DETONATING'
        );
        if (cleanCloudBombs.length > 0) {
          const existingMap = new Map(comboBombRef.current.inventory.map((b) => [b.id, b]));
          cleanCloudBombs.forEach((b) => {
            if (!existingMap.has(b.id)) {
              existingMap.set(b.id, { ...b, state: 'AVAILABLE' });
            }
          });
          const nextBombState: ComboBombState = {
            ...comboBombRef.current,
            inventory: Array.from(existingMap.values()).slice(0, 200)
          };
          comboBombRef.current = nextBombState;
          setComboBombState(nextBombState);
        }
      }

      // Sync cloud stageProgress & scorecard history with ScoreService
      const card = ScoreService.getScoreCard();
      const mergedStages = { ...card.stageProgress };
      for (const [k, rec] of Object.entries(sess.privateData.stageProgress)) {
        const sid = Number(k);
        const cur = mergedStages[sid];
        if (!cur) {
          mergedStages[sid] = rec;
        } else {
          mergedStages[sid] = {
            stageId: sid,
            completed: cur.completed || rec.completed,
            stars: Math.max(cur.stars, rec.stars),
            bestScore: Math.max(cur.bestScore, rec.bestScore),
            bestTimeSec:
              cur.bestTimeSec === 0
                ? rec.bestTimeSec
                : rec.bestTimeSec === 0
                ? cur.bestTimeSec
                : Math.min(cur.bestTimeSec, rec.bestTimeSec)
          };
        }
      }
      const nextCard: CareerScoreCard = {
        ...card,
        totalGamesPlayed: Math.max(card.totalGamesPlayed, sess.publicProfile.gamesPlayed),
        totalGamesWon: Math.max(card.totalGamesWon, sess.publicProfile.gamesWon),
        totalArrowsEscaped: Math.max(card.totalArrowsEscaped, sess.publicProfile.totalSnakesCleared),
        lifetimeScore: Math.max(card.lifetimeScore, sess.publicProfile.totalScore),
        highestSingleScore: Math.max(card.highestSingleScore, sess.privateData.highestSingleScore),
        bestComboStreak: Math.max(card.bestComboStreak, sess.publicProfile.highestCombo),
        stageProgress: mergedStages,
        recentMatches:
          sess.privateData.recentMatches.length > card.recentMatches.length
            ? sess.privateData.recentMatches
            : card.recentMatches
      };
      ScoreService.saveScoreCard(nextCard);
      setScoreCard(nextCard);

      if (sess.privateData.adaptiveProfile) {
        setAdaptiveProfile(sess.privateData.adaptiveProfile);
        adaptiveProfileRef.current = sess.privateData.adaptiveProfile;
      }
      if (sess.privateData.analytics) {
        setAnalyticsState(sess.privateData.analytics);
        analyticsStateRef.current = sess.privateData.analytics;
      }
    }

    fetchPlayerGlobalRank(sess.publicProfile.totalScore).then((r) => {
      if (r !== null) setGlobalRank(r);
    });

    fetchServerSessionRole().then((role) => {
      setCanUseAdmin(role.isAdmin);
      if (!role.isAdmin) {
        setIsAdmin(false);
      }
    });
  }, []);

  // Live Firebase Auth Subscription
  useEffect(() => {
    const unsub = subscribeAuthSession((sess) => {
      if (sess) {
        hydrateStateFromSession(sess);
        setIsAuthModalOpen(false);
      } else {
        setCanUseAdmin(false);
        setIsAdmin(false);
        const local = loadLocalPlayerSession();
        if (local) {
          hydrateStateFromSession(local);
        } else {
          setPlayerSession(null);
          setIsAuthModalOpen(true);
          setAuthModalDismissible(false);
        }
      }
    });
    return () => unsub();
  }, [hydrateStateFromSession]);

  // Sync theme with DOM
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('ae_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('ae_theme', 'light');
    }
  }, [isDark]);

  // Helper to compute deterministic seed for any target puzzle
  const computeSeedFor = (m: GameMode, sId: number, pIdx: number, fIdx: number) => {
    if (m === 'daily') {
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      return parseInt(today, 10) + 777;
    }
    if (m === 'stage') {
      return sId * 7919 + 104729;
    }
    if (m === 'picture') {
      return (pIdx + 50) * 104729 + 999;
    }
    return (fIdx + 1) * 31337 + 12345;
  };

  // Explicit puzzle loader — ONLY called on explicit new game / restart / stage selection (never on tab/screen switches!)
  const loadPuzzle = useCallback(
    (
      overrides?: {
        mode?: GameMode;
        stageId?: number;
        picIndex?: number;
        freeDiffIndex?: number;
      },
      options?: { startPaused?: boolean }
    ) => {
      if (gameTimerRef.current) clearInterval(gameTimerRef.current);

      const targetMode = overrides?.mode ?? mode;
      const targetStageId = overrides?.stageId ?? stageId;
      const targetPicIndex = overrides?.picIndex ?? picIndex;
      const targetFreeDiffIndex = overrides?.freeDiffIndex ?? freeDiffIndex;

      if (overrides?.mode !== undefined) setMode(targetMode);
      if (overrides?.stageId !== undefined) setStageId(targetStageId);
      if (overrides?.picIndex !== undefined) setPicIndex(targetPicIndex);
      if (overrides?.freeDiffIndex !== undefined) setFreeDiffIndex(targetFreeDiffIndex);

      savePausedRunState(null);
      setPausedRun(null);
      comboPauseSnapshotRef.current = null;

      hasSubmittedRunRef.current = false;
      activeRunTokenRef.current = null;
      activeRunIsAdminPreviewRef.current = Boolean(isAdminRef.current);
      adminAssistUsedInRunRef.current = Boolean(isAdminRef.current);
      coinsAtRunStartRef.current = coinsRef.current;
      adminPreviewCoinsGrantedRef.current = false;
      analyticsRecordedRunRef.current = false;
      assistPromptShownThisRunRef.current = false;
      moveHistoryRef.current = [];
      setStrategicAssistIds(new Set());
      bombsCollectedRunRef.current = 0;
      bombsUsedRunRef.current = 0;

      escapingSnakeIdsRef.current.clear();
      claimedSnakeIdsRef.current.clear();
      collectedCarrierIdsRef.current.clear();
      clearBombWaveTimeouts();
      victoryPendingRef.current = false;
      pendingVictoryDataRef.current = null;
      if (princessExitFallbackRef.current) {
        clearTimeout(princessExitFallbackRef.current);
        princessExitFallbackRef.current = null;
      }
      timeExpiredGuardRef.current = false;
      setIsPrincessSlideWinning(false);
      setWonByPrincess(false);
      setDetonationsQueue([]);
      setBombSecuredNotice(null);
      setFrostBonusActive(false);
      syncStageClockRefs(totalStageTimeRef.current, 0);
      setMistakes(0);
      setHintsUsed(0);
      setCleanTaps(0);
      setScore(0);
      setIsGameOver(false);
      setIsVictory(false);
      setIsNewHighRecord(false);
      setIsPauseMenuOpen(false);
      setIsAssistModalOpen(false);
      setIsMilestoneModalOpen(false);
      setIsPaused(Boolean(options?.startPaused));
      setHintArrowId(null);
      setRecoilArrowId(null);
      setHitBlockerId(null);
      setLastDefeatSnapshot(null);
      setContinueRevivedNotice(false);
      setLastSnakeSlowMo(false);
      lastActionTimeRef.current = performance.now();

      const carry = pendingCarryLivesRef.current;
      pendingCarryLivesRef.current = null;
      const initialLives = carry !== null ? Math.min(3, Math.max(1, carry)) : 3;
      setLives(initialLives);

      let w = 22;
      let h = 24;
      let minL = 3;
      let maxL = 7;
      let stageHints = 3;
      let name = 'Harmonic Currents';
      let mask: Uint8Array | null = null;

      // Difficulty strictly depends on stage progression + performance-only adaptiveOffset (NEVER ads)
      const adaptiveOffsetForStage =
        targetMode === 'stage'
          ? getEffectiveAdaptiveOffsetForStage(adaptiveProfileRef.current, targetStageId)
          : 0;
      const chapterProfile = getChapterDifficultyProfile(targetStageId, adaptiveOffsetForStage);

      if (targetMode === 'stage') {
        const cfg = getStageConfig(targetStageId);
        w = cfg.w;
        h = cfg.h;
        minL = targetStageId <= 50 ? cfg.minLen : chapterProfile.baseMinLen;
        maxL = targetStageId <= 50 ? cfg.maxLen : chapterProfile.baseMaxLen;
        stageHints = cfg.hints;
        name = `Stage ${cfg.id}: ${cfg.name}`;

        const shape = getShapeForStage(targetStageId);
        if (shape) {
          mask = rasterForStage(shape, targetStageId);
          w = shape.w;
          h = shape.h;
          name = `Stage ${targetStageId}: ${shape.n} (${chapterProfile.bandLabel})`;
        } else if (targetStageId === 1) {
          name = 'Stage 1: Harmonic Currents (Very Easy)';
        }
      } else if (targetMode === 'picture') {
        const pic = PICTURE_SHAPES[targetPicIndex];
        w = pic.w;
        h = pic.h;
        minL = 4;
        maxL = 20;
        stageHints = 4;
        name = `Silhouette: ${pic.n}`;
        mask = raster(pic);
      } else if (targetMode === 'daily') {
        w = 20;
        h = 28;
        minL = 5;
        maxL = 24;
        stageHints = 3;
        name = `Daily Challenge (${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`;
      } else {
        const cfg = FREE_CONFIGS[targetFreeDiffIndex];
        w = cfg.w;
        h = cfg.h;
        minL = cfg.a;
        maxL = cfg.b;
        stageHints = 3;
        name = `Free Play: ${cfg.name} (${w}×${h})`;
      }

      setGridW(w);
      setGridH(h);
      setHints(stageHints);
      setStageName(name);

      if (typeof window !== 'undefined') {
        const availWidth = Math.min(window.innerWidth - 32, 880);
        const idealZoom = Math.floor(availWidth / w);
        setZoomLevel(Math.max(14, Math.min(26, idealZoom)));
      }

      const seed = computeSeedFor(targetMode, targetStageId, targetPicIndex, targetFreeDiffIndex);
      const stageTier = targetMode === 'stage' ? getStageConfig(targetStageId).tier : 2;
      const difficult = isStageDifficult(targetStageId, targetMode, targetFreeDiffIndex, stageTier);
      const isHardGeneration =
        targetMode === 'stage'
          ? chapterProfile.isHardGeneration
          : difficult || targetMode === 'daily' || (targetMode === 'free' && targetFreeDiffIndex >= 2);

      const isQueenStage = targetMode === 'stage' && targetStageId % 10 === 0;
      const puzzle = generateGuaranteedPuzzle(w, h, seed, minL, maxL, mask, {
        isHard: isHardGeneration,
        candidateCount: 40,
        isQueenStage,
        chapter: targetMode === 'stage' ? chapterProfile.chapter : undefined,
        difficultyBand: targetMode === 'stage' ? chapterProfile.band : undefined,
        adaptiveOffset: adaptiveOffsetForStage,
        targetChainRatio: targetMode === 'stage' ? chapterProfile.targetChainRatio : undefined,
        turnBias: targetMode === 'stage' ? chapterProfile.turnBias : undefined,
        coilBias: targetMode === 'stage' ? chapterProfile.coilBias : undefined,
        minLineBias: targetMode === 'stage' ? chapterProfile.minLineBias : undefined
      });
      const arrowsWithSpecies = puzzle.arrows.map((a, idx) => ({
        ...a,
        species: a.isPrincess ? undefined : SNAKE_SPECIES_LIST[(idx + (seed % 4)) % SNAKE_SPECIES_LIST.length]
      }));
      const arrowsWithBombs = assignBombCarriers(arrowsWithSpecies, targetStageId, difficult, seed);
      setArrows(arrowsWithBombs);
      setDepthRounds(puzzle.depth);

      const arrowCount = arrowsWithBombs.length;
      const calculatedStageTime = Math.round(arrowCount * 1.5 * 10) / 10;
      syncStageClockRefs(calculatedStageTime, 0, calculatedStageTime);
      setFrozenTimeLeft(calculatedStageTime);

      const initialActive = new Set<number>();
      const own = new Int16Array(w * h).fill(-1);
      arrowsWithBombs.forEach((a) => {
        initialActive.add(a.id);
        a.c.forEach((q) => {
          own[q[1] * w + q[0]] = a.id;
        });
      });

      setActiveArrowIds(initialActive);
      setOwnGrid(own);

      // Issue cryptographic server run token bound to stage/mode & snake count
      if (!options?.startPaused) {
        const isPreviewStage = Boolean(isAdminRef.current) || adminAssistUsedInRunRef.current;
        startVerifiedStageRun({
          mode: targetMode,
          stageId: targetStageId,
          expectedArrows: arrowsWithBombs.length,
          isAdminPreview: isPreviewStage
        }).then((tokenRes) => {
          if (tokenRes.ok && tokenRes.runToken) {
            activeRunTokenRef.current = tokenRes.runToken;
            activeRunIsAdminPreviewRef.current = Boolean(tokenRes.isAdminRun || isPreviewStage);
          }
        });
      }
    },
    [mode, stageId, picIndex, freeDiffIndex, clearBombWaveTimeouts, syncStageClockRefs]
  );

  // Restore exact paused run state into board without regenerating puzzle
  const hydrateFromPausedRun = useCallback((saved: PausedRunState) => {
    activeRunTokenRef.current = saved.runToken ?? null;
    coinsAtRunStartRef.current = coinsRef.current;
    setMode(saved.mode);
    setStageId(saved.stageId);
    setStageName(saved.stageName);
    setPicIndex(saved.picIndex);
    setFreeDiffIndex(saved.freeDiffIndex);
    setGridW(saved.gridW);
    setGridH(saved.gridH);
    setArrows(saved.arrows);
    const activeSet = new Set<number>(saved.activeArrowIds);
    setActiveArrowIds(activeSet);

    const own = new Int16Array(saved.gridW * saved.gridH).fill(-1);
    saved.arrows.forEach((a) => {
      if (activeSet.has(a.id)) {
        a.c.forEach((q) => {
          own[q[1] * saved.gridW + q[0]] = a.id;
        });
      }
    });
    setOwnGrid(own);

    setDepthRounds(saved.depthRounds);
    setLives(saved.lives);
    setHints(saved.hints);
    setHintsUsed(saved.hintsUsed);
    setMistakes(saved.mistakes);
    setCleanTaps(saved.cleanTaps);
    setScore(saved.score);
    syncStageClockRefs(saved.timeLeft, saved.elapsedSec, saved.totalStageTime);
    setFrozenTimeLeft(saved.timeLeft);
    setMaxComboRun(saved.maxComboRun);

    if (typeof window !== 'undefined') {
      const availWidth = Math.min(window.innerWidth - 32, 880);
      const idealZoom = Math.floor(availWidth / saved.gridW);
      setZoomLevel(Math.max(14, Math.min(26, idealZoom)));
    }

    comboPauseSnapshotRef.current = {
      comboAtPause: saved.comboAtPause,
      remainingMsAtPause: saved.comboRemainingMsAtPause,
      expiresAtWallMs: saved.comboExpiresAtWallMs,
      pausedAtWallMs: saved.pausedAtWallMs
    };

    if (saved.comboAtPause > 0 && saved.comboExpiresAtWallMs && Date.now() < saved.comboExpiresAtWallMs) {
      const wallRem = saved.comboExpiresAtWallMs - Date.now();
      const nextComboState: ComboBombState = {
        ...comboBombRef.current,
        combo: saved.comboAtPause,
        lastClearMs: getPlayClockMs() - (COMBO_WINDOW_MS - wallRem)
      };
      comboBombRef.current = nextComboState;
      setComboBombState(nextComboState);
    } else if (comboBombRef.current.combo > 0) {
      const resetState = applyComboReset(comboBombRef.current);
      comboBombRef.current = resetState;
      setComboBombState(resetState);
    }

    setIsPaused(true);
  }, [getPlayClockMs, syncStageClockRefs]);

  // Initial App Boot: restore paused run if present, otherwise prepare default puzzle silently behind Home Dashboard
  useEffect(() => {
    const savedPaused = loadPausedRunState();
    if (savedPaused && savedPaused.arrows?.length > 0 && savedPaused.activeArrowIds?.length > 0) {
      hydrateFromPausedRun(savedPaused);
    } else {
      const initialStage = loadLocalPlayerSession()?.privateData.currentStageId || 1;
      loadPuzzle({ mode: 'stage', stageId: initialStage }, { startPaused: true });
    }
    return () => {
      if (gameTimerRef.current) clearInterval(gameTimerRef.current);
      clearBombWaveTimeouts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Active play check (freezes clock & input during Princess victory slide-out & assist/milestone modals)
  const isPausedOrModal =
    currentScreen !== 'play' ||
    isPaused ||
    isPrincessSlideWinning ||
    isPauseMenuOpen ||
    isSettingsOpen ||
    isAuthModalOpen ||
    isGameOver ||
    isVictory ||
    isAdOpen ||
    isAssistModalOpen ||
    isMilestoneModalOpen ||
    isScorecardOpen ||
    isBrainTrainingOpen ||
    isStageSelectOpen ||
    isPicSelectOpen;

  // Snapshot wall-clock combo deadline before pausing / exiting gameplay
  const captureComboWallClockSnapshot = useCallback(() => {
    const curCombo = comboBombRef.current.combo;
    const remMs = getComboRemainingMs(comboBombRef.current, getPlayClockMs(), COMBO_WINDOW_MS);
    const nowWall = Date.now();
    comboPauseSnapshotRef.current = {
      comboAtPause: curCombo,
      remainingMsAtPause: remMs,
      expiresAtWallMs: curCombo > 0 && remMs > 0 ? nowWall + remMs : null,
      pausedAtWallMs: nowWall
    };
    return comboPauseSnapshotRef.current;
  }, [getPlayClockMs]);

  // Build exact snapshot of the active puzzle board for Main Menu Save & Pause
  const buildPausedRunSnapshot = useCallback((): PausedRunState => {
    const snapCombo = captureComboWallClockSnapshot();
    return {
      runToken: activeRunTokenRef.current ?? undefined,
      mode,
      stageId,
      stageName,
      picIndex,
      freeDiffIndex,
      gridW,
      gridH,
      arrows,
      activeArrowIds: Array.from(activeArrowIds),
      depthRounds,
      lives,
      hints,
      hintsUsed,
      mistakes,
      cleanTaps,
      score,
      elapsedSec: elapsedSecRef.current,
      totalStageTime: totalStageTimeRef.current,
      timeLeft: timeLeftRef.current,
      parTimeSec: totalStageTimeRef.current,
      maxComboRun,
      comboAtPause: snapCombo.comboAtPause,
      comboRemainingMsAtPause: snapCombo.remainingMsAtPause,
      comboExpiresAtWallMs: snapCombo.expiresAtWallMs,
      pausedAtWallMs: snapCombo.pausedAtWallMs
    };
  }, [
    captureComboWallClockSnapshot,
    mode,
    stageId,
    stageName,
    picIndex,
    freeDiffIndex,
    gridW,
    gridH,
    arrows,
    activeArrowIds,
    depthRounds,
    lives,
    hints,
    hintsUsed,
    mistakes,
    cleanTaps,
    score,
    maxComboRun
  ]);

  // Enforce real wall-clock combo expiration when resuming gameplay from Pause Menu or Home Dashboard
  const resumeGameplayWithWallClockCheck = useCallback(
    (sourcePaused?: PausedRunState | null) => {
      const deadline =
        sourcePaused?.comboExpiresAtWallMs ??
        comboPauseSnapshotRef.current?.expiresAtWallMs ??
        null;

      if (comboBombRef.current.combo > 0) {
        if (deadline === null || Date.now() >= deadline) {
          const resetCombo = applyComboReset(comboBombRef.current);
          comboBombRef.current = resetCombo;
          setComboBombState(resetCombo);
        } else {
          const remainingWallMs = Math.max(0, Math.min(COMBO_WINDOW_MS, deadline - Date.now()));
          const playNow = getPlayClockMs();
          const adjustedState: ComboBombState = {
            ...comboBombRef.current,
            lastClearMs: playNow - (COMBO_WINDOW_MS - remainingWallMs)
          };
          comboBombRef.current = adjustedState;
          setComboBombState(adjustedState);
        }
      }

      if (isAdminRef.current) {
        adminAssistUsedInRunRef.current = true;
        activeRunIsAdminPreviewRef.current = true;
      }

      if (!activeRunTokenRef.current && arrows.length > 0) {
        const isPreviewStage = Boolean(isAdminRef.current) || adminAssistUsedInRunRef.current;
        startVerifiedStageRun({
          mode,
          stageId,
          expectedArrows: arrows.length,
          isAdminPreview: isPreviewStage
        }).then((tokenRes) => {
          if (tokenRes.ok && tokenRes.runToken) {
            activeRunTokenRef.current = tokenRes.runToken;
            activeRunIsAdminPreviewRef.current = Boolean(tokenRes.isAdminRun || isPreviewStage);
          }
        });
      }

      comboPauseSnapshotRef.current = null;
      savePausedRunState(null);
      setPausedRun(null);
      lastActionTimeRef.current = performance.now();
      setIsPauseMenuOpen(false);
      setIsPaused(false);
      setCurrentScreen('play');
    },
    [getPlayClockMs, arrows.length, mode, stageId]
  );

  // Open Pause Menu from Gameplay
  const handleOpenPauseMenu = useCallback(() => {
    setFrozenTimeLeft(timeLeftRef.current);
    captureComboWallClockSnapshot();
    setIsPaused(true);
    setIsPauseMenuOpen(true);
  }, [captureComboWallClockSnapshot]);

  // Auto-pause & save run when Android WebView / mobile browser backgrounds
  const autoPauseOnBackground = useCallback(() => {
    if (
      currentScreen === 'play' &&
      !isPaused &&
      !isVictory &&
      !isGameOver &&
      !isPrincessSlideWinning &&
      activeArrowIds.size > 0 &&
      arrows.length > 0
    ) {
      setFrozenTimeLeft(timeLeftRef.current);
      const snapshot = buildPausedRunSnapshot();
      savePausedRunState(snapshot);
      setPausedRun(snapshot);
      setIsPaused(true);
    }
  }, [
    currentScreen,
    isPaused,
    isVictory,
    isGameOver,
    isPrincessSlideWinning,
    activeArrowIds.size,
    arrows.length,
    buildPausedRunSnapshot
  ]);

  const autoPauseOnBackgroundRef = useRef(autoPauseOnBackground);
  useEffect(() => {
    autoPauseOnBackgroundRef.current = autoPauseOnBackground;
  }, [autoPauseOnBackground]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        autoPauseOnBackgroundRef.current();
      }
    };
    const onPageHide = () => {
      autoPauseOnBackgroundRef.current();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  // Save & return cleanly to Home Dashboard (or another screen) without restarting puzzle
  const handleNavigateAwayFromPlay = useCallback(
    (destination: AppScreen) => {
      if (currentScreen === 'play' && !isVictory && !isGameOver && activeArrowIds.size > 0 && arrows.length > 0) {
        setFrozenTimeLeft(timeLeftRef.current);
        const snapshot = buildPausedRunSnapshot();
        savePausedRunState(snapshot);
        setPausedRun(snapshot);
        setIsPaused(true);
      } else if (isVictory || isGameOver) {
        savePausedRunState(null);
        setPausedRun(null);
        setIsVictory(false);
        setIsGameOver(false);
      }
      setIsPauseMenuOpen(false);
      setCurrentScreen(destination);

      if (
        playerSessionRef.current &&
        !adminPreviewCoinsGrantedRef.current &&
        !adminAssistUsedInRunRef.current &&
        !isAdminRef.current
      ) {
        syncPrivateGameInventory(playerSessionRef.current, {
          coins: coinsRef.current,
          savedBombs: comboBombRef.current.inventory,
          currentStageId: stageId
        }).then((updated) => {
          setPlayerSession(updated);
          playerSessionRef.current = updated;
        });
      }
    },
    [currentScreen, isVictory, isGameOver, activeArrowIds.size, arrows.length, buildPausedRunSnapshot, stageId]
  );

  // Helper to launch a fresh stage/mode immediately from Home / Modals
  const launchFreshPuzzle = useCallback(
    (overrides?: { mode?: GameMode; stageId?: number; picIndex?: number; freeDiffIndex?: number }) => {
      pendingCarryLivesRef.current = null;
      loadPuzzle(overrides, { startPaused: false });
      setCurrentScreen('play');
    },
    [loadPuzzle]
  );

  // Record stage attempt into Performance Adaptive Profile + Player Analytics
  const recordStrategyRunOutcome = useCallback(
    (won: boolean, timeTakenSec: number, totalMistakes: number, stageForRun: number) => {
      if (analyticsRecordedRunRef.current) return;
      analyticsRecordedRunRef.current = true;

      const nextAdaptive = evaluateAdaptiveProfileUpdate(adaptiveProfileRef.current, {
        stageId: mode === 'stage' ? stageForRun : 0,
        won,
        timeSec: timeTakenSec,
        parTimeSec: totalStageTime,
        mistakes: totalMistakes
      });
      adaptiveProfileRef.current = nextAdaptive;
      setAdaptiveProfile(nextAdaptive);

      const nextAnalytics = recordStageAttemptAnalytics(analyticsStateRef.current, {
        stageId: mode === 'stage' ? stageForRun : 0,
        won,
        timeSec: timeTakenSec
      });
      analyticsStateRef.current = nextAnalytics;
      setAnalyticsState(nextAnalytics);

      if (playerSessionRef.current) {
        syncStrategyTelemetry(
          playerSessionRef.current,
          nextAdaptive,
          nextAnalytics
        ).then((updated) => {
          setPlayerSession(updated);
          playerSessionRef.current = updated;
        });
      }
    },
    [mode, totalStageTime]
  );

  // Submit verified run outcome to Express /api/submissions/verify & Cloud Firestore (once per run)
  const submitRunOutcomeToCloud = useCallback(
    (input: StageRunSubmissionInput) => {
      recordStrategyRunOutcome(input.won, input.timeSec, input.mistakes, input.stageId);

      if (hasSubmittedRunRef.current) return;
      hasSubmittedRunRef.current = true;

      const sess = playerSessionRef.current;
      if (!sess) return;

      const runToken = activeRunTokenRef.current ?? undefined;
      const isAdminReviewRun =
        activeRunIsAdminPreviewRef.current ||
        adminAssistUsedInRunRef.current ||
        isAdminRef.current;
      const hadNonPreviewToken = Boolean(runToken) && !activeRunIsAdminPreviewRef.current;
      activeRunTokenRef.current = null;
      activeRunIsAdminPreviewRef.current = false;

      if (isAdminReviewRun && hadNonPreviewToken) {
        return;
      }

      const earnedInRun =
        isAdminReviewRun || adminPreviewCoinsGrantedRef.current
          ? 0
          : Math.max(0, Math.min(350, coinsRef.current - coinsAtRunStartRef.current));
      const authoritativeTotalCoins = sess.isCloudBacked
        ? sess.privateData.coins + earnedInRun
        : coinsRef.current;

      submitVerifiedStageRun(
        sess,
        {
          ...input,
          runToken,
          coinsEarnedInRun: earnedInRun
        },
        comboBombRef.current.inventory,
        authoritativeTotalCoins
      ).then((res) => {
        if (res.verified) {
          setPlayerSession(res.session);
          playerSessionRef.current = res.session;
          fetchPlayerGlobalRank(res.session.publicProfile.totalScore).then((r) => {
            if (r !== null) setGlobalRank(r);
          });
          if (res.newlyUnlockedAchievements.length > 0) {
            const titles = res.newlyUnlockedAchievements
              .map((id) => ACHIEVEMENTS_CATALOG.find((a) => a.id === id)?.title || id)
              .join(', ');
            setAchievementNotice(`Achievement Unlocked: ${titles}!`);
            setTimeout(() => setAchievementNotice(null), 4500);
          }
        }
      });
    },
    [recordStrategyRunOutcome]
  );

  // Handle countdown timer expiration (Time = 0.0s)
  const handleTimeExpired = useCallback(() => {
    if (gameTimerRef.current) clearInterval(gameTimerRef.current);
    savePausedRunState(null);
    setPausedRun(null);
    setFrozenTimeLeft(0);

    sound.playDefeat();
    const resetCombo = applyComboReset(comboBombRef.current);
    comboBombRef.current = resetCombo;
    setComboBombState(resetCombo);

    const curElapsed = elapsedSecRef.current;
    const curTotal = totalStageTimeRef.current;
    const snapshot: GameSnapshot = {
      stageId,
      stageName,
      mode,
      activeArrowIds: Array.from(activeArrowIds),
      arrows,
      w: gridW,
      h: gridH,
      elapsedSec: curElapsed,
      totalStageTime: curTotal,
      timeLeft: 0,
      score,
      mistakes: mistakes + 1,
      hints,
      combo: maxComboRun
    };
    setLastDefeatSnapshot(snapshot);

    setLives((l) => Math.max(0, l - 1));
    const clearedCount = Math.max(0, arrows.length - activeArrowIds.size);
    const timeTaken = Math.max(0.5, Math.round(curElapsed * 10) / 10);

    const recordResult = ScoreService.recordGameEnd({
      mode,
      stageId: mode === 'stage' ? stageId : undefined,
      stageName,
      won: false,
      score,
      stars: 0,
      timeSec: Math.round(curElapsed),
      mistakes: mistakes + 1,
      arrowsCleared: clearedCount,
      totalArrows: arrows.length,
      maxCombo: maxComboRun
    });

    setScoreCard(recordResult.card);
    setIsGameOver(true);

    submitRunOutcomeToCloud({
      mode,
      stageId,
      stageName,
      won: false,
      score,
      stars: 0,
      timeSec: timeTaken,
      mistakes: mistakes + 1,
      arrowsCleared: clearedCount,
      totalArrows: Math.max(1, arrows.length),
      maxCombo: maxComboRun,
      bombsCollectedDelta: bombsCollectedRunRef.current,
      bombsUsedDelta: bombsUsedRunRef.current
    });
  }, [
    stageId,
    stageName,
    mode,
    activeArrowIds,
    arrows,
    gridW,
    gridH,
    score,
    mistakes,
    hints,
    maxComboRun,
    submitRunOutcomeToCloud
  ]);

  const handleTimeExpiredRef = useRef(handleTimeExpired);
  useEffect(() => {
    handleTimeExpiredRef.current = handleTimeExpired;
  }, [handleTimeExpired]);

  const hasActiveBoardRef = useRef<boolean>(false);
  hasActiveBoardRef.current = arrows.length > 0 && activeArrowIds.size > 0;

  // Keep monotonic active-play clock frozen whenever paused or off gameplay screen
  useEffect(() => {
    const pc = playClockRef.current;
    const now = performance.now();
    if (isPausedOrModal) {
      if (pc.lastTickMs !== null) {
        pc.accMs += Math.max(0, now - pc.lastTickMs);
        pc.lastTickMs = null;
      }
    } else {
      if (pc.lastTickMs === null) {
        pc.lastTickMs = now;
      }
    }
  }, [isPausedOrModal]);

  // Single-timeout 3-Second Combo Expiration Sync (HUD ComboTimerWidget animates 60fps via GPU DOM ref)
  useEffect(() => {
    if (isPausedOrModal || comboBombState.combo <= 0) {
      return;
    }

    const nowPlayMs = getPlayClockMs();
    const rem = getComboRemainingMs(comboBombRef.current, nowPlayMs, COMBO_WINDOW_MS);
    if (rem <= 0) {
      const expired = applyComboWindowExpired(comboBombRef.current, nowPlayMs, COMBO_WINDOW_MS);
      comboBombRef.current = expired;
      setComboBombState(expired);
      return;
    }

    const tid = window.setTimeout(() => {
      const expiredAtMs = getPlayClockMs();
      const currentRem = getComboRemainingMs(comboBombRef.current, expiredAtMs, COMBO_WINDOW_MS);
      if (currentRem <= 0) {
        const expired = applyComboWindowExpired(comboBombRef.current, expiredAtMs, COMBO_WINDOW_MS);
        comboBombRef.current = expired;
        setComboBombState(expired);
      }
    }, rem + 8);

    return () => clearTimeout(tid);
  }, [isPausedOrModal, comboBombState.combo, comboBombState.lastClearMs, getPlayClockMs]);

  // Pure Countdown Timer Effect (updates stageClockStore at 10Hz — zero root App re-renders)
  useEffect(() => {
    if (isPausedOrModal || (isAdmin && freezeTimer)) {
      if (gameTimerRef.current) clearInterval(gameTimerRef.current);
      return;
    }

    if (gameTimerRef.current) clearInterval(gameTimerRef.current);
    gameTimerRef.current = window.setInterval(() => {
      const nextTimeLeft = Math.max(0, Math.round((timeLeftRef.current - 0.1) * 10) / 10);
      const nextElapsed = elapsedSecRef.current + 0.1;
      syncStageClockRefs(nextTimeLeft, nextElapsed);

      if (!hasActiveBoardRef.current) return;

      if (nextTimeLeft <= 0 && !timeExpiredGuardRef.current) {
        timeExpiredGuardRef.current = true;
        handleTimeExpiredRef.current();
      } else if (
        nextTimeLeft > 0 &&
        nextTimeLeft <= 5.0 &&
        Math.abs(nextTimeLeft - Math.round(nextTimeLeft)) < 0.05
      ) {
        sound.playImpact();
      }
    }, 100);

    return () => {
      if (gameTimerRef.current) clearInterval(gameTimerRef.current);
    };
  }, [isPausedOrModal, isAdmin, freezeTimer, syncStageClockRefs]);

  const arrowByIdMap = useMemo(() => new Map(arrows.map((a) => [a.id, a])), [arrows]);

  // Princess Snake tracking: free status triggers pulsing highlight & lets player win on tap
  const princessArrow = useMemo(
    () => arrows.find((a) => a.isPrincess) ?? null,
    [arrows]
  );

  const isPrincessFree = useMemo(() => {
    if (!princessArrow || !activeArrowIds.has(princessArrow.id)) return false;
    if (ownGrid.length !== gridW * gridH) return false;
    return rayHit(ownGrid, gridW, gridH, princessArrow) < 0;
  }, [princessArrow, activeArrowIds, ownGrid, gridW, gridH]);

  // Helper to find a genuinely free snake for idle hint (prioritizes Princess or her blocker chain)
  const findFreeSnakeId = useCallback(() => {
    if (princessArrow && isPrincessFree && activeArrowIds.has(princessArrow.id)) {
      return princessArrow.id;
    }
    const activeSnakes = arrows.filter((a) => activeArrowIds.has(a.id));
    const freeIds: number[] = [];
    for (const arrow of activeSnakes) {
      if (rayHit(ownGrid, gridW, gridH, arrow) < 0) {
        freeIds.push(arrow.id);
      }
    }
    if (freeIds.length === 0) return null;
    if (princessArrow && activeArrowIds.has(princessArrow.id)) {
      const chainIds = analyzePrincessPuzzle(activeSnakes, gridW, gridH).chainIds;
      const chainFree = freeIds.find((id) => chainIds.has(id));
      if (chainFree !== undefined) return chainFree;
    }
    return freeIds[0];
  }, [princessArrow, isPrincessFree, activeArrowIds, arrows, ownGrid, gridW, gridH]);

  // Idle Hint Timer
  useEffect(() => {
    if (isPausedOrModal || activeArrowIds.size === 0) return;

    const interval = setInterval(() => {
      const idleMs = performance.now() - lastActionTimeRef.current;
      if (idleMs >= 10000) {
        if (idleHintPhase !== 'wiggle') {
          const freeId = findFreeSnakeId();
          if (freeId !== null) {
            setIdleHintSnakeId(freeId);
            setIdleHintPhase('wiggle');
          }
        }
      } else if (idleMs >= 5000) {
        if (idleHintPhase !== 'blink' && idleHintPhase !== 'wiggle') {
          const freeId = findFreeSnakeId();
          if (freeId !== null) {
            setIdleHintSnakeId(freeId);
            setIdleHintPhase('blink');
          }
        }
      } else {
        if (idleHintSnakeId !== null) {
          setIdleHintSnakeId(null);
          setIdleHintPhase(null);
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isPausedOrModal, activeArrowIds.size, idleHintPhase, idleHintSnakeId, findFreeSnakeId]);

  // Coin Landing handler when coin flies into HUD counter
  const handleCoinLanded = useCallback((streak: number) => {
    setIsCoinBouncing(true);
    sound.playCoinDing(streak);
    sound.haptic(15);
    setTimeout(() => setIsCoinBouncing(false), 300);
  }, []);

  // Complete Stage Victory Helper
  const completeStageVictory = useCallback(
    (finalTotalScore: number, streakPeak: number, clearedCountOverride?: number) => {
      setLastSnakeSlowMo(false);
      setIsPrincessSlideWinning(false);
      if (princessExitFallbackRef.current) {
        clearTimeout(princessExitFallbackRef.current);
        princessExitFallbackRef.current = null;
      }
      pendingVictoryDataRef.current = null;
      if (gameTimerRef.current) clearInterval(gameTimerRef.current);
      savePausedRunState(null);
      setPausedRun(null);
      sound.playVictory();

      const snapTimeLeft = timeLeftRef.current;
      const snapTotalTime = totalStageTimeRef.current;
      setFrozenTimeLeft(snapTimeLeft);

      const timeTaken = Math.max(0.1, Math.round((snapTotalTime - snapTimeLeft) * 10) / 10);
      const penalty = mistakes + hintsUsed;
      let stars = 1;
      if (penalty === 0 && snapTimeLeft >= snapTotalTime * 0.3) {
        stars = 3;
      } else if (penalty <= 2 && snapTimeLeft > 0) {
        stars = 2;
      }

      const actualCleared = Math.max(
        1,
        Math.min(
          Math.max(1, arrows.length),
          clearedCountOverride ?? Math.max(1, arrows.length - activeArrowIds.size)
        )
      );

      const recordResult = ScoreService.recordGameEnd({
        mode,
        stageId: mode === 'stage' ? stageId : undefined,
        stageName,
        won: true,
        score: finalTotalScore,
        stars,
        timeSec: timeTaken,
        mistakes,
        arrowsCleared: actualCleared,
        totalArrows: arrows.length,
        maxCombo: streakPeak
      });

      setScore(finalTotalScore);
      setScoreCard(recordResult.card);
      setIsNewHighRecord(recordResult.isNewHighRecord);
      setIsVictory(true);

      const heartBonusCoins = lives * 5;
      if (heartBonusCoins > 0) {
        setCoins((c) => c + heartBonusCoins);
        coinsRef.current += heartBonusCoins;
      }

      submitRunOutcomeToCloud({
        mode,
        stageId,
        stageName,
        won: true,
        score: finalTotalScore,
        stars,
        timeSec: timeTaken,
        mistakes,
        arrowsCleared: actualCleared,
        totalArrows: Math.max(1, arrows.length),
        maxCombo: streakPeak,
        bombsCollectedDelta: bombsCollectedRunRef.current,
        bombsUsedDelta: bombsUsedRunRef.current
      });
    },
    [
      lives,
      mistakes,
      hintsUsed,
      mode,
      stageId,
      stageName,
      arrows.length,
      activeArrowIds.size,
      submitRunOutcomeToCloud
    ]
  );

  // Active bomb-carrying snakes currently remaining inside the stage
  const activeBombCarriersCount = useMemo(
    () => arrows.filter((a) => activeArrowIds.has(a.id) && Boolean(a.carriedBomb) && !a.carriedBombCollected).length,
    [arrows, activeArrowIds]
  );

  // Called by GameBoard as each bomb-blasted snake finishes crawling off-screen
  const handleBombSnakeEscapeDone = useCallback(
    (snakeId: number) => {
      escapingSnakeIdsRef.current.delete(snakeId);
      if (victoryPendingRef.current && escapingSnakeIdsRef.current.size === 0 && !isVictory && !isGameOver) {
        victoryPendingRef.current = false;
        if (princessExitFallbackRef.current) {
          clearTimeout(princessExitFallbackRef.current);
          princessExitFallbackRef.current = null;
        }
        const speedBonus = Math.max(0, Math.floor(timeLeftRef.current * 20));
        const comboBonus = maxComboRun > 1 ? maxComboRun * 100 : 0;
        const flawlessBonus = mistakes === 0 ? 500 : 0;
        completeStageVictory(score + speedBonus + comboBonus + flawlessBonus, maxComboRun, arrows.length);
      }
    },
    [isVictory, isGameOver, maxComboRun, mistakes, score, arrows.length, completeStageVictory]
  );

  // Called by GameBoard when a manually clicked snake (especially the Princess) finishes sliding off-screen
  const handleArrowExitDone = useCallback(
    (exitedId: number) => {
      const pending = pendingVictoryDataRef.current;
      if (
        pending &&
        pending.princessId === exitedId &&
        victoryPendingRef.current &&
        !isVictory &&
        !isGameOver
      ) {
        victoryPendingRef.current = false;
        if (princessExitFallbackRef.current) {
          clearTimeout(princessExitFallbackRef.current);
          princessExitFallbackRef.current = null;
        }
        completeStageVictory(pending.finalTotalScore, pending.streakPeak, pending.clearedCount);
      }
    },
    [isVictory, isGameOver, completeStageVictory]
  );

  // Handle clicking a snake manually (clearing a bomb carrier immediately detonates in-stage!)
  const handleArrowClick = useCallback(
    (arrowId: number) => {
      if (isPausedOrModal) return;

      const now = performance.now();
      if (now < inputLockedUntilRef.current) return;

      lastActionTimeRef.current = now;
      if (idleHintSnakeId !== null) {
        setIdleHintSnakeId(null);
        setIdleHintPhase(null);
      }

      const arrow = arrowByIdMap.get(arrowId);
      if (!arrow || !activeArrowIds.has(arrowId)) return;

      // Capture pre-move snapshot so Rewarded Undo Move can revert cleanly
      moveHistoryRef.current = [
        ...moveHistoryRef.current.slice(-14),
        {
          activeIds: Array.from(activeArrowIds),
          lives,
          mistakes,
          score,
          cleanTaps,
          collectedCarriers: Array.from(collectedCarrierIdsRef.current)
        }
      ];

      const hit = rayHitDetailed(ownGrid, gridW, gridH, arrow);

      if (!hit) {
        const nowPlayMs = getPlayClockMs();
        const clearResult = applyManualClear(comboBombRef.current, nowPlayMs, COMBO_WINDOW_MS);
        const nextBombState = clearResult.nextState;

        comboBombRef.current = nextBombState;
        setComboBombState(nextBombState);

        const nextCombo = nextBombState.combo;
        const nextMaxCombo = Math.max(maxComboRun, nextCombo);
        setMaxComboRun(nextMaxCombo);

        sound.playSlitherSlide(Math.max(1, nextCombo));
        sound.playEscape(Math.max(1, nextCombo));
        if (nextCombo >= 3) {
          sound.playComboStreak(nextCombo);
        }

        const isQuickBonus = lastClearTimeRef.current > 0 && now - lastClearTimeRef.current < 2000;
        lastClearTimeRef.current = now;

        let earnedCoins = 1 + (isQuickBonus ? 1 : 0);
        let praise: string | null = null;

        if (clearResult.newlyEarned.length > 0) {
          sound.playMilestoneUnlocked(nextCombo);
          sound.haptic([30, 20, 40]);
          praise = `${nextCombo}x SPEED STREAK! +5¢ BONUS!`;
          earnedCoins += 5;
        } else if (nextCombo === 2) {
          praise = 'Nice! +1¢';
          earnedCoins += 1;
        } else if (nextCombo === 3) {
          praise = 'Sssweet! +2¢';
          earnedCoins += 2;
        } else if (nextCombo === 4) {
          praise = 'Slithery! +3¢';
          earnedCoins += 3;
        } else if (nextCombo >= 7) {
          praise = `${nextCombo}x Streak! 2x COINS!`;
          earnedCoins += 4;
          setRainbowModeActive(true);
          setTimeout(() => setRainbowModeActive(false), 5000);
        }

        if (rainbowModeActive) {
          earnedCoins *= 2;
        }

        const points = 100 * Math.max(1, nextCombo);

        // Remove the manually cleared snake from the grid immediately
        arrow.c.forEach((q) => {
          ownGrid[q[1] * gridW + q[0]] = -1;
        });

        const nextActive = new Set(activeArrowIds);
        nextActive.delete(arrowId);

        let bombBonusScore = 0;
        let bombBonusCoins = 0;
        let chainVictimsCount = 0;

        // Opposite-to-normal mechanic: if this snake carries a BOM, detonate immediately in-stage
        // destroying blocked nearby non-Princess snakes and triggering chain reactions!
        if (arrow.carriedBomb && !collectedCarrierIdsRef.current.has(arrow.id)) {
          const originBombType = arrow.carriedBomb;
          const chainResult = resolveBombChainReaction(
            arrow,
            arrows,
            activeArrowIds,
            escapingSnakeIdsRef.current,
            claimedSnakeIdsRef.current
          );

          const detonatedCarriers = new Set<number>(
            chainResult.waves.map((w) => w.sourceSnakeId)
          );
          detonatedCarriers.forEach((cid) => collectedCarrierIdsRef.current.add(cid));

          setArrows((prev) =>
            prev.map((a) =>
              detonatedCarriers.has(a.id) ? { ...a, carriedBombCollected: true } : a
            )
          );

          chainResult.allVictimIds.forEach((vid) => {
            claimedSnakeIdsRef.current.add(vid);
            escapingSnakeIdsRef.current.add(vid);
            nextActive.delete(vid);
            const victimSnake = arrowByIdMap.get(vid);
            if (victimSnake) {
              victimSnake.c.forEach((q) => {
                ownGrid[q[1] * gridW + q[0]] = -1;
              });
            }
          });

          chainVictimsCount = chainResult.allVictimIds.length;
          bombsCollectedRunRef.current += chainResult.chainCount;
          bombsUsedRunRef.current += chainResult.chainCount;

          if (chainResult.totalTimeBonusSec > 0) {
            const boostedTime = Math.round((timeLeftRef.current + chainResult.totalTimeBonusSec) * 10) / 10;
            syncStageClockRefs(boostedTime, elapsedSecRef.current);
            setFrostBonusActive(true);
            setTimeout(() => setFrostBonusActive(false), 2200);
          }

          bombBonusScore =
            chainVictimsCount * 120 +
            (chainResult.chainCount > 1 ? chainResult.chainCount * 150 : 0);
          bombBonusCoins = chainVictimsCount * 2 + chainResult.chainCount;

          const originCfg = BOMB_CONFIGS[originBombType];
          const noticeId = ++noticeSeqRef.current;
          setBombSecuredNotice({
            id: noticeId,
            bombType: originBombType,
            title:
              chainResult.chainCount > 1
                ? `${chainResult.chainCount}× CHAIN EXPLOSION!`
                : `${originCfg.name.toUpperCase()} DETONATED!`,
            subtitle:
              chainVictimsCount > 0
                ? `${chainVictimsCount} blocked snake${chainVictimsCount === 1 ? '' : 's'} blasted!`
                : 'Radial blast shockwave triggered!'
          });
          setTimeout(() => {
            setBombSecuredNotice((cur) => (cur?.id === noticeId ? null : cur));
          }, 2400);

          if (chainVictimsCount > 0) {
            praise =
              chainResult.chainCount > 1
                ? `CHAIN ×${chainResult.chainCount}! ${chainVictimsCount} SNAKES BLASTED!`
                : `${originCfg.name.toUpperCase()}! ${chainVictimsCount} BLASTED!`;
          }

          // Dispatch Wave 0 immediately and stagger subsequent chain-reaction waves
          chainResult.waves.forEach((wave, wIdx) => {
            const waveVictims: Arrow[] = [];
            wave.victimIds.forEach((vid) => {
              const s = arrowByIdMap.get(vid);
              if (s) waveVictims.push(s);
            });

            const triggerWaveFx = () => {
              const triggerDramaticHit = (shakeMs: number, hitStopMs: number) => {
                setIsBombShaking(true);
                setTimeout(() => setIsBombShaking(false), shakeMs);
                setIsHitStop(true);
                setTimeout(() => setIsHitStop(false), hitStopMs);
              };

              if (wave.bombType === 'blast') {
                sound.playBlastExplosion();
                sound.haptic([55, 20, 35]);
                triggerDramaticHit(240, 45);
              } else if (wave.bombType === 'frost') {
                sound.playFrostExplosion();
                sound.haptic([35, 15, 40]);
                triggerDramaticHit(260, 50);
              } else if (wave.bombType === 'mega') {
                sound.playMegaExplosion();
                sound.haptic([70, 25, 55]);
                triggerDramaticHit(320, 70);
              } else if (wave.bombType === 'vortex') {
                sound.playVortexExplosion();
                sound.haptic([55, 20, 65]);
                triggerDramaticHit(300, 65);
              } else if (wave.bombType === 'solar') {
                sound.playSolarExplosion();
                sound.haptic([85, 25, 85]);
                triggerDramaticHit(360, 85);
              } else {
                sound.playLightningExplosion();
                sound.haptic([45, 20, 65]);
                triggerDramaticHit(320, 70);
              }

              const fxId = `${arrow.id}-w${wave.waveIndex}-${Math.round(performance.now())}`;
              setDetonationsQueue((prev) => [
                ...prev.slice(-8),
                {
                  id: fxId,
                  bombType: wave.bombType,
                  centerX: wave.centerX,
                  centerY: wave.centerY,
                  targets: waveVictims,
                  lightningLinks: wave.lightningLinks,
                  startedAt: performance.now(),
                  waveIndex: wave.waveIndex
                }
              ]);
            };

            if (wIdx === 0) {
              triggerWaveFx();
            } else {
              const tid = window.setTimeout(triggerWaveFx, wIdx * 175);
              bombWaveTimeoutsRef.current.push(tid);
            }
          });
        }

        if (praise) {
          setPraiseText(praise);
          setTimeout(() => setPraiseText(null), 1400);
        }

        const wonStage = Boolean(arrow.isPrincess) || nextActive.size === 0;
        const isQueenVictory =
          wonStage &&
          (Boolean(arrow.isQueen) ||
            Boolean(princessArrow?.isQueen) ||
            (mode === 'stage' && stageId % 10 === 0));
        const queenCoinsReward = isQueenVictory ? 50 : 0;

        const totalEarnedCoins = earnedCoins + bombBonusCoins + queenCoinsReward;
        const totalPoints = points + bombBonusScore;
        setCoins((c) => c + totalEarnedCoins);
        coinsRef.current += totalEarnedCoins;
        setScore((s) => s + totalPoints);
        setCleanTaps((c) => c + 1);
        setActiveArrowIds(nextActive);

        if (
          (bombBonusCoins > 0 || queenCoinsReward > 0) &&
          playerSessionRef.current &&
          !adminPreviewCoinsGrantedRef.current &&
          !adminAssistUsedInRunRef.current &&
          !isAdminRef.current
        ) {
          syncPrivateGameInventory(playerSessionRef.current, {
            coins: coinsRef.current,
            savedBombs: nextBombState.inventory,
            currentStageId: stageId
          });
        }

        const newlyFreed = new Set<number>();
        nextActive.forEach((id) => {
          const other = arrowByIdMap.get(id);
          if (other && rayHit(ownGrid, gridW, gridH, other) < 0) {
            newlyFreed.add(id);
          }
        });
        if (newlyFreed.size > 0) {
          setUnblockedSnakeIds(newlyFreed);
          setTimeout(() => setUnblockedSnakeIds(new Set()), 500);
          if (princessArrow && newlyFreed.has(princessArrow.id) && clearResult.newlyEarned.length === 0) {
            setPraiseText(
              princessArrow.isQueen
                ? 'PATH CLEAR! TAP ROYAL QUEEN TO WIN! 👑✨'
                : 'PATH CLEAR! TAP WHITE PRINCESS TO WIN! 👑'
            );
            setTimeout(() => setPraiseText(null), 2000);
          }
        }

        if (hintArrowId === arrowId) {
          setHintArrowId(null);
        }

        if (wonStage) {
          const clearedCount = Math.max(1, arrows.length - nextActive.size);
          const speedBonus = Math.max(0, Math.floor(timeLeftRef.current * 20));
          const comboBonus = nextMaxCombo > 1 ? nextMaxCombo * 100 : 0;
          const flawlessBonus = mistakes === 0 ? 500 : 0;
          const royalRescueBonus = isQueenVictory ? 2500 : arrow.isPrincess ? 500 : 0;
          const finalTotalScore = score + totalPoints + speedBonus + comboBonus + flawlessBonus + royalRescueBonus;

          setWonByPrincess(Boolean(arrow.isPrincess || isQueenVictory));
          setLastSnakeSlowMo(true);
          sound.playSubBoom();
          sound.haptic(50);
          setPraiseText(
            isQueenVictory
              ? 'ROYAL QUEEN RESCUED! +2,500 PTS & +50¢ 👑✨'
              : arrow.isPrincess
              ? 'PRINCESS RESCUED! 👑'
              : 'STAGE CLEARED!'
          );
          setTimeout(() => setPraiseText(null), 1800);

          victoryPendingRef.current = true;
          setIsPrincessSlideWinning(true);
          if (arrow.isPrincess || chainVictimsCount === 0) {
            pendingVictoryDataRef.current = {
              princessId: arrowId,
              finalTotalScore,
              streakPeak: nextMaxCombo,
              clearedCount
            };
          }

          if (princessExitFallbackRef.current) clearTimeout(princessExitFallbackRef.current);
          princessExitFallbackRef.current = window.setTimeout(() => {
            if (victoryPendingRef.current && !isVictory && !isGameOver) {
              victoryPendingRef.current = false;
              escapingSnakeIdsRef.current.clear();
              completeStageVictory(finalTotalScore, nextMaxCombo, clearedCount);
            }
          }, chainVictimsCount > 0 ? 1500 : 1150);
        } else if (nextActive.size === 1) {
          setLastSnakeSlowMo(true);
          sound.playSubBoom();
          sound.haptic(50);
        }
      } else {
        // === THE OOPS MOMENT (BLOCKED TAP): RESETS COMBO, PRESERVES BOMBS ===
        const blockerId = hit.blockerId;
        inputLockedUntilRef.current = now + 300;
        const nextMistakes = mistakes + 1;
        setMistakes(nextMistakes);

        setIsHitStop(true);
        setTimeout(() => setIsHitStop(false), 60);

        setIsScreenShaking(true);
        setTimeout(() => setIsScreenShaking(false), 150);

        setRecoilArrowId(arrow.id);
        setRecoilDirection(arrow.d);
        setTimeout(() => {
          setRecoilArrowId(null);
          setRecoilDirection(null);
        }, 300);

        setHitBlockerId(blockerId);
        setTimeout(() => setHitBlockerId(null), 700);

        sound.playBonk();
        sound.playGlassShatter();
        sound.haptic([40, 60, 15]);

        setIsComboCracking(true);
        const resetState = applyComboReset(comboBombRef.current);
        comboBombRef.current = resetState;
        setComboBombState(resetState);
        setTimeout(() => setIsComboCracking(false), 400);

        setIsCrackedHeart(true);
        setTimeout(() => setIsCrackedHeart(false), 600);

        setBlockedNotice(`Blocked by Snake #${blockerId + 1}!`);
        setTimeout(() => setBlockedNotice(null), 2200);

        const nextLives = unlimitedLives ? lives : Math.max(0, lives - 1);
        if (!unlimitedLives) {
          setLives(nextLives);
          if (nextLives <= 0) {
            savePausedRunState(null);
            setPausedRun(null);
            const curElapsed = elapsedSecRef.current;
            const curTimeLeft = timeLeftRef.current;
            const curTotalTime = totalStageTimeRef.current;
            setFrozenTimeLeft(curTimeLeft);
            const clearedCount = Math.max(0, arrows.length - activeArrowIds.size);
            const timeTaken = Math.max(0.5, Math.round(curElapsed * 10) / 10);
            const snapshot: GameSnapshot = {
              stageId,
              stageName,
              mode,
              activeArrowIds: Array.from(activeArrowIds),
              arrows,
              w: gridW,
              h: gridH,
              elapsedSec: curElapsed,
              totalStageTime: curTotalTime,
              timeLeft: curTimeLeft,
              score,
              mistakes: nextMistakes,
              hints,
              combo: maxComboRun
            };
            setLastDefeatSnapshot(snapshot);
            const rec = ScoreService.recordGameEnd({
              mode,
              stageId: mode === 'stage' ? stageId : undefined,
              stageName,
              won: false,
              score,
              stars: 0,
              timeSec: Math.round(curElapsed),
              mistakes: nextMistakes,
              arrowsCleared: clearedCount,
              totalArrows: arrows.length,
              maxCombo: maxComboRun
            });
            setScoreCard(rec.card);

            submitRunOutcomeToCloud({
              mode,
              stageId,
              stageName,
              won: false,
              score,
              stars: 0,
              timeSec: timeTaken,
              mistakes: nextMistakes,
              arrowsCleared: clearedCount,
              totalArrows: Math.max(1, arrows.length),
              maxCombo: maxComboRun,
              bombsCollectedDelta: bombsCollectedRunRef.current,
              bombsUsedDelta: bombsUsedRunRef.current
            });

            setTimeout(() => {
              sound.playDefeat();
              setIsGameOver(true);
            }, 350);
          } else if (
            !assistPromptShownThisRunRef.current &&
            shouldOfferRewardedAssist({
              stageId,
              lives: nextLives,
              mistakesInRun: nextMistakes,
              timeLeft: timeLeftRef.current,
              totalStageTime: totalStageTimeRef.current,
              stageFailsCount: adaptiveProfileRef.current.stageFailCounts[stageId] || 0
            })
          ) {
            assistPromptShownThisRunRef.current = true;
            setTimeout(() => {
              setIsAssistModalOpen(true);
            }, 420);
          }
        }
      }
    },
    [
      isPausedOrModal,
      arrows,
      arrowByIdMap,
      activeArrowIds,
      ownGrid,
      gridW,
      gridH,
      score,
      cleanTaps,
      mistakes,
      maxComboRun,
      unlimitedLives,
      lives,
      hints,
      mode,
      rainbowModeActive,
      idleHintSnakeId,
      hintArrowId,
      stageId,
      stageName,
      princessArrow,
      isVictory,
      isGameOver,
      getPlayClockMs,
      syncStageClockRefs,
      completeStageVictory,
      submitRunOutcomeToCloud
    ]
  );

  // Open single-benefit Rewarded Ad modal
  const openRewardedAdFor = useCallback((type: RewardedAssistType) => {
    setIsAssistModalOpen(false);
    setAdModalMode('rewarded');
    setAdRewardType(type);
    setAdOfferNonce(createAdOfferNonce(type));

    const nextAnalytics = recordRewardedAdAnalytics(analyticsStateRef.current, 'offered', type);
    analyticsStateRef.current = nextAnalytics;
    setAnalyticsState(nextAnalytics);
    if (playerSessionRef.current) {
      syncStrategyTelemetry(
        playerSessionRef.current,
        adaptiveProfileRef.current,
        nextAnalytics
      );
    }
    setIsAdOpen(true);
  }, []);

  // Continue After Loss via Watching Ad (Restores full time & 3 lives, resets run submission guard)
  const handleContinueWithAd = () => {
    openRewardedAdFor('continue_run');
  };

  const advanceToNextStageNow = useCallback(() => {
    const carriedLives = Math.max(1, lives);
    pendingCarryLivesRef.current = carriedLives;
    if (mode === 'stage') {
      const nextId = Math.min(MAX_STAGE_ID, stageId + 1);
      loadPuzzle({ mode: 'stage', stageId: nextId }, { startPaused: false });
    } else {
      loadPuzzle(undefined, { startPaused: false });
    }
    setCurrentScreen('play');
  }, [lives, mode, stageId, loadPuzzle]);

  const handleAdCompleted = useCallback(
    (completedType?: RewardedAssistType) => {
      if (adModalMode === 'interstitial') {
        lastAdWasInterstitialRef.current = true;
        lastInterstitialAtRef.current = Date.now();
        const nextAnalytics = recordInterstitialAnalytics(analyticsStateRef.current);
        analyticsStateRef.current = nextAnalytics;
        setAnalyticsState(nextAnalytics);
        if (playerSessionRef.current) {
          syncStrategyTelemetry(
            playerSessionRef.current,
            adaptiveProfileRef.current,
            nextAnalytics
          );
        }
        setIsAdOpen(false);
        advanceToNextStageNow();
        return;
      }

      const benefitType: RewardedAssistType = completedType || adRewardType;
      lastAdWasInterstitialRef.current = false;

      const nextAnalytics = recordRewardedAdAnalytics(
        analyticsStateRef.current,
        'completed',
        benefitType
      );
      analyticsStateRef.current = nextAnalytics;
      setAnalyticsState(nextAnalytics);
      if (playerSessionRef.current) {
        syncStrategyTelemetry(
          playerSessionRef.current,
          adaptiveProfileRef.current,
          nextAnalytics
        );
      }

      setIsAdOpen(false);
      lastActionTimeRef.current = performance.now();

      // Strictly 1 benefit per completed rewarded advertisement
      if (benefitType === 'extra_life') {
        setLives((l) => Math.min(maxLives + 1, l + 1));
        setPraiseText('REWARD GRANTED: +1 EXTRA LIFE! ❤️');
        setTimeout(() => setPraiseText(null), 2200);
        sound.playVictory();
        return;
      }

      if (benefitType === 'undo_move') {
        const snap = moveHistoryRef.current.pop();
        if (snap) {
          const restoredSet = new Set<number>(snap.activeIds);
          const own = new Int16Array(gridW * gridH).fill(-1);
          arrows.forEach((a) => {
            if (restoredSet.has(a.id)) {
              a.c.forEach((q) => {
                own[q[1] * gridW + q[0]] = a.id;
              });
            }
          });
          collectedCarrierIdsRef.current = new Set(snap.collectedCarriers);
          setArrows((prev) =>
            prev.map((a) => ({
              ...a,
              carriedBombCollected: snap.collectedCarriers.includes(a.id)
            }))
          );
          setActiveArrowIds(restoredSet);
          setOwnGrid(own);
          setLives(snap.lives);
          setMistakes(snap.mistakes);
          setScore(snap.score);
          setCleanTaps(snap.cleanTaps);
          setPraiseText('LAST MOVE UNDONE! ↩️');
          setTimeout(() => setPraiseText(null), 2000);
          sound.playHint();
        }
        return;
      }

      if (benefitType === 'helpful_hint') {
        const bestId = findFreeSnakeId();
        if (bestId !== null) {
          setHintArrowId(bestId);
          setTimeout(() => setHintArrowId(null), 4500);
          setPraiseText('BEST NEXT SNAKE HIGHLIGHTED! 💡');
          setTimeout(() => setPraiseText(null), 2200);
          sound.playHint();
        }
        return;
      }

      if (benefitType === 'strategic_assistance') {
        const activeSnakes = arrows.filter((a) => activeArrowIds.has(a.id));
        const freeIds = activeSnakes
          .filter((a) => rayHit(ownGrid, gridW, gridH, a) < 0)
          .map((a) => a.id);
        const analysis = analyzePrincessPuzzle(activeSnakes, gridW, gridH);
        const guideSet = new Set<number>([
          ...freeIds,
          ...Array.from(analysis.chainIds)
        ]);
        setStrategicAssistIds(guideSet);
        setTimeout(() => setStrategicAssistIds(new Set()), 9000);
        setPraiseText('STRATEGIC PATH GUIDE ACTIVE (9s)! 🧭');
        setTimeout(() => setPraiseText(null), 2400);
        sound.playHint();
        return;
      }

      // 'continue_run' — restores exact board position + 3 lives + full timer
      const restoredTotalTime = Math.max(
        10,
        lastDefeatSnapshot?.totalStageTime ||
          totalStageTime ||
          Math.round(arrows.length * 1.5 * 10) / 10
      );

      hasSubmittedRunRef.current = false;
      analyticsRecordedRunRef.current = false;
      timeExpiredGuardRef.current = false;
      escapingSnakeIdsRef.current.clear();
      claimedSnakeIdsRef.current.clear();
      clearBombWaveTimeouts();
      setDetonationsQueue([]);
      victoryPendingRef.current = false;
      pendingVictoryDataRef.current = null;
      if (princessExitFallbackRef.current) {
        clearTimeout(princessExitFallbackRef.current);
        princessExitFallbackRef.current = null;
      }
      setIsPrincessSlideWinning(false);
      setWonByPrincess(false);
      inputLockedUntilRef.current = 0;
      playClockRef.current = {
        accMs: playClockRef.current.accMs,
        lastTickMs: performance.now()
      };

      if (lastDefeatSnapshot) {
        const remainingSet = new Set(lastDefeatSnapshot.activeArrowIds);
        setActiveArrowIds(remainingSet);

        const own = new Int16Array(gridW * gridH).fill(-1);
        arrows.forEach((a) => {
          if (remainingSet.has(a.id)) {
            a.c.forEach((q) => {
              own[q[1] * gridW + q[0]] = a.id;
            });
          }
        });
        setOwnGrid(own);
        setScore(lastDefeatSnapshot.score);
      }

      syncStageClockRefs(restoredTotalTime, 0, restoredTotalTime);
      setFrozenTimeLeft(restoredTotalTime);
      setLives(3);
      setIsGameOver(false);
      setContinueRevivedNotice(true);
      sound.playVictory();

      setTimeout(() => {
        setContinueRevivedNotice(false);
      }, 4000);
    },
    [
      adModalMode,
      adRewardType,
      advanceToNextStageNow,
      maxLives,
      gridW,
      gridH,
      arrows,
      activeArrowIds,
      ownGrid,
      findFreeSnakeId,
      lastDefeatSnapshot,
      totalStageTime,
      clearBombWaveTimeouts,
      syncStageClockRefs
    ]
  );

  // Restart current stage completely from the beginning
  const handleRestartStage = useCallback(() => {
    clearBombWaveTimeouts();
    setDetonationsQueue([]);
    timeExpiredGuardRef.current = false;
    victoryPendingRef.current = false;
    pendingVictoryDataRef.current = null;
    if (princessExitFallbackRef.current) {
      clearTimeout(princessExitFallbackRef.current);
      princessExitFallbackRef.current = null;
    }
    setIsPrincessSlideWinning(false);
    setWonByPrincess(false);
    setIsGameOver(false);
    setIsVictory(false);
    setIsPauseMenuOpen(false);
    setLastDefeatSnapshot(null);
    pendingCarryLivesRef.current = null;
    const resetState = applyComboReset(comboBombRef.current);
    comboBombRef.current = resetState;
    setComboBombState(resetState);
    setMaxComboRun(0);
    loadPuzzle(undefined, { startPaused: false });
    setCurrentScreen('play');
  }, [loadPuzzle, clearBombWaveTimeouts]);

  // Hint activation (prioritizes freeing the White Princess Snake)
  const handleUseHint = useCallback(() => {
    if (hints <= 0 || isPausedOrModal) return;

    const activeSnakes = arrows.filter((a) => activeArrowIds.has(a.id));
    const freeArrows = activeSnakes.filter((a) => rayHit(ownGrid, gridW, gridH, a) < 0);

    if (freeArrows.length === 0) return;

    let chosen = freeArrows.find((a) => a.isPrincess);
    if (!chosen && princessArrow && activeArrowIds.has(princessArrow.id)) {
      const chainIds = analyzePrincessPuzzle(activeSnakes, gridW, gridH).chainIds;
      const chainFree = freeArrows.filter((a) => chainIds.has(a.id));
      if (chainFree.length > 0) {
        chosen = chainFree[Math.floor(Math.random() * chainFree.length)];
      }
    }
    if (!chosen) {
      chosen = freeArrows[Math.floor(Math.random() * freeArrows.length)];
    }

    sound.playHint();
    setHintArrowId(chosen.id);
    setHints((h) => h - 1);
    setHintsUsed((u) => u + 1);

    setTimeout(() => {
      setHintArrowId(null);
    }, 2800);
  }, [hints, isPausedOrModal, arrows, activeArrowIds, ownGrid, gridW, gridH, princessArrow]);

  // Advance to next progressive stage: checks Chapter/Milestone Celebrations & Every-5-Stages Interstitials cleanly
  const handleNextStage = () => {
    if (mode === 'stage') {
      const celebration = checkStageCelebration(stageId);
      if (celebration.hasCelebration) {
        setIsVictory(false);
        setMilestoneStageId(stageId);
        setMilestoneIsAdminPreview(false);
        setMilestonePreviewRecord(null);
        setMilestoneClaimError(null);
        setIsMilestoneModalOpen(true);
        return;
      }

      if (
        shouldShowInterstitialBetweenStages({
          completedSinceLastInterstitial: analyticsStateRef.current.completedSinceLastInterstitial,
          lastAdWasInterstitial: lastAdWasInterstitialRef.current,
          lastInterstitialShownAtMs: lastInterstitialAtRef.current
        })
      ) {
        setIsVictory(false);
        setAdModalMode('interstitial');
        setAdOfferNonce(createAdOfferNonce('interstitial'));
        setIsAdOpen(true);
        return;
      }
    }
    advanceToNextStageNow();
  };

  const handleClaimMilestone = async (mStage: MilestoneStageId) => {
    if (milestoneIsAdminPreview) {
      setMilestoneClaimError(
        `Admin Preview Mode: clear Stage ${mStage} cleanly on a linked account to claim this code.`
      );
      return;
    }
    const sess = playerSessionRef.current;
    if (!sess) {
      setMilestoneClaimError('Sign in or continue as guest first to bind your milestone reward.');
      return;
    }
    setIsClaimingMilestone(true);
    setMilestoneClaimError(null);
    const res = await claimMilestoneReward(sess, mStage);
    setIsClaimingMilestone(false);

    setPlayerSession(res.session);
    playerSessionRef.current = res.session;
    if (res.record) {
      setMilestonePreviewRecord(res.record);
      if (res.claimed) {
        setCoins(res.session.privateData.coins);
        coinsRef.current = res.session.privateData.coins;
        sound.playMilestoneUnlocked(15);
      }
    }
    if (!res.claimed && res.error) {
      setMilestoneClaimError(res.error);
    }
  };

  // Admin Testing Simulator Actions
  const handleAdminSimulateDefeat = () => {
    markAdminAssistUsed();
    setCurrentScreen('play');
    setFrozenTimeLeft(0);
    syncStageClockRefs(0, elapsedSecRef.current);
    const snapshot: GameSnapshot = {
      stageId,
      stageName,
      mode,
      activeArrowIds: Array.from(activeArrowIds),
      arrows,
      w: gridW,
      h: gridH,
      elapsedSec: elapsedSecRef.current,
      totalStageTime: totalStageTimeRef.current,
      timeLeft: 0,
      score,
      mistakes: mistakes + 1,
      hints,
      combo: maxComboRun
    };
    setLastDefeatSnapshot(snapshot);
    setLives(0);
    setIsGameOver(true);
    sound.playDefeat();
  };

  const handleAdminSimulateAdContinue = () => {
    setCurrentScreen('play');
    if (!lastDefeatSnapshot) {
      const snapshot: GameSnapshot = {
        stageId,
        stageName,
        mode,
        activeArrowIds: Array.from(activeArrowIds),
        arrows,
        w: gridW,
        h: gridH,
        elapsedSec: elapsedSecRef.current,
        totalStageTime: totalStageTimeRef.current,
        timeLeft: timeLeftRef.current,
        score,
        mistakes,
        hints,
        combo: maxComboRun
      };
      setLastDefeatSnapshot(snapshot);
    }
    setIsAdOpen(true);
  };

  const handleAdminSimulateVictory = () => {
    markAdminAssistUsed();
    setCurrentScreen('play');
    setFrozenTimeLeft(timeLeftRef.current);
    const previewBonus = isQueenStage ? 2500 : 500;
    const previewScore = Math.max(score, Math.max(10, arrows.length) * 100 + previewBonus);
    setScore(previewScore);
    setWonByPrincess(true);
    sound.playVictory();
    setIsVictory(true);
  };

  const handleAdminClearToRoyal = () => {
    markAdminAssistUsed();
    setCurrentScreen('play');
    setIsPaused(false);
    const royal = arrows.find((a) => a.isPrincess);
    if (!royal) return;
    const nextActive = new Set<number>([royal.id]);
    const own = new Int16Array(gridW * gridH).fill(-1);
    royal.c.forEach(([x, y]) => {
      own[y * gridW + x] = royal.id;
    });
    setActiveArrowIds(nextActive);
    setOwnGrid(own);
    setUnblockedSnakeIds(new Set([royal.id]));
    setPraiseText(
      royal.isQueen
        ? 'ADMIN: ROYAL QUEEN UNBLOCKED — TAP HER TO WIN! 👑✨'
        : 'ADMIN: PRINCESS UNBLOCKED — TAP HER TO WIN! 👑'
    );
    setTimeout(() => setPraiseText(null), 2400);
    sound.playBombSecured();
  };

  const handleAdminTriggerTestCombo = () => {
    markAdminAssistUsed();
    setCurrentScreen('play');
    setIsPaused(false);
    const playNow = getPlayClockMs();
    const nextComboState: ComboBombState = {
      ...comboBombRef.current,
      combo: 15,
      lastClearMs: playNow,
      awardedMilestones: [5, 10, 15]
    };
    comboBombRef.current = nextComboState;
    setComboBombState(nextComboState);
    setMaxComboRun((m) => Math.max(m, 15));
    setPraiseText('ADMIN: 15× LIGHTNING COMBO ACTIVE!');
    setTimeout(() => setPraiseText(null), 2000);
    sound.playLightningExplosion();
  };

  const handleAdminGrantCoins = () => {
    if (!canUseAdmin || !isAdmin) return;
    markAdminAssistUsed();
    adminPreviewCoinsGrantedRef.current = true;
    setCoins((c) => c + 5000);
    coinsRef.current += 5000;
    sound.playCoinDing(5);
  };

  // God Mode: set of currently unblocked arrows
  const freeArrowIds = useMemo(() => {
    if (!revealFreeArrows) return new Set<number>();
    const free = new Set<number>();
    arrows.forEach((a) => {
      if (activeArrowIds.has(a.id) && rayHit(ownGrid, gridW, gridH, a) < 0) {
        free.add(a.id);
      }
    });
    return free;
  }, [revealFreeArrows, arrows, activeArrowIds, ownGrid, gridW, gridH]);

  // Keyboard navigation during gameplay
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (currentScreen !== 'play') return;
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

      if (e.key === ' ' && !isGameOver && !isVictory && !isAdOpen && !isSettingsOpen) {
        e.preventDefault();
        if (isPauseMenuOpen || isPaused) {
          resumeGameplayWithWallClockCheck(pausedRun);
        } else {
          handleOpenPauseMenu();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (!isScorecardOpen && !isStageSelectOpen && !isPicSelectOpen && !isBrainTrainingOpen && !isAdOpen) {
          handleRestartStage();
        }
      } else if (e.key === 'h' || e.key === 'H') {
        handleUseHint();
      } else if (e.key === 'Escape') {
        if (isSettingsOpen) setIsSettingsOpen(false);
        else if (isScorecardOpen) setIsScorecardOpen(false);
        else if (isStageSelectOpen) setIsStageSelectOpen(false);
        else if (isPicSelectOpen) setIsPicSelectOpen(false);
        else if (isBrainTrainingOpen) setIsBrainTrainingOpen(false);
        else if (isAdOpen) setIsAdOpen(false);
        else if (isPauseMenuOpen) resumeGameplayWithWallClockCheck(pausedRun);
        else if (!isGameOver && !isVictory) handleOpenPauseMenu();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentScreen,
    isGameOver,
    isVictory,
    isAdOpen,
    isSettingsOpen,
    isPauseMenuOpen,
    isPaused,
    pausedRun,
    isScorecardOpen,
    isStageSelectOpen,
    isPicSelectOpen,
    isBrainTrainingOpen,
    handleOpenPauseMenu,
    resumeGameplayWithWallClockCheck,
    handleRestartStage,
    handleUseHint
  ]);

  // Current stage info pill
  const currentStageInfo = useMemo(() => {
    if (mode === 'daily') {
      return {
        title: stageName,
        badge: 'Daily',
        badgeColor: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        description: 'Daily seeded snake puzzle',
        Icon: Sparkles,
        iconColor: 'text-emerald-500'
      };
    }
    if (mode === 'picture') {
      return {
        title: stageName,
        badge: 'Silhouette',
        badgeColor: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
        description: 'Shaped silhouette formation',
        Icon: Sparkles,
        iconColor: 'text-indigo-500'
      };
    }
    if (stageId === 1) {
      return {
        title: 'Stage 1 · Easy (Rhythmic Serpents)',
        badge: 'Easy',
        badgeColor: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        description: 'Dense maze of vibrant cartoon serpents - find the escape paths',
        Icon: Zap,
        iconColor: 'text-blue-500'
      };
    }
    if (stageId === 2) {
      return {
        title: 'Stage 2 · Difficult (Cat Silhouette)',
        badge: 'Difficult',
        badgeColor: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
        description: 'Intricate silhouette formed from tangled serpents',
        Icon: Sparkles,
        iconColor: 'text-purple-500'
      };
    }
    const shape = getShapeForStage(stageId);
    const cfg = getStageConfig(stageId);
    const isQueen = Boolean(cfg.isQueenStage || stageId % 10 === 0);
    if (isQueen) {
      return {
        title: `👑 Stage ${stageId} · Queen Boss (${shape ? `${shape.n} Silhouette` : cfg.name})`,
        badge: 'Queen +50¢',
        badgeColor: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40',
        description: cfg.description,
        Icon: Sparkles,
        iconColor: 'text-amber-500'
      };
    }
    if (shape) {
      return {
        title: `Stage ${stageId} · Difficult (${shape.n} Silhouette)`,
        badge: `${cfg.tierName} Shape`,
        badgeColor: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
        description: `${shape.n} silhouette formed entirely from snakes`,
        Icon: Sparkles,
        iconColor: 'text-purple-500'
      };
    }
    return {
      title: `Stage ${stageId} · ${cfg.tierName} (${cfg.name})`,
      badge: cfg.tierName,
      badgeColor: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
      description: cfg.description,
      Icon: Zap,
      iconColor: 'text-blue-500'
    };
  }, [mode, stageId, stageName]);

  const currentChapterProfile = useMemo(
    () =>
      getChapterDifficultyProfile(
        stageId,
        mode === 'stage' ? getEffectiveAdaptiveOffsetForStage(adaptiveProfile, stageId) : 0
      ),
    [stageId, mode, adaptiveProfile]
  );

  const analyticsSummary = useMemo(
    () => getAnalyticsSummary(analyticsState),
    [analyticsState]
  );

  const activeCelebration: StageCelebrationCheck | null = useMemo(
    () => (isMilestoneModalOpen ? checkStageCelebration(milestoneStageId) : null),
    [isMilestoneModalOpen, milestoneStageId]
  );

  const availableAssistOptions = useMemo(
    () =>
      selectContextualAssistOffers({
        isGameOver,
        hasUndoHistory: moveHistoryRef.current.length > 0,
        lives,
        maxLives,
        hasActiveBoard: activeArrowIds.size > 0
      }),
    [isGameOver, lives, maxLives, activeArrowIds.size, mistakes]
  );

  const isQueenStage = mode === 'stage' && stageId % 10 === 0;
  const savedBombsCount = comboBombState.inventory.filter((b) => b.state !== 'EFFECT_COMPLETED').length;
  const highestUnlockedStage = Math.max(
    1,
    activeSessionForUI.privateData.currentStageId,
    activeSessionForUI.publicProfile.highestStageCompleted + 1
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      {/* Branded Android / PWA Splash Screen */}
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}

      {/* Offline Network Status Banner */}
      <OfflineStatusBanner />

      {/* Achievement Unlock Celebration Toast */}
      {achievementNotice && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-extrabold text-xs shadow-2xl flex items-center gap-2 animate-bounce">
          <Award size={16} />
          <span>{achievementNotice}</span>
        </div>
      )}

      {/* Persistent App Header Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 py-2 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        {/* Brand Icon & Title */}
        <button
          onClick={() => handleNavigateAwayFromPlay('home')}
          className="flex items-center gap-2.5 min-h-[44px] text-left cursor-pointer group shrink-0"
          aria-label="Snakes Puzzle Home"
        >
          <img
            src={appIconImg}
            alt="Snakes Puzzle"
            className="w-9 h-9 rounded-xl object-cover border border-amber-400/50 shadow-sm group-hover:scale-105 transition-transform"
          />
          <div className="leading-tight">
            <span className="block text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              Snakes Puzzle
            </span>
            <span className="hidden sm:block text-[10px] font-mono text-slate-500 dark:text-slate-400">
              {currentScreen === 'play' ? stageName : `Lv.${activeSessionForUI.publicProfile.level} · ${activeSessionForUI.publicProfile.rankTitle}`}
            </span>
          </div>
        </button>

        {/* Primary Screen Navigation Pills (Desktop/Tablet) */}
        <nav className="hidden md:flex items-center gap-1.5">
          {[
            { id: 'home' as const, label: 'Home', Icon: Home },
            { id: 'play' as const, label: pausedRun && currentScreen !== 'play' ? 'Resume Play' : 'Play', Icon: Play },
            { id: 'leaderboard' as const, label: 'Leaderboard', Icon: Trophy },
            { id: 'profile' as const, label: 'Profile', Icon: User }
          ].map(({ id, label, Icon }) => {
            const active = currentScreen === id;
            return (
              <button
                key={id}
                onClick={() => {
                  if (id === 'play') {
                    if (pausedRun) {
                      resumeGameplayWithWallClockCheck(pausedRun);
                    } else if (currentScreen !== 'play') {
                      launchFreshPuzzle({
                        mode: 'stage',
                        stageId: Math.min(MAX_STAGE_ID, highestUnlockedStage)
                      });
                    }
                  } else {
                    handleNavigateAwayFromPlay(id);
                  }
                }}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon size={14} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Quick Actions & Player Chip */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {currentScreen === 'play' && (
            <button
              onClick={handleOpenPauseMenu}
              className="min-h-[44px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
              aria-label="Open Pause and Home Menu"
            >
              <Menu size={16} />
              <span>Menu</span>
            </button>
          )}

          {currentScreen !== 'play' && (
            <button
              onClick={() => handleNavigateAwayFromPlay('leaderboard')}
              className="md:hidden min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="Open Leaderboard"
            >
              <Trophy size={18} />
            </button>
          )}

          {canUseAdmin && (
            <button
              onClick={() => setIsAdmin((a) => !a)}
              className={`min-h-[44px] px-2.5 sm:px-3 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isAdmin
                  ? 'bg-amber-500/20 border-amber-500/60 text-amber-700 dark:text-amber-300 shadow-2xs'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={isAdmin ? 'Admin Review Mode Enabled (Click to toggle)' : 'Enable Admin Review Mode'}
              aria-label="Toggle Admin Review Mode"
            >
              <ShieldCheck size={16} className={isAdmin ? 'text-amber-500' : 'text-slate-400'} />
              <span className="hidden sm:inline">{isAdmin ? 'Admin ON' : 'Admin'}</span>
            </button>
          )}

          <button
            onClick={() => setIsSettingsOpen(true)}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Open Settings"
          >
            <SettingsIcon size={18} />
          </button>

          <button
            onClick={() => setIsDark((d) => !d)}
            className="hidden sm:flex min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 items-center justify-center cursor-pointer"
            title="Toggle theme"
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <button
            onClick={() => handleNavigateAwayFromPlay('profile')}
            className="min-h-[44px] pl-1.5 pr-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 hover:border-blue-400 flex items-center gap-2 cursor-pointer"
            aria-label="Open My Profile"
          >
            <img
              src={activeSessionForUI.publicProfile.avatarUrl || DEFAULT_AVATAR_URL}
              alt={activeSessionForUI.publicProfile.displayName}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR_URL;
              }}
              className="w-7 h-7 rounded-lg object-cover shrink-0"
            />
            <span className="hidden sm:inline text-xs font-bold max-w-[96px] truncate">
              {activeSessionForUI.publicProfile.displayName}
            </span>
          </button>
        </div>
      </header>

      {/* SCREEN 1: HOME DASHBOARD */}
      {currentScreen === 'home' && (
        <main className="flex-1 w-full pb-8">
          <HomeDashboard
            session={activeSessionForUI}
            globalRank={globalRank}
            coins={coins}
            savedBombsCount={savedBombsCount}
            pausedRun={pausedRun}
            currentStageId={Math.min(MAX_STAGE_ID, highestUnlockedStage)}
            onPlayGame={() =>
              launchFreshPuzzle({
                mode: 'stage',
                stageId: Math.min(MAX_STAGE_ID, highestUnlockedStage)
              })
            }
            onResumePausedGame={() => resumeGameplayWithWallClockCheck(pausedRun)}
            onOpenLeaderboard={() => setCurrentScreen('leaderboard')}
            onOpenProfile={() => setCurrentScreen('profile')}
            onOpenSavedBombs={() => {
              setScorecardTab('bombs');
              setIsScorecardOpen(true);
            }}
            onOpenStages={() => setIsStageSelectOpen(true)}
            onOpenDailyChallenge={() => launchFreshPuzzle({ mode: 'daily' })}
            onOpenPictures={() => setIsPicSelectOpen(true)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenUpgradeAuth={() => {
              setAuthModalDismissible(true);
              setIsAuthModalOpen(true);
            }}
          />
        </main>
      )}

      {/* SCREEN 2: LIVE LEADERBOARD */}
      {currentScreen === 'leaderboard' && (
        <main className="flex-1 w-full pb-8">
          <LeaderboardView
            session={activeSessionForUI}
            onSessionUpdated={(next) => {
              setPlayerSession(next);
              playerSessionRef.current = next;
            }}
            onBackHome={() => setCurrentScreen('home')}
          />
        </main>
      )}

      {/* SCREEN 3: PLAYER PROFILE & ACHIEVEMENTS */}
      {currentScreen === 'profile' && (
        <main className="flex-1 w-full pb-8">
          <ProfileView
            session={activeSessionForUI}
            globalRank={globalRank}
            onSessionUpdated={(next) => {
              setPlayerSession(next);
              playerSessionRef.current = next;
            }}
            onOpenUpgradeAuth={() => {
              setAuthModalDismissible(true);
              setIsAuthModalOpen(true);
            }}
            onBackHome={() => setCurrentScreen('home')}
          />
        </main>
      )}

      {/* SCREEN 4: ACTIVE GAMEPLAY */}
      {currentScreen === 'play' && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-3 sm:p-5 flex flex-col justify-start">
          {/* Active Stage Header & Return/Menu Button */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5">
            <div className="flex items-center gap-2">
              <button
                onClick={handleOpenPauseMenu}
                className="min-h-[44px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Pause & Open Main Menu"
              >
                <Home size={15} />
                <span>Home / Menu</span>
              </button>

              {/* Previous Stage Stepper */}
              <button
                onClick={() => {
                  if (stageId > 1) {
                    launchFreshPuzzle({ mode: 'stage', stageId: stageId - 1 });
                  }
                }}
                disabled={stageId <= 1}
                className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs"
                title="Previous Stage"
              >
                <ChevronLeft size={16} />
              </button>

              {/* Current Stage Badge */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-2xs">
                <div className={`p-1 rounded-md ${currentStageInfo.badgeColor} bg-current/10 hidden sm:flex items-center justify-center`}>
                  <currentStageInfo.Icon size={15} className={currentStageInfo.iconColor} />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {currentStageInfo.title}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold border border-blue-500/20">
                    {arrows.length} snakes
                  </span>
                </div>
              </div>

              {/* Next Stage Stepper */}
              <button
                onClick={() => {
                  const canAdvance = isAdmin || stageId === 1 || Boolean(scoreCard.stageProgress[stageId]?.completed);
                  if (canAdvance && stageId < MAX_STAGE_ID) {
                    launchFreshPuzzle({ mode: 'stage', stageId: stageId + 1 });
                  }
                }}
                disabled={!(isAdmin || stageId === 1 || Boolean(scoreCard.stageProgress[stageId]?.completed)) || stageId >= MAX_STAGE_ID}
                className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs"
                title={isAdmin ? 'Next Stage (Admin tester unlocked)' : 'Next Stage'}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Quick Stage 1-2000 Navigator & Mental Skills */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsStageSelectOpen(true)}
                className="min-h-[44px] text-xs font-mono text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 flex items-center gap-1.5 border border-slate-200 dark:border-slate-800 px-3 rounded-xl bg-white dark:bg-slate-900 cursor-pointer shadow-2xs font-medium"
              >
                <Layers size={14} className="text-blue-500" />
                <span>Stages ({stageId}/{MAX_STAGE_ID})</span>
              </button>

              <button
                onClick={() => setIsBrainTrainingOpen(true)}
                className="min-h-[44px] hidden sm:flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/40 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors shadow-2xs"
              >
                <Brain size={14} />
                <span>Mental Skills</span>
              </button>
            </div>
          </div>

          {/* Continue Revived Notice */}
          {continueRevivedNotice && (
            <div className="mb-2.5 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between animate-fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-500" />
                <span>Continued from exact board position! 3 Lives restored and timer replenished.</span>
              </div>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                STATE RESTORED
              </span>
            </div>
          )}

          {/* HUD Cluster */}
          <HUD
            lives={lives}
            maxLives={maxLives}
            arrowsRemaining={activeArrowIds.size}
            totalArrows={arrows.length}
            totalStageTime={totalStageTime}
            timeAlertLevel={timeAlertLevel}
            score={score}
            coins={coins}
            isCoinBouncing={isCoinBouncing}
            praiseText={praiseText}
            bombSecuredNotice={bombSecuredNotice}
            frostBonusActive={frostBonusActive}
            isComboCracking={isComboCracking}
            isCrackedHeart={isCrackedHeart}
            rainbowModeActive={rainbowModeActive}
            blockedNotice={blockedNotice}
            combo={combo}
            comboLastClearMs={comboBombState.lastClearMs}
            getPlayClockMs={getPlayClockMs}
            isPausedOrModal={isPausedOrModal}
            awardedMilestones={comboBombState.awardedMilestones}
            activeBombCarriersCount={activeBombCarriersCount}
            hintsRemaining={hints}
            onUseHint={handleUseHint}
            onRestart={handleRestartStage}
            isPaused={isPaused}
            onTogglePause={() => {
              if (isPaused) {
                resumeGameplayWithWallClockCheck(pausedRun);
              } else {
                setFrozenTimeLeft(timeLeftRef.current);
                captureComboWallClockSnapshot();
                setIsPaused(true);
              }
            }}
            onOpenPauseMenu={handleOpenPauseMenu}
            zoomLevel={zoomLevel}
            onZoomChange={setZoomLevel}
            onOpenScorecard={() => {
              setScorecardTab('stats');
              setIsScorecardOpen(true);
            }}
            onOpenBrainTraining={() => setIsBrainTrainingOpen(true)}
            hasPrincess={Boolean(princessArrow)}
            isPrincessFree={isPrincessFree}
            isQueenStage={isQueenStage}
            difficultyLabel={mode === 'stage' ? currentChapterProfile.bandLabel : undefined}
            chapterLabel={mode === 'stage' ? `Ch.${currentChapterProfile.chapter}` : undefined}
            strategicAssistActive={strategicAssistIds.size > 0}
            onOpenAssist={() => setIsAssistModalOpen(true)}
          />

          {/* Interactive Physics Board with 4-Species Textured Snakes, White Princess & In-Stage Bomb Chain FX */}
          <div
            className={`relative transition-all duration-300 rounded-2xl ${
              timeAlertLevel === 'critical'
                ? 'ring-4 ring-rose-500/50 shadow-2xl shadow-rose-500/30'
                : ''
            }`}
          >
            <GameBoard
              w={gridW}
              h={gridH}
              arrows={arrows}
              activeArrowIds={activeArrowIds}
              hintArrowId={hintArrowId}
              recoilArrowId={recoilArrowId}
              hitBlockerId={hitBlockerId}
              recoilDirection={recoilDirection}
              onArrowClick={handleArrowClick}
              zoomLevel={zoomLevel}
              isPaused={isPausedOrModal && !isPrincessSlideWinning}
              isPrincessFree={isPrincessFree}
              revealFreeArrows={revealFreeArrows}
              freeArrowIds={freeArrowIds}
              unblockedSnakeIds={unblockedSnakeIds}
              strategicAssistIds={strategicAssistIds}
              isScreenShaking={isScreenShaking}
              isBombShaking={isBombShaking}
              isHitStop={isHitStop}
              lastSnakeSlowMo={lastSnakeSlowMo}
              idleHintSnakeId={idleHintSnakeId}
              idleHintPhase={idleHintPhase}
              rainbowMode={rainbowModeActive}
              onCoinLanded={handleCoinLanded}
              onArrowExitDone={handleArrowExitDone}
              onBombSnakeEscapeDone={handleBombSnakeEscapeDone}
              biteEvent={biteEvent}
              boardElementRef={boardElementRef}
              detonationsQueue={detonationsQueue}
            />

            {/* Inline Quick-Resume Overlay when Paused without Pause Menu Open */}
            {isPaused && !isPauseMenuOpen && (
              <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm rounded-xl flex items-center justify-center p-4 z-20">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center max-w-xs w-full shadow-xl space-y-3">
                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    Game Paused
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Timer &amp; snake motion frozen cleanly.
                  </p>
                  <button
                    onClick={() => resumeGameplayWithWallClockCheck(pausedRun)}
                    className="w-full min-h-[46px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-colors cursor-pointer"
                  >
                    <Play size={15} className="fill-white" />
                    <span>Resume Game</span>
                  </button>
                  <button
                    onClick={() => handleNavigateAwayFromPlay('home')}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Home size={15} />
                    <span>Save &amp; Main Menu</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
            <span>Tap free snakes within 3.0s for speed combos · Clear glowing Bomb Snakes to trigger radial chain explosions!</span>
            <span>Space: Pause · H: Hint · R: Restart · Esc: Menu</span>
          </div>
        </main>
      )}

      {/* Pause Menu Modal */}
      <PauseMenuModal
        isOpen={isPauseMenuOpen}
        stageName={stageName}
        timeLeft={frozenTimeLeft}
        lives={lives}
        snakesLeft={activeArrowIds.size}
        onResume={() => resumeGameplayWithWallClockCheck(pausedRun)}
        onRestartStage={handleRestartStage}
        onMainMenu={() => handleNavigateAwayFromPlay('home')}
        onOpenSettings={() => {
          setIsPauseMenuOpen(false);
          setIsSettingsOpen(true);
        }}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        isDark={isDark}
        isMuted={isMuted}
        isAdmin={canUseAdmin && isAdmin}
        canUseAdmin={canUseAdmin}
        session={playerSession}
        onToggleTheme={() => setIsDark((d) => !d)}
        onToggleMute={() => {
          const muted = sound.toggleMute();
          setIsMuted(muted);
        }}
        onToggleAdmin={() => {
          if (canUseAdmin) {
            setIsAdmin((a) => {
              const next = !a;
              if (next) {
                adminAssistUsedInRunRef.current = true;
                activeRunIsAdminPreviewRef.current = true;
              }
              return next;
            });
          }
        }}
        onSwitchAccount={() => {
          setAuthModalDismissible(true);
          setIsAuthModalOpen(true);
        }}
        onSignOut={async () => {
          hydratedSessionUidRef.current = null;
          setCanUseAdmin(false);
          setIsAdmin(false);
          await signOutPlayer();
          setPlayerSession(null);
          playerSessionRef.current = null;
          setPausedRun(null);
          setCurrentScreen('home');
          setAuthModalDismissible(false);
          setIsAuthModalOpen(true);
        }}
        onClose={() => setIsSettingsOpen(false)}
      />

      {/* Google / Facebook / Instant Guest Auth Modal */}
      <AuthGateModal
        isOpen={isAuthModalOpen}
        canDismiss={authModalDismissible}
        currentGuestSession={playerSession?.publicProfile.authProvider === 'guest' ? playerSession : null}
        onAuthenticated={(sess) => {
          hydrateStateFromSession(sess);
          setIsAuthModalOpen(false);
          setAuthModalDismissible(true);
        }}
        onDismiss={() => setIsAuthModalOpen(false)}
      />

      {/* Admin Testing Dock (Server-Authorized Reviewer Only) */}
      <AdminPanel
        isAdmin={canUseAdmin && isAdmin}
        onToggleAdmin={() => setIsAdmin(false)}
        currentStageId={stageId}
        onSelectStage={(id) => launchFreshPuzzle({ mode: 'stage', stageId: id })}
        onOpenStageSelect={() => setIsStageSelectOpen(true)}
        onOpenPictureSelect={() => setIsPicSelectOpen(true)}
        onLaunchDaily={() => launchFreshPuzzle({ mode: 'daily' })}
        onLaunchFreeMaster={() => launchFreshPuzzle({ mode: 'free', freeDiffIndex: 3 })}
        onSimulateDefeat={handleAdminSimulateDefeat}
        onSimulateAdContinue={() => {
          setCurrentScreen('play');
          handleAdminSimulateAdContinue();
          setAdModalMode('rewarded');
          setAdRewardType('continue_run');
          setAdOfferNonce(createAdOfferNonce('continue_run'));
        }}
        onSimulateVictory={handleAdminSimulateVictory}
        onClearToRoyal={handleAdminClearToRoyal}
        onTriggerTestCombo={handleAdminTriggerTestCombo}
        onGrantCoins={handleAdminGrantCoins}
        unlimitedLives={unlimitedLives}
        onToggleUnlimitedLives={() => {
          markAdminAssistUsed();
          setUnlimitedLives((u) => !u);
        }}
        revealFreeArrows={revealFreeArrows}
        onToggleRevealFreeArrows={() => {
          markAdminAssistUsed();
          setRevealFreeArrows((r) => !r);
        }}
        freezeTimer={freezeTimer}
        onToggleFreezeTimer={() => {
          markAdminAssistUsed();
          setFreezeTimer((f) => !f);
        }}
        analyticsSummary={analyticsSummary}
        adaptiveOffset={adaptiveProfile.adaptiveOffset}
        simulateAdFailure={simulateAdFailure}
        onToggleSimulateAdFailure={() => setSimulateAdFailure((s) => !s)}
        onPreviewAssist={() => {
          setCurrentScreen('play');
          setIsAssistModalOpen(true);
        }}
        onPreviewInterstitial={() => {
          setCurrentScreen('play');
          setAdModalMode('interstitial');
          setAdOfferNonce(createAdOfferNonce('interstitial'));
          setIsAdOpen(true);
        }}
        onPreviewMilestone={(mStage) => {
          setMilestoneStageId(mStage);
          setMilestoneIsAdminPreview(true);
          setMilestonePreviewRecord(null);
          setMilestoneClaimError(null);
          setIsMilestoneModalOpen(true);
        }}
        onGrantTestBombs={() => {
          markAdminAssistUsed();
          setCurrentScreen('play');
          setIsPaused(false);
          const bombTypes = ['blast', 'frost', 'mega', 'vortex', 'solar', 'lightning'] as const;
          let idx = 0;
          let spawnedCount = 0;
          setArrows((prev) =>
            prev.map((a) => {
              if (!a.isPrincess && activeArrowIds.has(a.id) && !a.carriedBomb && idx < 4) {
                const bt = bombTypes[idx % bombTypes.length];
                idx += 1;
                spawnedCount += 1;
                return { ...a, carriedBomb: bt, carriedBombCollected: false };
              }
              return a;
            })
          );
          if (spawnedCount > 0) {
            sound.playBombSecured();
          }
        }}
      />

      {/* Career Scorecard & Saved Bombs Modal */}
      <ScorecardModal
        scoreCard={scoreCard}
        bombInventory={comboBombState.inventory}
        initialTab={scorecardTab}
        isOpen={isScorecardOpen}
        onClose={() => setIsScorecardOpen(false)}
        onReset={() => {
          const fresh = ScoreService.resetScoreCard();
          setScoreCard(fresh);
        }}
      />

      {/* 2000 Stages Selector Modal */}
      <StageSelectModal
        isOpen={isStageSelectOpen}
        onClose={() => setIsStageSelectOpen(false)}
        onSelectStage={(id) => launchFreshPuzzle({ mode: 'stage', stageId: id })}
        currentStageId={stageId}
        stageProgress={scoreCard.stageProgress || {}}
        isAdmin={canUseAdmin && isAdmin}
      />

      {/* Picture Silhouettes Modal */}
      <PictureSelectModal
        isOpen={isPicSelectOpen}
        onClose={() => setIsPicSelectOpen(false)}
        onSelectPicture={(idx) => launchFreshPuzzle({ mode: 'picture', picIndex: idx })}
        currentPicIndex={picIndex}
      />

      {/* Brain Training & Mental Skills Explanation Modal */}
      <BrainTrainingModal
        isOpen={isBrainTrainingOpen}
        onClose={() => setIsBrainTrainingOpen(false)}
      />

      {/* Victory / Defeat Modal */}
      <VictoryModal
        isOpen={isVictory || isGameOver}
        won={isVictory}
        wonByPrincess={wonByPrincess}
        stageId={stageId}
        stageName={stageName}
        score={score}
        stars={isVictory ? (mistakes === 0 && frozenTimeLeft >= totalStageTime * 0.3 ? 3 : mistakes <= 2 ? 2 : 1) : 0}
        timeSec={Math.max(0.1, Math.round((totalStageTime - frozenTimeLeft) * 10) / 10)}
        parTimeSec={totalStageTime}
        mistakes={mistakes}
        hintsUsed={hintsUsed}
        arrowsRemaining={activeArrowIds.size}
        totalArrows={arrows.length}
        livesRemaining={lives}
        maxCombo={maxComboRun}
        isNewHighRecord={isNewHighRecord}
        hasNextStage={mode === 'stage' && stageId < MAX_STAGE_ID}
        isQueenStage={isQueenStage}
        queenBonusCoins={isQueenStage ? 50 : 0}
        preCreditedHeartCoins={true}
        onNextStage={handleNextStage}
        onRestart={handleRestartStage}
        onContinueWithAd={handleContinueWithAd}
        onOpenScorecard={() => {
          setIsVictory(false);
          setIsGameOver(false);
          setScorecardTab('stats');
          setIsScorecardOpen(true);
        }}
        onMainMenu={() => handleNavigateAwayFromPlay('home')}
        onAddCoins={handleAddCoins}
      />

      {/* Single-Benefit Rewarded Assist Selector Modal */}
      <RewardedAssistModal
        isOpen={isAssistModalOpen}
        availableOptions={availableAssistOptions}
        stageId={stageId}
        onSelectAssist={(assistType) => openRewardedAdFor(assistType)}
        onClose={() => setIsAssistModalOpen(false)}
      />

      {/* Chapter Completion & Verified Major Milestone Claim Modal */}
      <MilestoneChapterModal
        isOpen={isMilestoneModalOpen}
        stageId={milestoneStageId}
        celebration={activeCelebration}
        claimedRecord={
          milestonePreviewRecord ||
          playerSession?.privateData.claimedMilestones?.[milestoneStageId] ||
          null
        }
        isClaiming={isClaimingMilestone}
        claimError={milestoneClaimError}
        isPreviewOnly={milestoneIsAdminPreview}
        onClaimMilestone={handleClaimMilestone}
        onContinue={() => {
          setIsMilestoneModalOpen(false);
          if (milestoneIsAdminPreview) {
            setMilestoneIsAdminPreview(false);
            return;
          }
          if (milestoneStageId >= MAX_STAGE_ID) {
            handleNavigateAwayFromPlay('home');
          } else {
            advanceToNextStageNow();
          }
        }}
      />

      {/* Simulated Rewarded / Interstitial Ad Modal */}
      <AdModal
        isOpen={isAdOpen}
        isAdmin={canUseAdmin && isAdmin}
        mode={adModalMode}
        rewardType={adRewardType}
        adOfferNonce={adOfferNonce}
        simulateAdFailure={simulateAdFailure}
        onAdCompleted={handleAdCompleted}
        onAdFailed={() => {
          if (adModalMode === 'rewarded') {
            const nextAnalytics = recordRewardedAdAnalytics(
              analyticsStateRef.current,
              'failed',
              adRewardType
            );
            analyticsStateRef.current = nextAnalytics;
            setAnalyticsState(nextAnalytics);
            if (playerSessionRef.current) {
              syncStrategyTelemetry(
                playerSessionRef.current,
                adaptiveProfileRef.current,
                nextAnalytics
              );
            }
          }
        }}
        onCancel={() => {
          setIsAdOpen(false);
          if (adModalMode === 'interstitial') {
            advanceToNextStageNow();
          }
        }}
      />
    </div>
  );
}
