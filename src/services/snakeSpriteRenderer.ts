import { Arrow, BombType, Direction, SnakeSpecies } from '../types/game';
import { D } from './puzzleEngine';

export const SNAKE_SPECIES_LIST: SnakeSpecies[] = ['coral', 'green', 'gold', 'grey'];

export interface SpeciesMeta {
  species: SnakeSpecies;
  label: string;
  src: string;
  particleColor: string;
  accentColor: string;
  leftMost: number;
  rightMost: number;
  tailEndPct: number;
  bodyStartPct: number;
  bodyEndPct: number;
  headStartPct: number;
  neckOverlapPx: number;
}

export const SPECIES_META: Record<SnakeSpecies, SpeciesMeta> = {
  coral: {
    species: 'coral',
    label: 'Coral Striped',
    src: '/assets/sprites/snake_coral_straight.png',
    particleColor: '#ef4444',
    accentColor: '#facc15',
    leftMost: 26,
    rightMost: 1022,
    tailEndPct: 0.25,
    bodyStartPct: 0.27,
    bodyEndPct: 0.78,
    headStartPct: 0.80,
    neckOverlapPx: 8
  },
  green: {
    species: 'green',
    label: 'Emerald Striped',
    src: '/assets/sprites/snake_green_straight.png',
    particleColor: '#22c55e',
    accentColor: '#a3e635',
    leftMost: 27,
    rightMost: 946,
    tailEndPct: 0.25,
    bodyStartPct: 0.27,
    bodyEndPct: 0.78,
    headStartPct: 0.80,
    neckOverlapPx: 8
  },
  gold: {
    species: 'gold',
    label: 'Golden Spotted',
    src: '/assets/sprites/snake_gold_straight.png',
    particleColor: '#eab308',
    accentColor: '#92400e',
    leftMost: 21,
    rightMost: 988,
    tailEndPct: 0.25,
    bodyStartPct: 0.27,
    bodyEndPct: 0.78,
    headStartPct: 0.80,
    neckOverlapPx: 8
  },
  grey: {
    species: 'grey',
    label: 'Shadow Diamond',
    src: '/assets/sprites/snake_grey_straight.png',
    particleColor: '#f97316',
    accentColor: '#334155',
    leftMost: 23,
    rightMost: 975,
    tailEndPct: 0.25,
    bodyStartPct: 0.27,
    bodyEndPct: 0.78,
    headStartPct: 0.80,
    neckOverlapPx: 8
  }
};

export function getSnakeSpecies(arrow: Arrow): SnakeSpecies {
  if (arrow.species) return arrow.species;
  return SNAKE_SPECIES_LIST[Math.abs(arrow.id) % SNAKE_SPECIES_LIST.length];
}

// Image cache for 4 snake species
const imageCache: Partial<Record<SnakeSpecies, HTMLImageElement>> = {};
const loadedFlags: Partial<Record<SnakeSpecies, boolean>> = {};
const retriedFlags: Partial<Record<SnakeSpecies, boolean>> = {};
const loadCallbacks: Array<() => void> = [];

export function preloadSnakeSprites(onLoaded?: () => void): void {
  if (typeof window === 'undefined') return;
  if (onLoaded) loadCallbacks.push(onLoaded);

  SNAKE_SPECIES_LIST.forEach((sp) => {
    if (imageCache[sp]) {
      if (loadedFlags[sp] && onLoaded) onLoaded();
      return;
    }
    const img = new Image();
    img.src = SPECIES_META[sp].src;
    img.onload = () => {
      loadedFlags[sp] = true;
      loadCallbacks.forEach((cb) => cb());
    };
    img.onerror = () => {
      if (!retriedFlags[sp]) {
        retriedFlags[sp] = true;
        img.src = `${SPECIES_META[sp].src}?retry=1`;
      }
    };
    imageCache[sp] = img;
  });
}

