import React from 'react';
import { Direction, Arrow } from '../types/game';
import { D } from '../services/puzzleEngine';

// Pure realistic Black Snake Palettes (Obsidian, Carbon, Midnight, Velvet Black)
export const BLACK_SNAKE_PALETTES = [
  { body: '#14161d', dark: '#08090d', light: '#282d3b', spine: '#3e4556', eye: '#f59e0b', name: 'Black Mamba' },
  { body: '#0d0f14', dark: '#040507', light: '#202430', spine: '#313747', eye: '#10b981', name: 'Obsidian Viper' },
  { body: '#181b22', dark: '#0a0c10', light: '#2b313d', spine: '#40485a', eye: '#ef4444', name: 'Midnight Cobra' },
  { body: '#111318', dark: '#06070a', light: '#242934', spine: '#353b4b', eye: '#eab308', name: 'Shadow Boa' },
  { body: '#1a1d24', dark: '#0c0e12', light: '#2f3543', spine: '#464f63', eye: '#38bdf8', name: 'Carbon Racer' }
];

export function getSnakePalette(id: number) {
  return BLACK_SNAKE_PALETTES[Math.abs(id) % BLACK_SNAKE_PALETTES.length];
}

/**
 * Variable Snake Thickness & Form:
 * Some huge & fat (heavy pythons), some slim & fast (slender racers), some medium (vipers).
 */
export function getSnakeThickness(snake: Arrow, cellSize: number) {
  const hash = Math.abs(snake.id * 19 + snake.c.length * 37);
  const typeMod = hash % 3;

  if (typeMod === 0) {
    // Fat & Huge Python / Boa
    return {
      bodyWidth: cellSize * 0.54,
      spineWidth: cellSize * 0.18,
      headScale: 1.18,
      isHeavy: true,
      label: 'Fat Python'
    };
  } else if (typeMod === 1) {
    // Slim & Sleek Racer
    return {
      bodyWidth: cellSize * 0.35,
      spineWidth: cellSize * 0.11,
      headScale: 0.88,
      isHeavy: false,
      label: 'Slim Racer'
    };
  } else {
    // Medium Viper
    return {
      bodyWidth: cellSize * 0.44,
      spineWidth: cellSize * 0.14,
      headScale: 1.0,
      isHeavy: false,
      label: 'Viper'
    };
  }
}

/**
 * Creates realistic, sleek black snake viper/python head points
 */
export function createViperHeadPoints(
  hpx: number,
  hpy: number,
  dx: number,
  dy: number,
  cellSize: number,
  headScale: number = 1.0,
  isLunging: boolean = false
): string {
  const px = -dy; // perpendicular vector
  const py = dx;

  const headLen = (isLunging ? 0.68 : 0.54) * cellSize * headScale;
  const cheekWidth = 0.32 * cellSize * headScale;
  const neckWidth = 0.20 * cellSize * headScale;

  // Snout tip
  const tipX = hpx + dx * headLen;
  const tipY = hpy + dy * headLen;

  // Left cheek
  const leftCheekX = hpx + dx * (headLen * 0.28) + px * cheekWidth;
  const leftCheekY = hpy + dy * (headLen * 0.28) + py * cheekWidth;

  // Left neck
  const leftNeckX = hpx - dx * (headLen * 0.32) + px * neckWidth;
  const leftNeckY = hpy - dy * (headLen * 0.32) + py * neckWidth;

  // Head base notch
  const baseNotchX = hpx - dx * (headLen * 0.22);
  const baseNotchY = hpy - dy * (headLen * 0.22);

  // Right neck
  const rightNeckX = hpx - dx * (headLen * 0.32) - px * neckWidth;
  const rightNeckY = hpy - dy * (headLen * 0.32) - py * neckWidth;

  // Right cheek
  const rightCheekX = hpx + dx * (headLen * 0.28) - px * cheekWidth;
  const rightCheekY = hpy + dy * (headLen * 0.28) - py * cheekWidth;

  return `${tipX.toFixed(1)},${tipY.toFixed(1)} ${leftCheekX.toFixed(1)},${leftCheekY.toFixed(1)} ${leftNeckX.toFixed(1)},${leftNeckY.toFixed(1)} ${baseNotchX.toFixed(1)},${baseNotchY.toFixed(1)} ${rightNeckX.toFixed(1)},${rightNeckY.toFixed(1)} ${rightCheekX.toFixed(1)},${rightCheekY.toFixed(1)}`;
}

/**
 * When biting another snake, render wide open jaws with mouth interior and sharp fangs!
 */
