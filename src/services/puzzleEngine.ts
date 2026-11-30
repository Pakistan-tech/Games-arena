import { AdaptiveDifficultyOffset, Arrow, DifficultyBand, Direction, FreeConfig, PictureShape, StageConfig } from '../types/game';
import { getChapterDifficultyProfile } from './strategyEngine';

export const D: [number, number][] = [
  [0, -1], // 0: Up
  [1, 0],  // 1: Right
  [0, 1],  // 2: Down
  [-1, 0]  // 3: Left
];

export const PALETTE = [
  "#2563eb", // blue-600
  "#059669", // emerald-600
  "#d97706", // amber-600
  "#e11d48", // rose-600
  "#7c3aed", // violet-600
  "#0891b2", // cyan-600
  "#c026d3", // fuchsia-600
  "#ea580c"  // orange-600
];

export function rng(s: number) {
  return function () {
    s |= 0;
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rayHit(own: Int16Array, w: number, h: number, a: Arrow): number {
  const e = a.c[a.c.length - 1];
  let x = e[0] + D[a.d][0];
  let y = e[1] + D[a.d][1];
  while (x >= 0 && y >= 0 && x < w && y < h) {
    const o = own[y * w + x];
    if (o >= 0) return o;
    x += D[a.d][0];
    y += D[a.d][1];
  }
  return -1;
}

export function rayHitDetailed(own: Int16Array, w: number, h: number, a: Arrow): { blockerId: number; hitX: number; hitY: number } | null {
  const e = a.c[a.c.length - 1];
  let x = e[0] + D[a.d][0];
  let y = e[1] + D[a.d][1];
  while (x >= 0 && y >= 0 && x < w && y < h) {
    const o = own[y * w + x];
    if (o >= 0) {
      return { blockerId: o, hitX: x, hitY: y };
    }
    x += D[a.d][0];
    y += D[a.d][1];
  }
  return null;
}

export function solve(A: Arrow[], w: number, h: number, R?: () => number): { ok: boolean; rounds: number; left?: number } {
  const own = new Int16Array(w * h).fill(-1);
  A.forEach((a, i) => a.c.forEach(q => (own[q[1] * w + q[0]] = i)));
  let alive = A.map((_, i) => i);
  let rounds = 0;

  while (alive.length) {
    let fr = alive.filter(i => rayHit(own, w, h, A[i]) < 0);
    if (!fr.length) return { ok: false, rounds, left: alive.length };
    if (R) fr = [fr[Math.floor(R() * fr.length)]];
    const f = new Set(fr);
    fr.forEach(i => A[i].c.forEach(q => (own[q[1] * w + q[0]] = -1)));
    alive = alive.filter(i => !f.has(i));
    rounds++;
  }
  return { ok: true, rounds };
}

export interface PrincessAnalysis {
  princessId: number;
  directBlockers: number;
  chainIds: Set<number>;
  chainRatio: number;
  princessUnlockRound: number;
  totalRounds: number;
}

export interface GeneratePuzzleOptions {
  isHard?: boolean;
  candidateCount?: number;
  isQueenStage?: boolean;
  difficultyBand?: DifficultyBand;
  chapter?: number;
  adaptiveOffset?: AdaptiveDifficultyOffset;
  targetChainRatio?: number;
  turnBias?: number;
  coilBias?: number;
  minLineBias?: number;
}

export interface GeneratedPuzzleResult {
  arrows: Arrow[];
  depth: number;
  princessId: number;
  directBlockers: number;
  chainRatio: number;
  blockerChainIds: number[];
}

/**
 * Analyze the dependency DAG for the Princess Snake:
 * - directBlockers: distinct snakes crossing the Princess's exit ray
 * - chainIds: full transitive set of blocker snakes that must be cleared before Princess can escape
 * - princessUnlockRound: earliest parallel-peeling round where Princess becomes unblocked
 */
export function analyzePrincessPuzzle(A: Arrow[], w: number, h: number): PrincessAnalysis {
  const N = w * h;
  const own = new Int16Array(N).fill(-1);
  const idToIdx = new Map<number, number>();
  A.forEach((a, idx) => {
    idToIdx.set(a.id, idx);
    a.c.forEach((q) => {
      own[q[1] * w + q[0]] = idx;
    });
  });

  const pIdx = Math.max(0, A.findIndex((a) => a.isPrincess));
  const princess = A[pIdx];
  if (!princess) {
    return {
      princessId: 0,
      directBlockers: 0,
      chainIds: new Set(),
      chainRatio: 0,
      princessUnlockRound: 0,
      totalRounds: 0
    };
  }

  // Collect all blockers along each snake's full exit ray to the edge
  const blockersOfIdx: Set<number>[] = A.map((a, idx) => {
    const set = new Set<number>();
    const hd = a.c[a.c.length - 1];
    let x = hd[0] + D[a.d][0];
    let y = hd[1] + D[a.d][1];
    while (x >= 0 && y >= 0 && x < w && y < h) {
      const o = own[y * w + x];
      if (o >= 0 && o !== idx) set.add(o);
      x += D[a.d][0];
      y += D[a.d][1];
    }
    return set;
  });

  const directBlockers = blockersOfIdx[pIdx].size;

  // Transitive BFS from Princess over blocker dependency graph
  const visitedIdx = new Set<number>([pIdx]);
  const queue: number[] = [pIdx];
  const chainIds = new Set<number>();
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const blkIdx of blockersOfIdx[cur]) {
      if (!visitedIdx.has(blkIdx)) {
        visitedIdx.add(blkIdx);
        chainIds.add(A[blkIdx].id);
        queue.push(blkIdx);
      }
    }
  }

  // Simulate parallel round elimination to find earliest round Princess becomes unblocked
  const alive = new Uint8Array(A.length).fill(1);
  let aliveCount = A.length;
  let rounds = 0;
  let princessUnlockRound = 1;
  let foundPrincessRound = false;

  while (aliveCount > 0) {
    const unblocked: number[] = [];
    for (let i = 0; i < A.length; i++) {
      if (!alive[i]) continue;
      let blocked = false;
      for (const b of blockersOfIdx[i]) {
        if (alive[b]) {
          blocked = true;
          break;
        }
      }
      if (!blocked) unblocked.push(i);
    }
    if (unblocked.length === 0) break;
    rounds++;
    if (!foundPrincessRound && unblocked.includes(pIdx)) {
      princessUnlockRound = rounds;
      foundPrincessRound = true;
    }
    for (const u of unblocked) {
      alive[u] = 0;
      aliveCount--;
    }
  }

  return {
    princessId: princess.id,
    directBlockers,
    chainIds,
    chainRatio: A.length > 0 ? chainIds.size / A.length : 0,
    princessUnlockRound,
    totalRounds: rounds
  };
}

/**
 * Generates one solvable puzzle candidate in REVERSE of removal order:
 * 1. Places the 3-cell straight Princess Snake first in the middle of the board.
 * 2. Forces several snakes to cross her exit ray and coils new snakes around existing ones,
 *    building a deep blocker dependency chain leading to the Princess.
 * 3. Every placed snake is a tail-to-head random walk whose head ray touches NO already-placed
 *    snake and NO part of its own body, preferring interior heads with ray length >= minLine.
 */
