// 계약 §18.3 — ART_BIBLE §10 토스 연출 틱 표의 코드화(순수·결정론, 난수 없음).
// [메모] 계약 본문의 "L = 37 + N" 은 오기: 착지 틱 L = 27 + N (1× 47, 1.5× 39, 2× 35).
import { shadowSize } from './coinrender.js';

export { shadowSize };

export const TOSS_TICKS = 97;
export const BLUR_TICKS = Object.freeze({ 1: 20, 1.5: 12, 2: 8 });
export const DECEL_FRAMES = Object.freeze({
  H: Object.freeze([8, 9, 10, 11, 0]),
  T: Object.freeze([2, 3, 4, 5, 6]),
  E: Object.freeze([6, 7, 8, 9, 12]),
});
export const BLUR_END_FRAME = Object.freeze({ H: 7, T: 1, E: 5 });
export const REST_FRAME = Object.freeze({ H: 0, T: 6, E: 12 });
export const WOBBLE_FRAME = Object.freeze({ H: 11, T: 5 });
export const APEX = 72;
export const TURN_BANNER_TICKS = 20;

const BOUNCE = [2, 4, 6, 8, 6, 4, 2, 0, 2, 3, 2, 1, 0, 1, 0];
const AFTER_LAND = 50;

const mod12 = (n) => ((n % 12) + 12) % 12;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function buildTossTimeline(ev, opts = {}) {
  const { from, to, speed = 1, reduceFx = false, bust = null } = opts;
  const flick = clamp(Number(opts.flick) || 0, 0, 16);
  const N = BLUR_TICKS[speed] ?? BLUR_TICKS[1];
  const L = 27 + N;
  const length = L + AFTER_LAND;
  const face = ev.face;
  const edge = face === 'E';
  const apex = APEX + flick;

  const frames = [];
  for (let t = 0; t < length; t++) {
    let x = to.x;
    let y = to.y;
    let scale = 1;
    let frame = 0;
    let shadow = null;
    if (t <= 6) {
      x = from.x;
      y = t === 0 ? from.y + 2 : from.y + Math.round((2 * (6 - t)) / 6);
      scale = t < 6 ? 1 : 2;
    } else if (t < L) {
      const u = (t - 7) / (L - 7);
      const arc = apex * 4 * u * (1 - u);
      x = Math.round(from.x + (to.x - from.x) * u);
      y = Math.round(from.y + (to.y - from.y) * u - arc);
      scale = 2;
      if (t <= 16) frame = Math.floor((t - 7) / 2);
      else if (t <= 16 + N) {
        const k = reduceFx ? Math.floor((16 + N - t) / 2) : 16 + N - t;
        frame = mod12(BLUR_END_FRAME[face] - k);
      } else frame = DECEL_FRAMES[face][Math.floor((t - 17 - N) / 2)];
      shadow = { x: to.x, y: to.y, ...shadowSize(Math.round(arc)) };
    } else {
      frame = REST_FRAME[face];
      let b = 0;
      if (!edge && t - L <= BOUNCE.length) {
        b = BOUNCE[t - L - 1] ?? 0;
        if (t - L <= 8 && (t - L) % 2 === 1) frame = WOBBLE_FRAME[face];
      }
      y = to.y - b;
      shadow = { x: to.x, y: to.y, ...shadowSize(b) };
    }
    frames.push({ tick: t, x, y, scale, frame, shadow });
  }

  const cues = [];
  const add = (tick, kind, id, extra) => cues.push({ tick, kind, id, ...extra });
  const bustRisk = !!ev.bustRisk;

  add(0, 'sfx', 'sfx_coin_pick');
  add(0, 'ui', 'cursorThrow');
  add(7, 'sfx', 'sfx_coin_whoosh');
  add(7, 'fx', 'fx_coin_trail', { until: L });
  add(17, 'sfx', 'sfx_coin_spin', { duration: N });
  if (bustRisk) {
    add(17 + N, 'screen', 'bgSpeed', { mul: 2, until: L });
    add(17 + N, 'ui', 'tableBand', { color: 'orange_3', until: L });
  }
  if (!edge) {
    add(L, 'sfx', 'sfx_coin_land', { semitones: face === 'H' ? 2 : 0 });
    add(L, 'fx', 'fx_spark', { dx: -12 });
    add(L, 'fx', 'fx_spark', { dx: 12 });
    add(L, 'screen', 'tableFlash', { ticks: 1 });
  }
  add(L, 'ui', 'tripGauge', { value: ev.tripAfter });
  // [FX9] 착지 후 숫자 롤은 실제 판정(bustCheck)이 있을 때만 — 즉시 효과(트립 −·냉정)로 판정이 사라지면 "00/0" 롤 대신 안전
  if (bustRisk && bust) {
    add(L, 'sfx', 'sfx_bust_roll');
    add(L, 'ui', 'bustRoll', { pBust: bust.pBust, ticks: 18 });
  }
  if (edge) {
    add(L + 2, 'fx', 'fx_burst_kaleido');
    if (!reduceFx) {
      add(L + 2, 'screen', 'glitch', { ticks: 8 });
      add(L + 2, 'screen', 'vignette', { color: 'rainbow', ticks: 10 });
    }
    add(L + 2, 'text', 'edge', { text: 'EDGE!' });
    add(L + 2, 'sfx', 'sfx_edge');
  }
  if (ev.streakAt >= 2) {
    add(L + 6, 'fx', 'resonance', { fromIndex: ev.tableIndex - 1, toIndex: ev.tableIndex, n: ev.streakAt });
    add(L + 6, 'sfx', 'sfx_resonance', { step: ev.streakAt });
  }
  add(L + 8, 'ui', 'instant');
  if (!edge) {
    add(L + 9, 'sfx', 'sfx_coin_bounce');
    add(L + 16, 'ui', 'rimHighlight', { ticks: 4 });
    add(L + 16, 'fx', 'fx_ring', { color: face === 'H' ? 'orange' : 'cyan', r0: 8, r1: 24, static: reduceFx });
    add(L + 16, 'sfx', face === 'H' ? 'sfx_result_heads' : 'sfx_result_tails');
  }
  if (bust) {
    if (bust.bust) {
      add(L + 18, 'fx', 'fx_shockwave');
      // 점멸 한도(ART §11.1): 에지의 무지개 비네트와 겹치면 토스당 비네트 1회만
      if (!reduceFx && !edge) add(L + 18, 'screen', 'vignette', { color: 'magenta_1', ticks: 12 });
      add(L + 18, 'ui', 'tableMelt', { ticks: 18 });
      add(L + 18, 'sfx', 'sfx_bust');
    } else {
      add(L + 18, 'text', 'safe', { text: '안전!' });
      add(L + 18, 'sfx', 'sfx_safe');
    }
  } else if (bustRisk) {
    add(L + 18, 'text', 'safe', { text: '안전!' });
    add(L + 18, 'sfx', 'sfx_safe');
  }
  add(L + 19, 'text', 'popup', { rise: 14, ticks: 31 });
  add(L + 19, 'sfx', 'sfx_number_pop');
  if (ev.hit === true) {
    add(L + 19, 'ui', 'goldRim');
    add(L + 19, 'sfx', 'sfx_call_hit');
  } else if (ev.miss) {
    add(L + 19, 'ui', 'greyX');
    add(L + 19, 'sfx', 'sfx_call_miss');
  }

  return { length, land: L, frames, cues };
}

export const nextTossStart = (prevStart, prevTimeline) => prevStart + prevTimeline.land - 1;

export function cashoutTimeline({ coins, mult }) {
  const multTicks = mult >= 13 ? 6 : 0;
  const steps = [];
  for (let i = 0; i < coins; i++) steps.push({ tick: multTicks + 12 * i, index: i });
  return { length: multTicks + 12 * coins, multTicks, steps };
}
