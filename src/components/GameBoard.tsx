import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Arrow,
  BiteEvent,
  BombTargetingResult,
  BombType,
  Direction
} from '../types/game';
import { D } from '../services/puzzleEngine';
import { BOMB_CONFIGS } from '../services/bombEngine';
import {
  CachedSpineGeometry,
  SPECIES_META,
  applyCrawlUndulation,
  applyCrawlUndulationCached,
  buildCachedSpineGeometry,
  buildSmoothSpine,
  drawSpriteSnake,
  getSnakeSpecies,
  preloadSnakeSprites
} from '../services/snakeSpriteRenderer';
import { sound } from '../services/sound';

export interface BombDetonationFx {
  id: string;
  bombType: BombType;
  centerX: number;
  centerY: number;
  targets: Arrow[];
  lightningLinks: BombTargetingResult['lightningLinks'];
  startedAt: number;
  waveIndex?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  secondaryColor: string;
  lineWidth: number;
  startedAt: number;
  durationMs: number;
}

interface LightningBoltFx {
  links: BombTargetingResult['lightningLinks'];
  startedAt: number;
  durationMs: number;
}

interface FlyingCoin {
  id: number;
  startX: number;
  startY: number;
  startTime: number;
  duration: number;
  streak: number;
}

interface TapRipple {
  id: number;
  x: number;
  y: number;
  startTime: number;
}

interface SolarBeamFx {
  x: number;
  y: number;
  halfWidthPx: number;
  startedAt: number;
  durationMs: number;
}

interface ImpactFlashFx {
  x: number;
  y: number;
  maxRadiusPx: number;
  color: string;
  secondaryColor: string;
  startedAt: number;
  durationMs: number;
}

interface BlastCalloutFx {
  x: number;
  y: number;
  label: string;
  color: string;
  startedAt: number;
  durationMs: number;
}

interface BombEscapingSnake {
  arrow: Arrow;
  bombType: BombType;
  blastCenterX: number;
  blastCenterY: number;
  escapeDirX: number;
  escapeDirY: number;
  spinePts: Array<[number, number]>;
  bodyArcLen: number;
  travelDist: number;
  startedAt: number;
  recoilMs: number;
  escapeMs: number;
}

interface GameBoardProps {
  w: number;
  h: number;
  arrows: Arrow[];
  activeArrowIds: Set<number>;
  hintArrowId: number | null;
  recoilArrowId: number | null;
  hitBlockerId: number | null;
  recoilDirection: Direction | null;
  onArrowClick: (id: number) => void;
  zoomLevel: number;
  isPaused: boolean;
  onArrowExitDone?: (id: number) => void;
  onBombSnakeEscapeDone?: (id: number) => void;
  onCoinLanded?: (streak: number) => void;
  revealFreeArrows?: boolean;
  freeArrowIds?: Set<number>;
  unblockedSnakeIds?: Set<number>;
  strategicAssistIds?: Set<number>;
  isScreenShaking?: boolean;
  isBombShaking?: boolean;
  isHitStop?: boolean;
  lastSnakeSlowMo?: boolean;
  idleHintSnakeId?: number | null;
  idleHintPhase?: 'blink' | 'wiggle' | null;
  rainbowMode?: boolean;
  biteEvent?: BiteEvent | null;
  isPrincessFree?: boolean;
  boardElementRef?: React.RefObject<HTMLDivElement | null>;
  detonationsQueue: BombDetonationFx[];
}

const CELL_SIZE = 40;

/**
 * Compute consistent spine control points in canvas pixels for any snake (1-cell to N-cell).
 * For 1-cell snakes, spans -0.47 to +0.35 cells along heading (~32.8px within cell bounds)
 * so tail, striped body, and head always render cleanly without altering layout or spacing.
 */
export function getSnakeRawPointsPx(arrow: Arrow, cellSize: number = CELL_SIZE): Array<[number, number]> {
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

function samplePolylineWindow(
  poly: Array<[number, number]>,
  cumLen: number[],
  startS: number,
  endS: number,
  sampleStepPx: number = 6
): Array<[number, number]> {
  const totalLen = cumLen[cumLen.length - 1] || 0;
  if (poly.length < 2 || totalLen <= 0.1) return poly;

  const atDist = (s: number): [number, number] => {
    const clamped = Math.max(0, Math.min(totalLen, s));
    for (let i = 0; i < cumLen.length - 1; i++) {
      if (clamped <= cumLen[i + 1] || i === cumLen.length - 2) {
        const seg = cumLen[i + 1] - cumLen[i];
        const t = seg > 1e-5 ? (clamped - cumLen[i]) / seg : 0;
        return [
          poly[i][0] + (poly[i + 1][0] - poly[i][0]) * t,
          poly[i][1] + (poly[i + 1][1] - poly[i][1]) * t
        ];
      }
    }
    return poly[poly.length - 1];
  };

  const span = Math.max(4, endS - startS);
  const steps = Math.max(8, Math.ceil(span / sampleStepPx));
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    out.push(atDist(startS + (i / steps) * span));
  }
  return out;
}

function distPointToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function drawJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  alpha: number = 1
) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(4, Math.min(14, Math.floor(dist / 16)));
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = dist || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const pts: Array<[number, number]> = [[x1, y1]];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const jitter = Math.sin(seed * 19.3 + i * 7.7) * Math.min(14, dist * 0.14);
    pts.push([x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter]);
  }
  pts.push([x2, y2]);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Wide outer electric halo (no shadowBlur for locked 60fps on Android WebView)
  ctx.globalAlpha = alpha * 0.35;
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();

  // Mid electric blue arc
  ctx.globalAlpha = alpha * 0.92;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();

  // Inner bright white core
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.restore();
}