function genCandidate(
  w: number,
  h: number,
  seed: number,
  mn: number,
  mx: number,
  validMask: Uint8Array,
  isHard: boolean,
  isQueenStage: boolean = false,
  walkTuning?: {
    targetChainRatio?: number;
    turnBias?: number;
    coilBias?: number;
    minLineBias?: number;
  }
): Arrow[] {
  const R = rng(seed);
  const N = w * h;
  const own = new Int16Array(N).fill(-1);
  const A: Arrow[] = [];

  // Precompute cell coordinates and 4-neighbor lookup table once per candidate (eliminates millions of %, /, branch ops)
  const cellX = new Int16Array(N);
  const cellY = new Int16Array(N);
  const nbTable = new Int32Array(N * 4);
  for (let k = 0; k < N; k++) {
    const x = k % w;
    const y = (k / w) | 0;
    cellX[k] = x;
    cellY[k] = y;
    const base = k << 2;
    nbTable[base] = y > 0 ? k - w : -1;
    nbTable[base + 1] = x + 1 < w ? k + 1 : -1;
    nbTable[base + 2] = y + 1 < h ? k + w : -1;
    nbTable[base + 3] = x > 0 ? k - 1 : -1;
  }

  const nb = (k: number, d: number): number => nbTable[(k << 2) + d];

  const dirOf = (a: number, b: number): number => {
    const base = a << 2;
    if (nbTable[base] === b) return 0;
    if (nbTable[base + 1] === b) return 1;
    if (nbTable[base + 2] === b) return 2;
    if (nbTable[base + 3] === b) return 3;
    return -1;
  };

  // Compute valid cell count and geometric centroid
  let mx0 = 0;
  let my0 = 0;
  let mc = 0;
  for (let k = 0; k < N; k++) {
    if (validMask[k]) {
      mx0 += k % w;
      my0 += (k / w) | 0;
      mc++;
    }
  }
  const boardMidX = mc === N ? (w - 1) * 0.5 : mx0 / (mc || 1);
  const boardMidY = mc === N ? (h - 1) * 0.5 : my0 / (mc || 1);

  const invW = 1 / Math.max(1, w);
  const invH = 1 / Math.max(1, h);
  const centerDistNorm = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const dx = (cellX[k] - boardMidX) * invW;
    const dy = (cellY[k] - boardMidY) * invH;
    centerDistNorm[k] = Math.sqrt(dx * dx + dy * dy);
  }

  // 1. Place the Royal Snake FIRST in the MIDDLE of the board
  // Regular stages: 3-cell straight Princess; Every 10th stage (Queen): larger 5-cell (fallback 4 or 3) straight Queen
  interface PrincessPlacement {
    cells: number[];
    dir: Direction;
    score: number;
    rayCells: number[];
  }

  let bestPrincess: PrincessPlacement | null = null;
  const minDesiredPrincessRay = Math.max(3, Math.floor(Math.min(w, h) * 0.34));

  // Search cells around center first for optimal straight royal placement
  const centerCandidates: Array<{ k: number; dist: number }> = [];
  for (let k = 0; k < N; k++) {
    if (!validMask[k]) continue;
    const x = k % w;
    const y = (k / w) | 0;
    const dist = Math.hypot(x - boardMidX, y - boardMidY);
    centerCandidates.push({ k, dist });
  }
  centerCandidates.sort((a, b) => a.dist - b.dist);

  const searchLimit = Math.min(centerCandidates.length, 60);
  for (let ci = 0; ci < searchLimit; ci++) {
    const midCell = centerCandidates[ci].k;
    const distFromCenter = centerCandidates[ci].dist;
    const dirs: Direction[] = [0, 1, 2, 3];
    // Shuffle directions deterministically per candidate
    for (let i = 3; i > 0; i--) {
      const j = (R() * (i + 1)) | 0;
      const tmp = dirs[i];
      dirs[i] = dirs[j];
      dirs[j] = tmp;
    }

    for (const d of dirs) {
      const oppD = ((d + 2) % 4) as Direction;
      const tail1 = nb(midCell, oppD);
      const head1 = nb(midCell, d);
      if (tail1 < 0 || head1 < 0 || !validMask[tail1] || !validMask[head1]) continue;

      let chosenCells: number[] = [tail1, midCell, head1];
      let headCell = head1;

      if (isQueenStage) {
        const tail2 = nb(tail1, oppD);
        const head2 = nb(head1, d);
        if (tail2 >= 0 && head2 >= 0 && validMask[tail2] && validMask[head2]) {
          chosenCells = [tail2, tail1, midCell, head1, head2];
          headCell = head2;
        } else if (tail2 >= 0 && validMask[tail2]) {
          chosenCells = [tail2, tail1, midCell, head1];
        } else if (head2 >= 0 && validMask[head2]) {
          chosenCells = [tail1, midCell, head1, head2];
          headCell = head2;
        }
      }

      const rayCells: number[] = [];
      let validRayCount = 0;
      for (let c = nb(headCell, d); c >= 0; c = nb(c, d)) {
        rayCells.push(c);
        if (validMask[c]) validRayCount++;
      }

      if (rayCells.length < 2) continue;
      // Score strongly rewards dead-center placement + long exit corridor + Queen 5-cell length
      const lenBonus = isQueenStage ? chosenCells.length * 160 : 0;
      const rayBonus =
        validRayCount >= minDesiredPrincessRay
          ? 240 + validRayCount * 8
          : validRayCount * 24 + rayCells.length * 4;
      const sc = lenBonus + rayBonus - distFromCenter * 38 + R() * 8;
      if (!bestPrincess || sc > bestPrincess.score) {
        bestPrincess = {
          cells: chosenCells,
          dir: d,
          score: sc,
          rayCells
        };
      }
    }
    if (
      bestPrincess &&
      ci >= 8 &&
      bestPrincess.rayCells.length >= minDesiredPrincessRay &&
      (!isQueenStage || bestPrincess.cells.length >= 5)
    ) {
      break;
    }
  }

  // Track Princess/Queen exit ray & transitive chain ray masks
  const princessRayMask = new Uint8Array(N);
  const chainRayMask = new Uint8Array(N);
  const isInChain: boolean[] = [];
  let chainCount = 0;
  let directBlockersOfPrincess = 0;
  const princessRayList: number[] = [];

  if (bestPrincess) {
    const pid = A.length;
    bestPrincess.cells.forEach((k) => (own[k] = pid));
    A.push({
      id: pid,
      c: bestPrincess.cells.map((k) => [k % w, (k / w) | 0]),
      d: bestPrincess.dir,
      isPrincess: true,
      isQueen: isQueenStage || undefined,
      color: isQueenStage ? '#f59e0b' : '#f472b6'
    });
    isInChain.push(false); // Princess/Queen itself isn't counted as one of her own blockers
    for (const rc of bestPrincess.rayCells) {
      princessRayMask[rc] = 1;
      chainRayMask[rc] = 1;
      if (validMask[rc]) princessRayList.push(rc);
    }
  }

  // O(1) stamp array for walk membership (avoids Set allocations inside hot loop)
  const walkStamp = new Int32Array(N);
  let stampSeq = 1;

  // Zero-allocation clear-ray check from head k in direction d (must touch NO own[] or active walk)
  let rayOk = false;
  let rayTotalLen = 0;
  let rayValidLen = 0;
  const inspectRayMut = (k: number, d: number, activeStamp: number): boolean => {
    let totalLen = 0;
    let validLen = 0;
    let c = nbTable[(k << 2) + d];
    while (c >= 0) {
      if (own[c] >= 0 || walkStamp[c] === activeStamp) {
        rayOk = false;
        rayTotalLen = 0;
        rayValidLen = 0;
        return false;
      }
      totalLen++;
      if (validMask[c]) validLen++;
      c = nbTable[(c << 2) + d];
    }
    rayOk = true;
    rayTotalLen = totalLen;
    rayValidLen = validLen;
    return true;
  };

  const minLine = Math.max(3, Math.min(7, Math.floor(Math.min(w, h) * 0.24)));
  const minRequiredLen = Math.max(2, Math.min(mn, 3));
  const targetRatio = Math.max(
    isHard ? 0.55 : 0.30,
    walkTuning?.targetChainRatio ?? (isHard ? 0.55 : 0.30)
  );
  const turnBiasWt = walkTuning?.turnBias ?? 3.4;
  const coilBiasWt = walkTuning?.coilBias ?? 2.5;
  const minLineBonusWt = walkTuning?.minLineBias ?? 2.4;
  const targetDirectBlockers = Math.min(
    Math.max(2, princessRayList.length),
    isHard ? 5 : 4
  );

  // Add accepted snake & update chainRayMask if it blocks Princess or any existing chain snake
  const commitSnake = (p: number[], rev: boolean, d: Direction) => {
    const id = A.length;
    const path = rev ? [...p].reverse() : p;
    let hitsPrincessRay = false;
    let hitsChainRay = false;

    for (const k of path) {
      own[k] = id;
      if (princessRayMask[k]) hitsPrincessRay = true;
      if (chainRayMask[k]) hitsChainRay = true;
    }

    if (hitsPrincessRay) directBlockersOfPrincess++;
    const joinsChain = hitsPrincessRay || hitsChainRay;
    isInChain.push(joinsChain);

    if (joinsChain) {
      chainCount++;
      const hd = path[path.length - 1];
      for (let c = nb(hd, d); c >= 0; c = nb(c, d)) {
        chainRayMask[c] = 1;
      }
    }

    A.push({
      id,
      c: path.map((k) => [k % w, (k / w) | 0]),
      d,
      color: PALETTE[id % PALETTE.length]
    });
  };

  interface WalkResult {
    p: number[];
    rev: boolean;
    dir: Direction;
    sc: number;
    hitsChain: boolean;
  }

  const runWalk = (s: number, crossPrincessPhase: boolean): WalkResult | null => {
    const targetLen = Math.max(2, mn + ((R() * (mx - mn + 1)) | 0));
    const walkId = ++stampSeq;
    const p: number[] = [s];
    walkStamp[s] = walkId;

    let last = -1;
    let turns = 0;
    let hugs = 0;
    let pRayHits = princessRayMask[s] ? 1 : 0;
    let cRayHits = chainRayMask[s] ? 1 : 0;

    // Count hugs at start cell
    for (let d = 0; d < 4; d++) {
      const z = nb(s, d);
      if (z >= 0 && own[z] >= 0) hugs++;
    }

    let bestLen = 0;
    let bestRev = false;
    let bestDir: Direction = 0;
    let bestSc = -1e18;
    let bestHitsChain = false;

    const evaluateCurrentWalk = () => {
      const m = p.length;
      if (m < 2) return;

      const dA = dirOf(p[m - 2], p[m - 1]);
      const dB = dirOf(p[1], p[0]);

      const okA = dA >= 0 ? inspectRayMut(p[m - 1], dA, walkId) : false;
      const totA = rayTotalLen;
      const valA = rayValidLen;

      const okB = dB >= 0 ? inspectRayMut(p[0], dB, walkId) : false;
      const totB = rayTotalLen;
      const valB = rayValidLen;

      if (!okA && !okB) return;

      let chosenRev = false;
      let chosenDir: Direction = 0;
      let chosenRayLen = 0;
      let chosenValidRay = 0;

      const scoreEnd = (ok: boolean, totalLen: number, validLen: number) => {
        if (!ok) return -1e9;
        const meetsMin = totalLen >= minLine ? 1 : 0;
        return meetsMin * 1000 + Math.min(12, validLen) * 18 + Math.min(12, totalLen) * 6;
      };

      const scA = scoreEnd(okA, totA, valA);
      const scB = scoreEnd(okB, totB, valB);

      if (okA && okB) {
        if (Math.abs(scA - scB) < 4 && R() < 0.5) {
          chosenRev = true;
          chosenDir = dB as Direction;
          chosenRayLen = totB;
          chosenValidRay = valB;
        } else if (scB > scA) {
          chosenRev = true;
          chosenDir = dB as Direction;
          chosenRayLen = totB;
          chosenValidRay = valB;
        } else {
          chosenRev = false;
          chosenDir = dA as Direction;
          chosenRayLen = totA;
          chosenValidRay = valA;
        }
      } else if (okA) {
        chosenRev = false;
        chosenDir = dA as Direction;
        chosenRayLen = totA;
        chosenValidRay = valA;
      } else {
        chosenRev = true;
        chosenDir = dB as Direction;
        chosenRayLen = totB;
        chosenValidRay = valB;
      }

      // Length satisfaction
      const lenReward = m >= mn ? m * 10 : m >= minRequiredLen ? m * 4 - 40 : m * 2 - 120;
      // minLine preference
      const lineReward = chosenRayLen >= minLine ? 140 + Math.min(8, chosenValidRay) * 8 : chosenRayLen * 6;
      // Crossing Princess ray (encourage crossing with 1-2 cells, penalize monopolizing ray)
      const princessReward =
        pRayHits > 0
          ? (crossPrincessPhase || directBlockersOfPrincess < targetDirectBlockers ? 260 : 85) -
            Math.max(0, pRayHits - 2) * 110
          : 0;
      // Blocking chain rays
      const chainReward = cRayHits > 0 ? 130 + Math.min(2, cRayHits) * 18 : 0;
      // Coiling & turning bias
      const coilReward = turns * 14 + hugs * 11;

      const totalSc = lenReward + lineReward + princessReward + chainReward + coilReward;
      if (bestLen === 0 || totalSc > bestSc) {
        bestLen = m;
        bestRev = chosenRev;
        bestDir = chosenDir;
        bestSc = totalSc;
        bestHitsChain = pRayHits > 0 || cRayHits > 0;
      }
    };

    const csDir = new Int8Array(4);
    const csCell = new Int32Array(4);
    const csWt = new Float64Array(4);

    for (;;) {
      evaluateCurrentWalk();
      if (p.length >= targetLen) break;

      const e = p[p.length - 1];
      let csLen = 0;
      let tw = 0;
      const eBase = e << 2;

      for (let d = 0; d < 4; d++) {
        const c = nbTable[eBase + d];
        if (c < 0 || !validMask[c] || own[c] >= 0 || walkStamp[c] === walkId) continue;

        // 1. Bias to turn often (instead of going straight)
        let wt = last >= 0 ? (d !== last ? turnBiasWt : 0.65) : 1.0;

        // 2. Bias to hug cells next to already-placed snakes so snakes coil around each other
        let adjOccupied = 0;
        let adjFree = 0;
        const cBase = c << 2;
        for (let nd = 0; nd < 4; nd++) {
          const zn = nbTable[cBase + nd];
          if (zn < 0) continue;
          if (own[zn] >= 0) adjOccupied++;
          else if (validMask[zn] && walkStamp[zn] !== walkId) adjFree++;
        }
        wt *= 1 + adjOccupied * coilBiasWt;
        if (adjFree === 0 && p.length + 1 < mn) wt *= 0.35;

        // 3. Bias crossing Princess exit line (without hogging multiple cells along it)
        if (princessRayMask[c]) {
          if (pRayHits === 0) {
            wt *= crossPrincessPhase || directBlockersOfPrincess < targetDirectBlockers ? 14 : 4.5;
          } else if (pRayHits >= 2) {
            wt *= 0.18;
          } else {
            wt *= 0.6;
          }
        } else if (chainRayMask[c]) {
          wt *= cRayHits === 0 ? 5.5 : 1.4;
        }

        // Slight inward bias when near minLen so head ends point inward with ray >= minLine
        if (p.length + 1 >= minRequiredLen) {
          if (inspectRayMut(c, d, walkId) && rayTotalLen >= minLine) wt *= minLineBonusWt;
        }

        csDir[csLen] = d;
        csCell[csLen] = c;
        csWt[csLen] = wt;
        csLen++;
        tw += wt;
      }

      if (csLen === 0 || tw <= 0) break;
      let r = R() * tw;
      let chosenIdx = 0;
      for (let i = 0; i < csLen; i++) {
        r -= csWt[i];
        if (r <= 0) {
          chosenIdx = i;
          break;
        }
      }
      const nextDir = csDir[chosenIdx];
      const nextCell = csCell[chosenIdx];
      if (last >= 0 && nextDir !== last) turns++;
      for (let nd = 0; nd < 4; nd++) {
        const zn = nb(nextCell, nd);
        if (zn >= 0 && own[zn] >= 0) hugs++;
      }
      if (princessRayMask[nextCell]) pRayHits++;
      if (chainRayMask[nextCell]) cRayHits++;

      p.push(nextCell);
      walkStamp[nextCell] = walkId;
      last = nextDir;
    }

    evaluateCurrentWalk();
    if (bestLen < 2) return null;
    const chosenSlice = p.slice(0, bestLen);

    // Penalize creating isolated 1-cell pockets around chosen walk
    const finalWalkId = ++stampSeq;
    for (let i = 0; i < chosenSlice.length; i++) walkStamp[chosenSlice[i]] = finalWalkId;
    let dang = 0;
    for (let i = 0; i < chosenSlice.length; i++) {
      const k = chosenSlice[i];
      const kBase = k << 2;
      for (let d = 0; d < 4; d++) {
        const c = nbTable[kBase + d];
        if (c < 0 || !validMask[c] || own[c] >= 0 || walkStamp[c] === finalWalkId) continue;
        let openNbrs = 0;
        const cBase = c << 2;
        for (let e = 0; e < 4; e++) {
          const z = nbTable[cBase + e];
          if (z >= 0 && validMask[z] && own[z] < 0 && walkStamp[z] !== finalWalkId) openNbrs++;
        }
        if (openNbrs < 1) dang++;
      }
    }
    return {
      p: chosenSlice,
      rev: bestRev,
      dir: bestDir,
      sc: bestSc - dang * 32,
      hitsChain: bestHitsChain
    };
  };

  const tryPlaceFromSeed = (s: number, attempts: number, crossPrincessPhase: boolean): boolean => {
    if (!validMask[s] || own[s] >= 0) return false;
    let best: WalkResult | null = null;
    for (let t = 0; t < attempts; t++) {
      const b = runWalk(s, crossPrincessPhase);
      if (b && (!best || b.sc > best.sc)) best = b;
    }
    if (!best || best.p.length < 2) return false;

    // Protect target chain percentage from being diluted by late unchained rim filler snakes
    const projectedRatio = (chainCount + (best.hitsChain ? 1 : 0)) / (A.length + 1);
    const minDensitySnakes = Math.max(8, Math.floor(mc / Math.max(4, mx * 0.75)));
    if (!best.hitsChain && A.length >= minDensitySnakes && projectedRatio < targetRatio + 0.04) {
      return false;
    }

    commitSnake(best.p, best.rev, best.dir);
    return true;
  };

  // Phase 1: Force multiple distinct snakes to cross the Princess's exit line
  // Start walks next to/on Princess ray cells (ordered outward from Princess head)
  const phase1Seeds: number[] = [];
  const seenSeed = new Uint8Array(N);
  for (const rc of princessRayList) {
    for (let d = 0; d < 4; d++) {
      const adj = nb(rc, d);
      if (adj >= 0 && validMask[adj] && own[adj] < 0 && !princessRayMask[adj] && !seenSeed[adj]) {
        seenSeed[adj] = 1;
        phase1Seeds.push(adj);
      }
    }
  }
  for (const rc of princessRayList) {
    if (!seenSeed[rc]) {
      seenSeed[rc] = 1;
      phase1Seeds.push(rc);
    }
  }

  for (const s of phase1Seeds) {
    if (directBlockersOfPrincess >= targetDirectBlockers) break;
    tryPlaceFromSeed(s, 14, true);
  }

  // Phase 2: Iteratively grow chain & coil outward in reverse order around existing snakes
  // Repeatedly pick unoccupied cells on chain rays or hugging existing snakes
  const maxIterations = mc * 2;
  let iter = 0;
  let stalledPasses = 0;

  while (iter < maxIterations && stalledPasses < 2) {
    let placedThisPass = 0;

    // Collect prioritized frontier cells
    const chainFrontier: number[] = [];
    const hugFrontier: number[] = [];
    const centerRest: Array<[number, number]> = [];

    for (let k = 0; k < N; k++) {
      if (!validMask[k] || own[k] >= 0) continue;
      let hasSnakeNbr = false;
      for (let d = 0; d < 4; d++) {
        const z = nb(k, d);
        if (z >= 0 && own[z] >= 0) {
          hasSnakeNbr = true;
          break;
        }
      }
      if (chainRayMask[k] || princessRayMask[k]) {
        chainFrontier.push(k);
      } else if (hasSnakeNbr) {
        hugFrontier.push(k);
      } else {
        centerRest.push([k, centerDistNorm[k] + R() * 0.03]);
      }
    }

    // Shuffle chainFrontier & hugFrontier slightly for natural organic variation
    const shuffleArr = (arr: number[]) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = (R() * (i + 1)) | 0;
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
    };
    shuffleArr(chainFrontier);
    shuffleArr(hugFrontier);
    centerRest.sort((a, b) => a[1] - b[1]);

    const orderedBatch = [
      ...chainFrontier,
      ...hugFrontier,
      ...centerRest.map((x) => x[0])
    ];

    for (const s of orderedBatch) {
      if (own[s] >= 0) continue;
      iter++;
      if (tryPlaceFromSeed(s, 10, directBlockersOfPrincess < targetDirectBlockers)) {
        placedThisPass++;
      }
      if (iter >= maxIterations) break;
    }

    if (placedThisPass === 0) {
      stalledPasses++;
    } else {
      stalledPasses = 0;
    }
  }

  return A;
}