export function getSnakeSpriteImage(species: SnakeSpecies): HTMLImageElement | null {
  const img = imageCache[species];
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

export interface SnakeRenderMetrics {
  drawStripHeight: number;
  scale: number;
  tailDrawLen: number;
  bodyPlusTailEnd: number;
  bodyLenPx: number;
  drawHeadW: number;
  anchorBehind: number;
  headVisualStartS: number;
  headScaleFactor: number;
}

/**
 * Deterministic layout metrics guaranteeing that tail, patterned body, and head
 * ALWAYS remain visible and properly proportioned for every snake length (1-cell up to 24+ cells).
 */
export function computeSnakeRenderMetrics(
  totalArc: number,
  imgW: number,
  imgH: number,
  cellSize: number,
  meta: SpeciesMeta,
  squashScale: number = 1,
  tonguePulse: number = 1
): SnakeRenderMetrics {
  const drawStripHeight = cellSize * 0.84 * squashScale;
  const scale = drawStripHeight / Math.max(1, imgH);

  const tailSrcStart = meta.leftMost;
  const tailSrcEnd = imgW * meta.tailEndPct;
  const headSrcStart = imgW * meta.headStartPct;
  const headSrcEnd = meta.rightMost;

  const tailNaturalDrawLen = Math.max(4, (tailSrcEnd - tailSrcStart) * scale);
  const headNaturalWidth = Math.max(12, (headSrcEnd - headSrcStart) * scale);

  // On short (1-cell or 2-cell) snakes, scale head length proportionally so it never swallows body/tail
  const minComfortArc = headNaturalWidth * 1.65;
  const headScaleFactor = totalArc < minComfortArc
    ? Math.max(0.42, Math.min(1, totalArc / minComfortArc))
    : 1;

  const drawHeadW = headNaturalWidth * headScaleFactor * tonguePulse;
  const minBodyPlusTail = Math.max(6, totalArc * 0.56);
  const desiredAttach = Math.min(totalArc * 0.34, drawHeadW * 0.32);
  const bodyPlusTailEnd = Math.max(minBodyPlusTail, totalArc - desiredAttach);

  // Ensure tail takes ~35-44% of non-head span and ALWAYS leaves visible room for patterned body
  const maxTailAllow = Math.max(3, bodyPlusTailEnd * 0.48);
  const minTailAllow = Math.min(maxTailAllow, bodyPlusTailEnd * 0.32);
  const tailDrawLen = Math.max(minTailAllow, Math.min(tailNaturalDrawLen, maxTailAllow));
  const bodyLenPx = Math.max(0, bodyPlusTailEnd - tailDrawLen);

  // Head anchor behind headPt: overlaps body slightly at the neck seam, NEVER over the tail
  const neckOverlapCanvas = Math.min(4, meta.neckOverlapPx * scale * headScaleFactor);
  const headOverhangBehindHeadPt = Math.max(
    2,
    Math.min(drawHeadW * 0.34, totalArc - bodyPlusTailEnd + neckOverlapCanvas)
  );
  const headVisualStartS = Math.max(0, totalArc - headOverhangBehindHeadPt);

  return {
    drawStripHeight,
    scale,
    tailDrawLen,
    bodyPlusTailEnd,
    bodyLenPx,
    drawHeadW,
    anchorBehind: headOverhangBehindHeadPt,
    headVisualStartS,
    headScaleFactor
  };
}

/**
 * Convert grid corner coordinates into a smooth rounded polyline for organic curved snake bodies.
 */
export function buildSmoothSpine(
  rawPts: Array<[number, number]>,
  cornerRadius: number,
  sampleStepPx: number = 6
): Array<[number, number]> {
  if (rawPts.length < 2) return rawPts;
  if (rawPts.length === 2) {
    const out: Array<[number, number]> = [];
    const [x0, y0] = rawPts[0];
    const [x1, y1] = rawPts[1];
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(6, Math.ceil(dist / sampleStepPx));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
    return out;
  }

  // Round sharp corners using quadratic Bezier segments
  const poly: Array<[number, number]> = [rawPts[0]];

  for (let i = 1; i < rawPts.length - 1; i++) {
    const prev = rawPts[i - 1];
    const curr = rawPts[i];
    const next = rawPts[i + 1];

    const v1x = curr[0] - prev[0];
    const v1y = curr[1] - prev[1];
    const len1 = Math.hypot(v1x, v1y) || 1;

    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const len2 = Math.hypot(v2x, v2y) || 1;

    // Check if collinear: subdivide smoothly so undulation & sprite slicing stay even
    const dot = (v1x * v2x + v1y * v2y) / (len1 * len2);
    if (dot > 0.995) {
      const last = poly[poly.length - 1];
      const segDist = Math.hypot(curr[0] - last[0], curr[1] - last[1]);
      const linSteps = Math.max(1, Math.ceil(segDist / sampleStepPx));
      for (let s = 1; s <= linSteps; s++) {
        const t = s / linSteps;
        poly.push([last[0] + (curr[0] - last[0]) * t, last[1] + (curr[1] - last[1]) * t]);
      }
      continue;
    }

    const r = Math.min(cornerRadius, len1 * 0.45, len2 * 0.45);
    const pStart: [number, number] = [curr[0] - (v1x / len1) * r, curr[1] - (v1y / len1) * r];
    const pEnd: [number, number] = [curr[0] + (v2x / len2) * r, curr[1] + (v2y / len2) * r];

    const last = poly[poly.length - 1];
    const segDist = Math.hypot(pStart[0] - last[0], pStart[1] - last[1]);
    if (segDist > 0.25) {
      const linSteps = Math.max(1, Math.ceil(segDist / sampleStepPx));
      for (let s = 1; s <= linSteps; s++) {
        const t = s / linSteps;
        poly.push([last[0] + (pStart[0] - last[0]) * t, last[1] + (pStart[1] - last[1]) * t]);
      }
    }

    // Quadratic curve around corner
    const curveSteps = 6;
    for (let s = 1; s <= curveSteps; s++) {
      const t = s / curveSteps;
      const mt = 1 - t;
      poly.push([
        mt * mt * pStart[0] + 2 * mt * t * curr[0] + t * t * pEnd[0],
        mt * mt * pStart[1] + 2 * mt * t * curr[1] + t * t * pEnd[1]
      ]);
    }
  }

  // Final straight leg to head
  const finalTarget = rawPts[rawPts.length - 1];
  const lastPt = poly[poly.length - 1];
  const finalDist = Math.hypot(finalTarget[0] - lastPt[0], finalTarget[1] - lastPt[1]);
  const finalSteps = Math.max(2, Math.ceil(finalDist / sampleStepPx));
  for (let s = 1; s <= finalSteps; s++) {
    const t = s / finalSteps;
    poly.push([lastPt[0] + (finalTarget[0] - lastPt[0]) * t, lastPt[1] + (finalTarget[1] - lastPt[1]) * t]);
  }

  return poly;
}

export interface CachedSpineGeometry {
  pts: Array<[number, number]>;
  cumLen: Float32Array;
  totalLen: number;
  nx: Float32Array;
  ny: Float32Array;
}

/**
 * Precompute rounded spine + cumulative arc lengths + unit normals once per snake layout.
 */
export function buildCachedSpineGeometry(
  rawPts: Array<[number, number]>,
  cornerRadius: number,
  sampleStepPx: number = 6
): CachedSpineGeometry {
  const pts = buildSmoothSpine(rawPts, cornerRadius, sampleStepPx);
  const n = pts.length;
  const cumLen = new Float32Array(n);
  const nx = new Float32Array(n);
  const ny = new Float32Array(n);

  let totalLen = 0;
  for (let i = 1; i < n; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    totalLen += Math.sqrt(dx * dx + dy * dy);
    cumLen[i] = totalLen;
  }

  for (let i = 0; i < n; i++) {
    const prev = pts[i > 0 ? i - 1 : 0];
    const next = pts[i + 1 < n ? i + 1 : n - 1];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const m = Math.sqrt(tx * tx + ty * ty) || 1;
    nx[i] = -ty / m;
    ny[i] = tx / m;
  }

  return { pts, cumLen, totalLen, nx, ny };
}

/**
 * Apply subtle living crawl / breathing wave using precomputed spine arc lengths & normals (zero Math.hypot per frame).
 */
export function applyCrawlUndulationCached(
  cached: CachedSpineGeometry,
  timeSec: number,
  snakeId: number,
  amplitudePx: number,
  speed: number = 3.2,
  wavelengthPx: number = 44,
  offsetX: number = 0,
  offsetY: number = 0
): Array<[number, number]> {
  const { pts, cumLen, totalLen, nx, ny } = cached;
  const n = pts.length;
  if (n < 3 || amplitudePx <= 0.05 || totalLen < 1) {
    if (offsetX === 0 && offsetY === 0) return pts;
    const shifted = new Array<[number, number]>(n);
    for (let i = 0; i < n; i++) {
      shifted[i] = [pts[i][0] + offsetX, pts[i][1] + offsetY];
    }
    return shifted;
  }

  const lenScale = Math.min(1, totalLen / 46);
  const twoPiOverLambda = (Math.PI * 2) / wavelengthPx;
  const phaseShift = snakeId * 1.9 - timeSec * speed;
  const invTotal = 1 / totalLen;
  const out = new Array<[number, number]>(n);

  for (let i = 0; i < n; i++) {
    const accum = cumLen[i];
    const u = accum * invTotal;
    const env = u < 0.88 ? Math.sin(Math.min(1, u / 0.85) * Math.PI) : 0;
    const wave = Math.sin(accum * twoPiOverLambda + phaseShift) * amplitudePx * lenScale * env;
    out[i] = [pts[i][0] + offsetX + nx[i] * wave, pts[i][1] + offsetY + ny[i] * wave];
  }

  return out;
}

/**
 * Apply subtle living crawl / breathing wave along spine normals.
 * Envelopes down near the head so head stays locked cleanly to heading.
 */
export function applyCrawlUndulation(
  spine: Array<[number, number]>,
  timeSec: number,
  snakeId: number,
  amplitudePx: number,
  speed: number = 3.2,
  wavelengthPx: number = 44
): Array<[number, number]> {
  if (spine.length < 3 || amplitudePx <= 0.05) return spine;

  const n = spine.length;
  const out = new Array<[number, number]>(n);
  let accum = 0;

  let totalLen = 0;
  for (let i = 1; i < n; i++) {
    const dx = spine[i][0] - spine[i - 1][0];
    const dy = spine[i][1] - spine[i - 1][1];
    totalLen += Math.sqrt(dx * dx + dy * dy);
  }
  if (totalLen < 1) return spine;

  // Keep short snakes subtle so head & tail never jitter off alignment
  const lenScale = Math.min(1, totalLen / 46);
  const twoPiOverLambda = (Math.PI * 2) / wavelengthPx;
  const phaseShift = snakeId * 1.9 - timeSec * speed;

  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const dx = spine[i][0] - spine[i - 1][0];
      const dy = spine[i][1] - spine[i - 1][1];
      accum += Math.sqrt(dx * dx + dy * dy);
    }
    const prev = spine[i > 0 ? i - 1 : 0];
    const next = spine[i + 1 < n ? i + 1 : n - 1];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const m = Math.sqrt(tx * tx + ty * ty) || 1;
    const nxv = -ty / m;
    const nyv = tx / m;

    const u = accum / totalLen;
    // Envelope: gentle at tail, peaks mid-body, zero at head
    const env = u < 0.88 ? Math.sin(Math.min(1, u / 0.85) * Math.PI) : 0;
    const wave = Math.sin(accum * twoPiOverLambda + phaseShift) * amplitudePx * lenScale * env;

    out[i] = [spine[i][0] + nxv * wave, spine[i][1] + nyv * wave];
  }

  return out;
}

