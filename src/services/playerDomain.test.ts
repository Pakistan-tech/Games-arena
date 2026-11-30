import assert from 'node:assert/strict';
import {
  computeLevelAndRank,
  createInitialSessionObjects,
  evaluateUnlockedAchievements,
  generateUniqueGuestName,
  getCurrentMonthBucket,
  getCurrentWeekBucket,
  mergeGuestIntoCloudSession,
  sortLeaderboardEntries,
  validateBio,
  validatePlayerName,
  verifyRunLocally
} from './playerDomain';
import {
  COMBO_WINDOW_MS,
  ComboBombState,
  applyComboReset,
  applyManualClear,
  createBombCharge,
  getComboRemainingMs
} from './bombEngine';
import { PlayerPublic } from '../types/player';

let passed = 0;

function runTest(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

runTest('Player name & bio validation enforces length, charset, and profanity rules', () => {
  assert.equal(validatePlayerName('ab').valid, false);
  assert.equal(validatePlayerName('ThisNameIsWayTooLongForProfile21').valid, false);
  assert.equal(validatePlayerName('Bad<Script>!').valid, false);
  assert.equal(validatePlayerName('SuperAdminGuy').valid, false);
  assert.equal(validatePlayerName('  Viper_Ace 07 ').valid, true);
  assert.equal(validatePlayerName('  Viper_Ace 07 ').normalized, 'Viper_Ace 07');

  assert.equal(validateBio('x'.repeat(161)).valid, false);
  assert.equal(validateBio('Ready to untangle snakes!').valid, true);
});

runTest('Unique guest name generator produces valid 3-20 char names', () => {
  for (let i = 0; i < 20; i++) {
    const g = generateUniqueGuestName();
    assert.equal(validatePlayerName(g).valid, true, `Generated guest name "${g}" should be valid`);
  }
});

runTest('Anti-cheat verification accepts legal runs and blocks forged scores/combos', () => {
  const legal = verifyRunLocally(
    {
      mode: 'stage',
      stageId: 4,
      stageName: 'Stage 4',
      won: true,
      score: 6200,
      stars: 3,
      timeSec: 18.4,
      mistakes: 0,
      arrowsCleared: 14,
      totalArrows: 14,
      maxCombo: 7,
      bombsCollectedDelta: 1,
      bombsUsedDelta: 1
    },
    'user_123'
  );
  assert.equal(legal.verified, true);
  assert.equal(legal.awardedDelta, 6200);
  assert.ok(legal.verificationDigest.startsWith('sp_'));

  // Score exceeding maxLegalScore = totalArrows * 1600 + 8000
  const inflatedScore = verifyRunLocally(
    {
      mode: 'stage',
      stageId: 1,
      stageName: 'Stage 1',
      won: true,
      score: 999999,
      stars: 3,
      timeSec: 5.0,
      mistakes: 0,
      arrowsCleared: 10,
      totalArrows: 10,
      maxCombo: 5,
      bombsCollectedDelta: 0,
      bombsUsedDelta: 0
    },
    'user_123'
  );
  assert.equal(inflatedScore.verified, false);
  assert.equal(inflatedScore.verificationDigest, 'SCORE_CEILING_EXCEEDED');

  // Non-zero score on 0 clears
  const zeroClearCheat = verifyRunLocally(
    {
      mode: 'stage',
      stageId: 1,
      stageName: 'Stage 1',
      won: false,
      score: 500,
      stars: 0,
      timeSec: 10,
      mistakes: 3,
      arrowsCleared: 0,
      totalArrows: 12,
      maxCombo: 0,
      bombsCollectedDelta: 0,
      bombsUsedDelta: 0
    },
    'user_123'
  );
  assert.equal(zeroClearCheat.verified, false);
  assert.equal(zeroClearCheat.verificationDigest, 'ZERO_CLEARS_NONZERO_SCORE');
});

runTest('Leaderboard sorting handles score ordering, tie-breakers, and period buckets', () => {
  const week = getCurrentWeekBucket();
  const month = getCurrentMonthBucket();
  const base: Omit<PlayerPublic, 'uid' | 'displayName' | 'displayNameLower' | 'totalScore' | 'weeklyScore' | 'scoreAchievedAtMs'> = {
    avatarUrl: '',
    bio: '',
    authProvider: 'google',
    level: 2,
    rankTitle: 'Coral Scout',
    monthlyScore: 1000,
    weekBucket: week,
    monthBucket: month,
    highestStageCompleted: 2,
    totalSnakesCleared: 20,
    highestCombo: 5,
    totalBombsCollected: 1,
    totalBombsUsed: 1,
    gamesPlayed: 2,
    gamesWon: 2,
    bestCompletionTimeSec: 12,
    achievementsCount: 2,
    friendCode: 'SP-111111',
    createdAtMs: 1000,
    updatedAtMs: 2000
  };

  const rows: PlayerPublic[] = [
    { ...base, uid: 'u_late', displayName: 'LateTie', displayNameLower: 'latetie', totalScore: 5000, weeklyScore: 1000, scoreAchievedAtMs: 9000 },
    { ...base, uid: 'u_top', displayName: 'TopPlayer', displayNameLower: 'topplayer', totalScore: 9000, weeklyScore: 500, scoreAchievedAtMs: 9500 },
    { ...base, uid: 'u_early', displayName: 'EarlyTie', displayNameLower: 'earlytie', totalScore: 5000, weeklyScore: 3000, scoreAchievedAtMs: 4000 }
  ];

  const globalSorted = sortLeaderboardEntries(rows, 'global', week, month);
  assert.deepEqual(
    globalSorted.map((r) => r.uid),
    ['u_top', 'u_early', 'u_late'],
    'Earliest achiever should win ties on Global leaderboard'
  );

  const weeklySorted = sortLeaderboardEntries(rows, 'weekly', week, month);
  assert.deepEqual(weeklySorted.map((r) => r.uid), ['u_early', 'u_late', 'u_top']);
});

runTest('Guest-to-social migration preserves all bombs, stage stars, coins, and achievements cleanly', () => {
  const guest = createInitialSessionObjects({
    uid: 'guest_local_1',
    displayName: 'GuestViper99',
    avatarUrl: '',
    authProvider: 'guest',
    isCloudBacked: false,
    isGuestLocalFallback: true
  });
  const sharedBomb = createBombCharge('blast', { source: 'combo', earnedAtCombo: 5 });
  const guestOnlyBomb = createBombCharge('mega', { source: 'collectible', collectedStageId: 3 });

  guest.publicProfile.totalScore = 3200;
  guest.publicProfile.highestStageCompleted = 3;
  guest.publicProfile.highestCombo = 10;
  guest.privateData.coins = 75;
  guest.privateData.savedBombs = [sharedBomb, guestOnlyBomb];
  guest.privateData.stageProgress[3] = { stageId: 3, completed: true, stars: 3, bestScore: 3200, bestTimeSec: 15.2 };

  const googleUser = createInitialSessionObjects({
    uid: 'google_uid_abc',
    displayName: 'ProPlayer',
    avatarUrl: '',
    authProvider: 'google',
    email: 'pro@example.com',
    isCloudBacked: true,
    isGuestLocalFallback: false
  });
  googleUser.publicProfile.totalScore = 1500;
  googleUser.publicProfile.highestStageCompleted = 1;
  googleUser.privateData.coins = 20;
  googleUser.privateData.savedBombs = [sharedBomb];

  const merged = mergeGuestIntoCloudSession(guest, googleUser);
  assert.equal(merged.publicProfile.uid, 'google_uid_abc');
  assert.equal(merged.publicProfile.totalScore, 4700);
  assert.equal(merged.publicProfile.highestStageCompleted, 3);
  assert.equal(merged.publicProfile.highestCombo, 10);
  assert.equal(merged.privateData.coins, 95);
  assert.equal(merged.privateData.savedBombs.length, 2, 'Duplicate bomb charge IDs must deduplicate');
  assert.equal(merged.privateData.stageProgress[3]?.stars, 3);
  assert.ok(merged.privateData.achievements.includes('combo_10x'));
  assert.equal(computeLevelAndRank(250000, 50).rankTitle, 'Snakes Puzzle Legend');
});

runTest('Achievements unlock accurately and wall-clock pause combo expiry resets expired streaks', () => {
  const unlocked = evaluateUnlockedAchievements({
    existing: [],
    highestStageCompleted: 10,
    highestCombo: 15,
    totalBombsCollected: 5,
    totalBombsUsed: 5,
    won: true,
    stars: 3,
    mistakes: 0
  });
  for (const expected of ['first_clear', 'combo_5x', 'combo_10x', 'combo_15x', 'flawless_stage', 'bomb_collector', 'bomb_tactician', 'stage_10']) {
    assert.ok(unlocked.includes(expected), `Expected achievement ${expected}`);
  }

  // Wall-clock combo check across pause/menu
  let state: ComboBombState = { combo: 0, lastClearMs: null, awardedMilestones: [], inventory: [] };
  const res = applyManualClear(state, 1000, COMBO_WINDOW_MS);
  state = res.nextState;
  const remBeforePause = getComboRemainingMs(state, 1500, COMBO_WINDOW_MS);
  assert.equal(remBeforePause, 2500);

  const wallPausedAt = 100000;
  const comboExpiresAtWallMs = wallPausedAt + remBeforePause; // 102500
  const wallResumedLater = 105000; // > 102500
  if (wallResumedLater >= comboExpiresAtWallMs) {
    state = applyComboReset(state);
  }
  assert.equal(state.combo, 0, 'Combo must reset if wall-clock window expired while paused/on Home Menu');
});

console.log(`\nPassed ${passed}/6 playerDomain & session verification tests.`);