export function gen(
  w: number,
  h: number,
  seed: number,
  mn: number,
  mx: number,
  mask?: Uint8Array | null,
  isHard: boolean = false,
  isQueenStage: boolean = false
): Arrow[] {
  const N = w * h;
  const validMask = mask || new Uint8Array(N).fill(1);
  return genCandidate(w, h, seed, mn, mx, validMask, isHard, isQueenStage);
}

export function generateGuaranteedPuzzle(
  w: number,
  h: number,
  seed: number,
  minLen: number,
  maxLen: number,
  mask?: Uint8Array | null,
  options?: GeneratePuzzleOptions
): GeneratedPuzzleResult {
  const N = w * h;
  const validMask = mask || new Uint8Array(N).fill(1);
  const isHard = Boolean(options?.isHard);
  const isQueenStage = Boolean(options?.isQueenStage);
  const maxCandidates = Math.max(1, Math.min(40, options?.candidateCount ?? 40));
  const requiredChainRatio = Math.max(
    isHard ? 0.55 : 0.30,
    options?.targetChainRatio ?? (isHard ? 0.55 : 0.30)
  );
  const minDirectBlockers = 2;
  const walkTuning = {
    targetChainRatio: requiredChainRatio,
    turnBias: options?.turnBias,
    coilBias: options?.coilBias,
    minLineBias: options?.minLineBias
  };

  let bestResult: (GeneratedPuzzleResult & { fitScore: number }) | null = null;
  const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

  for (let i = 0; i < maxCandidates; i++) {
    // Bound worst-case wall time on huge 32x43+ grids once strong threshold-meeting candidates exist
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (
      bestResult &&
      bestResult.fitScore >= 100000 &&
      ((i >= 18 && nowMs - startMs > 320) || (i >= 6 && nowMs - startMs > 550))
    ) {
      break;
    }
    if (i >= 10 && bestResult && nowMs - startMs > 950) {
      break;
    }

    const candSeed = (seed + i * 2654435761 + (options?.chapter ?? 0) * 1618033) | 0;
    const arrows = genCandidate(
      w,
      h,
      candSeed,
      minLen,
      maxLen,
      validMask,
      isHard,
      isQueenStage,
      walkTuning
    );
    if (arrows.length < 3) continue;

    const solved = solve(arrows, w, h);
    if (!solved.ok) continue;

    const analysis = analyzePrincessPuzzle(arrows, w, h);
    const meetsThreshold =
      analysis.chainRatio >= requiredChainRatio && analysis.directBlockers >= minDirectBlockers;

    const fitScore =
      (meetsThreshold ? 100000 : 0) +
      analysis.chainRatio * 2000 +
      Math.min(8, analysis.directBlockers) * 220 +
      analysis.princessUnlockRound * 120 +
      (analysis.princessUnlockRound >= Math.max(1, analysis.totalRounds - 1) ? 450 : 0) +
      Math.min(120, arrows.length) * 6;

    if (!bestResult || fitScore > bestResult.fitScore) {
      bestResult = {
        arrows,
        depth: solved.rounds,
        princessId: analysis.princessId,
        directBlockers: analysis.directBlockers,
        chainRatio: analysis.chainRatio,
        blockerChainIds: Array.from(analysis.chainIds),
        fitScore
      };
    }
  }

  if (bestResult) {
    return {
      arrows: bestResult.arrows,
      depth: bestResult.depth,
      princessId: bestResult.princessId,
      directBlockers: bestResult.directBlockers,
      chainRatio: bestResult.chainRatio,
      blockerChainIds: bestResult.blockerChainIds
    };
  }

  // Ultra-tight fallback with looser length bounds
  for (let i = 0; i < 16; i++) {
    const fbSeed = (seed + 99991 + i * 104729) | 0;
    const fbArrows = genCandidate(w, h, fbSeed, 2, Math.max(3, maxLen - 2), validMask, isHard, isQueenStage);
    const fbSolved = solve(fbArrows, w, h);
    if (fbSolved.ok) {
      const fbAnalysis = analyzePrincessPuzzle(fbArrows, w, h);
      return {
        arrows: fbArrows,
        depth: fbSolved.rounds || 3,
        princessId: fbAnalysis.princessId,
        directBlockers: fbAnalysis.directBlockers,
        chainRatio: fbAnalysis.chainRatio,
        blockerChainIds: Array.from(fbAnalysis.chainIds)
      };
    }
  }

  const emergency = genCandidate(w, h, seed + 777, 2, 4, validMask, false, isQueenStage);
  const emSolved = solve(emergency, w, h);
  const emAnalysis = analyzePrincessPuzzle(emergency, w, h);
  return {
    arrows: emergency,
    depth: emSolved.rounds || 2,
    princessId: emAnalysis.princessId,
    directBlockers: emAnalysis.directBlockers,
    chainRatio: emAnalysis.chainRatio,
    blockerChainIds: Array.from(emAnalysis.chainIds)
  };
}

