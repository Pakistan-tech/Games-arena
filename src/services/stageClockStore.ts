export interface StageClockSnapshot {
  timeLeft: number;
  elapsedSec: number;
  totalStageTime: number;
}

let currentSnapshot: StageClockSnapshot = {
  timeLeft: 75,
  elapsedSec: 0,
  totalStageTime: 75
};

const listeners = new Set<() => void>();

export function subscribeStageClock(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getStageClockSnapshot(): StageClockSnapshot {
  return currentSnapshot;
}

export function setStageClockSnapshot(
  timeLeft: number,
  elapsedSec: number,
  totalStageTime: number
): void {
  if (
    currentSnapshot.timeLeft === timeLeft &&
    currentSnapshot.elapsedSec === elapsedSec &&
    currentSnapshot.totalStageTime === totalStageTime
  ) {
    return;
  }
  currentSnapshot = { timeLeft, elapsedSec, totalStageTime };
  listeners.forEach((l) => l());
}