export function renderOpenBitingJaws(
  hpx: number,
  hpy: number,
  dx: number,
  dy: number,
  cellSize: number,
  headScale: number = 1.0
) {
  const px = -dy;
  const py = dx;
  const len = 0.62 * cellSize * headScale;
  const jawSpread = 0.26 * cellSize * headScale;

  // Upper jaw tip
  const upperX = hpx + dx * len + px * jawSpread;
  const upperY = hpy + dy * len + py * jawSpread;

  // Lower jaw tip
  const lowerX = hpx + dx * len - px * jawSpread;
  const lowerY = hpy + dy * len - py * jawSpread;

  // Back of mouth throat
  const throatX = hpx + dx * (len * 0.1);
  const throatY = hpy + dy * (len * 0.1);

  // Left and right fangs
  const lFangTipX = upperX - px * (0.04 * cellSize);
  const lFangTipY = upperY - py * (0.04 * cellSize);
  const rFangTipX = lowerX + px * (0.04 * cellSize);
  const rFangTipY = lowerY + py * (0.04 * cellSize);

  return (
    <g className="open-mouth-bite pointer-events-none select-none">
      {/* Deep pink/red inner mouth cavity */}
      <polygon
        points={`${throatX},${throatY} ${upperX},${upperY} ${lowerX},${lowerY}`}
        fill="#9f1239"
        stroke="#4c0519"
        strokeWidth={1}
      />

      {/* Upper Fang (White venom needle) */}
      <polygon
        points={`${upperX - dx * 6},${upperY - dy * 6} ${upperX},${upperY} ${upperX - px * 7},${upperY - py * 7}`}
        fill="#ffffff"
        stroke="#e2e8f0"
        strokeWidth={0.8}
      />

      {/* Lower Fang (White venom needle) */}
      <polygon
        points={`${lowerX - dx * 6},${lowerY - dy * 6} ${lowerX},${lowerY} ${lowerX + px * 7},${lowerY + py * 7}`}
        fill="#ffffff"
        stroke="#e2e8f0"
        strokeWidth={0.8}
      />

      {/* Glistening venom droplet on upper fang */}
      <circle cx={lFangTipX} cy={lFangTipY} r={1.8} fill="#22c55e" className="animate-pulse" />
      <circle cx={rFangTipX} cy={rFangTipY} r={1.8} fill="#22c55e" className="animate-pulse" />
    </g>
  );
}

/**
 * Render Snake eyes with reptilian vertical slit pupils (supports blinking and squinting)
 */
export function renderSnakeEyes(
  hpx: number,
  hpy: number,
  dx: number,
  dy: number,
  cellSize: number,
  palette: typeof BLACK_SNAKE_PALETTES[0],
  headScale: number = 1.0,
  isAngry: boolean = false,
  isBlinking: boolean = false
) {
  const px = -dy;
  const py = dx;
  const eyeOffsetForward = 0.20 * cellSize * headScale;
  const eyeOffsetSide = 0.18 * cellSize * headScale;
  const eyeRadius = (isAngry ? 2.8 : 2.4) * Math.min(1.2, headScale);

  const leftEyeX = hpx + dx * eyeOffsetForward + px * eyeOffsetSide;
  const leftEyeY = hpy + dy * eyeOffsetForward + py * eyeOffsetSide;

  const rightEyeX = hpx + dx * eyeOffsetForward - px * eyeOffsetSide;
  const rightEyeY = hpy + dy * eyeOffsetForward - py * eyeOffsetSide;

  if (isBlinking) {
    // Eyelids shut for gentle idle blink
    return (
      <g className="snake-eyes-blinking select-none pointer-events-none">
        <line
          x1={leftEyeX - px * 2.2}
          y1={leftEyeY - py * 2.2}
          x2={leftEyeX + px * 2.2}
          y2={leftEyeY + py * 2.2}
          stroke="#000000"
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <line
          x1={rightEyeX - px * 2.2}
          y1={rightEyeY - py * 2.2}
          x2={rightEyeX + px * 2.2}
          y2={rightEyeY + py * 2.2}
          stroke="#000000"
          strokeWidth={1.8}
          strokeLinecap="round"
        />
      </g>
    );
  }

  return (
    <g className="snake-eyes select-none pointer-events-none">
      {/* Eye Sockets */}
      <circle cx={leftEyeX} cy={leftEyeY} r={eyeRadius + 0.9} fill="#020305" />
      <circle cx={rightEyeX} cy={rightEyeY} r={eyeRadius + 0.9} fill="#020305" />

      {/* Glowing Iris on black scales */}
      <circle cx={leftEyeX} cy={leftEyeY} r={eyeRadius} fill={isAngry ? '#ef4444' : palette.eye} />
      <circle cx={rightEyeX} cy={rightEyeY} r={eyeRadius} fill={isAngry ? '#ef4444' : palette.eye} />

      {/* Vertical Reptilian Pupil Slits */}
      <line
        x1={leftEyeX - dx * 1.6}
        y1={leftEyeY - dy * 1.6}
        x2={leftEyeX + dx * 1.6}
        y2={leftEyeY + dy * 1.6}
        stroke="#000000"
        strokeWidth={1.3}
        strokeLinecap="round"
      />
      <line
        x1={rightEyeX - dx * 1.6}
        y1={rightEyeY - dy * 1.6}
        x2={rightEyeX + dx * 1.6}
        y2={rightEyeY + dy * 1.6}
        stroke="#000000"
        strokeWidth={1.3}
        strokeLinecap="round"
      />

      {/* Eye Glimmer */}
      <circle cx={leftEyeX - px * 0.7 - dx * 0.7} cy={leftEyeY - py * 0.7 - dy * 0.7} r={0.7} fill="#ffffff" />
      <circle cx={rightEyeX - px * 0.7 - dx * 0.7} cy={rightEyeY - py * 0.7 - dy * 0.7} r={0.7} fill="#ffffff" />
    </g>
  );
}