import {
  EVEN_STAGE_SHAPES,
  getShapeForStage,
  CAT_SHAPE,
  DOG_SHAPE,
  OFFICE_CHAIR_SHAPE,
  BRAIN_SHAPE,
  BUTTERFLY_SHAPE,
  COFFEE_MUG_SHAPE,
  ANCHOR_SHAPE,
  HEART_SHAPE,
  GUITAR_SHAPE,
  CROWN_SHAPE,
  ROCKET_SHAPE,
  OWL_SHAPE,
  PINE_TREE_SHAPE,
  CAR_SHAPE,
  SHARK_SHAPE,
  LIGHTBULB_SHAPE,
  ELEPHANT_SHAPE,
  HOURGLASS_SHAPE,
  SHIELD_SWORD_SHAPE,
  OCTOPUS_SHAPE,
  AIRPLANE_SHAPE,
  CASTLE_SHAPE,
  WOLF_SHAPE,
  MICROSCOPE_SHAPE,
  MYTHIC_DRAGON_SHAPE
} from './shapeDefinitions';

export {
  EVEN_STAGE_SHAPES,
  getShapeForStage,
  CAT_SHAPE,
  DOG_SHAPE,
  OFFICE_CHAIR_SHAPE,
  BRAIN_SHAPE,
  BUTTERFLY_SHAPE,
  COFFEE_MUG_SHAPE,
  ANCHOR_SHAPE,
  HEART_SHAPE,
  GUITAR_SHAPE,
  CROWN_SHAPE,
  ROCKET_SHAPE,
  OWL_SHAPE,
  PINE_TREE_SHAPE,
  CAR_SHAPE,
  SHARK_SHAPE,
  LIGHTBULB_SHAPE,
  ELEPHANT_SHAPE,
  HOURGLASS_SHAPE,
  SHIELD_SWORD_SHAPE,
  OCTOPUS_SHAPE,
  AIRPLANE_SHAPE,
  CASTLE_SHAPE,
  WOLF_SHAPE,
  MICROSCOPE_SHAPE,
  MYTHIC_DRAGON_SHAPE
};

