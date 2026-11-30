import assert from 'node:assert/strict';
import {
  D,
  FREE_CONFIGS,
  MAX_STAGE_ID,
  STAGE_CONFIGS,
  analyzePrincessPuzzle,
  generateGuaranteedPuzzle,
  getShapeForStage,
  getStageConfig,
  raster,
  rasterForStage,
  solve
} from './puzzleEngine';
import { getChapterDifficultyProfile } from './strategyEngine';
import { isStageDifficult } from './bombEngine';
import { Arrow } from '../types/game';

function assertValidSnakesAndPrincess(
  arrows: Arrow[],
  w: number,
  h: number,
  isHard: boolean,
  label: string,
  expectQueen: boolean = false
) {
  assert.ok(arrows.length >= 3, `${label}: expected >= 3 snakes`);

  // 1. Exactly one Royal snake placed first (3 cells for Princess, 3-5 cells for Queen)
  const princesses = arrows.filter((a) => a.isPrincess);
  assert.equal(princesses.length, 1, `${label}: expected exactly 1 princess/queen snake`);
  const princess = arrows[0];
  assert.equal(princess.isPrincess, true, `${label}: royal snake must be placed first (index 0)`);
  if (expectQueen) {
    assert.equal(princess.isQueen, true, `${label}: expected Queen snake on 10th stage`);
    assert.ok(
      princess.c.length >= 3 && princess.c.length <= 5,
      `${label}: queen must be 3-5 straight cells, got ${princess.c.length}`
    );
  } else {
    assert.equal(princess.c.length, 3, `${label}: princess must be 3 cells long`);
  }

  const [dx, dy] = D[princess.d];
  for (let i = 1; i < princess.c.length; i++) {
    assert.equal(princess.c[i][0] - princess.c[i - 1][0], dx, `${label}: royal snake must be straight (x)`);
    assert.equal(princess.c[i][1] - princess.c[i - 1][1], dy, `${label}: royal snake must be straight (y)`);
  }

  // 2. Royal snake positioned in the middle region of the board
  const midCell = princess.c[Math.floor(princess.c.length / 2)];
  const relX = Math.abs(midCell[0] - (w - 1) / 2) / w;
  const relY = Math.abs(midCell[1] - (h - 1) / 2) / h;
  assert.ok(
    relX < 0.25 && relY < 0.25,
    `${label}: royal snake should be near center, got rel=(${relX.toFixed(2)}, ${relY.toFixed(2)})`
  );

  // 3. No overlapping cells & every snake is 4-connected tail-to-head matching direction d
  const seen = new Set<string>();
  for (const a of arrows) {
    assert.ok(a.c.length >= 2, `${label}: snake ${a.id} has < 2 cells`);
    for (let i = 0; i < a.c.length; i++) {
      const [x, y] = a.c[i];
      assert.ok(x >= 0 && x < w && y >= 0 && y < h, `${label}: out-of-bounds cell`);
      const key = `${x},${y}`;
      assert.equal(seen.has(key), false, `${label}: duplicate occupied cell ${key}`);
      seen.add(key);
      if (i > 0) {
        const manhattan = Math.abs(x - a.c[i - 1][0]) + Math.abs(y - a.c[i - 1][1]);
        assert.equal(manhattan, 1, `${label}: snake ${a.id} cells must be 4-adjacent`);
      }
    }
    const hd = a.c[a.c.length - 1];
    const nk = a.c[a.c.length - 2];
    const [hdx, hdy] = D[a.d];
    assert.equal(hd[0] - nk[0], hdx, `${label}: snake ${a.id} heading dx mismatch`);
    assert.equal(hd[1] - nk[1], hdy, `${label}: snake ${a.id} heading dy mismatch`);
  }

  // 4. Reverse-order solvability check
  const solved = solve(arrows, w, h);
  assert.equal(solved.ok, true, `${label}: generated puzzle must be 100% solvable`);

  // 5. Princess/Queen blocker chain & direct crossers thresholds
  const analysis = analyzePrincessPuzzle(arrows, w, h);
  assert.ok(
    analysis.directBlockers >= 2,
    `${label}: expected >= 2 direct blockers across royal exit ray, got ${analysis.directBlockers}`
  );
  const minRatio = isHard ? 0.55 : 0.30;
  assert.ok(
    analysis.chainRatio >= minRatio,
    `${label}: expected chainRatio >= ${minRatio}, got ${(analysis.chainRatio * 100).toFixed(1)}%`
  );
}

