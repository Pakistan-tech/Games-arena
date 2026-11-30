import assert from 'node:assert/strict';
import {
  SNAKE_SPECIES_LIST,
  SPECIES_META,
  applyCrawlUndulation,
  buildSmoothSpine,
  computeSnakeRenderMetrics
} from './snakeSpriteRenderer';
import { generateGuaranteedPuzzle, getStageConfig, getShapeForStage, raster } from './puzzleEngine';
import { Arrow } from '../types/game';
import { D } from './puzzleEngine';

const CELL_SIZE = 40;

function arcLength(pts: Array<[number, number]>): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return len;
}

function getTestRawPoints(arrow: Arrow, cellSize: number = CELL_SIZE): Array<[number, number]> {
  const [dx, dy] = D[arrow.d];
  if (arrow.c.length === 1) {
    const cx = arrow.c[0][0] + 0.5;
    const cy = arrow.c[0][1] + 0.5;
    return [
      [(cx - dx * 0.47) * cellSize, (cy - dy * 0.47) * cellSize],
      [(cx + dx * 0.35) * cellSize, (cy + dy * 0.35) * cellSize]
    ];
  }
  return arrow.c.map((q) => [(q[0] + 0.5) * cellSize, (q[1] + 0.5) * cellSize]);
}

const PNG_DIMS = {
  coral: { w: 1032, h: 112 },
  green: { w: 976, h: 112 },
  gold: { w: 1008, h: 112 },
  grey: { w: 992, h: 112 }
} as const;

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log('Running Snake Geometry & Sprite Continuity Tests...');

test('Single-cell snakes across all 4 species always retain tail, body, and non-overlapping head', () => {
  for (const sp of SNAKE_SPECIES_LIST) {
    const snake: Arrow = { id: 7, c: [[3, 4]], d: 1, species: sp };
    const raw = getTestRawPoints(snake, CELL_SIZE);
    const spine = buildSmoothSpine(raw, CELL_SIZE * 0.34, 6);
    const undulated = applyCrawlUndulation(spine, 1.25, snake.id, 1.45, 3.0, 46);
    const totalArc = arcLength(undulated);

    assert.ok(totalArc >= 30, `1-cell ${sp} snake arc too short: ${totalArc}`);
    const dims = PNG_DIMS[sp];
    const m = computeSnakeRenderMetrics(totalArc, dims.w, dims.h, CELL_SIZE, SPECIES_META[sp], 1, 1);

    assert.ok(m.tailDrawLen >= 5, `${sp} 1-cell tailDrawLen=${m.tailDrawLen}`);
    assert.ok(m.bodyLenPx >= 6, `${sp} 1-cell bodyLenPx=${m.bodyLenPx}`);
    assert.ok(m.headVisualStartS > m.tailDrawLen, `${sp} head starts at ${m.headVisualStartS}, covering tail ${m.tailDrawLen}`);
    assert.ok(m.bodyPlusTailEnd > m.tailDrawLen, `${sp} bodyPlusTailEnd must exceed tailDrawLen`);
  }
});

test('Multi-turn L-shape and U-turn snakes retain smooth continuous multi-segment spines', () => {
  const bentSnake: Arrow = {
    id: 19,
    c: [
      [1, 1],
      [2, 1],
      [3, 1],
      [3, 2],
      [3, 3],
      [2, 3]
    ],
    d: 3,
    species: 'gold'
  };
  const raw = getTestRawPoints(bentSnake, CELL_SIZE);
  const spine = buildSmoothSpine(raw, CELL_SIZE * 0.34, 6);
  assert.ok(spine.length >= 25, `expected dense spine across turns, got ${spine.length}`);

  for (let i = 1; i < spine.length; i++) {
    const step = Math.hypot(spine[i][0] - spine[i - 1][0], spine[i][1] - spine[i - 1][1]);
    assert.ok(step > 0 && step <= 14, `unexpected gap or duplicate vertex at ${i}: step=${step}`);
  }

  const totalArc = arcLength(spine);
  const dims = PNG_DIMS.gold;
  const m = computeSnakeRenderMetrics(totalArc, dims.w, dims.h, CELL_SIZE, SPECIES_META.gold, 1, 1);
  assert.ok(m.tailDrawLen > 12);
  assert.ok(m.bodyLenPx > 80);
  assert.ok(m.headVisualStartS > totalArc * 0.7);
});

test('Generated puzzles for Stages 1-20 never produce degenerate zero-body snakes', () => {
  for (let stageId = 1; stageId <= 20; stageId++) {
    const cfg = getStageConfig(stageId);
    const shape = getShapeForStage(stageId);
    const mask = shape ? raster(shape) : null;
    const w = shape ? shape.w : cfg.w;
    const h = shape ? shape.h : cfg.h;
    const puzzle = generateGuaranteedPuzzle(w, h, stageId * 7919 + 104729, cfg.minLen, cfg.maxLen, mask);

    for (const arrow of puzzle.arrows) {
      const sp = SNAKE_SPECIES_LIST[arrow.id % 4];
      const raw = getTestRawPoints(arrow, CELL_SIZE);
      const spine = buildSmoothSpine(raw, CELL_SIZE * 0.34, 6);
      const totalArc = arcLength(spine);
      const dims = PNG_DIMS[sp];
      const m = computeSnakeRenderMetrics(totalArc, dims.w, dims.h, CELL_SIZE, SPECIES_META[sp], 1, 1);
      assert.ok(
        m.tailDrawLen >= 5 && m.bodyLenPx >= 6 && m.headVisualStartS > m.tailDrawLen,
        `Stage ${stageId} snake #${arrow.id} (len=${arrow.c.length}) failed layout check`
      );
    }
  }
});

console.log(`All ${passed} snake sprite & geometry tests passed.`);