export const MYTHIC_DRAGON = MYTHIC_DRAGON_SHAPE;

export const PICTURE_SHAPES: PictureShape[] = Object.values(EVEN_STAGE_SHAPES);

const rasterCache = new WeakMap<PictureShape, Uint8Array>();

export function raster(sh: PictureShape): Uint8Array {
  const cached = rasterCache.get(sh);
  if (cached) return cached;

  const m = new Uint8Array(sh.w * sh.h);
  const ins = (o: (string | number)[], x: number, y: number) => {
    const t = String(o[0]).replace("-", "");
    if (t === "e") return (((x - (o[1] as number)) / (o[3] as number)) ** 2 + ((y - (o[2] as number)) / (o[4] as number)) ** 2) <= 1;
    if (t === "r") return x >= (o[1] as number) && x <= (o[3] as number) && y >= (o[2] as number) && y <= (o[4] as number);
    let c = false;
    const p = o.slice(1) as number[];
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if ((p[i + 1] > y) !== (p[j + 1] > y) && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) {
        c = !c;
      }
    }
    return c;
  };

  for (let y = 0; y < sh.h; y++) {
    for (let x = 0; x < sh.w; x++) {
      let v = 0;
      for (const o of sh.o) {
        if (ins(o, x + 0.5, y + 0.5)) {
          v = String(o[0])[0] === "-" ? 0 : 1;
        }
      }
      m[y * sh.w + x] = v;
    }
  }
  rasterCache.set(sh, m);
  return m;
}

export const FREE_CONFIGS: FreeConfig[] = [
  { id: 'easy', name: 'Easy', w: 12, h: 18, a: 6, b: 16 },
  { id: 'medium', name: 'Medium', w: 18, h: 26, a: 8, b: 24 },
  { id: 'hard', name: 'Hard', w: 24, h: 36, a: 10, b: 32 },
  { id: 'expert', name: 'Expert', w: 30, h: 44, a: 12, b: 40 },
  { id: 'master', name: 'Master', w: 34, h: 48, a: 14, b: 48 },
];