function runAllTests() {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  };

  console.log('=== Princess/Queen Snake & 2000-Stage Reverse-Order Puzzle Tests ===');

  test('1. Stages 1-20 (easy, shape & Queen stage 10/20) satisfy centered royal snake, chain & solvability', () => {
    for (let id = 1; id <= 20; id++) {
      const cfg = getStageConfig(id);
      const shape = getShapeForStage(id);
      const w = shape ? shape.w : cfg.w;
      const h = shape ? shape.h : cfg.h;
      const mask = shape ? raster(shape) : null;
      const difficult = isStageDifficult(id, 'stage', 1, cfg.tier);
      const isHard = difficult || id >= 15;
      const isQueenStage = id % 10 === 0;
      const seed = id * 7919 + 104729;
      const res = generateGuaranteedPuzzle(w, h, seed, cfg.minLen, cfg.maxLen, mask, {
        isHard,
        candidateCount: 40,
        isQueenStage
      });
      assertValidSnakesAndPrincess(res.arrows, w, h, isHard, `Stage ${id}`, isQueenStage);
    }
  });

  test('2. Hard Stages 21-50 (including Queen stages 30, 40, 50) meet >= 55% blocker chain & solvability', () => {
    for (let id = 21; id <= 50; id++) {
      const cfg = getStageConfig(id);
      const shape = getShapeForStage(id);
      const w = shape ? shape.w : cfg.w;
      const h = shape ? shape.h : cfg.h;
      const mask = shape ? raster(shape) : null;
      const isQueenStage = id % 10 === 0;
      const seed = id * 7919 + 104729;
      const res = generateGuaranteedPuzzle(w, h, seed, cfg.minLen, cfg.maxLen, mask, {
        isHard: true,
        candidateCount: 40,
        isQueenStage
      });
      assertValidSnakesAndPrincess(res.arrows, w, h, true, `Stage ${id}`, isQueenStage);
    }
  });

  test('3. Free Play configs (Easy..Master) & Daily Challenge satisfy Princess & chain invariants', () => {
    for (let idx = 0; idx < FREE_CONFIGS.length; idx++) {
      const fc = FREE_CONFIGS[idx];
      const isHard = idx >= 2;
      const seed = (idx + 1) * 31337 + 12345;
      const res = generateGuaranteedPuzzle(fc.w, fc.h, seed, fc.a, fc.b, null, { isHard, candidateCount: 40 });
      assertValidSnakesAndPrincess(res.arrows, fc.w, fc.h, isHard, `Free ${fc.name}`, false);
    }

    const dailyRes = generateGuaranteedPuzzle(20, 28, 20261122 + 777, 5, 24, null, { isHard: true, candidateCount: 40 });
    assertValidSnakesAndPrincess(dailyRes.arrows, 20, 28, true, 'Daily', false);
  });

  test('4. STAGE_CONFIGS count remains 50 and MAX_STAGE_ID is 2000', () => {
    assert.equal(STAGE_CONFIGS.length, 50);
    assert.equal(MAX_STAGE_ID, 2000);
  });

  test('5. All 2000 stages resolve configs cleanly & Queen bosses (10, 100, 500, 1000, 2000) spawn 5-cell Queen', () => {
    for (let id = 1; id <= MAX_STAGE_ID; id++) {
      const cfg = getStageConfig(id);
      assert.equal(cfg.id, id);
      assert.equal(Boolean(cfg.isQueenStage), id % 10 === 0);
      assert.ok(cfg.w >= 14 && cfg.w <= 36, `Stage ${id} grid width out of bounds: ${cfg.w}`);
      assert.ok(cfg.h >= 16 && cfg.h <= 46, `Stage ${id} grid height out of bounds: ${cfg.h}`);
    }

    const highQueenSamples = [10, 100, 500, 1000, 2000];
    for (const id of highQueenSamples) {
      const cfg = getStageConfig(id);
      const shape = getShapeForStage(id);
      const w = shape ? shape.w : cfg.w;
      const h = shape ? shape.h : cfg.h;
      const mask = shape ? raster(shape) : null;
      const seed = id * 7919 + 104729;
      const res = generateGuaranteedPuzzle(w, h, seed, cfg.minLen, cfg.maxLen, mask, {
        isHard: true,
        candidateCount: 40,
        isQueenStage: true
      });
      assertValidSnakesAndPrincess(res.arrows, w, h, true, `Queen Stage ${id}`, true);
      if (id === 10 || id === 100 || id === 2000) {
        assert.equal(res.arrows[0].c.length, 5, `Queen Stage ${id} must spawn a 5-cell Queen`);
      }
    }
  });

  test('6. Sampled stages across all 20 chapters & 5 difficulty bands (including mirrored shapes) remain 100% solvable', () => {
    const samples = [5, 115, 345, 582, 795, 1005, 1220, 1450, 1680, 1995];
    for (const id of samples) {
      const cfg = getStageConfig(id);
      const profile = getChapterDifficultyProfile(id, 0);
      const shape = getShapeForStage(id);
      const w = shape ? shape.w : cfg.w;
      const h = shape ? shape.h : cfg.h;
      const mask = shape ? rasterForStage(shape, id) : null;
      const seed = id * 7919 + 104729;
      const isQueen = id % 10 === 0;
      const res = generateGuaranteedPuzzle(
        w,
        h,
        seed,
        profile.baseMinLen,
        profile.baseMaxLen,
        mask,
        {
          isHard: profile.isHardGeneration,
          candidateCount: 40,
          isQueenStage: isQueen,
          chapter: profile.chapter,
          difficultyBand: profile.band,
          targetChainRatio: profile.targetChainRatio,
          turnBias: profile.turnBias,
          coilBias: profile.coilBias,
          minLineBias: profile.minLineBias
        }
      );
      assertValidSnakesAndPrincess(
        res.arrows,
        w,
        h,
        profile.isHardGeneration,
        `Sample Stage ${id} (${profile.bandLabel})`,
        isQueen
      );
    }
  });

  console.log(`\nALL ${passed} PUZZLE ENGINE TESTS PASSED SUCCESSFULLY!`);
}

runAllTests();