/**
 * Render cute squinting "ouch" eyes (> <) during recoil
 */
export function renderSquintingOuchEyes(
  hpx: number,
  hpy: number,
  dx: number,
  dy: number,
  cellSize: number,
  headScale: number = 1.0
) {
  const px = -dy;
  const py = dx;
  const eyeOffsetForward = 0.20 * cellSize * headScale;
  const eyeOffsetSide = 0.18 * cellSize * headScale;

  const leftEyeX = hpx + dx * eyeOffsetForward + px * eyeOffsetSide;
  const leftEyeY = hpy + dy * eyeOffsetForward + py * eyeOffsetSide;

  const rightEyeX = hpx + dx * eyeOffsetForward - px * eyeOffsetSide;
  const rightEyeY = hpy + dy * eyeOffsetForward - py * eyeOffsetSide;

  const d = 2.4 * Math.min(1.2, headScale);

  return (
    <g className="snake-eyes-ouch select-none pointer-events-none">
      {/* Left eye: > */}
      <polyline
        points={`${leftEyeX - dx * d - px * d},${leftEyeY - dy * d - py * d} ${leftEyeX + dx * d},${leftEyeY + dy * d} ${leftEyeX - dx * d + px * d},${leftEyeY - dy * d + py * d}`}
        fill="none"
        stroke="#facc15"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right eye: < */}
      <polyline
        points={`${rightEyeX - dx * d + px * d},${rightEyeY - dy * d + py * d} ${rightEyeX + dx * d},${rightEyeY + dy * d} ${rightEyeX - dx * d - px * d},${rightEyeY - dy * d - py * d}`}
        fill="none"
        stroke="#facc15"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

/**
 * Render Snake Forked Tongue flicking forward
 */
export function renderSnakeTongue(
  hpx: number,
  hpy: number,
  dx: number,
  dy: number,
  cellSize: number,
  headScale: number = 1.0,
  isBiting: boolean = false
) {
  const px = -dy;
  const py = dx;
  const startX = hpx + dx * (0.52 * cellSize * headScale);
  const startY = hpy + dy * (0.52 * cellSize * headScale);

  const length = (isBiting ? 0.38 : 0.28) * cellSize * headScale;
  const forkLen = 0.12 * cellSize * headScale;
  const forkSpread = 0.08 * cellSize * headScale;

  const stemEndX = startX + dx * length;
  const stemEndY = startY + dy * length;

  const fork1X = stemEndX + dx * forkLen + px * forkSpread;
  const fork1Y = stemEndY + dy * forkLen + py * forkSpread;

  const fork2X = stemEndX + dx * forkLen - px * forkSpread;
  const fork2Y = stemEndY + dy * forkLen - py * forkSpread;

  const tongueD = `M${startX.toFixed(1)},${startY.toFixed(1)} L${stemEndX.toFixed(1)},${stemEndY.toFixed(1)} M${stemEndX.toFixed(1)},${stemEndY.toFixed(1)} L${fork1X.toFixed(1)},${fork1Y.toFixed(1)} M${stemEndX.toFixed(1)},${stemEndY.toFixed(1)} L${fork2X.toFixed(1)},${fork2Y.toFixed(1)}`;

  return (
    <path
      d={tongueD}
      fill="none"
      stroke="#ef4444"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="snake-tongue select-none pointer-events-none"
    />
  );
}

/**
 * Render Snake Tail at c[0] with subtle rattle beads
 */
export function renderSnakeTail(
  tpx: number,
  tpy: number,
  dx: number,
  dy: number,
  cellSize: number,
  palette: typeof BLACK_SNAKE_PALETTES[0],
  isHeavy: boolean = false
) {
  const rx = -dx;
  const ry = -dy;
  const scale = isHeavy ? 1.25 : 1.0;
  const r1 = cellSize * 0.16 * scale;
  const r2 = cellSize * 0.12 * scale;
  const r3 = cellSize * 0.08 * scale;

  const b1x = tpx + rx * 0.12 * cellSize;
  const b1y = tpy + ry * 0.12 * cellSize;

  const b2x = tpx + rx * 0.26 * cellSize;
  const b2y = tpy + ry * 0.26 * cellSize;

  const b3x = tpx + rx * 0.38 * cellSize;
  const b3y = tpy + ry * 0.38 * cellSize;

  return (
    <g className="snake-tail select-none pointer-events-none opacity-90">
      <circle cx={b1x} cy={b1y} r={r1} fill={palette.light} stroke={palette.dark} strokeWidth={1} />
      <circle cx={b2x} cy={b2y} r={r2} fill={palette.light} stroke={palette.dark} strokeWidth={1} />
      <circle cx={b3x} cy={b3y} r={r3} fill={palette.light} stroke={palette.dark} strokeWidth={1} />
    </g>
  );
}