export interface DrawSnakeOptions {
  species: SnakeSpecies;
  spinePts: Array<[number, number]>; // tail [0] -> head [N-1] in canvas px
  headDirVec: [number, number];
  cellSize: number;
  timeSec: number;
  snakeId: number;
  isPrincess?: boolean;
  isQueen?: boolean;
  isPrincessFree?: boolean;
  isRecoil?: boolean;
  isBlockerPulse?: boolean;
  isHint?: boolean;
  isUnblockGlow?: boolean;
  isGodMode?: boolean;
  isIdleHintBlink?: boolean;
  isIdleHintWiggle?: boolean;
  bombHighlight?: BombType | 'in_range_dimmed' | null;
  carriedBomb?: BombType | null;
  painReaction?: boolean;
  electricShock?: boolean;
  squashScale?: number;
  opacity?: number;
}

function drawPrincessSnake(ctx: CanvasRenderingContext2D, opts: DrawSnakeOptions): void {
  const {
    spinePts,
    headDirVec,
    cellSize,
    timeSec,
    isQueen = false,
    isPrincessFree = false,
    isRecoil = false,
    isBlockerPulse = false,
    isHint = false,
    isUnblockGlow = false,
    isGodMode = false,
    isIdleHintBlink = false,
    squashScale = 1,
    opacity = 1
  } = opts;

  if (spinePts.length < 2) return;

  const headPt = spinePts[spinePts.length - 1];
  const neckIdx = Math.max(0, spinePts.length - 3);
  const hdx = headDirVec[0] || headPt[0] - spinePts[neckIdx][0];
  const hdy = headDirVec[1] || headPt[1] - spinePts[neckIdx][1];
  const headAngle = Math.atan2(hdy, hdx);
  const midPt = spinePts[Math.floor(spinePts.length * 0.5)];

  ctx.save();
  ctx.globalAlpha = opacity;

  // 1. Pulsing aura rings centered on the Princess / Royal Queen Snake
  const pulseCycle = (timeSec * (isQueen ? 1.35 : 1.15)) % 1;
  const expandRadius = cellSize * ((isQueen ? 0.92 : 0.68) + pulseCycle * (isQueen ? 0.95 : 0.72));
  const expandAlpha = (1 - pulseCycle) * (isPrincessFree ? 0.8 : isQueen ? 0.62 : 0.48);

  ctx.save();
  ctx.strokeStyle = isQueen
    ? `rgba(251, 191, 36, ${expandAlpha.toFixed(3)})`
    : `rgba(244, 114, 182, ${expandAlpha.toFixed(3)})`;
  ctx.lineWidth = isQueen ? 3.4 : isPrincessFree ? 3.2 : 2.4;
  ctx.beginPath();
  ctx.arc(midPt[0], midPt[1], expandRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Soft steady breathing inner halo
  const breathRadius = cellSize * ((isQueen ? 1.02 : 0.74) + Math.sin(timeSec * 3.8) * 0.09);
  const haloGrad = ctx.createRadialGradient(midPt[0], midPt[1], 4, midPt[0], midPt[1], breathRadius * 1.35);
  if (isQueen) {
    haloGrad.addColorStop(0, isPrincessFree ? 'rgba(251, 191, 36, 0.42)' : 'rgba(244, 114, 182, 0.32)');
    haloGrad.addColorStop(0.55, 'rgba(251, 191, 36, 0.16)');
    haloGrad.addColorStop(1, 'rgba(244, 114, 182, 0)');
  } else {
    haloGrad.addColorStop(0, isPrincessFree ? 'rgba(244, 114, 182, 0.36)' : 'rgba(244, 114, 182, 0.24)');
    haloGrad.addColorStop(0.65, 'rgba(251, 207, 232, 0.12)');
    haloGrad.addColorStop(1, 'rgba(244, 114, 182, 0)');
  }
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(midPt[0], midPt[1], breathRadius * 1.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isQueen
    ? 'rgba(244, 114, 182, 0.88)'
    : isPrincessFree
    ? 'rgba(251, 113, 133, 0.85)'
    : 'rgba(244, 114, 182, 0.65)';
  ctx.lineWidth = isQueen ? 2.5 : 2;
  ctx.beginPath();
  ctx.arc(midPt[0], midPt[1], breathRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Queen-exclusive orbiting golden jewel sparkles
  if (isQueen) {
    for (let sp = 0; sp < 6; sp++) {
      const ang = timeSec * 1.8 + (sp * Math.PI) / 3;
      const sx = midPt[0] + Math.cos(ang) * (breathRadius * 1.04);
      const sy = midPt[1] + Math.sin(ang) * (breathRadius * 1.04);
      const starSz = 2.6 + Math.sin(timeSec * 6 + sp) * 0.9;
      ctx.fillStyle = sp % 2 === 0 ? '#fde047' : '#f9a8d4';
      ctx.beginPath();
      ctx.moveTo(sx, sy - starSz);
      ctx.lineTo(sx + starSz * 0.45, sy - starSz * 0.45);
      ctx.lineTo(sx + starSz, sy);
      ctx.lineTo(sx + starSz * 0.45, sy + starSz * 0.45);
      ctx.lineTo(sx, sy + starSz);
      ctx.lineTo(sx - starSz * 0.45, sy + starSz * 0.45);
      ctx.lineTo(sx - starSz, sy);
      ctx.lineTo(sx - starSz * 0.45, sy - starSz * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // 2. Royal Glow along complete silhouette (zero shadowBlur for locked 60fps on Android WebView)
  ctx.save();
  const auraColor =
    isBlockerPulse || isRecoil
      ? '#f59e0b'
      : isHint
      ? '#3b82f6'
      : isQueen
      ? isPrincessFree
        ? '#fbbf24'
        : '#f472b6'
      : isUnblockGlow || isPrincessFree
      ? '#ec4899'
      : '#f472b6';
  const auraPulse = 0.5 + 0.5 * Math.sin(timeSec * (isQueen ? 5 : 4));

  // Queen is noticeably larger & fuller than the regular Princess
  const baseWidth = cellSize * (isQueen ? 0.68 : 0.50) * squashScale;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Wide translucent outer aura path (single draw call replacing 30x shadowBlur passes)
  const strokeFullSpine = (color: string, width: number, alpha: number) => {
    ctx.globalAlpha = opacity * alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(spinePts[0][0], spinePts[0][1]);
    for (let i = 1; i < spinePts.length; i++) {
      ctx.lineTo(spinePts[i][0], spinePts[i][1]);
    }
    ctx.stroke();
  };
  strokeFullSpine(auraColor, baseWidth + (isQueen ? 16 : 13) + auraPulse * 3, 0.22);
  strokeFullSpine(auraColor, baseWidth + (isQueen ? 10 : 8) + auraPulse * 2, 0.36);
  ctx.globalAlpha = opacity;

  // Tapered tip segments (frac < 0.28) + batched uniform trunk (frac >= 0.28)
  const drawTaperedLayer = (color: string, extraWidth: number) => {
    ctx.strokeStyle = color;
    const segCount = spinePts.length - 1;
    let trunkStart = segCount;
    for (let i = 0; i < segCount; i++) {
      const frac = (i + 0.5) / Math.max(1, segCount);
      if (frac >= 0.28) {
        trunkStart = i;
        break;
      }
      const taper = 0.36 + (frac / 0.28) * 0.64;
      ctx.lineWidth = baseWidth * taper + extraWidth;
      ctx.beginPath();
      ctx.moveTo(spinePts[i][0], spinePts[i][1]);
      ctx.lineTo(spinePts[i + 1][0], spinePts[i + 1][1]);
      ctx.stroke();
    }
    if (trunkStart < segCount) {
      ctx.lineWidth = baseWidth + extraWidth;
      ctx.beginPath();
      ctx.moveTo(spinePts[trunkStart][0], spinePts[trunkStart][1]);
      for (let i = trunkStart + 1; i <= segCount; i++) {
        ctx.lineTo(spinePts[i][0], spinePts[i][1]);
      }
      ctx.stroke();
    }
  };

  drawTaperedLayer(isRecoil ? '#be123c' : isQueen ? '#b45309' : '#9d174d', isQueen ? 5.6 : 4.4);
  if (isQueen) {
    drawTaperedLayer('#be185d', 2.4);
  }
  drawTaperedLayer(isRecoil ? '#ffe4e6' : isQueen ? '#fff7ed' : '#ffffff', 0);

  // Dorsal pattern: Queen gets ornate rose & gold jewel filigree; Princess gets pastel-pink shimmer
  ctx.strokeStyle = isQueen ? 'rgba(244, 114, 182, 0.85)' : 'rgba(251, 207, 232, 0.72)';
  ctx.lineWidth = baseWidth * (isQueen ? 0.42 : 0.36);
  ctx.setLineDash(isQueen ? [3, 6] : [2, 8]);
  ctx.beginPath();
  const bodyEndIdx = Math.max(2, spinePts.length - 2);
  ctx.moveTo(spinePts[Math.min(2, bodyEndIdx - 1)][0], spinePts[Math.min(2, bodyEndIdx - 1)][1]);
  for (let i = 3; i < bodyEndIdx; i++) {
    ctx.lineTo(spinePts[i][0], spinePts[i][1]);
  }
  ctx.stroke();

  if (isQueen) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = baseWidth * 0.22;
    ctx.setLineDash([2, 10]);
    ctx.beginPath();
    ctx.moveTo(spinePts[Math.min(2, bodyEndIdx - 1)][0], spinePts[Math.min(2, bodyEndIdx - 1)][1]);
    for (let i = 3; i < bodyEndIdx; i++) {
      ctx.lineTo(spinePts[i][0], spinePts[i][1]);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // 3. Expressive Royal Head + Forked Rose Tongue + Rosy Cheeks + Sparkling Eyes
  const flipHeadY = Math.cos(headAngle) < -0.15;
  const headRx = baseWidth * (isQueen ? 0.84 : 0.76);
  const headRy = baseWidth * (isQueen ? 0.72 : 0.64);

  ctx.save();
  ctx.translate(headPt[0], headPt[1]);
  ctx.rotate(headAngle);
  if (flipHeadY) ctx.scale(1, -1);

  // Cute pink forked tongue gently flicking
  const tongueCycle = Math.sin(timeSec * 5.2) * 0.5 + 0.5;
  const tongueLen = cellSize * ((isQueen ? 0.22 : 0.16) + tongueCycle * 0.15);
  ctx.strokeStyle = isQueen ? '#db2777' : '#ec4899';
  ctx.lineWidth = isQueen ? 2.4 : 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(headRx * 0.82, 0);
  ctx.lineTo(headRx + tongueLen, 0);
  ctx.lineTo(headRx + tongueLen + 4, -3);
  ctx.moveTo(headRx + tongueLen, 0);
  ctx.lineTo(headRx + tongueLen + 4, 3);
  ctx.stroke();

  // Head silhouette with pearl/gold zero-blur aura
  ctx.save();
  ctx.globalAlpha = opacity * 0.35;
  ctx.fillStyle = isQueen ? '#fbbf24' : '#f472b6';
  ctx.beginPath();
  ctx.ellipse(2, 0, headRx + 5, headRy + 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = isRecoil ? '#ffe4e6' : isQueen ? '#fff7ed' : '#ffffff';
  ctx.strokeStyle = isRecoil ? '#be123c' : isQueen ? '#b45309' : '#9d174d';
  ctx.lineWidth = isQueen ? 2.8 : 2.4;
  ctx.beginPath();
  ctx.ellipse(2, 0, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Forehead ruby jewel for Queen
  if (isQueen) {
    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-headRx * 0.15, -2.6);
    ctx.lineTo(-headRx * 0.15 + 3.2, 0);
    ctx.lineTo(-headRx * 0.15, 2.6);
    ctx.lineTo(-headRx * 0.15 - 3.2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Rosy cheeks
  ctx.fillStyle = isQueen ? 'rgba(244, 114, 182, 0.65)' : 'rgba(244, 114, 182, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-1, headRy * 0.56, isQueen ? 3.8 : 3.2, isQueen ? 2.4 : 2.1, 0, 0, Math.PI * 2);
  ctx.ellipse(-1, -headRy * 0.56, isQueen ? 3.8 : 3.2, isQueen ? 2.4 : 2.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyes
  if (isRecoil) {
    ctx.strokeStyle = '#9d174d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, -headRy * 0.45);
    ctx.lineTo(6, -headRy * 0.25);
    ctx.lineTo(2, -headRy * 0.1);
    ctx.moveTo(2, headRy * 0.1);
    ctx.lineTo(6, headRy * 0.25);
    ctx.lineTo(2, headRy * 0.45);
    ctx.stroke();
  } else if (isIdleHintBlink) {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(4, -headRy * 0.34, 2.8, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4, headRy * 0.34, 2.8, 0, Math.PI);
    ctx.stroke();
  } else {
    const eyeRadius = isQueen ? 3.6 : 3.0;
    const eyeY = headRy * 0.35;
    if (isQueen) {
      // Pretty eyelashes + deep sapphire-plum iris glow
      ctx.strokeStyle = '#831843';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(3.2, -eyeY - eyeRadius * 0.8);
      ctx.lineTo(1.2, -eyeY - eyeRadius * 1.45);
      ctx.moveTo(5.6, -eyeY - eyeRadius * 0.85);
      ctx.lineTo(4.6, -eyeY - eyeRadius * 1.5);
      ctx.moveTo(3.2, eyeY + eyeRadius * 0.8);
      ctx.lineTo(1.2, eyeY + eyeRadius * 1.45);
      ctx.moveTo(5.6, eyeY + eyeRadius * 0.85);
      ctx.lineTo(4.6, eyeY + eyeRadius * 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = isQueen ? '#3b0764' : '#0f172a';
    ctx.beginPath();
    ctx.arc(4.8, -eyeY, eyeRadius, 0, Math.PI * 2);
    ctx.arc(4.8, eyeY, eyeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(5.8, -eyeY - 1.0, isQueen ? 1.4 : 1.15, 0, Math.PI * 2);
    ctx.arc(5.8, eyeY - 1.0, isQueen ? 1.4 : 1.15, 0, Math.PI * 2);
    ctx.fill();
    if (isQueen) {
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath();
      ctx.arc(3.8, -eyeY + 1.1, 0.85, 0, Math.PI * 2);
      ctx.arc(3.8, eyeY + 1.1, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // 4. Upright Royal Crown (Grand 5-Peak Jeweled Tiara for Queen, 3-Peak Crown for Princess)
  const crownBob = Math.sin(timeSec * 4.2) * (isQueen ? 1.4 : 1.1);
  const crownW = cellSize * (isQueen ? 0.62 : 0.42) * squashScale;
  const crownH = cellSize * (isQueen ? 0.42 : 0.29) * squashScale;
  const crownX = headPt[0];
  const crownY = headPt[1] - headRy * 0.90 + crownBob;

  ctx.save();
  ctx.translate(crownX, crownY);

  // Soft zero-blur gold crown halo
  ctx.save();
  ctx.globalAlpha = opacity * 0.34;
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.ellipse(0, -crownH * 0.45, crownW * 0.72, crownH * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = isQueen ? '#fde047' : '#facc15';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = isQueen ? 1.9 : 1.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (isQueen) {
    ctx.moveTo(-crownW * 0.52, 0);
    ctx.lineTo(-crownW * 0.62, -crownH * 0.72);
    ctx.lineTo(-crownW * 0.36, -crownH * 0.36);
    ctx.lineTo(-crownW * 0.24, -crownH * 0.90);
    ctx.lineTo(-crownW * 0.10, -crownH * 0.44);
    ctx.lineTo(0, -crownH * 1.08);
    ctx.lineTo(crownW * 0.10, -crownH * 0.44);
    ctx.lineTo(crownW * 0.24, -crownH * 0.90);
    ctx.lineTo(crownW * 0.36, -crownH * 0.36);
    ctx.lineTo(crownW * 0.62, -crownH * 0.72);
    ctx.lineTo(crownW * 0.52, 0);
  } else {
    ctx.moveTo(-crownW * 0.5, 0);
    ctx.lineTo(-crownW * 0.56, -crownH * 0.85);
    ctx.lineTo(-crownW * 0.22, -crownH * 0.38);
    ctx.lineTo(0, -crownH);
    ctx.lineTo(crownW * 0.22, -crownH * 0.38);
    ctx.lineTo(crownW * 0.56, -crownH * 0.85);
    ctx.lineTo(crownW * 0.5, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crown jewels + tip pearls
  ctx.fillStyle = isQueen ? '#e11d48' : '#ec4899';
  ctx.beginPath();
  ctx.arc(0, -crownH * 0.28, isQueen ? 2.9 : 2.3, 0, Math.PI * 2);
  ctx.fill();

  if (isQueen) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-crownW * 0.28, -crownH * 0.24, 1.9, 0, Math.PI * 2);
    ctx.arc(crownW * 0.28, -crownH * 0.24, 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(0, -crownH * 1.08, 2.0, 0, Math.PI * 2);
    ctx.arc(-crownW * 0.24, -crownH * 0.90, 1.6, 0, Math.PI * 2);
    ctx.arc(crownW * 0.24, -crownH * 0.90, 1.6, 0, Math.PI * 2);
    ctx.arc(-crownW * 0.62, -crownH * 0.72, 1.5, 0, Math.PI * 2);
    ctx.arc(crownW * 0.62, -crownH * 0.72, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(0, -crownH, 1.7, 0, Math.PI * 2);
    ctx.arc(-crownW * 0.56, -crownH * 0.85, 1.4, 0, Math.PI * 2);
    ctx.arc(crownW * 0.56, -crownH * 0.85, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 5. Optional Admin / Hint ring
  if (isGodMode) {
    ctx.save();
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(headPt[0], headPt[1], cellSize * (isQueen ? 0.68 : 0.56), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (isHint) {
    ctx.save();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(headPt[0], headPt[1], cellSize * (isQueen ? 0.78 : 0.66), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Render a connected, non-distorted, animated sprite snake along any curved path.
 */
export function drawSpriteSnake(ctx: CanvasRenderingContext2D, opts: DrawSnakeOptions): void {
  if (opts.isPrincess) {
    drawPrincessSnake(ctx, opts);
    return;
  }

  const {
    species,
    spinePts,
    headDirVec,
    cellSize,
    timeSec,
    snakeId,
    isRecoil = false,
    isBlockerPulse = false,
    isHint = false,
    isUnblockGlow = false,
    isGodMode = false,
    isIdleHintBlink = false,
    bombHighlight = null,
    carriedBomb = null,
    painReaction = false,
    electricShock = false,
    squashScale = 1,
    opacity = 1
  } = opts;

  if (spinePts.length < 2) return;

  const meta = SPECIES_META[species];
  const img = getSnakeSpriteImage(species);

  ctx.save();
  ctx.globalAlpha = opacity;

  // Compute cumulative arc length
  const nPts = spinePts.length;
  const cumLen = new Float32Array(nPts);
  let runningArc = 0;
  for (let i = 1; i < nPts; i++) {
    const dx = spinePts[i][0] - spinePts[i - 1][0];
    const dy = spinePts[i][1] - spinePts[i - 1][1];
    runningArc += Math.sqrt(dx * dx + dy * dy);
    cumLen[i] = runningArc;
  }
  const totalArc = runningArc;
  if (totalArc < 2) {
    ctx.restore();
    return;
  }

  // Zero-blur outer aura strokes (replaces per-slice shadowBlur for locked 60fps on Android WebView)
  let auraStrokeColor: string | null = null;
  let auraStrength = 0.35;
  if (bombHighlight && bombHighlight !== 'in_range_dimmed') {
    const glowColors: Record<BombType, string> = {
      blast: '#fbbf24',
      frost: '#22d3ee',
      mega: '#ef4444',
      vortex: '#a855f7',
      lightning: '#38bdf8',
      solar: '#fde047'
    };
    auraStrokeColor = glowColors[bombHighlight];
    auraStrength = 0.45 + Math.sin(timeSec * 12) * 0.12;
  } else if (isBlockerPulse) {
    auraStrokeColor = '#f59e0b';
    auraStrength = 0.48 + Math.sin(timeSec * 20) * 0.14;
  } else if (isUnblockGlow) {
    auraStrokeColor = '#10b981';
    auraStrength = 0.42;
  } else if (isHint) {
    auraStrokeColor = '#3b82f6';
    auraStrength = 0.44;
  } else if (carriedBomb) {
    const carrierColors: Record<BombType, string> = {
      blast: '#fbbf24',
      frost: '#22d3ee',
      mega: '#ef4444',
      vortex: '#a855f7',
      lightning: '#38bdf8',
      solar: '#fde047'
    };
    auraStrokeColor = carrierColors[carriedBomb];
    auraStrength = 0.3 + Math.sin(timeSec * 4.5 + snakeId) * 0.08;
  }

  if (auraStrokeColor) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = auraStrokeColor;
    ctx.beginPath();
    ctx.moveTo(spinePts[0][0], spinePts[0][1]);
    for (let i = 1; i < nPts; i++) {
      ctx.lineTo(spinePts[i][0], spinePts[i][1]);
    }
    ctx.globalAlpha = opacity * auraStrength * 0.48;
    ctx.lineWidth = cellSize * 1.04 * squashScale;
    ctx.stroke();
    ctx.globalAlpha = opacity * auraStrength * 0.82;
    ctx.lineWidth = cellSize * 0.80 * squashScale;
    ctx.stroke();
    ctx.restore();
  }

  const headPt = spinePts[spinePts.length - 1];
  const neckIdx = Math.max(0, spinePts.length - 3);
  const hdx = headDirVec[0] || headPt[0] - spinePts[neckIdx][0];
  const hdy = headDirVec[1] || headPt[1] - spinePts[neckIdx][1];
  const headAngle = Math.atan2(hdy, hdx);

  if (img) {
    const imgW = img.naturalWidth;
    const imgH = img.naturalHeight;
    const tonguePulse = 1 + Math.sin(timeSec * 5.2 + snakeId) * 0.035;
    const metrics = computeSnakeRenderMetrics(
      totalArc,
      imgW,
      imgH,
      cellSize,
      meta,
      squashScale,
      tonguePulse
    );
    const { drawStripHeight, scale, tailDrawLen, bodyPlusTailEnd, drawHeadW, anchorBehind } = metrics;

    const tailSrcStart = meta.leftMost;
    const tailSrcEnd = imgW * meta.tailEndPct;
    const bodySrcStart = imgW * meta.bodyStartPct;
    const bodySrcEnd = imgW * meta.bodyEndPct;
    const headSrcStart = imgW * meta.headStartPct;
    const headSrcEnd = meta.rightMost;
    const tileW = Math.max(8, bodySrcEnd - bodySrcStart);

    // Draw body + tail in crisp slices along spine (handling tile-wrap seams seamlessly!)
    let bodyCursor = 0;
    for (let i = 0; i < spinePts.length - 1; i++) {
      const s0 = cumLen[i];
      const s1 = cumLen[i + 1];
      if (s0 >= bodyPlusTailEnd) break;
      const clippedS1 = Math.min(s1, bodyPlusTailEnd);
      const segLen = clippedS1 - s0;
      if (segLen <= 0.15) continue;

      const p0 = spinePts[i];
      const p1 = spinePts[i + 1];
      const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
      const midS = (s0 + clippedS1) * 0.5;
      const flipY = Math.cos(ang) < -0.15;

      if (midS <= tailDrawLen) {
        const u0 = Math.max(0, Math.min(1, s0 / Math.max(1, tailDrawLen)));
        const u1 = Math.max(u0 + 0.01, Math.min(1, clippedS1 / Math.max(1, tailDrawLen)));
        const sx = Math.max(0, tailSrcStart + u0 * (tailSrcEnd - tailSrcStart));
        const sw = Math.min(imgW - sx, Math.max(2, (u1 - u0) * (tailSrcEnd - tailSrcStart)));

        ctx.save();
        ctx.translate(p0[0], p0[1]);
        ctx.rotate(ang);
        if (flipY) ctx.scale(1, -1);
        ctx.drawImage(
          img,
          sx,
          0,
          sw,
          imgH,
          -0.8,
          -drawStripHeight / 2,
          segLen + 1.8,
          drawStripHeight
        );
        ctx.restore();
      } else {
        const segBodySrcLen = Math.max(2, segLen / Math.max(0.15, scale));
        let offsetInTile = bodyCursor % tileW;
        if (tileW - offsetInTile < 2.5) {
          offsetInTile = 0;
        }
        const availInTile = tileW - offsetInTile;

        ctx.save();
        ctx.translate(p0[0], p0[1]);
        ctx.rotate(ang);
        if (flipY) ctx.scale(1, -1);

        if (segBodySrcLen <= availInTile) {
          const sx = bodySrcStart + offsetInTile;
          const sw = Math.min(imgW - sx, Math.max(2, segBodySrcLen));
          ctx.drawImage(
            img,
            sx,
            0,
            sw,
            imgH,
            -0.8,
            -drawStripHeight / 2,
            segLen + 1.8,
            drawStripHeight
          );
        } else {
          // Split cleanly across the tile wrap so no sub-pixel slice is ever blank
          const firstFrac = availInTile / segBodySrcLen;
          const firstDrawLen = segLen * firstFrac;
          const remSrcLen = Math.min(tileW, Math.max(2, segBodySrcLen - availInTile));

          ctx.drawImage(
            img,
            bodySrcStart + offsetInTile,
            0,
            Math.max(2, availInTile),
            imgH,
            -0.8,
            -drawStripHeight / 2,
            firstDrawLen + 1.2,
            drawStripHeight
          );
          ctx.drawImage(
            img,
            bodySrcStart,
            0,
            remSrcLen,
            imgH,
            firstDrawLen - 0.6,
            -drawStripHeight / 2,
            segLen - firstDrawLen + 1.8,
            drawStripHeight
          );
        }
        ctx.restore();

        bodyCursor += segBodySrcLen;
      }
    }

    // Draw crisp Snake Head + Eyes + Red Forked Tongue at headPt
    const flipHeadY = Math.cos(headAngle) < -0.15;
    const neckCrop = Math.min(meta.neckOverlapPx, headSrcStart);

    ctx.save();
    ctx.translate(headPt[0], headPt[1]);
    ctx.rotate(headAngle);
    if (flipHeadY) ctx.scale(1, -1);

    ctx.drawImage(
      img,
      headSrcStart - neckCrop,
      0,
      Math.min(imgW - (headSrcStart - neckCrop), headSrcEnd - headSrcStart + neckCrop),
      imgH,
      -anchorBehind,
      -drawStripHeight / 2,
      drawHeadW + neckCrop * scale * metrics.headScaleFactor,
      drawStripHeight
    );

    // Expressive overrides for Oops / Pain / Electric Shock / Blinking
    if (isRecoil || painReaction) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, 4);
      ctx.lineTo(4, 7);
      ctx.lineTo(-2, 10);
      ctx.stroke();
    } else if (isIdleHintBlink) {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-2, 7);
      ctx.lineTo(6, 7);
      ctx.stroke();
    }

    if (electricShock) {
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(2, 0, drawStripHeight * 0.44, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  } else {
    // Rich complete vector fallback (tail + striped body + head + tongue) while sprite image finishes loading
    const bodyWidth = cellSize * 0.44 * squashScale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = meta.particleColor;
    ctx.lineWidth = bodyWidth;
    ctx.beginPath();
    ctx.moveTo(spinePts[0][0], spinePts[0][1]);
    for (let i = 1; i < spinePts.length; i++) {
      ctx.lineTo(spinePts[i][0], spinePts[i][1]);
    }
    ctx.stroke();

    // Accent stripe rings so body + tail read unmistakably as a snake
    ctx.strokeStyle = meta.accentColor;
    ctx.lineWidth = bodyWidth * 0.45;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(spinePts[0][0], spinePts[0][1]);
    for (let i = 1; i < spinePts.length; i++) {
      ctx.lineTo(spinePts[i][0], spinePts[i][1]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Head + eye
    ctx.save();
    ctx.translate(headPt[0], headPt[1]);
    ctx.rotate(headAngle);
    ctx.fillStyle = meta.particleColor;
    ctx.beginPath();
    ctx.ellipse(2, 0, bodyWidth * 0.65, bodyWidth * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(bodyWidth * 0.25, -bodyWidth * 0.22, 2.2, 0, Math.PI * 2);
    ctx.arc(bodyWidth * 0.25, bodyWidth * 0.22, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Red recoil overlay tint for Oops feedback
  if (isRecoil) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.arc(headPt[0], headPt[1], cellSize * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw unmistakable glowing bomb physically held by carrier snake (special threat/target in stage)
  if (carriedBomb && spinePts.length >= 2) {
    const midIdx = Math.min(spinePts.length - 1, Math.max(0, Math.floor(spinePts.length * 0.55)));
    const mp = spinePts[midIdx];
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 7 + snakeId);
    const bob = Math.sin(timeSec * 5.2 + snakeId) * 1.4;
    const bx = mp[0];
    const by = mp[1] + bob;
    const r = Math.max(8.5, cellSize * 0.27);

    const bombPalette: Record<BombType, { fill: string; rim: string; glow: string; aura: string }> = {
      blast: { fill: '#f59e0b', rim: '#78350f', glow: '#fef08a', aura: 'rgba(245, 158, 11, 0.34)' },
      frost: { fill: '#22d3ee', rim: '#164e63', glow: '#ecfeff', aura: 'rgba(34, 211, 238, 0.34)' },
      mega: { fill: '#ef4444', rim: '#450a0a', glow: '#fecaca', aura: 'rgba(239, 68, 68, 0.36)' },
      vortex: { fill: '#a855f7', rim: '#3b0764', glow: '#f3e8ff', aura: 'rgba(168, 85, 247, 0.36)' },
      lightning: { fill: '#38bdf8', rim: '#0c4a6e', glow: '#e0f2fe', aura: 'rgba(56, 189, 248, 0.36)' },
      solar: { fill: '#fde047', rim: '#713f12', glow: '#ffffff', aura: 'rgba(253, 224, 71, 0.42)' }
    };
    const bp = bombPalette[carriedBomb];

    ctx.save();
    // Subtle danger halo pulsing around carrier head so special enemy is spotted at a glance
    ctx.strokeStyle = bp.fill;
    ctx.globalAlpha = 0.35 + pulse * 0.45;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(headPt[0], headPt[1], cellSize * (0.44 + pulse * 0.08), 0, Math.PI * 2);
    ctx.stroke();

    // Soft outer threat aura behind the held bomb
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = bp.aura;
    ctx.beginPath();
    ctx.arc(bx, by, r + 5.5 + pulse * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Expanding danger ring
    ctx.strokeStyle = bp.glow;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.6 + pulse * 0.4;
    ctx.beginPath();
    ctx.arc(bx, by, r + 3.2 + pulse * 2.0, 0, Math.PI * 2);
    ctx.stroke();

    // Drop shadow onto snake coils
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.ellipse(bx + 1.5, by + r * 0.45, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark clasp straps holding bomb onto body
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(bx, by, r + 1.2, 0, Math.PI * 2);
    ctx.stroke();

    // Metallic fuse cap
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.fillRect(bx - r * 0.28, by - r * 1.15, r * 0.56, r * 0.34);
    ctx.strokeRect(bx - r * 0.28, by - r * 1.15, r * 0.56, r * 0.34);

    // Bomb casing orb
    ctx.fillStyle = bp.fill;
    ctx.strokeStyle = bp.rim;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glossy highlight + type emblem
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.beginPath();
    ctx.ellipse(bx - r * 0.32, by - r * 0.32, r * 0.3, r * 0.16, -0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (carriedBomb === 'lightning') {
      ctx.beginPath();
      ctx.moveTo(bx + r * 0.12, by - r * 0.46);
      ctx.lineTo(bx - r * 0.26, by + r * 0.06);
      ctx.lineTo(bx + r * 0.04, by + r * 0.06);
      ctx.lineTo(bx - r * 0.14, by + r * 0.52);
      ctx.lineTo(bx + r * 0.3, by - r * 0.06);
      ctx.lineTo(bx - r * 0.02, by - r * 0.06);
      ctx.closePath();
      ctx.fill();
    } else if (carriedBomb === 'frost') {
      const s = r * 0.44;
      ctx.beginPath();
      ctx.moveTo(bx, by - s);
      ctx.lineTo(bx, by + s);
      ctx.moveTo(bx - s * 0.86, by - s * 0.5);
      ctx.lineTo(bx + s * 0.86, by + s * 0.5);
      ctx.moveTo(bx + s * 0.86, by - s * 0.5);
      ctx.lineTo(bx - s * 0.86, by + s * 0.5);
      ctx.stroke();
    } else if (carriedBomb === 'solar') {
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    } else if (carriedBomb === 'vortex') {
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.36, 0, Math.PI * 1.45);
      ctx.stroke();
    } else {
      // Blast & Mega explosive star/core mark
      const s = r * 0.42;
      ctx.beginPath();
      ctx.moveTo(bx, by - s);
      ctx.lineTo(bx, by + s);
      ctx.moveTo(bx - s, by);
      ctx.lineTo(bx + s, by);
      ctx.stroke();
    }

    // Lit curved fuse + sputtering spark tip
    const sparkX = bx + r * 0.72;
    const sparkY = by - r * 1.15;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(bx + r * 0.12, by - r * 1.08);
    ctx.quadraticCurveTo(bx + r * 0.45, by - r * 1.35, sparkX, sparkY);
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(sparkX, sparkY, 3.2 + Math.sin(timeSec * 16) * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sparkX, sparkY, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Dimmed dashed ring for snakes inside radius that exceed target cap
  if (bombHighlight === 'in_range_dimmed') {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(headPt[0], headPt[1], cellSize * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (bombHighlight) {
    const ringColors: Record<BombType, string> = {
      blast: '#fbbf24',
      frost: '#22d3ee',
      mega: '#f87171',
      vortex: '#c084fc',
      lightning: '#7dd3fc',
      solar: '#fde047'
    };
    ctx.save();
    ctx.strokeStyle = ringColors[bombHighlight];
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(headPt[0], headPt[1], cellSize * 0.56 + Math.sin(timeSec * 14) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Admin God Mode / Hint ring
  if (isGodMode) {
    ctx.save();
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(headPt[0], headPt[1], cellSize * 0.52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (isHint) {
    ctx.save();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(headPt[0], headPt[1], cellSize * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
