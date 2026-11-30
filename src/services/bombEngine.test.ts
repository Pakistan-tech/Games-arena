import assert from 'node:assert/strict';
import {
  BOMB_CONFIGS,
  COMBO_WINDOW_MS,
  ComboBombState,
  applyComboReset,
  applyComboWindowExpired,
  applyManualClear,
  assignBombCarriers,
  clampToBoard,
  collectCarrierBomb,
  computeBombTargets,
  getComboRemainingMs,
  getSnakeBombEpicenter,
  isStageDifficult,
  loadComboBombState,
  resolveBombChainReaction,
  saveComboBombState,
  transitionBombState
} from './bombEngine';
import { Arrow } from '../types/game';

function makeSnake(id: number, x: number, y: number): Arrow {
  return {
    id,
    c: [
      [x, y],
      [x + 1, y]
    ],
    d: 1,
    species: 'coral'
  };
}

function emptyState(): ComboBombState {
  return { combo: 0, lastClearMs: null, awardedMilestones: [], inventory: [] };
}

function runAllTests() {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  };

  console.log('=== 1. Strict 3-Second Time-Based Combo Rule Tests ===');

  test('1. First snake clear starts combo at 1x and sets 3000ms window', () => {
    assert.equal(COMBO_WINDOW_MS, 3000);
    const r1 = applyManualClear(emptyState(), 1000, COMBO_WINDOW_MS);
    assert.equal(r1.nextState.combo, 1);
    assert.equal(r1.nextState.lastClearMs, 1000);
    assert.equal(getComboRemainingMs(r1.nextState, 1000, COMBO_WINDOW_MS), 3000);
  });

  test('2. Clearing second snake within 3 seconds (2500ms <= 3000ms) advances combo to 2x', () => {
    let state = applyManualClear(emptyState(), 1000, COMBO_WINDOW_MS).nextState;
    state = applyManualClear(state, 3500, COMBO_WINDOW_MS).nextState;
    assert.equal(state.combo, 2);
    assert.equal(state.lastClearMs, 3500);
  });

  test('3. Consecutive clears within 3s keep incrementing (1x -> 2x -> 3x -> 4x)', () => {
    let state = emptyState();
    let t = 5000;
    for (let i = 1; i <= 4; i++) {
      state = applyManualClear(state, t, COMBO_WINDOW_MS).nextState;
      assert.equal(state.combo, i);
      t += 2200;
    }
  });

  test('4. Clearing just before 3s expiration (2999ms) continues combo and refills bar to 3000ms', () => {
    let state = applyManualClear(emptyState(), 1000, COMBO_WINDOW_MS).nextState;
    assert.equal(getComboRemainingMs(state, 3999, COMBO_WINDOW_MS), 1);
    state = applyManualClear(state, 3999, COMBO_WINDOW_MS).nextState;
    assert.equal(state.combo, 2);
    assert.equal(getComboRemainingMs(state, 3999, COMBO_WINDOW_MS), 3000);
  });

  test('5. Combo timer hitting 0 (3000ms) synchronizes exact expiration on same tick', () => {
    let state = applyManualClear(emptyState(), 2000, COMBO_WINDOW_MS).nextState;
    state = applyManualClear(state, 4200, COMBO_WINDOW_MS).nextState;
    assert.equal(state.combo, 2);

    // At 7199ms (2999ms elapsed), still 1ms left -> does not expire
    assert.equal(getComboRemainingMs(state, 7199, COMBO_WINDOW_MS), 1);
    assert.equal(applyComboWindowExpired(state, 7199, COMBO_WINDOW_MS).combo, 2);

    // At 7200ms (3000ms elapsed), remaining hits 0 and combo resets simultaneously
    assert.equal(getComboRemainingMs(state, 7200, COMBO_WINDOW_MS), 0);
    const expired = applyComboWindowExpired(state, 7200, COMBO_WINDOW_MS);
    assert.equal(expired.combo, 0);
    assert.equal(expired.lastClearMs, null);
  });

  test('6. Waiting > 3 seconds resets streak on next manual clear back to 1x', () => {
    let state = applyManualClear(emptyState(), 1000, COMBO_WINDOW_MS).nextState;
    state = applyManualClear(state, 3200, COMBO_WINDOW_MS).nextState;
    assert.equal(state.combo, 2);

    // 3200 + 3500 = 6700ms (> 3000ms elapsed)
    const lateClear = applyManualClear(state, 6700, COMBO_WINDOW_MS);
    assert.equal(lateClear.nextState.combo, 1);
  });

  console.log('\n=== 2. Combo Milestones & Bomb Preservation Tests ===');

  test('7. Reaching 5x, 10x, 15x within 3s intervals unlocks Blast, Mega, and Lightning bombs', () => {
    let state = emptyState();
    let t = 10000;
    for (let i = 1; i <= 15; i++) {
      const res = applyManualClear(state, t, COMBO_WINDOW_MS);
      state = res.nextState;
      if (i === 5) assert.equal(res.newlyEarned[0]?.type, 'blast');
      if (i === 10) assert.equal(res.newlyEarned[0]?.type, 'mega');
      if (i === 15) assert.equal(res.newlyEarned[0]?.type, 'lightning');
      t += 2100;
    }
    assert.equal(state.combo, 15);
    assert.equal(state.inventory.filter((b) => b.type === 'blast').length, 1);
    assert.equal(state.inventory.filter((b) => b.type === 'mega').length, 1);
    assert.equal(state.inventory.filter((b) => b.type === 'lightning').length, 1);
  });

  test('8. Using a bomb at 10x preserves combo at 10x and next clear within 3s becomes 11x', () => {
    let state = emptyState();
    let t = 1000;
    for (let i = 0; i < 10; i++) {
      state = applyManualClear(state, t, COMBO_WINDOW_MS).nextState;
      t += 1800;
    }
    const lastClear = state.lastClearMs!;
    assert.equal(state.combo, 10);

    const mega = state.inventory.find((b) => b.type === 'mega')!;
    let res = transitionBombState(state.inventory, mega.id, 'SELECTED');
    res = transitionBombState(res.inventory, mega.id, 'DRAGGING');
    res = transitionBombState(res.inventory, mega.id, 'THROWN');
    res = transitionBombState(res.inventory, mega.id, 'DETONATING');
    res = transitionBombState(res.inventory, mega.id, 'EFFECT_COMPLETED');
    assert.equal(res.ok, true);

    state = { ...state, inventory: res.inventory };
    assert.equal(state.combo, 10);

    const afterBomb = applyManualClear(state, lastClear + 2400, COMBO_WINDOW_MS);
    assert.equal(afterBomb.nextState.combo, 11);
  });

  test('9. Failure reset clears combo & active milestones but preserves all saved bombs', () => {
    let state = emptyState();
    let t = 1000;
    for (let i = 0; i < 6; i++) {
      state = applyManualClear(state, t, COMBO_WINDOW_MS).nextState;
      t += 1500;
    }
    assert.equal(state.inventory.length, 1);

    state = applyComboReset(state);
    assert.equal(state.combo, 0);
    assert.equal(state.lastClearMs, null);
    assert.equal(state.inventory.length, 1);

    for (let i = 0; i < 5; i++) {
      state = applyManualClear(state, t, COMBO_WINDOW_MS).nextState;
      t += 1500;
    }
    assert.equal(state.combo, 5);
    assert.equal(state.inventory.filter((b) => b.type === 'blast').length, 2);
  });

  console.log('\n=== 3. Bomb-Carrying Snakes & Simultaneous Collection Tests ===');

  test('10. Stage generation guarantees >= 1 carrier on Stage 1 and >= 2 carriers on difficult stages', () => {
    const snakes = Array.from({ length: 12 }, (_, idx) => makeSnake(idx + 1, idx, idx % 5));
    const easyAssigned = assignBombCarriers(snakes, 1, false, 12345);
    assert.ok(easyAssigned.filter((s) => Boolean(s.carriedBomb)).length >= 1);

    assert.equal(isStageDifficult(2, 'stage', 1, 1), true);
    const diffAssigned = assignBombCarriers(snakes, 2, true, 12345);
    assert.ok(diffAssigned.filter((s) => Boolean(s.carriedBomb)).length >= 2);

    const highDiffAssigned = assignBombCarriers(snakes, 20, true, 999);
    assert.ok(highDiffAssigned.filter((s) => Boolean(s.carriedBomb)).length >= 3);
  });

  test('11. Clearing a bomb carrier adds collectible bomb with provenance and leaves combo untouched', () => {
    let state = applyManualClear(emptyState(), 1000, COMBO_WINDOW_MS).nextState;
    const collected = collectCarrierBomb(state, 'frost', 4, 'Stage 4: Dog (Shape)', 50000);
    state = collected.nextState;

    assert.equal(state.combo, 1);
    assert.equal(state.inventory.length, 1);
    assert.equal(state.inventory[0].type, 'frost');
    assert.equal(state.inventory[0].source, 'collectible');
    assert.equal(state.inventory[0].collectedStageId, 4);
    assert.equal(state.inventory[0].collectedStageName, 'Stage 4: Dog (Shape)');
  });

  test('12. Clears of two bomb-carrying snakes within 3s collect BOTH bombs & reach 2x combo', () => {
    let state = emptyState();

    // Carrier 1 cleared at t=1000 -> 1x combo + Frost collectible
    state = applyManualClear(state, 1000, COMBO_WINDOW_MS).nextState;
    state = collectCarrierBomb(state, 'frost', 6, 'Stage 6: Office Chair (Shape)').nextState;

    // Carrier 2 cleared at t=3400 (2400ms later, within 3s) -> 2x combo + Solar collectible
    state = applyManualClear(state, 3400, COMBO_WINDOW_MS).nextState;
    state = collectCarrierBomb(state, 'solar', 6, 'Stage 6: Office Chair (Shape)').nextState;

    assert.equal(state.combo, 2);
    assert.equal(state.inventory.length, 2);
    assert.equal(state.inventory[0].type, 'frost');
    assert.equal(state.inventory[1].type, 'solar');
  });

  test('13. 5x combo unlock + carrier bomb collected on the exact same snake preserves BOTH bombs', () => {
    let state = emptyState();
    let t = 1000;
    for (let i = 0; i < 4; i++) {
      state = applyManualClear(state, t, COMBO_WINDOW_MS).nextState;
      t += 2000;
    }
    // 5th snake reaches 5x AND carries a vortex bomb
    state = applyManualClear(state, t, COMBO_WINDOW_MS).nextState;
    state = collectCarrierBomb(state, 'vortex', 12, 'Stage 12').nextState;

    assert.equal(state.combo, 5);
    assert.equal(state.inventory.filter((b) => b.type === 'blast').length, 1);
    assert.equal(state.inventory.filter((b) => b.type === 'vortex').length, 1);
  });

  console.log('\n=== 4. Bomb State Machine, Bounds & High-Tier Targeting Tests ===');

  test('14. Cancelling mid-drag & rejecting invalid throws work reliably', () => {
    let state = emptyState();
    state = collectCarrierBomb(state, 'vortex', 8, 'Stage 8').nextState;
    const bomb = state.inventory[0];

    assert.equal(transitionBombState(state.inventory, bomb.id, 'THROWN').ok, false);

    let res = transitionBombState(state.inventory, bomb.id, 'SELECTED');
    res = transitionBombState(res.inventory, bomb.id, 'DRAGGING');
    res = transitionBombState(res.inventory, bomb.id, 'CANCELLED');
    assert.equal(res.ok, true);
    assert.equal(res.inventory.length, 1);
    assert.equal(res.inventory[0].state, 'AVAILABLE');

    const clamped = clampToBoard(-5, 999, 20, 24);
    assert.equal(clamped.x, 0.5);
    assert.equal(clamped.y, 23.5);
  });

  test('15. Blast (5), Frost (7 + +6s Freeze), Mega (10), Vortex (12), Lightning (ALL), Solar (Cross+Core ALL)', () => {
    const denseSnakes: Arrow[] = [];
    const active = new Set<number>();
    for (let i = 0; i < 18; i++) {
      denseSnakes.push(makeSnake(i + 1, 7 + (i % 5), 7 + Math.floor(i / 5)));
      active.add(i + 1);
    }

    assert.equal(computeBombTargets('blast', 10, 10, denseSnakes, active).targetSnakeIds.length, 5);
    assert.equal(computeBombTargets('frost', 10, 10, denseSnakes, active).targetSnakeIds.length, 7);
    assert.equal(BOMB_CONFIGS.frost.timerFreezeBonusSec, 6.0);
    assert.equal(computeBombTargets('mega', 10, 10, denseSnakes, active).targetSnakeIds.length, 10);
    assert.equal(computeBombTargets('vortex', 10, 10, denseSnakes, active).targetSnakeIds.length, 12);
    assert.equal(computeBombTargets('lightning', 10, 10, denseSnakes, active).targetSnakeIds.length, 18);

    // Solar Flare hits far-away snakes lying along horizontal OR vertical laser corridors!
    const solarSnakes = [
      makeSnake(1, 0, 10), // far left on horizontal beam y=10.5
      makeSnake(2, 18, 10), // far right on horizontal beam y=10.5
      makeSnake(3, 10, 0), // far top on vertical beam x=10.5
      makeSnake(4, 2, 2) // off corridor and outside core
    ];
    const solarActive = new Set([1, 2, 3, 4]);
    const solarRes = computeBombTargets('solar', 10.5, 10.5, solarSnakes, solarActive);
    assert.deepEqual(solarRes.targetSnakeIds.sort((a, b) => a - b), [1, 2, 3]);
  });

  test('16. Overlapping duplicates deduplicated & escaping/claimed snakes excluded', () => {
    const s1 = makeSnake(1, 10, 10);
    const s2 = makeSnake(2, 10, 10);
    const s3 = makeSnake(3, 10, 10);
    const res = computeBombTargets('blast', 10.5, 10.5, [s1, s1, s2, s3], new Set([1, 2, 3]), new Set([2]), new Set([3]));
    assert.deepEqual(res.targetSnakeIds, [1]);
  });

  test('17. Saved Bombs inventory persists across reload/restart while ephemeral 3s combo resets', () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { window: unknown; localStorage: unknown }).window = {};
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      }
    };

    let state = emptyState();
    let t = 1000;
    for (let i = 0; i < 5; i++) {
      state = applyManualClear(state, t, COMBO_WINDOW_MS).nextState;
      t += 400;
    }
    state = collectCarrierBomb(state, 'solar', 22, 'Stage 22').nextState;

    const blast = state.inventory.find((b) => b.type === 'blast')!;
    const sel = transitionBombState(state.inventory, blast.id, 'SELECTED');
    saveComboBombState({ ...state, inventory: sel.inventory });

    const reloaded = loadComboBombState();
    assert.equal(reloaded.combo, 0);
    assert.equal(reloaded.inventory.length, 2);
    assert.equal(reloaded.inventory[0].state, 'AVAILABLE');
    assert.equal(reloaded.inventory[1].type, 'solar');
    assert.equal(reloaded.inventory[1].source, 'collectible');
  });

  test('18. Princess Snake is never assigned a bomb and never targeted/destroyed by any bomb', () => {
    const princess: Arrow = {
      id: 0,
      c: [
        [9, 10],
        [10, 10],
        [11, 10]
      ],
      d: 1,
      isPrincess: true
    };
    const blockers = [makeSnake(1, 10, 9), makeSnake(2, 10, 11), makeSnake(3, 12, 10)];
    const assigned = assignBombCarriers([princess, ...blockers], 20, true, 777);
    assert.equal(assigned[0].carriedBomb, undefined);

    const active = new Set([0, 1, 2, 3]);
    for (const bombType of ['blast', 'frost', 'mega', 'vortex', 'lightning', 'solar'] as const) {
      const tgt = computeBombTargets(bombType, 10.5, 10.5, assigned, active);
      assert.equal(tgt.snakesInRange.includes(0), false, `${bombType} must exclude Princess from snakesInRange`);
      assert.equal(tgt.targetSnakeIds.includes(0), false, `${bombType} must never destroy Princess`);
    }
  });

  console.log('\n=== 5. In-Stage Bomb Chain Reaction & Opposite Clearing Tests ===');

  test('19. getSnakeBombEpicenter places blast at mid-body (~55% length) and empty when not carrier', () => {
    const fourCell: Arrow = {
      id: 1,
      c: [
        [2, 5],
        [3, 5],
        [4, 5],
        [5, 5]
      ],
      d: 1,
      carriedBomb: 'blast'
    };
    const ep = getSnakeBombEpicenter(fourCell);
    // idx = floor(4 * 0.55) = 2 -> cell [4, 5] -> [4.5, 5.5]
    assert.equal(ep.x, 4.5);
    assert.equal(ep.y, 5.5);

    const nonCarrier = makeSnake(2, 3, 3);
    const emptyRes = resolveBombChainReaction(nonCarrier, [nonCarrier], new Set([2]));
    assert.equal(emptyRes.chainCount, 0);
    assert.deepEqual(emptyRes.allVictimIds, []);
  });

  test('20. Clearing bomb-carrier destroys surrounding blocked snakes regardless of forward blocking', () => {
    const carrier: Arrow = { ...makeSnake(1, 5, 5), carriedBomb: 'blast' };
    // Surrounded / mutually blocking cluster within 2.5 cells
    const blockedA: Arrow = {
      id: 2,
      c: [
        [6, 4],
        [6, 5]
      ],
      d: 2 // pointing down directly into carrier/blockedB
    };
    const blockedB: Arrow = {
      id: 3,
      c: [
        [6, 6],
        [6, 7]
      ],
      d: 0 // pointing up directly into blockedA
    };
    const farSnake = makeSnake(4, 15, 15);
    const all = [carrier, blockedA, blockedB, farSnake];
    const active = new Set([1, 2, 3, 4]);

    const res = resolveBombChainReaction(carrier, all, active);
    assert.equal(res.chainCount, 1);
    assert.deepEqual(res.allVictimIds.sort((a, b) => a - b), [2, 3]);
    assert.equal(res.allVictimIds.includes(4), false);
  });

  test('21. Multi-wave chain reaction detonates nearby carriers cleanly without cycles or duplicate hits', () => {
    const origin: Arrow = { ...makeSnake(1, 2, 5), carriedBomb: 'blast' }; // epicenter (3.5, 5.5), r=2.9
    const carrierB: Arrow = { ...makeSnake(2, 5, 5), carriedBomb: 'frost' }; // dist 2.0 from origin, epicenter (6.5, 5.5), r=4.0
    const carrierC: Arrow = { ...makeSnake(3, 9, 5), carriedBomb: 'mega' }; // dist 3.0 from B, epicenter (10.5, 5.5), r=4.3
    const distantD = makeSnake(4, 14, 5); // dist 8.0 from B (>4.0), dist 4.0 from C (<=4.3)

    const all = [origin, carrierB, carrierC, distantD];
    const active = new Set([1, 2, 3, 4]);

    const res = resolveBombChainReaction(origin, all, active);
    assert.equal(res.chainCount, 3);
    assert.equal(res.waves[0].waveIndex, 0);
    assert.equal(res.waves[0].sourceSnakeId, 1);
    assert.ok(res.waves[0].victimIds.includes(2));

    assert.equal(res.waves[1].waveIndex, 1);
    assert.equal(res.waves[1].sourceSnakeId, 2);
    assert.ok(res.waves[1].victimIds.includes(3));

    assert.equal(res.waves[2].waveIndex, 2);
    assert.equal(res.waves[2].sourceSnakeId, 3);
    assert.ok(res.waves[2].victimIds.includes(4));

    // Unique victims only (no infinite loop between carrierB and carrierC)
    const uniqueVictims = new Set(res.allVictimIds);
    assert.equal(uniqueVictims.size, res.allVictimIds.length);
    assert.equal(res.totalTimeBonusSec, 6.0);
  });

  test('22. Princess Snake inside blast and chain radius is strictly spared', () => {
    const princess: Arrow = {
      id: 99,
      c: [
        [5, 5],
        [6, 5],
        [7, 5]
      ],
      d: 1,
      isPrincess: true
    };
    const origin: Arrow = { ...makeSnake(1, 4, 4), carriedBomb: 'solar' };
    const companion: Arrow = { ...makeSnake(2, 6, 4), carriedBomb: 'mega' };
    const regular = makeSnake(3, 6, 6);

    const all = [princess, origin, companion, regular];
    const res = resolveBombChainReaction(origin, all, new Set([99, 1, 2, 3]));
    assert.equal(res.allVictimIds.includes(99), false, 'Princess must never be harmed by chain blast');
    assert.deepEqual(res.allVictimIds.sort((a, b) => a - b), [2, 3]);
  });

  console.log(`\nALL ${passed} TESTS PASSED SUCCESSFULLY!`);
}

runAllTests();
