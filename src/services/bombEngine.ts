import {
  Arrow,
  BombCharge,
  BombChargeState,
  BombConfig,
  BombSource,
  BombTargetingResult,
  BombType,
  GameMode
} from '../types/game';

export const COMBO_WINDOW_MS = 3000;

export const ALL_BOMB_TYPES: BombType[] = ['blast', 'mega', 'lightning', 'frost', 'vortex', 'solar'];

export const BOMB_CONFIGS: Record<BombType, BombConfig> = {
  blast: {
    type: 'blast',
    name: 'Blast Bomb',
    tier: 'Standard',
    tierLevel: 1,
    milestone: 5,
    radiusCells: 2.9,
    maxTargets: 5,
    primaryColor: '#f59e0b',
    secondaryColor: '#f97316',
    glowColor: 'rgba(245, 158, 11, 0.45)',
    abilityLabel: 'Yellow/Orange Blast · Up to 5 targets',
    description: 'Detonates a glowing blast clearing up to 5 snakes and triggering escape scatter.'
  },
  frost: {
    type: 'frost',
    name: 'Frost Nova',
    tier: 'Rare',
    tierLevel: 2,
    milestone: null,
    radiusCells: 4.0,
    maxTargets: 7,
    timerFreezeBonusSec: 6.0,
    primaryColor: '#22d3ee',
    secondaryColor: '#0284c7',
    glowColor: 'rgba(34, 211, 238, 0.48)',
    abilityLabel: 'Ice Shatter · Up to 7 targets + +6s Clock Freeze',
    description: 'Shatters up to 7 snakes in an icy blast and grants +6.0s extra countdown time.'
  },
  mega: {
    type: 'mega',
    name: 'Mega Blast',
    tier: 'Rare',
    tierLevel: 2,
    milestone: 10,
    radiusCells: 4.3,
    maxTargets: 10,
    primaryColor: '#ef4444',
    secondaryColor: '#dc2626',
    glowColor: 'rgba(239, 68, 68, 0.5)',
    abilityLabel: 'Heavy Red Shockwave · Up to 10 targets',
    description: 'Unleashes a wide crimson shockwave eliminating up to 10 snakes with heavy screen shake.'
  },
  vortex: {
    type: 'vortex',
    name: 'Gravity Vortex',
    tier: 'Epic',
    tierLevel: 3,
    milestone: null,
    radiusCells: 4.8,
    maxTargets: 12,
    primaryColor: '#a855f7',
    secondaryColor: '#6d28d9',
    glowColor: 'rgba(168, 85, 247, 0.52)',
    abilityLabel: 'Gravity Singularity · Up to 12 targets',
    description: 'Pulls up to 12 tangled snakes into a swirling singularity before flinging them clear.'
  },
  lightning: {
    type: 'lightning',
    name: 'Lightning Bomb',
    tier: 'Epic',
    tierLevel: 3,
    milestone: 15,
    radiusCells: 5.4,
    maxTargets: Infinity,
    primaryColor: '#38bdf8',
    secondaryColor: '#2563eb',
    glowColor: 'rgba(56, 189, 248, 0.55)',
    abilityLabel: 'Chain Lightning · ALL snakes in area',
    description: 'Chains branching electrical bolts to eliminate every eligible snake in range.'
  },
  solar: {
    type: 'solar',
    name: 'Solar Flare',
    tier: 'Mythic',
    tierLevel: 4,
    milestone: null,
    radiusCells: 3.8,
    maxTargets: Infinity,
    corridorHalfWidthCells: 0.9,
    primaryColor: '#fde047',
    secondaryColor: '#f59e0b',
    glowColor: 'rgba(253, 224, 71, 0.58)',
    abilityLabel: 'Core + Full Cross-Board Laser Lanes · ALL hit',
    description: 'Fires cross-board horizontal & vertical solar beams plus a supernova core hitting every snake in its path.'
  }
};

export interface ComboBombState {
  combo: number;
  lastClearMs: number | null;
  awardedMilestones: number[];
  inventory: BombCharge[];
}

const STORAGE_KEY_V2 = 'ae_combo_bomb_state_v2';
const STORAGE_KEY_V1 = 'ae_combo_bomb_state_v1';
let chargeSeq = 0;

