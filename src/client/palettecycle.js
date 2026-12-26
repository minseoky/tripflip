// 계약 §18.4 — ART_BIBLE §6.4 팔레트 사이클링(순수·결정론). 위상은 1/4틱 단위 정수.
import { bustChance } from '../shared/toss.js';
import { DEFAULT_CONSTANTS } from '../shared/constants.js';

export const CYCLE_SPEC = Object.freeze({
  bg_glow: Object.freeze({ ticksPerStep: 10, maxMul: 2 }),
  bg_deep: Object.freeze({ ticksPerStep: 30, maxMul: 2 }),
  rainbow: Object.freeze({ ticksPerStep: 10, maxMul: 1 }),
});

export const STAGE_QUARTERS = Object.freeze([4, 5, 6, 8]);

export function makeCycles(ramps) {
  const out = {};
  for (const [group, spec] of Object.entries(CYCLE_SPEC)) out[group] = { colors: [...ramps.cycle[group]], ...spec };
  return out;
}

export function gaugeStage(trip, safe, K = DEFAULT_CONSTANTS) {
  const p = bustChance(trip, safe, K);
  if (p === 0) return trip > 0 && trip >= safe ? 1 : 0;
  return p <= 40 ? 2 : 3;
}

export const createClock = () => ({ bg_glow: 0, bg_deep: 0, rainbow: 0 });

export function tickClock(clock, cycles, { ticks = 1, stage = 0, reduceFx = false } = {}) {
  const next = { ...clock };
  if (reduceFx) return next;
  for (const group of Object.keys(cycles)) {
    const q = Math.min(STAGE_QUARTERS[stage], 4 * cycles[group].maxMul);
    next[group] = (clock[group] ?? 0) + ticks * q;
  }
  return next;
}

export const cycleStep = (cycle, phase) => Math.floor(phase / (4 * cycle.ticksPerStep)) % cycle.colors.length;

export function cycleLut(cycles, clock, { groups = ['bg_glow', 'bg_deep'], reverse = false, reduceFx = false } = {}) {
  const lut = Array.from({ length: 32 }, (_, i) => i);
  if (reduceFx) return lut;
  for (const g of groups) {
    const cycle = cycles[g];
    const n = cycle.colors.length;
    const s = cycleStep(cycle, clock[g]);
    cycle.colors.forEach((color, p) => {
      if (cycle.colors.indexOf(color) !== p) return; // 첫 등장 위치만
      lut[color] = cycle.colors[(((reverse ? p - s : p + s) % n) + n) % n];
    });
  }
  return lut;
}

export function rainbowIndex(cycles, clock, offset = 0) {
  const c = cycles.rainbow;
  return c.colors[(cycleStep(c, clock.rainbow) + offset) % c.colors.length];
}