/**
 * 50 Progressive Escalating Stages:
 * - Every even-numbered stage features a recognizable animal, object, or creature shape
 *   constructed 100% out of gameplay arrows!
 * - Odd-numbered stages feature large, intricate, progressive geometric labyrinths.
 * - Stage timer is calculated automatically: Total stage time = Number of arrows × 1.5 seconds.
 */
export const STAGE_CONFIGS: StageConfig[] = [
  // --- Tier 1: Novice Flow (Stages 1-10) ---
  {
    id: 1,
    name: "Harmonic Currents",
    tier: 1,
    tierName: "Novice",
    w: 22,
    h: 24,
    minLen: 3,
    maxLen: 7,
    parTime: 90,
    lives: 3,
    hints: 3,
    description: "Stage 1 (Easy): Over 60 slim arrows in a rhythmic, readable outward flow pattern.",
    isSpecialStage: 'easy'
  },
  {
    id: 2,
    name: "The Cat",
    tier: 1,
    tierName: "Novice",
    w: CAT_SHAPE.w,
    h: CAT_SHAPE.h,
    minLen: 3,
    maxLen: 9,
    parTime: 105,
    lives: 3,
    hints: 3,
    description: "Stage 2: Recognizable Cat silhouette created entirely from slim arrows.",
    shapeMask: "cat"
  },
  { id: 3, name: "Gentle Convergence", tier: 1, tierName: "Novice", w: 16, h: 20, minLen: 3, maxLen: 7, parTime: 75, lives: 3, hints: 3, description: "Parallel outer tracks with simple interior crossings." },
  {
    id: 4,
    name: "Playful Dog",
    tier: 1,
    tierName: "Novice",
    w: DOG_SHAPE.w,
    h: DOG_SHAPE.h,
    minLen: 3,
    maxLen: 9,
    parTime: 105,
    lives: 3,
    hints: 3,
    description: "Stage 4: Playful Dog silhouette created entirely from slim arrows.",
    shapeMask: "dog"
  },
  { id: 5, name: "The Quiet River", tier: 1, tierName: "Novice", w: 18, h: 22, minLen: 4, maxLen: 8, parTime: 90, lives: 3, hints: 3, description: "Smooth winding currents with intuitive unblocked candidates." },
  {
    id: 6,
    name: "Office Chair",
    tier: 1,
    tierName: "Novice",
    w: OFFICE_CHAIR_SHAPE.w,
    h: OFFICE_CHAIR_SHAPE.h,
    minLen: 3,
    maxLen: 9,
    parTime: 105,
    lives: 3,
    hints: 3,
    description: "Stage 6: Ergonomic Office Chair created entirely from slim arrows.",
    shapeMask: "office chair"
  },
  { id: 7, name: "Cascade Corridor", tier: 1, tierName: "Novice", w: 19, h: 23, minLen: 4, maxLen: 9, parTime: 95, lives: 3, hints: 3, description: "Step-by-step dependencies where each escape unlocks two more." },
  {
    id: 8,
    name: "Cognitive Brain",
    tier: 1,
    tierName: "Novice",
    w: BRAIN_SHAPE.w,
    h: BRAIN_SHAPE.h,
    minLen: 4,
    maxLen: 10,
    parTime: 115,
    lives: 3,
    hints: 3,
    description: "Stage 8: Human Brain silhouette created entirely from slim arrows.",
    shapeMask: "brain"
  },
  { id: 9, name: "Concentric Shell", tier: 1, tierName: "Novice", w: 20, h: 24, minLen: 4, maxLen: 10, parTime: 100, lives: 3, hints: 3, description: "Concentric arrow borders guarding a dense core." },
  {
    id: 10,
    name: "Monarch Butterfly",
    tier: 1,
    tierName: "Novice",
    w: BUTTERFLY_SHAPE.w,
    h: BUTTERFLY_SHAPE.h,
    minLen: 4,
    maxLen: 10,
    parTime: 115,
    lives: 3,
    hints: 3,
    description: "Stage 10 Milestone: Monarch Butterfly created entirely from slim arrows.",
    shapeMask: "butterfly"
  },

  // --- Tier 2: Apprentice Currents (Stages 11-20) ---
  { id: 11, name: "Serpentine Weave", tier: 2, tierName: "Apprentice", w: 21, h: 25, minLen: 4, maxLen: 11, parTime: 110, lives: 3, hints: 3, description: "Longer bodies winding through narrow gaps." },
  {
    id: 12,
    name: "Steaming Coffee Mug",
    tier: 2,
    tierName: "Apprentice",
    w: COFFEE_MUG_SHAPE.w,
    h: COFFEE_MUG_SHAPE.h,
    minLen: 4,
    maxLen: 11,
    parTime: 120,
    lives: 3,
    hints: 3,
    description: "Stage 12: Steaming Coffee Mug created entirely from slim arrows.",
    shapeMask: "coffee mug"
  },
  { id: 13, name: "Interlocked Lattice", tier: 2, tierName: "Apprentice", w: 22, h: 26, minLen: 5, maxLen: 12, parTime: 120, lives: 3, hints: 3, description: "Tight tolerances with interlocking perpendicular tails." },
  {
    id: 14,
    name: "Mariner Anchor",
    tier: 2,
    tierName: "Apprentice",
    w: ANCHOR_SHAPE.w,
    h: ANCHOR_SHAPE.h,
    minLen: 4,
    maxLen: 11,
    parTime: 125,
    lives: 3,
    hints: 3,
    description: "Stage 14: Mariner Anchor created entirely from slim arrows.",
    shapeMask: "anchor"
  },
  { id: 15, name: "The Gateway", tier: 2, tierName: "Apprentice", w: 23, h: 27, minLen: 5, maxLen: 13, parTime: 130, lives: 3, hints: 3, description: "Central choke points require finding the single unblocked keystone." },
  {
    id: 16,
    name: "Sacred Heart",
    tier: 2,
    tierName: "Apprentice",
    w: HEART_SHAPE.w,
    h: HEART_SHAPE.h,
    minLen: 4,
    maxLen: 12,
    parTime: 125,
    lives: 3,
    hints: 2,
    description: "Stage 16: Sacred Heart created entirely from slim arrows.",
    shapeMask: "heart"
  },
  { id: 17, name: "Tangled Delta", tier: 2, tierName: "Apprentice", w: 24, h: 28, minLen: 5, maxLen: 14, parTime: 135, lives: 3, hints: 2, description: "Branching channels that merge into tight bottleneck exits." },
  {
    id: 18,
    name: "Acoustic Guitar",
    tier: 2,
    tierName: "Apprentice",
    w: GUITAR_SHAPE.w,
    h: GUITAR_SHAPE.h,
    minLen: 4,
    maxLen: 12,
    parTime: 130,
    lives: 3,
    hints: 2,
    description: "Stage 18: Acoustic Guitar created entirely from slim arrows.",
    shapeMask: "guitar"
  },
  { id: 19, name: "The Coiled Knot", tier: 2, tierName: "Apprentice", w: 24, h: 29, minLen: 5, maxLen: 14, parTime: 140, lives: 3, hints: 2, description: "Complex spiral requiring methodical outside-in unraveling." },
  {
    id: 20,
    name: "Royal Crown",
    tier: 2,
    tierName: "Apprentice",
    w: CROWN_SHAPE.w,
    h: CROWN_SHAPE.h,
    minLen: 5,
    maxLen: 13,
    parTime: 135,
    lives: 3,
    hints: 2,
    description: "Stage 20 Milestone: Royal Crown created entirely from slim arrows.",
    shapeMask: "crown"
  },

  // --- Tier 3: Adept Labyrinths (Stages 21-30) ---
  { id: 21, name: "Labyrinth Spire", tier: 3, tierName: "Adept", w: 25, h: 30, minLen: 5, maxLen: 15, parTime: 145, lives: 3, hints: 2, description: "Tall vertical corridors with tight turnarounds." },
  {
    id: 22,
    name: "Cosmic Rocket",
    tier: 3,
    tierName: "Adept",
    w: ROCKET_SHAPE.w,
    h: ROCKET_SHAPE.h,
    minLen: 5,
    maxLen: 14,
    parTime: 140,
    lives: 3,
    hints: 2,
    description: "Stage 22: Cosmic Rocket Ship created entirely from slim arrows.",
    shapeMask: "rocket"
  },
  { id: 23, name: "Chrono Maze", tier: 3, tierName: "Adept", w: 25, h: 31, minLen: 6, maxLen: 16, parTime: 150, lives: 3, hints: 2, description: "Balancing time pressure with deliberate verification." },
  {
    id: 24,
    name: "Wise Owl",
    tier: 3,
    tierName: "Adept",
    w: OWL_SHAPE.w,
    h: OWL_SHAPE.h,
    minLen: 5,
    maxLen: 14,
    parTime: 145,
    lives: 3,
    hints: 2,
    description: "Stage 24: Wise Owl silhouette created entirely from slim arrows.",
    shapeMask: "owl"
  },
  { id: 25, name: "The Sovereign", tier: 3, tierName: "Adept", w: 26, h: 32, minLen: 6, maxLen: 16, parTime: 155, lives: 3, hints: 2, description: "Over 70 arrows with narrow clearance gaps." },
  {
    id: 26,
    name: "Alpine Pine Tree",
    tier: 3,
    tierName: "Adept",
    w: PINE_TREE_SHAPE.w,
    h: PINE_TREE_SHAPE.h,
    minLen: 5,
    maxLen: 14,
    parTime: 145,
    lives: 3,
    hints: 2,
    description: "Stage 26: Evergreen Pine Tree created entirely from slim arrows.",
    shapeMask: "tree"
  },
  { id: 27, name: "Pressure Web", tier: 3, tierName: "Adept", w: 26, h: 33, minLen: 6, maxLen: 17, parTime: 160, lives: 3, hints: 2, description: "Every move impacts adjacent lines; plan ahead carefully." },
  {
    id: 28,
    name: "Turbo Sports Car",
    tier: 3,
    tierName: "Adept",
    w: CAR_SHAPE.w,
    h: CAR_SHAPE.h,
    minLen: 5,
    maxLen: 15,
    parTime: 150,
    lives: 3,
    hints: 2,
    description: "Stage 28: Sleek Sports Car created entirely from slim arrows.",
    shapeMask: "car"
  },
  { id: 29, name: "Cascade Abyss", tier: 3, tierName: "Adept", w: 27, h: 34, minLen: 6, maxLen: 17, parTime: 165, lives: 3, hints: 2, description: "Deep backwards deduction required from the bottom up." },
  {
    id: 30,
    name: "Apex Shark",
    tier: 3,
    tierName: "Adept",
    w: SHARK_SHAPE.w,
    h: SHARK_SHAPE.h,
    minLen: 5,
    maxLen: 15,
    parTime: 155,
    lives: 3,
    hints: 2,
    description: "Stage 30 Milestone: Oceanic Shark created entirely from slim arrows.",
    shapeMask: "shark"
  },

  // --- Tier 4: Master Tactician (Stages 31-40) ---
  { id: 31, name: "Vector Storm", tier: 4, tierName: "Master", w: 27, h: 35, minLen: 6, maxLen: 18, parTime: 175, lives: 3, hints: 2, description: "Dense arrow clusters testing calm composure." },
  {
    id: 32,
    name: "Eureka Lightbulb",
    tier: 4,
    tierName: "Master",
    w: LIGHTBULB_SHAPE.w,
    h: LIGHTBULB_SHAPE.h,
    minLen: 5,
    maxLen: 16,
    parTime: 160,
    lives: 3,
    hints: 2,
    description: "Stage 32: Incandescent Lightbulb created entirely from slim arrows.",
    shapeMask: "lightbulb"
  },
  { id: 33, name: "Knot of Gordium", tier: 4, tierName: "Master", w: 28, h: 35, minLen: 7, maxLen: 19, parTime: 180, lives: 3, hints: 1, description: "Multiple fake exit lines; verify the entire flight path." },
  {
    id: 34,
    name: "Majestic Elephant",
    tier: 4,
    tierName: "Master",
    w: ELEPHANT_SHAPE.w,
    h: ELEPHANT_SHAPE.h,
    minLen: 6,
    maxLen: 17,
    parTime: 165,
    lives: 3,
    hints: 1,
    description: "Stage 34: Royal Elephant silhouette created entirely from slim arrows.",
    shapeMask: "elephant"
  },
  { id: 35, name: "The Grand Labyrinth", tier: 4, tierName: "Master", w: 28, h: 36, minLen: 7, maxLen: 20, parTime: 190, lives: 3, hints: 1, description: "Over 80 slim arrows intertwined in serpentine paths." },
  {
    id: 36,
    name: "Chrono Hourglass",
    tier: 4,
    tierName: "Master",
    w: HOURGLASS_SHAPE.w,
    h: HOURGLASS_SHAPE.h,
    minLen: 6,
    maxLen: 17,
    parTime: 170,
    lives: 3,
    hints: 1,
    description: "Stage 36: Sands of Time Hourglass created entirely from slim arrows.",
    shapeMask: "hourglass"
  },
  { id: 37, name: "Abyss Run", tier: 4, tierName: "Master", w: 29, h: 37, minLen: 7, maxLen: 20, parTime: 195, lives: 3, hints: 1, description: "Long winding tails that cross through multiple sectors." },
  {
    id: 38,
    name: "Knight's Shield & Sword",
    tier: 4,
    tierName: "Master",
    w: SHIELD_SWORD_SHAPE.w,
    h: SHIELD_SWORD_SHAPE.h,
    minLen: 6,
    maxLen: 18,
    parTime: 175,
    lives: 3,
    hints: 1,
    description: "Stage 38: Heraldic Shield & Sword created entirely from slim arrows.",
    shapeMask: "shield"
  },
  { id: 39, name: "Convergence Point", tier: 4, tierName: "Master", w: 29, h: 38, minLen: 7, maxLen: 21, parTime: 200, lives: 3, hints: 1, description: "Four corner streams merging into one critical sequence." },
  {
    id: 40,
    name: "Deep-Sea Octopus",
    tier: 4,
    tierName: "Master",
    w: OCTOPUS_SHAPE.w,
    h: OCTOPUS_SHAPE.h,
    minLen: 6,
    maxLen: 18,
    parTime: 180,
    lives: 3,
    hints: 1,
    description: "Stage 40 Milestone: Undulating Octopus created entirely from slim arrows.",
    shapeMask: "octopus"
  },

  // --- Tier 5: Grandmaster Apex (Stages 41-50) ---
  { id: 41, name: "Singularity Core", tier: 5, tierName: "Grandmaster", w: 30, h: 39, minLen: 7, maxLen: 22, parTime: 210, lives: 3, hints: 1, description: "Extreme density with arrows curving around every obstacle." },
  {
    id: 42,
    name: "Supersonic Jet",
    tier: 5,
    tierName: "Grandmaster",
    w: AIRPLANE_SHAPE.w,
    h: AIRPLANE_SHAPE.h,
    minLen: 6,
    maxLen: 19,
    parTime: 185,
    lives: 3,
    hints: 1,
    description: "Stage 42: Swept-wing Jet Interceptor created entirely from slim arrows.",
    shapeMask: "airplane"
  },
  { id: 43, name: "The Monolith", tier: 5, tierName: "Grandmaster", w: 30, h: 40, minLen: 8, maxLen: 23, parTime: 215, lives: 3, hints: 1, description: "Exacting solver depth requiring absolute precision." },
  {
    id: 44,
    name: "Citadel Castle",
    tier: 5,
    tierName: "Grandmaster",
    w: CASTLE_SHAPE.w,
    h: CASTLE_SHAPE.h,
    minLen: 6,
    maxLen: 19,
    parTime: 190,
    lives: 3,
    hints: 1,
    description: "Stage 44: Battlement Castle Keep created entirely from slim arrows.",
    shapeMask: "castle"
  },
  { id: 45, name: "Ouroboros", tier: 5, tierName: "Grandmaster", w: 31, h: 41, minLen: 8, maxLen: 24, parTime: 225, lives: 3, hints: 1, description: "Circular dependencies untangled step by step." },
  {
    id: 46,
    name: "Dire Wolf",
    tier: 5,
    tierName: "Grandmaster",
    w: WOLF_SHAPE.w,
    h: WOLF_SHAPE.h,
    minLen: 6,
    maxLen: 20,
    parTime: 195,
    lives: 3,
    hints: 1,
    description: "Stage 46: Noble Dire Wolf silhouette created entirely from slim arrows.",
    shapeMask: "wolf"
  },
  { id: 47, name: "The Infinite Spiral", tier: 5, tierName: "Grandmaster", w: 31, h: 42, minLen: 8, maxLen: 25, parTime: 235, lives: 3, hints: 1, description: "Continuous inward coiling path demanding patience." },
  {
    id: 48,
    name: "Research Microscope",
    tier: 5,
    tierName: "Grandmaster",
    w: MICROSCOPE_SHAPE.w,
    h: MICROSCOPE_SHAPE.h,
    minLen: 6,
    maxLen: 20,
    parTime: 200,
    lives: 3, hints: 1,
    description: "Stage 48: Precision Microscope created entirely from slim arrows.",
    shapeMask: "microscope"
  },
  { id: 49, name: "Apex Pinnacle", tier: 5, tierName: "Grandmaster", w: 32, h: 43, minLen: 8, maxLen: 26, parTime: 245, lives: 3, hints: 1, description: "The penultimate tactical trial before the Zenith." },
  {
    id: 50,
    name: "The Mythic Dragon",
    tier: 5,
    tierName: "Grandmaster",
    w: MYTHIC_DRAGON_SHAPE.w,
    h: MYTHIC_DRAGON_SHAPE.h,
    minLen: 6,
    maxLen: 22,
    parTime: 220,
    lives: 3,
    hints: 1,
    description: "Stage 50 Grandmaster Apex: The legendary Mythic Dragon silhouette created entirely from slim arrows.",
    shapeMask: "dragon"
  }
];