export function createBombCharge(
  type: BombType,
  options?: {
    source?: BombSource;
    earnedAtCombo?: number;
    collectedStageId?: number;
    collectedStageName?: string;
    collectedAt?: number;
  }
): BombCharge {
  chargeSeq += 1;
  return {
    id: `${type}_${Date.now()}_${chargeSeq}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    state: 'AVAILABLE',
    source: options?.source || 'combo',
    earnedAtCombo: options?.earnedAtCombo,
    collectedStageId: options?.collectedStageId,
    collectedStageName: options?.collectedStageName,
    collectedAt: options?.collectedAt ?? Date.now()
  };
}

export function loadComboBombState(): ComboBombState {
  if (typeof window === 'undefined') {
    return { combo: 0, lastClearMs: null, awardedMilestones: [], inventory: [] };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_V2) || localStorage.getItem(STORAGE_KEY_V1);
    if (!raw) return { combo: 0, lastClearMs: null, awardedMilestones: [], inventory: [] };
    const parsed = JSON.parse(raw) as Partial<ComboBombState>;

    const cleanedInventory: BombCharge[] = (Array.isArray(parsed.inventory) ? parsed.inventory : [])
      .filter(
        (c) =>
          c &&
          ALL_BOMB_TYPES.includes(c.type) &&
          c.state !== 'EFFECT_COMPLETED' &&
          c.state !== 'THROWN' &&
          c.state !== 'DETONATING'
      )
      .map((c) => ({
        ...c,
        source: c.source || 'combo',
        state: 'AVAILABLE' as BombChargeState
      }));

    // Time-based 1-second combo always starts fresh on new app load, while saved bombs persist 100%!
    return {
      combo: 0,
      lastClearMs: null,
      awardedMilestones: [],
      inventory: cleanedInventory
    };
  } catch {
    return { combo: 0, lastClearMs: null, awardedMilestones: [], inventory: [] };
  }
}

export function saveComboBombState(state: ComboBombState): void {
  if (typeof window === 'undefined') return;
  try {
    const persistable: ComboBombState = {
      combo: state.combo,
      lastClearMs: state.lastClearMs,
      awardedMilestones: state.awardedMilestones,
      inventory: state.inventory.filter((c) => c.state !== 'EFFECT_COMPLETED')
    };
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(persistable));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Compute remaining milliseconds in the current 1-second combo window.
 * Shared identically by combo calculation and visual countdown bar.
 */
export function getComboRemainingMs(
  state: ComboBombState,
  nowMs: number,
  windowMs: number = COMBO_WINDOW_MS
): number {
  if (state.combo <= 0 || state.lastClearMs === null) return 0;
  const elapsed = Math.max(0, nowMs - state.lastClearMs);
  return Math.max(0, windowMs - elapsed);
}

/**
 * Consecutive manual clear with the strict 1-Second Rule:
 * - First clear starts combo at 1x.
 * - Subsequent clear within <= windowMs (1000ms) increments combo (+1).
 * - If elapsed > windowMs, starts a fresh 1x streak (new awardedMilestones).
 * - Checks 5x Blast, 10x Mega, 15x Lightning milestones (max once per streak).
 * - Never removes or overwrites existing saved bombs (combo or collectible).
 */
export function applyManualClear(
  state: ComboBombState,
  nowMs: number = Date.now(),
  windowMs: number = COMBO_WINDOW_MS
): {
  nextState: ComboBombState;
  newlyEarned: BombCharge[];
} {
  const withinWindow =
    state.combo > 0 && state.lastClearMs !== null && nowMs - state.lastClearMs <= windowMs;

  const nextCombo = withinWindow ? state.combo + 1 : 1;
  const awarded = withinWindow ? new Set(state.awardedMilestones) : new Set<number>();
  const newlyEarned: BombCharge[] = [];

  const milestones: Array<{ threshold: number; type: BombType }> = [
    { threshold: 5, type: 'blast' },
    { threshold: 10, type: 'mega' },
    { threshold: 15, type: 'lightning' }
  ];

  for (const m of milestones) {
    if (nextCombo >= m.threshold && !awarded.has(m.threshold)) {
      awarded.add(m.threshold);
      newlyEarned.push(
        createBombCharge(m.type, {
          source: 'combo',
          earnedAtCombo: nextCombo,
          collectedAt: Date.now()
        })
      );
    }
  }

  return {
    nextState: {
      combo: nextCombo,
      lastClearMs: nowMs,
      awardedMilestones: Array.from(awarded),
      inventory: [...state.inventory, ...newlyEarned]
    },
    newlyEarned
  };
}

/**
 * Immediately resets combo when the 1-second timer bar reaches zero.
 * Never removes saved bombs in inventory.
 */
export function applyComboWindowExpired(
  state: ComboBombState,
  nowMs: number,
  windowMs: number = COMBO_WINDOW_MS
): ComboBombState {
  if (state.combo <= 0 || state.lastClearMs === null) return state;
  if (nowMs - state.lastClearMs < windowMs) return state;
  return {
    combo: 0,
    lastClearMs: null,
    awardedMilestones: [],
    inventory: state.inventory
  };
}

/**
 * Reset combo on failure / oops / restart:
 * - Resets combo to 0 and clears active streak window & milestones.
 * - Preserves all stored bombs in inventory!
 */
export function applyComboReset(state: ComboBombState): ComboBombState {
  return {
    combo: 0,
    lastClearMs: null,
    awardedMilestones: [],
    inventory: state.inventory
  };
}

/**
 * Collect a bomb carried by a bomb-carrying snake cleanly into persistent inventory.
 * Completely independent of the combo counter: never modifies or resets combo!
 */
export function collectCarrierBomb(
  state: ComboBombState,
  bombType: BombType,
  stageId: number,
  stageName: string,
  collectedAt: number = Date.now()
): { nextState: ComboBombState; collectedCharge: BombCharge } {
  const charge = createBombCharge(bombType, {
    source: 'collectible',
    collectedStageId: stageId,
    collectedStageName: stageName,
    collectedAt
  });

  return {
    nextState: {
      ...state,
      inventory: [...state.inventory, charge]
    },
    collectedCharge: charge
  };
}

/**
 * Determine whether a stage is considered a Difficult / High-Difficulty stage
 * for bomb-carrier generation (>= 2 carriers).
 */
export function isStageDifficult(
  stageId: number,
  mode: GameMode,
  freeDiffIndex: number = 1,
  tier: number = 1
): boolean {
  if (mode === 'picture' || mode === 'daily') return true;
  if (mode === 'free') return freeDiffIndex >= 1;
  return stageId >= 2 && (stageId === 2 || stageId % 2 === 0 || tier >= 2);
}

export function getSnakeBombEpicenter(snake: Arrow): { x: number; y: number } {
  if (!snake.c || snake.c.length === 0) return { x: 0.5, y: 0.5 };
  const idx = Math.min(snake.c.length - 1, Math.max(0, Math.floor(snake.c.length * 0.55)));
  const cell = snake.c[idx];
  return {
    x: cell[0] + 0.5,
    y: cell[1] + 0.5
  };
}

/**
 * Assign in-stage bombs onto ordinary snakes on every stage:
 * - Every stage: 1-2 bomb-carrying snakes on small boards, 2-4 on medium/large/difficult stages.
 * - Never placed on the White Princess Snake.
 * - Higher stages introduce higher-tier explosive snakes (frost, mega, vortex, lightning, solar).
 */
export function assignBombCarriers(
  snakes: Arrow[],
  stageId: number,
  isDifficult: boolean,
  seed: number
): Arrow[] {
  if (snakes.length === 0) return snakes;

  const nonPrincessCount = snakes.filter((s) => !s.isPrincess).length;
  if (nonPrincessCount === 0) return snakes;

  const maxAllowed = Math.max(1, Math.floor(nonPrincessCount * 0.4));
  const desiredCount = isDifficult
    ? stageId >= 15 || nonPrincessCount >= 22
      ? 4
      : 3
    : nonPrincessCount >= 8
    ? 2
    : 1;
  const targetCount = Math.min(maxAllowed, desiredCount);

  // Progressive bomb pool scaled by stage progression
  let pool: BombType[];
  if (stageId <= 1 && !isDifficult) {
    pool = ['blast', 'frost', 'mega'];
  } else if (stageId <= 6) {
    pool = ['blast', 'frost', 'mega', 'vortex'];
  } else if (stageId <= 16) {
    pool = ['frost', 'mega', 'vortex', 'lightning', 'blast'];
  } else if (stageId <= 30) {
    pool = ['vortex', 'lightning', 'frost', 'mega', 'solar'];
  } else {
    pool = ['solar', 'lightning', 'vortex', 'frost', 'mega'];
  }

  // Prefer multi-segment non-princess snakes distributed so players can trigger chain reactions
  const candidateIndices = snakes
    .map((s, idx) => ({ idx, len: s.c.length, isPrincess: Boolean(s.isPrincess) }))
    .filter((item) => !item.isPrincess)
    .sort((a, b) => (b.len >= 2 ? 1 : 0) - (a.len >= 2 ? 1 : 0) || a.idx - b.idx);

  if (candidateIndices.length === 0) return snakes;

  const chosenIndices = new Set<number>();
  const step = Math.max(1, Math.floor(candidateIndices.length / targetCount));
  const startOffset = Math.abs(seed) % candidateIndices.length;

  for (let i = 0; i < candidateIndices.length && chosenIndices.size < targetCount; i++) {
    const pick = candidateIndices[(startOffset + i * step) % candidateIndices.length].idx;
    chosenIndices.add(pick);
  }
  // Fallback fill if step collided
  for (let i = 0; i < candidateIndices.length && chosenIndices.size < targetCount; i++) {
    chosenIndices.add(candidateIndices[i].idx);
  }

  const pickedArray = Array.from(chosenIndices);
  return snakes.map((s, idx) => {
    const carrierOrder = pickedArray.indexOf(idx);
    if (carrierOrder === -1) return s;
    const bombType = pool[(carrierOrder + Math.abs(seed + stageId)) % pool.length];
    return {
      ...s,
      carriedBomb: bombType,
      carriedBombCollected: false
    };
  });
}

/**
 * Strict Bomb Lifecycle Transitions:
 *   AVAILABLE -> SELECTED -> DRAGGING -> THROWN -> DETONATING -> EFFECT_COMPLETED
 *   SELECTED / DRAGGING -> CANCELLED -> AVAILABLE
 */
const ALLOWED_TRANSITIONS: Record<BombChargeState, BombChargeState[]> = {
  AVAILABLE: ['SELECTED'],
  SELECTED: ['DRAGGING', 'CANCELLED', 'AVAILABLE'],
  DRAGGING: ['THROWN', 'CANCELLED'],
  CANCELLED: ['AVAILABLE'],
  THROWN: ['DETONATING'],
  DETONATING: ['EFFECT_COMPLETED'],
  EFFECT_COMPLETED: []
};

export function transitionBombState(
  inventory: BombCharge[],
  chargeId: string,
  nextState: BombChargeState
): { ok: boolean; inventory: BombCharge[]; charge: BombCharge | null } {
  const idx = inventory.findIndex((c) => c.id === chargeId);
  if (idx === -1) {
    return { ok: false, inventory, charge: null };
  }

  const current = inventory[idx];
  const allowed = ALLOWED_TRANSITIONS[current.state] || [];
  if (!allowed.includes(nextState)) {
    return { ok: false, inventory, charge: null };
  }

  const resolvedState: BombChargeState = nextState === 'CANCELLED' ? 'AVAILABLE' : nextState;
  const updatedCharge: BombCharge = { ...current, state: resolvedState };

  let nextInventory: BombCharge[];
  if (resolvedState === 'EFFECT_COMPLETED') {
    nextInventory = inventory.filter((c) => c.id !== chargeId);
  } else {
    nextInventory = inventory.map((c, i) => (i === idx ? updatedCharge : c));
  }

  return { ok: true, inventory: nextInventory, charge: updatedCharge };
}

export function clampToBoard(cellX: number, cellY: number, gridW: number, gridH: number): { x: number; y: number } {
  return {
    x: Math.max(0.5, Math.min(gridW - 0.5, cellX)),
    y: Math.max(0.5, Math.min(gridH - 0.5, cellY))
  };
}

function distancePointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Checks minimum distance to horizontal or vertical Solar Flare beam corridors across the board.
 */
function minCorridorDistanceForSnake(snake: Arrow, centerX: number, centerY: number): number {
  let minD = Infinity;
  for (const [cx, cy] of snake.c) {
    const px = cx + 0.5;
    const py = cy + 0.5;
    minD = Math.min(minD, Math.abs(px - centerX), Math.abs(py - centerY));
  }
  return minD;
}

export function getSnakeDistanceAndAnchor(
  snake: Arrow,
  centerX: number,
  centerY: number
): { minDist: number; closestX: number; closestY: number } {
  let minDist = Infinity;
  let closestX = snake.c[snake.c.length - 1][0] + 0.5;
  let closestY = snake.c[snake.c.length - 1][1] + 0.5;

  if (snake.c.length === 1) {
    const cx = snake.c[0][0] + 0.5;
    const cy = snake.c[0][1] + 0.5;
    return {
      minDist: Math.hypot(centerX - cx, centerY - cy),
      closestX: cx,
      closestY: cy
    };
  }

  for (let i = 0; i < snake.c.length - 1; i++) {
    const ax = snake.c[i][0] + 0.5;
    const ay = snake.c[i][1] + 0.5;
    const bx = snake.c[i + 1][0] + 0.5;
    const by = snake.c[i + 1][1] + 0.5;
    const d = distancePointToSegment(centerX, centerY, ax, ay, bx, by);
    if (d < minDist) {
      minDist = d;
      const vx = bx - ax;
      const vy = by - ay;
      const lenSq = vx * vx + vy * vy;
      const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((centerX - ax) * vx + (centerY - ay) * vy) / lenSq)) : 0;
      closestX = ax + t * vx;
      closestY = ay + t * vy;
    }
  }

  return { minDist, closestX, closestY };
}

/**
 * SINGLE UNIFIED TARGETING FUNCTION (Preview & Detonation Guarantee 1:1 Match)
 */
export function computeBombTargets(
  bombType: BombType,
  centerX: number,
  centerY: number,
  snakes: Arrow[],
  activeSnakeIds: Set<number>,
  escapingSnakeIds: Set<number> = new Set(),
  claimedSnakeIds: Set<number> = new Set()
): BombTargetingResult {
  const cfg = BOMB_CONFIGS[bombType];
  const seenIds = new Set<number>();

  interface Candidate {
    id: number;
    dist: number;
    anchorX: number;
    anchorY: number;
  }

  const inRange: Candidate[] = [];
  const distances: Record<number, number> = {};

  for (const snake of snakes) {
    if (seenIds.has(snake.id)) continue;
    seenIds.add(snake.id);

    if (snake.isPrincess) continue;
    if (!activeSnakeIds.has(snake.id)) continue;
    if (escapingSnakeIds.has(snake.id)) continue;
    if (claimedSnakeIds.has(snake.id)) continue;

    const { minDist, closestX, closestY } = getSnakeDistanceAndAnchor(snake, centerX, centerY);
    const inRadius = minDist <= cfg.radiusCells;
    const inSolarBeam =
      bombType === 'solar' &&
      cfg.corridorHalfWidthCells !== undefined &&
      minCorridorDistanceForSnake(snake, centerX, centerY) <= cfg.corridorHalfWidthCells;

    if (inRadius || inSolarBeam) {
      inRange.push({
        id: snake.id,
        dist: minDist,
        anchorX: closestX,
        anchorY: closestY
      });
      distances[snake.id] = minDist;
    }
  }

  // Deterministic ordering: nearest first, tie-break by snake id
  inRange.sort((a, b) => {
    const diff = a.dist - b.dist;
    if (Math.abs(diff) > 1e-6) return diff;
    return a.id - b.id;
  });

  const snakesInRange = inRange.map((c) => c.id);
  const selected = cfg.maxTargets === Infinity ? inRange : inRange.slice(0, cfg.maxTargets);
  const targetSnakeIds = selected.map((c) => c.id);

  // Branching MST chains for Lightning & Gravity Vortex tether visualization
  const lightningLinks: BombTargetingResult['lightningLinks'] = [];
  if ((bombType === 'lightning' || bombType === 'vortex') && selected.length > 0) {
    const connected: Array<{ x: number; y: number }> = [{ x: centerX, y: centerY }];
    const remaining = [...selected];

    while (remaining.length > 0) {
      let bestRemIdx = 0;
      let bestNode = connected[0];
      let bestD = Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        for (const node of connected) {
          const d = Math.hypot(cand.anchorX - node.x, cand.anchorY - node.y);
          if (d < bestD) {
            bestD = d;
            bestRemIdx = i;
            bestNode = node;
          }
        }
      }

      const chosen = remaining.splice(bestRemIdx, 1)[0];
      lightningLinks.push({
        fromX: bestNode.x,
        fromY: bestNode.y,
        toX: chosen.anchorX,
        toY: chosen.anchorY,
        snakeId: chosen.id
      });
      connected.push({ x: chosen.anchorX, y: chosen.anchorY });
    }
  }

  return {
    bombType,
    centerX,
    centerY,
    snakesInRange,
    targetSnakeIds,
    distances,
    maxTargets: cfg.maxTargets,
    lightningLinks
  };
}

export interface BombChainWave {
  waveIndex: number;
  sourceSnakeId: number;
  bombType: BombType;
  centerX: number;
  centerY: number;
  victimIds: number[];
  lightningLinks: BombTargetingResult['lightningLinks'];
  timeBonusSec: number;
}

export interface BombChainResult {
  waves: BombChainWave[];
  allVictimIds: number[];
  totalTimeBonusSec: number;
  chainCount: number;
}

/**
 * Resolve an immediate in-stage bomb explosion and any cascading chain reactions.
 * Opposite to normal arrow-clearing rules: explosions destroy surrounding non-Princess
 * snakes within blast radius EVEN IF their forward exit path is blocked, and any
 * destroyed carrier snake triggers a follow-up chain wave from its own held bomb.
 */
export function resolveBombChainReaction(
  originSnake: Arrow,
  allSnakes: Arrow[],
  activeSnakeIds: Set<number>,
  escapingSnakeIds: Set<number> = new Set(),
  initialClaimedIds: Set<number> = new Set()
): BombChainResult {
  if (!originSnake.carriedBomb || originSnake.carriedBombCollected) {
    return { waves: [], allVictimIds: [], totalTimeBonusSec: 0, chainCount: 0 };
  }

  const snakeById = new Map<number, Arrow>();
  for (const s of allSnakes) {
    snakeById.set(s.id, s);
  }

  const claimed = new Set<number>(initialClaimedIds);
  claimed.add(originSnake.id);

  const detonatedCarrierIds = new Set<number>([originSnake.id]);
  const waves: BombChainWave[] = [];
  const allVictimIds: number[] = [];
  let totalTimeBonusSec = 0;

  let currentQueue: Array<{ snake: Arrow; bombType: BombType }> = [
    { snake: originSnake, bombType: originSnake.carriedBomb }
  ];
  let waveIndex = 0;

  while (currentQueue.length > 0) {
    const nextQueue: Array<{ snake: Arrow; bombType: BombType }> = [];

    for (const item of currentQueue) {
      const center = getSnakeBombEpicenter(item.snake);
      const targeting = computeBombTargets(
        item.bombType,
        center.x,
        center.y,
        allSnakes,
        activeSnakeIds,
        escapingSnakeIds,
        claimed
      );

      const waveVictims: number[] = [];
      for (const vid of targeting.targetSnakeIds) {
        if (claimed.has(vid)) continue;
        const victim = snakeById.get(vid);
        if (!victim || victim.isPrincess) continue;

        claimed.add(vid);
        waveVictims.push(vid);
        allVictimIds.push(vid);

        if (
          victim.carriedBomb &&
          !victim.carriedBombCollected &&
          !detonatedCarrierIds.has(victim.id)
        ) {
          detonatedCarrierIds.add(victim.id);
          nextQueue.push({ snake: victim, bombType: victim.carriedBomb });
        }
      }

      const timeBonusSec = BOMB_CONFIGS[item.bombType].timerFreezeBonusSec ?? 0;
      totalTimeBonusSec += timeBonusSec;

      waves.push({
        waveIndex,
        sourceSnakeId: item.snake.id,
        bombType: item.bombType,
        centerX: center.x,
        centerY: center.y,
        victimIds: waveVictims,
        lightningLinks: targeting.lightningLinks,
        timeBonusSec
      });
    }

    currentQueue = nextQueue;
    waveIndex += 1;
  }

  return {
    waves,
    allVictimIds,
    totalTimeBonusSec,
    chainCount: waves.length
  };
}