const GameBoardInner: React.FC<GameBoardProps> = ({
  w,
  h,
  arrows,
  activeArrowIds,
  hintArrowId,
  recoilArrowId,
  hitBlockerId,
  recoilDirection,
  onArrowClick,
  zoomLevel,
  isPaused,
  onArrowExitDone,
  onBombSnakeEscapeDone,
  onCoinLanded,
  revealFreeArrows = false,
  freeArrowIds = new Set(),
  unblockedSnakeIds = new Set(),
  strategicAssistIds = new Set(),
  isScreenShaking = false,
  isBombShaking = false,
  isHitStop = false,
  lastSnakeSlowMo = false,
  idleHintSnakeId = null,
  idleHintPhase = null,
  rainbowMode = false,
  isPrincessFree = false,
  boardElementRef,
  detonationsQueue
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPrincessFreeRef = useRef<boolean>(isPrincessFree);
  useEffect(() => {
    isPrincessFreeRef.current = isPrincessFree;
  }, [isPrincessFree]);

  const particlesRef = useRef<Particle[]>([]);
  const shockwavesRef = useRef<Shockwave[]>([]);
  const lightningBoltsRef = useRef<LightningBoltFx[]>([]);
  const solarBeamsRef = useRef<SolarBeamFx[]>([]);
  const impactFlashesRef = useRef<ImpactFlashFx[]>([]);
  const blastCalloutsRef = useRef<BlastCalloutFx[]>([]);
  const tapRipplesRef = useRef<TapRipple[]>([]);
  const flyingCoinsRef = useRef<FlyingCoin[]>([]);
  const hoveredSnakeIdRef = useRef<number | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const loopActiveRef = useRef<boolean>(false);
  const needsDrawRef = useRef<boolean>(true);
  const startLoopFnRef = useRef<(() => void) | null>(null);
  const processedDetonationIdsRef = useRef<Set<string>>(new Set());

  const gridCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const spineCacheRef = useRef<WeakMap<Arrow, CachedSpineGeometry>>(new WeakMap());

  // Mirror rapidly changing props in refs so the 60fps RAF loop never tears down on tap/hover
  const arrowsRef = useRef(arrows);
  const activeArrowIdsRef = useRef(activeArrowIds);
  const hintArrowIdRef = useRef(hintArrowId);
  const recoilArrowIdRef = useRef(recoilArrowId);
  const hitBlockerIdRef = useRef(hitBlockerId);
  const recoilDirectionRef = useRef(recoilDirection);
  const revealFreeArrowsRef = useRef(revealFreeArrows);
  const freeArrowIdsRef = useRef(freeArrowIds);
  const unblockedSnakeIdsRef = useRef(unblockedSnakeIds);
  const strategicAssistIdsRef = useRef(strategicAssistIds);
  const idleHintSnakeIdRef = useRef(idleHintSnakeId);
  const idleHintPhaseRef = useRef(idleHintPhase);
  const isHitStopRef = useRef(isHitStop);
  const onArrowExitDoneRef = useRef(onArrowExitDone);
  const onBombSnakeEscapeDoneRef = useRef(onBombSnakeEscapeDone);
  const onCoinLandedRef = useRef(onCoinLanded);

  arrowsRef.current = arrows;
  activeArrowIdsRef.current = activeArrowIds;
  hintArrowIdRef.current = hintArrowId;
  recoilArrowIdRef.current = recoilArrowId;
  hitBlockerIdRef.current = hitBlockerId;
  recoilDirectionRef.current = recoilDirection;
  revealFreeArrowsRef.current = revealFreeArrows;
  freeArrowIdsRef.current = freeArrowIds;
  unblockedSnakeIdsRef.current = unblockedSnakeIds;
  strategicAssistIdsRef.current = strategicAssistIds;
  idleHintSnakeIdRef.current = idleHintSnakeId;
  idleHintPhaseRef.current = idleHintPhase;
  isHitStopRef.current = isHitStop;
  onArrowExitDoneRef.current = onArrowExitDone;
  onBombSnakeEscapeDoneRef.current = onBombSnakeEscapeDone;
  onCoinLandedRef.current = onCoinLanded;

  // Pause-frozen monotonic canvas animation clock so pausing never teleports or drops snake animations
  const isPausedRef = useRef<boolean>(isPaused);
  const animClockRef = useRef<{ accMs: number; lastWallMs: number }>({
    accMs: 0,
    lastWallMs: typeof performance !== 'undefined' ? performance.now() : 0
  });
  const getAnimNow = useCallback(() => {
    const c = animClockRef.current;
    const wall = performance.now();
    if (!isPausedRef.current) {
      c.accMs += Math.max(0, wall - c.lastWallMs);
    }
    c.lastWallMs = wall;
    return c.accMs;
  }, []);

  useEffect(() => {
    const c = animClockRef.current;
    const wall = performance.now();
    if (!isPausedRef.current) {
      c.accMs += Math.max(0, wall - c.lastWallMs);
    }
    c.lastWallMs = wall;
    isPausedRef.current = isPaused;
    needsDrawRef.current = true;
    startLoopFnRef.current?.();
  }, [isPaused]);

  const [spritesReadyTick, setSpritesReadyTick] = useState<number>(0);

  const squashMapRef = useRef<Map<number, number>>(new Map());
  const recoilStartRef = useRef<{ id: number | null; start: number }>({ id: null, start: 0 });
  const coinIdSeqRef = useRef<number>(1);

  // Escaping snakes via manual clear
  const slidingArrowsRef = useRef<
    Map<
      number,
      {
        arrow: Arrow;
        trajectory: [number, number][];
        totalLen: number;
        bodyLen: number;
        startTime: number;
        duration: number;
        isLastSnake: boolean;
      }
    >
  >(new Map());

  // Escaping snakes blasted by a bomb
  const bombEscapingRef = useRef<Map<number, BombEscapingSnake>>(new Map());

  const completedExitIdsRef = useRef<Set<number>>(new Set());
  const prevActiveIdsRef = useRef<Set<number>>(new Set(activeArrowIds));

  // Preload the 4 snake sprite strips once
  useEffect(() => {
    preloadSnakeSprites(() => {
      setSpritesReadyTick((t) => t + 1);
    });
  }, []);

  // Wake canvas for one frame whenever static/paused visual props change
  useEffect(() => {
    needsDrawRef.current = true;
    startLoopFnRef.current?.();
  }, [
    arrows,
    activeArrowIds,
    hintArrowId,
    recoilArrowId,
    hitBlockerId,
    recoilDirection,
    revealFreeArrows,
    freeArrowIds,
    unblockedSnakeIds,
    strategicAssistIds,
    idleHintSnakeId,
    idleHintPhase,
    isPrincessFree,
    spritesReadyTick
  ]);

  // Track recoil trigger timestamp on pause-aware animation clock
  useEffect(() => {
    recoilStartRef.current = { id: recoilArrowId, start: getAnimNow() };
    needsDrawRef.current = true;
    startLoopFnRef.current?.();
  }, [recoilArrowId, getAnimNow]);

  // Reset per-puzzle visual state when a new stage / puzzle loads
  useEffect(() => {
    completedExitIdsRef.current.clear();
    slidingArrowsRef.current.clear();
    bombEscapingRef.current.clear();
    particlesRef.current = [];
    shockwavesRef.current = [];
    lightningBoltsRef.current = [];
    solarBeamsRef.current = [];
    impactFlashesRef.current = [];
    blastCalloutsRef.current = [];
    tapRipplesRef.current = [];
    flyingCoinsRef.current = [];
    processedDetonationIdsRef.current.clear();
    prevActiveIdsRef.current = new Set(activeArrowIdsRef.current);
    needsDrawRef.current = true;
    startLoopFnRef.current?.();
  }, [arrows]);

  // If Continue restores active arrows, clear exit markers
  useEffect(() => {
    activeArrowIds.forEach((id) => {
      completedExitIdsRef.current.delete(id);
      bombEscapingRef.current.delete(id);
      slidingArrowsRef.current.delete(id);
    });
    needsDrawRef.current = true;
    startLoopFnRef.current?.();
  }, [activeArrowIds]);

  const spawnSparkBurst = useCallback(
    (bx: number, by: number, count: number, color: string, secondary?: string, explosive: boolean = false) => {
      const particles = particlesRef.current;
      const room = Math.max(0, 220 - particles.length);
      const actualCount = Math.min(count, Math.max(8, room));
      for (let i = 0; i < actualCount; i++) {
        const angle = (Math.PI * 2 * i) / actualCount + (Math.random() - 0.5) * 0.65;
        const speed = explosive ? 3.5 + Math.random() * 10.5 : 2.4 + Math.random() * 7.2;
        particles.push({
          x: bx,
          y: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          maxLife: explosive ? 26 + Math.random() * 28 : 18 + Math.random() * 22,
          size: explosive ? 3.0 + Math.random() * 5.2 : 2.2 + Math.random() * 4.0,
          color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? color : secondary || '#facc15'
        });
      }
      startLoopFnRef.current?.();
    },
    []
  );

  const spawnTailDust = useCallback(
    (bx: number, by: number, dirX: number, dirY: number, color: string) => {
      const particles = particlesRef.current;
      if (particles.length >= 210) return;
      for (let i = 0; i < 2; i++) {
        particles.push({
          x: bx + (Math.random() - 0.5) * 10,
          y: by + (Math.random() - 0.5) * 10,
          vx: -dirX * (1.5 + Math.random() * 2.0) + (Math.random() - 0.5) * 1.2,
          vy: -dirY * (1.5 + Math.random() * 2.0) + (Math.random() - 0.5) * 1.2,
          life: 1,
          maxLife: 16 + Math.random() * 10,
          size: 1.8 + Math.random() * 2.2,
          color: rainbowMode ? '#38bdf8' : color
        });
      }
    },
    [rainbowMode]
  );

  const triggerFlyingCoin = useCallback((exitX: number, exitY: number) => {
    flyingCoinsRef.current.push({
      id: coinIdSeqRef.current++,
      startX: exitX,
      startY: exitY,
      startTime: performance.now(),
      duration: 550,
      streak: 1
    });
    startLoopFnRef.current?.();
  }, []);

  // Launch normal S-wave exit animation for manually cleared snakes
  const startSlideAnimation = useCallback(
    (arrow: Arrow) => {
      if (
        completedExitIdsRef.current.has(arrow.id) ||
        slidingArrowsRef.current.has(arrow.id) ||
        bombEscapingRef.current.has(arrow.id)
      ) {
        return;
      }

      const isLastSnake = activeArrowIds.size === 1 || Boolean(arrow.isPrincess);
      const m = arrow.c.length;
      const bodyLen = Math.max(1, m - 1);
      const E: [number, number][] = arrow.c.map((q) => [q[0], q[1]]);
      const dv = D[arrow.d];

      let x = E[m - 1][0];
      let y = E[m - 1][1];
      do {
        x += dv[0];
        y += dv[1];
        E.push([x, y]);
      } while (x >= -1 && y >= -1 && x <= w && y <= h);

      for (let k = 0; k < bodyLen + 2; k++) {
        x += dv[0];
        y += dv[1];
        E.push([x, y]);
      }

      const totalLen = E.length - 1;
      const umax = totalLen - bodyLen;
      const baseDuration = Math.max(0.38, Math.min(0.82, umax / 34)) * 1000;
      const duration = arrow.isPrincess
        ? Math.max(520, baseDuration * 1.45)
        : isLastSnake
        ? baseDuration * 1.65
        : baseDuration;

      slidingArrowsRef.current.set(arrow.id, {
        arrow,
        trajectory: E,
        totalLen,
        bodyLen,
        startTime: getAnimNow(),
        duration,
        isLastSnake
      });
    },
    [w, h, activeArrowIds.size, getAnimNow]
  );

  // Detect manually cleared snakes (bomb-removed snakes already exist in bombEscapingRef / processedDetonationIds)
  useEffect(() => {
    const bombIds = new Set<number>();
    bombEscapingRef.current.forEach((_, id) => bombIds.add(id));

    arrows.forEach((a) => {
      const wasActive = prevActiveIdsRef.current.has(a.id);
      const isNowInactive = !activeArrowIds.has(a.id);
      if (
        wasActive &&
        isNowInactive &&
        !completedExitIdsRef.current.has(a.id) &&
        !slidingArrowsRef.current.has(a.id) &&
        !bombIds.has(a.id)
      ) {
        startSlideAnimation(a);
      }
    });
    prevActiveIdsRef.current = new Set(activeArrowIds);
  }, [activeArrowIds, arrows, startSlideAnimation]);

  // Process newly queued Bomb Detonation FX & Bomb-Affected Snake Recoil + Radial Escape
  useEffect(() => {
    if (!detonationsQueue || detonationsQueue.length === 0) return;

    for (const det of detonationsQueue) {
      if (processedDetonationIdsRef.current.has(det.id)) continue;
      processedDetonationIdsRef.current.add(det.id);

      const cx = det.centerX * CELL_SIZE;
      const cy = det.centerY * CELL_SIZE;
      const cfg = BOMB_CONFIGS[det.bombType];
      const nowTs = getAnimNow();
      const targetCount = det.targets.length;
      const isChain = (det.waveIndex ?? 0) > 0;

      // Brilliant central impact flash + radial plasma core
      impactFlashesRef.current.push({
        x: cx,
        y: cy,
        maxRadiusPx: cfg.radiusCells * CELL_SIZE * 1.45,
        color: cfg.primaryColor,
        secondaryColor: '#ffffff',
        startedAt: nowTs,
        durationMs: det.bombType === 'solar' || det.bombType === 'mega' ? 420 : 340
      });

      const chainPrefix = isChain ? `CHAIN ×${(det.waveIndex ?? 0) + 1}! ` : '';
      const calloutLabel =
        det.bombType === 'solar'
          ? targetCount > 0
            ? `${chainPrefix}SUPERNOVA! ×${targetCount}`
            : `${chainPrefix}SOLAR FLARE!`
          : det.bombType === 'frost'
          ? targetCount > 0
            ? `${chainPrefix}FROST SHATTER! ×${targetCount} · +6s`
            : `${chainPrefix}FROST NOVA! +6s`
          : det.bombType === 'vortex'
          ? targetCount > 0
            ? `${chainPrefix}VORTEX CRUSH! ×${targetCount}`
            : `${chainPrefix}GRAVITY VORTEX!`
          : det.bombType === 'lightning'
          ? targetCount > 0
            ? `${chainPrefix}OVERLOAD! ×${targetCount}`
            : `${chainPrefix}LIGHTNING STRIKE!`
          : det.bombType === 'mega'
          ? targetCount > 0
            ? `${chainPrefix}MEGA BOOM! ×${targetCount}`
            : `${chainPrefix}MEGA BLAST!`
          : targetCount > 0
          ? `${chainPrefix}BOOM! ×${targetCount}`
          : `${chainPrefix}BLAST!`;

      blastCalloutsRef.current.push({
        x: Math.max(85, Math.min(w * CELL_SIZE - 85, cx)),
        y: Math.max(28, cy - 16),
        label: calloutLabel,
        color: cfg.primaryColor,
        startedAt: nowTs,
        durationMs: 820
      });

      const latestDetonation = det;

    // Dramatic staggered shockwaves + heavy explosive particle bursts across all 6 bomb types
    if (latestDetonation.bombType === 'blast') {
      shockwavesRef.current.push(
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 1.32,
          color: '#f59e0b',
          secondaryColor: '#ffffff',
          lineWidth: 7,
          startedAt: nowTs,
          durationMs: 420
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.85,
          color: '#fb923c',
          secondaryColor: '#fef08a',
          lineWidth: 4.5,
          startedAt: nowTs + 55,
          durationMs: 360
        }
      );
      spawnSparkBurst(cx, cy, 58, '#f59e0b', '#fef08a', true);
    } else if (latestDetonation.bombType === 'frost') {
      shockwavesRef.current.push(
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 1.35,
          color: '#22d3ee',
          secondaryColor: '#ffffff',
          lineWidth: 7.5,
          startedAt: nowTs,
          durationMs: 500
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.9,
          color: '#0284c7',
          secondaryColor: '#a5f3fc',
          lineWidth: 4.5,
          startedAt: nowTs + 50,
          durationMs: 420
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.5,
          color: '#cffafe',
          secondaryColor: '#ffffff',
          lineWidth: 3,
          startedAt: nowTs + 100,
          durationMs: 340
        }
      );
      spawnSparkBurst(cx, cy, 72, '#22d3ee', '#cffafe', true);
    } else if (latestDetonation.bombType === 'mega') {
      shockwavesRef.current.push(
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 1.4,
          color: '#ef4444',
          secondaryColor: '#ffffff',
          lineWidth: 9.5,
          startedAt: nowTs,
          durationMs: 520
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.95,
          color: '#f97316',
          secondaryColor: '#fef08a',
          lineWidth: 6,
          startedAt: nowTs + 55,
          durationMs: 430
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.55,
          color: '#fde047',
          secondaryColor: '#ffffff',
          lineWidth: 4,
          startedAt: nowTs + 105,
          durationMs: 350
        }
      );
      spawnSparkBurst(cx, cy, 90, '#ef4444', '#fde047', true);
    } else if (latestDetonation.bombType === 'vortex') {
      shockwavesRef.current.push(
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 1.3,
          color: '#a855f7',
          secondaryColor: '#ffffff',
          lineWidth: 8,
          startedAt: nowTs,
          durationMs: 540
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.8,
          color: '#6d28d9',
          secondaryColor: '#f5d0fe',
          lineWidth: 5,
          startedAt: nowTs + 65,
          durationMs: 450
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.42,
          color: '#e879f9',
          secondaryColor: '#ffffff',
          lineWidth: 3.5,
          startedAt: nowTs + 125,
          durationMs: 360
        }
      );
      spawnSparkBurst(cx, cy, 80, '#a855f7', '#f5d0fe', true);
    } else if (latestDetonation.bombType === 'solar') {
      shockwavesRef.current.push(
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 1.5,
          color: '#fde047',
          secondaryColor: '#ffffff',
          lineWidth: 10,
          startedAt: nowTs,
          durationMs: 560
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 1.0,
          color: '#f59e0b',
          secondaryColor: '#fef08a',
          lineWidth: 6.5,
          startedAt: nowTs + 50,
          durationMs: 460
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.58,
          color: '#ffffff',
          secondaryColor: '#fde047',
          lineWidth: 4,
          startedAt: nowTs + 105,
          durationMs: 360
        }
      );
      solarBeamsRef.current.push({
        x: cx,
        y: cy,
        halfWidthPx: (cfg.corridorHalfWidthCells ?? 0.9) * CELL_SIZE * 1.25,
        startedAt: nowTs,
        durationMs: 540
      });
      spawnSparkBurst(cx, cy, 100, '#fde047', '#f97316', true);
    } else {
      shockwavesRef.current.push(
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 1.32,
          color: '#38bdf8',
          secondaryColor: '#ffffff',
          lineWidth: 7.5,
          startedAt: nowTs,
          durationMs: 480
        },
        {
          x: cx,
          y: cy,
          maxRadius: cfg.radiusCells * CELL_SIZE * 0.78,
          color: '#2563eb',
          secondaryColor: '#e0f2fe',
          lineWidth: 4.5,
          startedAt: nowTs + 60,
          durationMs: 380
        }
      );
      if (latestDetonation.lightningLinks.length > 0) {
        lightningBoltsRef.current.push({
          links: latestDetonation.lightningLinks,
          startedAt: nowTs,
          durationMs: 520
        });
      }
      spawnSparkBurst(cx, cy, 78, '#38bdf8', '#e0f2fe', true);
    }

    // Spawn Recoil + Escape Crawl Animation for every affected snake
    const boardDiagPx = Math.hypot(w * CELL_SIZE, h * CELL_SIZE);
    latestDetonation.targets.forEach((snake, idx) => {
      if (completedExitIdsRef.current.has(snake.id) || bombEscapingRef.current.has(snake.id)) return;

      const rawPts = getSnakeRawPointsPx(snake, CELL_SIZE);
      const smoothSpine = buildSmoothSpine(rawPts, CELL_SIZE * 0.34, 5);
      const hd = smoothSpine[smoothSpine.length - 1];
      let ex = hd[0] - cx;
      let ey = hd[1] - cy;
      let mag = Math.hypot(ex, ey);
      if (mag < 2) {
        const ang = (idx * 1.7 + snake.id) % (Math.PI * 2);
        ex = Math.cos(ang);
        ey = Math.sin(ang);
        mag = 1;
      }
      const escapeDirX = ex / mag;
      const escapeDirY = ey / mag;

      let bodyArcLen = 0;
      for (let i = 1; i < smoothSpine.length; i++) {
        bodyArcLen += Math.hypot(smoothSpine[i][0] - smoothSpine[i - 1][0], smoothSpine[i][1] - smoothSpine[i - 1][1]);
      }

      const tailPt = smoothSpine[0];
      const maxXBound = w * CELL_SIZE + bodyArcLen + 70;
      const minXBound = -(bodyArcLen + 70);
      const maxYBound = h * CELL_SIZE + bodyArcLen + 70;
      const minYBound = -(bodyArcLen + 70);
      const txDist =
        escapeDirX > 0.05
          ? (maxXBound - tailPt[0]) / escapeDirX
          : escapeDirX < -0.05
          ? (minXBound - tailPt[0]) / escapeDirX
          : Infinity;
      const tyDist =
        escapeDirY > 0.05
          ? (maxYBound - tailPt[1]) / escapeDirY
          : escapeDirY < -0.05
          ? (minYBound - tailPt[1]) / escapeDirY
          : Infinity;
      const travelDist = Math.min(boardDiagPx + bodyArcLen + 90, Math.max(180, Math.min(txDist, tyDist)));

        bombEscapingRef.current.set(snake.id, {
          arrow: snake,
          bombType: latestDetonation.bombType,
          blastCenterX: cx,
          blastCenterY: cy,
          escapeDirX,
          escapeDirY,
          spinePts: smoothSpine,
          bodyArcLen,
          travelDist,
          startedAt: nowTs,
          recoilMs: 165,
          escapeMs: 540
        });
      });
    }
  }, [detonationsQueue, spawnSparkBurst, w, h, getAnimNow]);

  // Unified high-DPI 60fps Canvas Render Loop (decoupled from transient React props via refs)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let running = true;

    const hasPendingPausedWork = () => {
      return (
        slidingArrowsRef.current.size > 0 ||
        bombEscapingRef.current.size > 0 ||
        particlesRef.current.length > 0 ||
        shockwavesRef.current.length > 0 ||
        lightningBoltsRef.current.length > 0 ||
        solarBeamsRef.current.length > 0 ||
        impactFlashesRef.current.length > 0 ||
        blastCalloutsRef.current.length > 0 ||
        flyingCoinsRef.current.length > 0 ||
        tapRipplesRef.current.length > 0
      );
    };

    const renderFrame = () => {
      if (!running) {
        loopActiveRef.current = false;
        return;
      }

      if (isPausedRef.current && !needsDrawRef.current && !hasPendingPausedWork()) {
        loopActiveRef.current = false;
        animFrameRef.current = null;
        return;
      }
      needsDrawRef.current = false;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const logicalW = w * CELL_SIZE;
      const logicalH = h * CELL_SIZE;
      const targetW = Math.round(logicalW * dpr);
      const targetH = Math.round(logicalH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const now = getAnimNow();
      const timeSec = now / 1000;
      const wallNow = performance.now();

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, logicalW, logicalH);

      // 1. Cached Static Grid Dots (single drawImage instead of up to 1,656 arc().fill() calls/frame)
      const isDarkMode = document.documentElement.classList.contains('dark');
      const gridKey = `${w}:${h}:${dpr}:${isDarkMode ? 1 : 0}`;
      let gridCache = gridCacheRef.current;
      if (!gridCache || gridCache.key !== gridKey) {
        const off = document.createElement('canvas');
        off.width = targetW;
        off.height = targetH;
        const octx = off.getContext('2d');
        if (octx) {
          octx.scale(dpr, dpr);
          octx.fillStyle = isDarkMode ? 'rgba(51, 65, 85, 0.5)' : 'rgba(148, 163, 184, 0.42)';
          octx.beginPath();
          for (let gx = 0; gx < w; gx++) {
            const cxDot = (gx + 0.5) * CELL_SIZE;
            for (let gy = 0; gy < h; gy++) {
              const cyDot = (gy + 0.5) * CELL_SIZE;
              octx.moveTo(cxDot + 1.3, cyDot);
              octx.arc(cxDot, cyDot, 1.3, 0, Math.PI * 2);
            }
          }
          octx.fill();
        }
        gridCache = { key: gridKey, canvas: off };
        gridCacheRef.current = gridCache;
      }
      ctx.drawImage(gridCache.canvas, 0, 0, logicalW, logicalH);

      const curArrows = arrowsRef.current;
      const curActiveIds = activeArrowIdsRef.current;
      const curRecoilId = recoilArrowIdRef.current;
      const curBlockerId = hitBlockerIdRef.current;
      const curHintId = hintArrowIdRef.current;
      const curRecoilDir = recoilDirectionRef.current;
      const curRevealFree = revealFreeArrowsRef.current;
      const curFreeIds = freeArrowIdsRef.current;
      const curUnblockedIds = unblockedSnakeIdsRef.current;
      const curStrategicIds = strategicAssistIdsRef.current;
      const curIdleHintId = idleHintSnakeIdRef.current;
      const curIdleHintPhase = idleHintPhaseRef.current;
      const curHoveredId = hoveredSnakeIdRef.current;
      const spineCache = spineCacheRef.current;

      // 2. Draw Stationary / Active Snakes using cached smooth spines & precomputed normals
      for (let ai = 0; ai < curArrows.length; ai++) {
        const a = curArrows[ai];
        if (completedExitIdsRef.current.has(a.id)) continue;
        if (!curActiveIds.has(a.id)) continue;
        if (slidingArrowsRef.current.has(a.id) || bombEscapingRef.current.has(a.id)) continue;

        const [dx, dy] = D[a.d];
        let cachedSpine = spineCache.get(a);
        if (!cachedSpine) {
          const rawPts = getSnakeRawPointsPx(a, CELL_SIZE);
          cachedSpine = buildCachedSpineGeometry(rawPts, CELL_SIZE * 0.34, 6);
          spineCache.set(a, cachedSpine);
        }

        const isRecoil = curRecoilId === a.id;
        const isBlocker = curBlockerId === a.id;
        const isHint = curHintId === a.id;
        const isStrategicAssist = curStrategicIds.has(a.id);
        const isUnblockGlow = curUnblockedIds.has(a.id) || isStrategicAssist;
        const isFreeAdmin = curRevealFree && curFreeIds.has(a.id);
        const isIdleBlink = curIdleHintId === a.id && curIdleHintPhase === 'blink';
        const isIdleWiggle = curIdleHintId === a.id && curIdleHintPhase === 'wiggle';

        // Recoil elastic offset
        let offsetX = 0;
        let offsetY = 0;
        if (isRecoil && curRecoilDir !== null && recoilStartRef.current.id === a.id) {
          const t = Math.min(1, (now - recoilStartRef.current.start) / 300);
          const damp = Math.sin(t * Math.PI * 3) * (1 - t) * 16;
          offsetX = D[curRecoilDir][0] * damp;
          offsetY = D[curRecoilDir][1] * damp;
        }

        // Squash-and-stretch factor
        let squashScale = 1;
        const sqTime = squashMapRef.current.get(a.id);
        if (sqTime !== undefined) {
          const dt = now - sqTime;
          if (dt < 55) {
            squashScale = 0.9;
          } else if (dt < 115) {
            squashScale = 1.13;
          } else {
            squashMapRef.current.delete(a.id);
          }
        }
        if (curHoveredId === a.id) {
          squashScale *= 1.04;
        }

        const livingSpine = applyCrawlUndulationCached(
          cachedSpine,
          timeSec,
          a.id,
          isIdleWiggle ? 2.8 : 1.45,
          isIdleWiggle ? 6.5 : 3.0,
          46,
          offsetX,
          offsetY
        );

        drawSpriteSnake(ctx, {
          species: getSnakeSpecies(a),
          spinePts: livingSpine,
          headDirVec: [dx, dy],
          cellSize: CELL_SIZE,
          timeSec,
          snakeId: a.id,
          isPrincess: a.isPrincess,
          isQueen: a.isQueen,
          isPrincessFree: Boolean(a.isPrincess && isPrincessFreeRef.current),
          isRecoil,
          isBlockerPulse: isBlocker,
          isHint,
          isUnblockGlow,
          isGodMode: isFreeAdmin,
          isIdleHintBlink: isIdleBlink,
          isIdleHintWiggle: isIdleWiggle,
          carriedBomb: a.carriedBomb && !a.carriedBombCollected ? a.carriedBomb : null,
          squashScale
        });
      }

      // 4. Draw Manually Cleared Snakes Escaping Off-Screen (S-wave slither with local corner normals)
      slidingArrowsRef.current.forEach((slide, id) => {
        const { arrow, trajectory, totalLen, bodyLen, startTime, duration } = slide;
        const progress = Math.min(1, (now - startTime) / duration);
        const umax = totalLen - bodyLen;
        const ease = Math.pow(progress, 1.45);
        const u = umax * ease;
        const e = u + bodyLen;

        const at = (t: number): [number, number] => {
          const i = Math.max(0, Math.min(Math.floor(t), totalLen - 1));
          const f = Math.max(0, Math.min(1, t - i));
          const p1 = trajectory[i];
          const p2 = trajectory[i + 1] || p1;
          return [p1[0] + (p2[0] - p1[0]) * f, p1[1] + (p2[1] - p1[1]) * f];
        };

        const rawSampled: Array<[number, number]> = [];
        const samples = Math.max(10, Math.ceil((e - u) * 4));
        for (let k = 0; k <= samples; k++) {
          const curT = u + (k / samples) * (e - u);
          const base = at(curT);
          rawSampled.push([(base[0] + 0.5) * CELL_SIZE, (base[1] + 0.5) * CELL_SIZE]);
        }

        const wiggleAmpPx = Math.sin(progress * Math.PI) * (CELL_SIZE * 0.14);
        const pts: Array<[number, number]> = rawSampled.map((pt, idx) => {
          const prev = rawSampled[Math.max(0, idx - 1)];
          const next = rawSampled[Math.min(rawSampled.length - 1, idx + 1)];
          const tx = next[0] - prev[0];
          const ty = next[1] - prev[1];
          const m = Math.hypot(tx, ty) || 1;
          const nx = -ty / m;
          const ny = tx / m;
          const frac = idx / Math.max(1, rawSampled.length - 1);
          const headTaper = frac < 0.85 ? 1 : (1 - frac) / 0.15;
          const wv = Math.sin((now - startTime) * 0.02 + idx * 0.55) * wiggleAmpPx * headTaper;
          return [pt[0] + nx * wv, pt[1] + ny * wv];
        });

        const sp = getSnakeSpecies(arrow);
        const meta = SPECIES_META[sp];
        const headPt = pts[pts.length - 1];
        const neckPt = pts[Math.max(0, pts.length - 3)];
        const hdMag = Math.hypot(headPt[0] - neckPt[0], headPt[1] - neckPt[1]);
        const slideHeadDir: [number, number] =
          hdMag > 0.5 ? [(headPt[0] - neckPt[0]) / hdMag, (headPt[1] - neckPt[1]) / hdMag] : D[arrow.d];
        const tailPt = pts[0];

        if (!isPausedRef.current && Math.random() < (arrow.isPrincess ? 0.85 : 0.45)) {
          spawnTailDust(
            tailPt[0],
            tailPt[1],
            slideHeadDir[0],
            slideHeadDir[1],
            arrow.isQueen ? '#fbbf24' : arrow.isPrincess ? '#f472b6' : meta.particleColor
          );
        }

        drawSpriteSnake(ctx, {
          species: sp,
          spinePts: pts,
          headDirVec: slideHeadDir,
          cellSize: CELL_SIZE,
          timeSec,
          snakeId: arrow.id,
          isPrincess: arrow.isPrincess,
          isQueen: arrow.isQueen,
          isPrincessFree: Boolean(arrow.isPrincess)
        });

        if (progress >= 1) {
          completedExitIdsRef.current.add(id);
          slidingArrowsRef.current.delete(id);
          spawnSparkBurst(
            Math.max(8, Math.min(logicalW - 8, headPt[0])),
            Math.max(8, Math.min(logicalH - 8, headPt[1])),
            arrow.isQueen ? 48 : arrow.isPrincess ? 32 : 14,
            arrow.isQueen ? '#fbbf24' : arrow.isPrincess ? '#f472b6' : meta.particleColor,
            arrow.isQueen ? '#f472b6' : arrow.isPrincess ? '#fde047' : meta.accentColor,
            Boolean(arrow.isPrincess)
          );
          triggerFlyingCoin(headPt[0], headPt[1]);
          onArrowExitDoneRef.current?.(id);
        }
      });

      // 5. Draw Bomb-Affected Escaping Snakes (Recoil -> Path-Following Curved S-Wave Off-Screen)
      bombEscapingRef.current.forEach((esc, id) => {
        const dt = now - esc.startedAt;
        const sp = getSnakeSpecies(esc.arrow);
        const meta = SPECIES_META[sp];
        const isLightning = esc.bombType === 'lightning';
        const isVortex = esc.bombType === 'vortex';

        if (dt < esc.recoilMs) {
          const rp = dt / esc.recoilMs;
          const jolt = isVortex ? -Math.sin(rp * Math.PI) * 18 : Math.sin(rp * Math.PI) * 10;
          const elecJitter = isLightning ? Math.sin(dt * 0.3) * 3 : 0;
          const orbital = isVortex ? Math.sin(rp * Math.PI) * 7 : 0;
          const perpX = -esc.escapeDirY;
          const perpY = esc.escapeDirX;
          const joltedPts: Array<[number, number]> = esc.spinePts.map(([px, py]) => [
            px + esc.escapeDirX * jolt + perpX * orbital + elecJitter,
            py + esc.escapeDirY * jolt + perpY * orbital - elecJitter
          ]);
          const wigglePts = applyCrawlUndulation(joltedPts, timeSec, esc.arrow.id, 3.2, 16, 36);

          drawSpriteSnake(ctx, {
            species: sp,
            spinePts: wigglePts,
            headDirVec: D[esc.arrow.d],
            cellSize: CELL_SIZE,
            timeSec,
            snakeId: esc.arrow.id,
            isPrincess: esc.arrow.isPrincess,
            isQueen: esc.arrow.isQueen,
            painReaction: !isLightning,
            electricShock: isLightning
          });
        } else {
          // Phase 2: Path-following spine sliding smoothly out along escape ray (preserves full curved body & tail!)
          const ep = Math.min(1, (dt - esc.recoilMs) / esc.escapeMs);
          const ease = ep * ep * 0.4 + ep * 0.6;
          const advance = esc.travelDist * ease;

          const startHead = esc.spinePts[esc.spinePts.length - 1];
          const pathPts: Array<[number, number]> = [
            ...esc.spinePts,
            [
              startHead[0] + esc.escapeDirX * (esc.travelDist + 24),
              startHead[1] + esc.escapeDirY * (esc.travelDist + 24)
            ]
          ];
          const cum: number[] = [0];
          for (let i = 1; i < pathPts.length; i++) {
            cum.push(cum[i - 1] + Math.hypot(pathPts[i][0] - pathPts[i - 1][0], pathPts[i][1] - pathPts[i - 1][1]));
          }

          const rawWindow = samplePolylineWindow(pathPts, cum, advance, advance + esc.bodyArcLen, 6);
          const fleePts = applyCrawlUndulation(rawWindow, timeSec, esc.arrow.id, 4.2, 14, 38);
          const hd = fleePts[fleePts.length - 1];
          const nk = fleePts[Math.max(0, fleePts.length - 3)];
          const hMag = Math.hypot(hd[0] - nk[0], hd[1] - nk[1]);
          const headDir: [number, number] =
            hMag > 0.5 ? [(hd[0] - nk[0]) / hMag, (hd[1] - nk[1]) / hMag] : [esc.escapeDirX, esc.escapeDirY];

          if (!isPausedRef.current && Math.random() < 0.5) {
            const tl = fleePts[0];
            spawnTailDust(
              tl[0],
              tl[1],
              headDir[0],
              headDir[1],
              isLightning ? '#38bdf8' : meta.particleColor
            );
          }

          drawSpriteSnake(ctx, {
            species: sp,
            spinePts: fleePts,
            headDirVec: headDir,
            cellSize: CELL_SIZE,
            timeSec,
            snakeId: esc.arrow.id,
            isPrincess: esc.arrow.isPrincess,
            isQueen: esc.arrow.isQueen,
            painReaction: !isLightning,
            electricShock: isLightning
          });

          if (ep >= 1) {
            completedExitIdsRef.current.add(id);
            bombEscapingRef.current.delete(id);
            onBombSnakeEscapeDoneRef.current?.(id);
          }
        }
      });

      // 6. Shockwaves
      const waves = shockwavesRef.current;
      for (let i = waves.length - 1; i >= 0; i--) {
        const wv = waves[i];
        if (now < wv.startedAt) continue;
        const p = (now - wv.startedAt) / wv.durationMs;
        if (p >= 1) {
          waves.splice(i, 1);
          continue;
        }
        const radius = Math.max(4, wv.maxRadius * (1 - Math.pow(1 - p, 2)));
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = wv.color;
        ctx.lineWidth = wv.lineWidth * (1 - p * 0.65);
        ctx.beginPath();
        ctx.arc(wv.x, wv.y, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = wv.secondaryColor;
        ctx.lineWidth = Math.max(1, wv.lineWidth * 0.4 * (1 - p));
        ctx.beginPath();
        ctx.arc(wv.x, wv.y, radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 7. Lightning Explosion Arcs & Solar Flare Cross-Board Beams
      const bolts = lightningBoltsRef.current;
      for (let i = bolts.length - 1; i >= 0; i--) {
        const fx = bolts[i];
        const p = (now - fx.startedAt) / fx.durationMs;
        if (p >= 1) {
          bolts.splice(i, 1);
          continue;
        }
        const alpha = Math.max(0, 1 - p * 0.9);
        fx.links.forEach((lnk, idx) => {
          drawJaggedBolt(
            ctx,
            lnk.fromX * CELL_SIZE,
            lnk.fromY * CELL_SIZE,
            lnk.toX * CELL_SIZE,
            lnk.toY * CELL_SIZE,
            Math.floor(now / 28) + idx * 17,
            alpha
          );
        });
      }

      const beams = solarBeamsRef.current;
      for (let i = beams.length - 1; i >= 0; i--) {
        const bm = beams[i];
        const p = (now - bm.startedAt) / bm.durationMs;
        if (p >= 1) {
          beams.splice(i, 1);
          continue;
        }
        const alpha = Math.max(0, 1 - p);
        const wFactor = Math.max(0.2, 1 - p * 0.65);
        ctx.save();
        ctx.globalAlpha = alpha * 0.32;
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, bm.y - bm.halfWidthPx * 1.45 * wFactor, logicalW, bm.halfWidthPx * 2.9 * wFactor);
        ctx.fillRect(bm.x - bm.halfWidthPx * 1.45 * wFactor, 0, bm.halfWidthPx * 2.9 * wFactor, logicalH);

        ctx.globalAlpha = alpha * 0.72;
        ctx.fillStyle = '#fde047';
        ctx.fillRect(0, bm.y - bm.halfWidthPx * wFactor, logicalW, bm.halfWidthPx * 2 * wFactor);
        ctx.fillRect(bm.x - bm.halfWidthPx * wFactor, 0, bm.halfWidthPx * 2 * wFactor, logicalH);

        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, bm.y - bm.halfWidthPx * 0.35 * wFactor, logicalW, bm.halfWidthPx * 0.7 * wFactor);
        ctx.fillRect(bm.x - bm.halfWidthPx * 0.35 * wFactor, 0, bm.halfWidthPx * 0.7 * wFactor, logicalH);
        ctx.restore();
      }

      // 8. Particles & Glow Sparks (zero shadowBlur for consistent 60fps on mobile)
      if (!isHitStopRef.current && !isPausedRef.current) {
        const particles = particlesRef.current;
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.93;
          p.vy *= 0.93;
          p.life -= 1 / p.maxLife;
          if (p.life <= 0) {
            particles.splice(i, 1);
            continue;
          }
          const r = p.size * Math.max(0.25, p.life);
          ctx.globalAlpha = Math.max(0, p.life * 0.28);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 1.85, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = Math.max(0, p.life);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // 10. Brilliant Bomb Impact Flashes & Floating Epicenter Callouts
      const flashes = impactFlashesRef.current;
      for (let i = flashes.length - 1; i >= 0; i--) {
        const fl = flashes[i];
        const p = (now - fl.startedAt) / fl.durationMs;
        if (p >= 1) {
          flashes.splice(i, 1);
          continue;
        }
        const alpha = Math.pow(1 - p, 1.35);
        const rad = Math.max(12, fl.maxRadiusPx * (0.25 + p * 0.95));

        ctx.save();
        // Full-board brief atmospheric flash
        ctx.globalAlpha = alpha * 0.24;
        ctx.fillStyle = fl.color;
        ctx.fillRect(0, 0, logicalW, logicalH);

        // Hot central fireball / plasma core
        ctx.globalAlpha = alpha * 0.92;
        const fGrad = ctx.createRadialGradient(fl.x, fl.y, 2, fl.x, fl.y, rad);
        fGrad.addColorStop(0, '#ffffff');
        fGrad.addColorStop(0.25, fl.color);
        fGrad.addColorStop(0.7, fl.color.replace('#', '#') + '');
        fGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const callouts = blastCalloutsRef.current;
      for (let i = callouts.length - 1; i >= 0; i--) {
        const co = callouts[i];
        const p = (now - co.startedAt) / co.durationMs;
        if (p >= 1) {
          callouts.splice(i, 1);
          continue;
        }
        const popScale = p < 0.18 ? 0.6 + (p / 0.18) * 0.55 : 1.15 - (p - 0.18) * 0.15;
        const alpha = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
        const floatY = co.y - p * 34;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(co.x, floatY);
        ctx.scale(popScale, popScale);
        ctx.font = '900 18px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.strokeText(co.label, 0, 0);
        ctx.fillStyle = co.color;
        ctx.fillText(co.label, 0, 0);
        ctx.restore();
      }

      // 11. Canvas-native Tap Ripples & Flying Coins (smooth 60fps without React re-renders or SVG DOM overlay)
      const ripples = tapRipplesRef.current;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rip = ripples[i];
        const p = (wallNow - rip.startTime) / 350;
        if (p >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, 12 + p * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const coinsQueue = flyingCoinsRef.current;
      for (let i = coinsQueue.length - 1; i >= 0; i--) {
        const coin = coinsQueue[i];
        const p = (wallNow - coin.startTime) / coin.duration;
        if (p >= 1) {
          coinsQueue.splice(i, 1);
          onCoinLandedRef.current?.(coin.streak);
          continue;
        }
        const targetX = logicalW * 0.5;
        const targetY = -20;
        const curX = coin.startX + (targetX - coin.startX) * p;
        const curY = coin.startY + (targetY - coin.startY) * p - Math.sin(p * Math.PI) * 45;
        const sc = 1 + Math.sin(p * Math.PI) * 0.35;

        ctx.save();
        ctx.translate(curX, curY);
        ctx.scale(sc, sc);
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#78350f';
        ctx.font = '900 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('¢', 0, 0.5);
        ctx.restore();
      }

      ctx.restore();
      animFrameRef.current = requestAnimationFrame(renderFrame);
    };

    const startLoop = () => {
      if (!running || loopActiveRef.current) return;
      loopActiveRef.current = true;
      animFrameRef.current = requestAnimationFrame(renderFrame);
    };
    startLoopFnRef.current = startLoop;
    startLoop();

    return () => {
      running = false;
      loopActiveRef.current = false;
      startLoopFnRef.current = null;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [w, h, getAnimNow, spawnSparkBurst, spawnTailDust, triggerFlyingCoin]);

  // Convert pointer event on board into canvas logical coordinates & find clicked snake
  const findSnakeAtClientPos = useCallback(
    (clientX: number, clientY: number): Arrow | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const lx = ((clientX - rect.left) / rect.width) * (w * CELL_SIZE);
      const ly = ((clientY - rect.top) / rect.height) * (h * CELL_SIZE);

      let bestArrow: Arrow | null = null;
      let bestDist = CELL_SIZE * 0.65;

      for (const a of arrows) {
        if (!activeArrowIds.has(a.id)) continue;
        if (slidingArrowsRef.current.has(a.id) || bombEscapingRef.current.has(a.id)) continue;

        const [dx, dy] = D[a.d];
        const hd = a.c[a.c.length - 1];
        const headDist = Math.hypot(lx - (hd[0] + 0.5) * CELL_SIZE, ly - (hd[1] + 0.5) * CELL_SIZE);
        // Slightly prioritize direct head taps
        const effectiveHeadDist = headDist * 0.85;
        if (effectiveHeadDist < bestDist) {
          bestDist = effectiveHeadDist;
          bestArrow = a;
        }

        if (a.c.length === 1) {
          const sx = (hd[0] + 0.5 - dx * 0.45) * CELL_SIZE;
          const sy = (hd[1] + 0.5 - dy * 0.45) * CELL_SIZE;
          const d = distPointToSeg(lx, ly, sx, sy, (hd[0] + 0.5) * CELL_SIZE, (hd[1] + 0.5) * CELL_SIZE);
          if (d < bestDist) {
            bestDist = d;
            bestArrow = a;
          }
        } else {
          for (let i = 0; i < a.c.length - 1; i++) {
            const p0 = a.c[i];
            const p1 = a.c[i + 1];
            const d = distPointToSeg(
              lx,
              ly,
              (p0[0] + 0.5) * CELL_SIZE,
              (p0[1] + 0.5) * CELL_SIZE,
              (p1[0] + 0.5) * CELL_SIZE,
              (p1[1] + 0.5) * CELL_SIZE
            );
            if (d < bestDist) {
              bestDist = d;
              bestArrow = a;
            }
          }
        }
      }

      return bestArrow;
    },
    [arrows, activeArrowIds, w, h]
  );

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    if (isPaused) {
      if (hoveredSnakeIdRef.current !== null) {
        hoveredSnakeIdRef.current = null;
        if (canvasRef.current) canvasRef.current.style.cursor = 'default';
      }
      return;
    }
    const found = findSnakeAtClientPos(e.clientX, e.clientY);
    const nextId = found ? found.id : null;
    if (nextId !== hoveredSnakeIdRef.current) {
      hoveredSnakeIdRef.current = nextId;
      if (canvasRef.current) canvasRef.current.style.cursor = nextId !== null ? 'pointer' : 'default';
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isPaused) return;

    const arrow = findSnakeAtClientPos(e.clientX, e.clientY);
    if (!arrow) return;
    if (!activeArrowIds.has(arrow.id)) return;
    if (slidingArrowsRef.current.has(arrow.id) || bombEscapingRef.current.has(arrow.id)) return;

    // Instant zero-frame feedback
    sound.playTapPop();
    sound.haptic(10);
    squashMapRef.current.set(arrow.id, getAnimNow());

    const head = arrow.c[arrow.c.length - 1];
    const ripples = tapRipplesRef.current;
    if (ripples.length >= 4) ripples.shift();
    ripples.push({
      id: Date.now() + Math.random(),
      x: (head[0] + 0.5) * CELL_SIZE,
      y: (head[1] + 0.5) * CELL_SIZE,
      startTime: performance.now()
    });
    startLoopFnRef.current?.();

    onArrowClick(arrow.id);
  };

  const boardWidthPx = w * zoomLevel;
  const boardHeightPx = h * zoomLevel;

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center justify-center p-2 sm:p-5 overflow-auto max-h-[68vh] rounded-2xl border transition-all duration-300 ${
        isBombShaking ? 'bomb-screen-shaking' : isScreenShaking ? 'screen-shaking' : ''
      } ${
        rainbowMode
          ? 'rainbow-active border-indigo-400/80 shadow-2xl shadow-indigo-500/20'
          : 'border-slate-300 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-950/90 shadow-inner'
      }`}
      style={{ minHeight: '360px' }}
    >
      {lastSnakeSlowMo && (
        <div className="absolute inset-0 bg-white/35 pointer-events-none z-40 animate-ping duration-500" />
      )}

      <div
        ref={(el) => {
          if (boardElementRef) boardElementRef.current = el;
        }}
        className={`relative transition-transform duration-200 ease-out flex-shrink-0 overflow-hidden rounded-xl ${
          lastSnakeSlowMo ? 'scale-105' : ''
        }`}
        style={{ width: `${boardWidthPx}px`, height: `${boardHeightPx}px` }}
      >
        {/* Main 60FPS Sprite Snakes, Coins, Ripples & Bomb Effects Canvas */}
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          onPointerMove={handleCanvasPointerMove}
          onPointerLeave={() => {
            hoveredSnakeIdRef.current = null;
            if (canvasRef.current) canvasRef.current.style.cursor = 'default';
          }}
          className="w-full h-full block select-none cursor-default"
          role="application"
          aria-label="Snakes Puzzle board"
        />
      </div>
    </div>
  );
};

export const GameBoard = React.memo(GameBoardInner);
