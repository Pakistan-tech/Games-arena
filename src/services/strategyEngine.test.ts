import assert from 'node:assert/strict';
import {
  INTERSTITIAL_STAGE_INTERVAL,
  MILESTONE_REWARD_CATALOG,
  MILESTONE_STAGES,
  REWARDED_ASSIST_CATALOG,
  REWARDED_ASSIST_PROMPT_COPY,
  checkStageCelebration,
  claimAdOfferNonceOnce,
  createAdOfferNonce,
  createInitialAdaptiveProfile,
  createInitialAnalyticsState,
  evaluateAdaptiveProfileUpdate,
  getAnalyticsSummary,
  getChapterDifficultyProfile,
  getDifficultyBandForStage,
  getEffectiveAdaptiveOffsetForStage,
  isMilestoneStage,
  recordCompletedStageForInterstitial,
  recordInterstitialAnalytics,
  recordRewardedAdAnalytics,
  recordStageAttemptAnalytics,
  selectContextualAssistOffers,
  shouldOfferRewardedAssist,
  shouldShowInterstitialBetweenStages
} from './strategyEngine';

function runAllTests() {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  };

  console.log('=== Strategy, Difficulty, Ads, Milestones & Analytics Tests ===');

  test('1. Maps every 100-stage chapter cleanly across 1..2000 into Very Easy / Easy / Medium / Hard / Extreme', () => {
    for (let ch = 0; ch < 20; ch++) {
      const offset = ch * 100;
      assert.equal(getDifficultyBandForStage(offset + 1), 'very_easy');
      assert.equal(getDifficultyBandForStage(offset + 10), 'very_easy');
      assert.equal(getDifficultyBandForStage(offset + 11), 'easy');
      assert.equal(getDifficultyBandForStage(offset + 30), 'easy');
      assert.equal(getDifficultyBandForStage(offset + 31), 'medium');
      assert.equal(getDifficultyBandForStage(offset + 70), 'medium');
      assert.equal(getDifficultyBandForStage(offset + 71), 'hard');
      assert.equal(getDifficultyBandForStage(offset + 90), 'hard');
      assert.equal(getDifficultyBandForStage(offset + 91), 'extreme');
      assert.equal(getDifficultyBandForStage(offset + 100), 'extreme');
    }
  });

  test('2. Baseline difficulty escalates across chapters 1..20 & stays strictly independent of ads', () => {
    for (let bandPos of [5, 20, 50, 80, 95]) {
      let prevIdx = -1;
      for (let ch = 0; ch < 20; ch++) {
        const prof = getChapterDifficultyProfile(ch * 100 + bandPos, 0);
        assert.equal(prof.chapter, ch + 1);
        assert.ok(
          prof.baselineDifficultyIndex > prevIdx,
          `Chapter ${ch + 1} stage +${bandPos} baseline ${prof.baselineDifficultyIndex} must exceed ${prevIdx}`
        );
        prevIdx = prof.baselineDifficultyIndex;

        // Hard & Extreme bands preserve >= 0.55 legal chain floor; others >= 0.30
        if (prof.band === 'hard' || prof.band === 'extreme') {
          assert.ok(prof.targetChainRatio >= 0.55);
        } else {
          assert.ok(prof.targetChainRatio >= 0.30);
        }
      }
    }
  });

  test('3. Adaptive difficulty adjusts strictly by performance (-1, 0, +1) and never exceeds bounds', () => {
    let profile = createInitialAdaptiveProfile();
    assert.equal(profile.adaptiveOffset, 0);

    // 4 fast clean wins -> strong player gets +1
    for (let s = 1; s <= 4; s++) {
      profile = evaluateAdaptiveProfileUpdate(profile, {
        stageId: s,
        won: true,
        timeSec: 18,
        parTimeSec: 60,
        mistakes: 0
      });
    }
    assert.equal(profile.adaptiveOffset, 1);

    // Repeated failures -> struggling player gets -1
    profile = evaluateAdaptiveProfileUpdate(profile, {
      stageId: 5,
      won: false,
      timeSec: 60,
      parTimeSec: 60,
      mistakes: 3
    });
    profile = evaluateAdaptiveProfileUpdate(profile, {
      stageId: 5,
      won: false,
      timeSec: 55,
      parTimeSec: 60,
      mistakes: 3
    });
    assert.equal(profile.adaptiveOffset, -1);
    assert.equal(getEffectiveAdaptiveOffsetForStage(profile, 5), -1);

    // Even when global adaptive is +1, 2 fails on a specific stage eases that stage
    const strongProfile = { ...createInitialAdaptiveProfile(), adaptiveOffset: 1 as const, stageFailCounts: { 42: 2 } };
    assert.equal(getEffectiveAdaptiveOffsetForStage(strongProfile, 42), -1);
  });

  test('4. Rewarded Ad Assistance offers single-benefit options & prevents duplicate nonce claims', () => {
    assert.ok(REWARDED_ASSIST_PROMPT_COPY.includes('Need a little help?'));
    assert.equal(Object.keys(REWARDED_ASSIST_CATALOG).length, 5);

    assert.equal(
      shouldOfferRewardedAssist({
        stageId: 5,
        lives: 3,
        mistakesInRun: 0,
        timeLeft: 45,
        totalStageTime: 60,
        stageFailsCount: 0
      }),
      false
    );

    assert.equal(
      shouldOfferRewardedAssist({
        stageId: 75,
        lives: 1,
        mistakesInRun: 2,
        timeLeft: 25,
        totalStageTime: 60,
        stageFailsCount: 1
      }),
      true
    );

    const activeOffers = selectContextualAssistOffers({
      isGameOver: false,
      hasUndoHistory: true,
      lives: 1,
      maxLives: 3,
      hasActiveBoard: true
    });
    assert.deepEqual(activeOffers, [
      'extra_life',
      'undo_move',
      'helpful_hint',
      'strategic_assistance'
    ]);

    const nonce = createAdOfferNonce('extra_life');
    assert.equal(claimAdOfferNonceOnce(nonce), true);
    assert.equal(claimAdOfferNonceOnce(nonce), false, 'Duplicate nonce claim must be rejected');
  });

  test('5. Interstitial ads pace strictly every 5 completed stages and never run consecutively', () => {
    assert.equal(INTERSTITIAL_STAGE_INTERVAL, 5);
    for (let c = 0; c < 4; c++) {
      const res = recordCompletedStageForInterstitial(c);
      assert.equal(res.shouldShowInterstitial, c + 1 >= 5);
    }
    assert.equal(recordCompletedStageForInterstitial(4).shouldShowInterstitial, true);

    assert.equal(
      shouldShowInterstitialBetweenStages({
        completedSinceLastInterstitial: 5,
        lastAdWasInterstitial: false,
        lastInterstitialShownAtMs: 0,
        nowMs: 120_000
      }),
      true
    );
    assert.equal(
      shouldShowInterstitialBetweenStages({
        completedSinceLastInterstitial: 5,
        lastAdWasInterstitial: true,
        lastInterstitialShownAtMs: 0,
        nowMs: 120_000
      }),
      false
    );
  });

  test('6. Milestones (100, 500, 1000, 1500, 2000) & Chapter Completions (every 100 stages)', () => {
    assert.deepEqual(MILESTONE_STAGES, [100, 500, 1000, 1500, 2000]);
    for (const ms of MILESTONE_STAGES) {
      assert.equal(isMilestoneStage(ms), true);
      assert.ok(MILESTONE_REWARD_CATALOG[ms].bonusCoins >= 500);
    }
    assert.equal(isMilestoneStage(300), false);

    const ch3 = checkStageCelebration(300);
    assert.equal(ch3.hasCelebration, true);
    assert.equal(ch3.completedChapter, 3);
    assert.equal(ch3.nextChapter, 4);
    assert.equal(ch3.milestone, null);

    const m1000 = checkStageCelebration(1000);
    assert.equal(m1000.hasCelebration, true);
    assert.equal(m1000.completedChapter, 10);
    assert.equal(m1000.milestone?.milestoneStage, 1000);
    assert.equal(m1000.milestone?.isFinalGrandCelebration, false);

    const m2000 = checkStageCelebration(2000);
    assert.equal(m2000.hasCelebration, true);
    assert.equal(m2000.completedChapter, 20);
    assert.equal(m2000.nextChapter, null);
    assert.equal(m2000.milestone?.isFinalGrandCelebration, true);
    assert.equal(m2000.overallProgressPct, 100);
  });

  test('7. Analytics & Retention tracking accurately aggregates stage times, failures & ads', () => {
    const startMs = 1_700_000_000_000;
    let analytics = createInitialAnalyticsState(startMs);
    analytics = recordStageAttemptAnalytics(analytics, { stageId: 12, won: false, timeSec: 40 }, startMs + 1000);
    analytics = recordStageAttemptAnalytics(analytics, { stageId: 12, won: true, timeSec: 20 }, startMs + 2000);
    analytics = recordRewardedAdAnalytics(analytics, 'offered', 'extra_life', startMs + 3000);
    analytics = recordRewardedAdAnalytics(analytics, 'completed', 'extra_life', startMs + 4000);
    analytics = recordInterstitialAnalytics(analytics, startMs + 8 * 86_400_000);

    const summary = getAnalyticsSummary(analytics);
    assert.equal(summary.completedStagesCount, 1);
    assert.equal(summary.totalFailedAttempts, 1);
    assert.equal(summary.averageStageTimeSec, 20);
    assert.equal(summary.rewardedAdsOffered, 1);
    assert.equal(summary.rewardedAdsCompleted, 1);
    assert.equal(summary.rewardedCompletionRatePct, 100);
    assert.equal(summary.assistBreakdown.extra_life, 1);
    assert.equal(summary.interstitialImpressions, 1);
    assert.equal(summary.retentionFlags.d1, true);
    assert.equal(summary.retentionFlags.d7, true);
    assert.equal(summary.topStruggleStages[0]?.stageId, 12);
  });

  console.log(`\nALL ${passed} STRATEGY ENGINE TESTS PASSED SUCCESSFULLY!`);
}

runAllTests();
