/** Last recorded sample at or before t; -1 before the first sample. */
export function sampleAt(rows, t) {
  let lo = 0, hi = rows.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (rows[mid].t <= t) lo = mid + 1; else hi = mid; }
  return lo - 1;
}
export function frameAt(episode, t) { return episode.frames[Math.max(0, sampleAt(episode.frames, t))]; }
export function stepAt(episode, t) { return episode.steps[sampleAt(episode.steps, t)] ?? null; }
export function chunkAt(episode, step) { return step ? episode.chunks.find(c => c.source === step.source) ?? null : null; }
export function clampTime(t, duration) { return Math.max(0, Math.min(Number.isFinite(t) ? t : 0, duration)); }
/** Magnification of the correction arrows: 20x for LIBERO, one fixed 5x for both ALOHA2 methods (tip corrections are millimeters to 2 cm there). */
export const correctionScale = episode => episode.kind === 'libero' ? 20 : 5;