export const MAX_STAGE_ID = 2000;

export function rasterForStage(sh: PictureShape, stageId: number): Uint8Array {
  const base = raster(sh);
  if (stageId <= 50) return base;
  const chapter = Math.floor((stageId - 1) / 100) + 1;
  const flipX = chapter % 2 === 0;
  if (!flipX) return base;

  const mirrored = new Uint8Array(sh.w * sh.h);
  for (let y = 0; y < sh.h; y++) {
    for (let x = 0; x < sh.w; x++) {
      mirrored[y * sh.w + (sh.w - 1 - x)] = base[y * sh.w + x];
    }
  }
  return mirrored;
}

/**
 * Returns stage configuration for any stage id 1..2000.
 * Organizes all 2,000 stages into twenty 100-stage chapters with repeating
 * 5-tier difficulty curves (Very Easy -> Easy -> Medium -> Hard -> Extreme)
 * and escalating chapter difficulty baselines.
 * Every 10th stage features a larger Royal Queen Snake with high rescue rewards.
 */
export function getStageConfig(stageId: number): StageConfig {
  const id = Math.max(1, Math.min(MAX_STAGE_ID, Math.floor(Number.isFinite(stageId) ? stageId : 1)));
  const isQueenStage = id % 10 === 0;
  const profile = getChapterDifficultyProfile(id, 0);

  if (id <= STAGE_CONFIGS.length) {
    const base = STAGE_CONFIGS[id - 1];
    if (id % 2 === 0) {
      const sh = getShapeForStage(id);
      if (sh) {
        return {
          ...base,
          w: sh.w,
          h: sh.h,
          chapter: profile.chapter,
          stageInChapter: profile.stageInChapter,
          difficultyBand: profile.band,
          difficultyLabel: profile.bandLabel,
          isQueenStage,
          shapeMask: sh.n.toLowerCase()
        };
      }
    }
    return {
      ...base,
      chapter: profile.chapter,
      stageInChapter: profile.stageInChapter,
      difficultyBand: profile.band,
      difficultyLabel: profile.bandLabel,
      isQueenStage
    };
  }

  const tier = Math.min(
    5,
    Math.max(
      1,
      profile.band === 'very_easy'
        ? 1
        : profile.band === 'easy'
        ? 2
        : profile.band === 'medium'
        ? 3
        : profile.band === 'hard'
        ? 4
        : 5
    )
  ) as 1 | 2 | 3 | 4 | 5;

  const isEven = id % 2 === 0;
  const sh = isEven ? getShapeForStage(id) : undefined;
  const baseBandW =
    profile.band === 'very_easy'
      ? 18
      : profile.band === 'easy'
      ? 20
      : profile.band === 'medium'
      ? 23
      : profile.band === 'hard'
      ? 25
      : 27;
  const baseBandH =
    profile.band === 'very_easy'
      ? 22
      : profile.band === 'easy'
      ? 25
      : profile.band === 'medium'
      ? 29
      : profile.band === 'hard'
      ? 33
      : 35;

  const w = sh
    ? sh.w
    : Math.min(36, baseBandW + profile.extraGridCols + ((id * 3) % 3));
  const h = sh
    ? sh.h
    : Math.min(46, baseBandH + profile.extraGridRows + ((id * 5) % 4));
  const minLen = profile.baseMinLen;
  const maxLen = profile.baseMaxLen;

  const title = isQueenStage
    ? sh
      ? `Royal Queen: ${sh.n}`
      : `Royal Queen · ${profile.chapterName}`
    : sh
    ? `${sh.n} · ${profile.chapterName}`
    : `${profile.chapterName} #${profile.stageInChapter}`;

  return {
    id,
    name: title,
    tier,
    tierName: `Ch.${profile.chapter} ${profile.bandLabel}`,
    chapter: profile.chapter,
    stageInChapter: profile.stageInChapter,
    difficultyBand: profile.band,
    difficultyLabel: profile.bandLabel,
    w,
    h,
    minLen,
    maxLen,
    parTime: Math.min(340, 125 + profile.chapter * 4 + profile.stageInChapter),
    lives: 3,
    hints: isQueenStage ? 2 : profile.band === 'very_easy' ? 3 : profile.band === 'easy' ? 2 : 1,
    isQueenStage,
    description: isQueenStage
      ? `Stage ${id} (Ch.${profile.chapter} ${profile.bandLabel}) Royal Queen Boss: Free the Giant Royal Queen Snake for High Rewards!`
      : `Stage ${id} · Chapter ${profile.chapter} (${profile.bandLabel}): ${profile.chapterName}.`,
    shapeMask: sh ? sh.n.toLowerCase() : undefined
  };
}
