// TRIPFLIP SFX 합성 정의(데이터). dsp.js 의 renderVoice 가 같은 스펙으로 렌더한다(브라우저·Node 공용).
// 보이스: { w, f:[Hz,Hz], t, d, v, a, flt, vib, trem, fm:{r,i,decay}, crush, pan, det } — dsp.js 머리말 참조.
// 정의: 보이스 배열 또는 { voices, loop?, gain?, fx?:{delay,reverb}, sd?, rv? }. 최상위에서 Web Audio 에 접근하지 않는다.
import { SFX_NAMES } from '../shared/constants.js';
import { SFX_HIT_DEFS } from './battle/v2/hitfx/sfx_hit_defs.js';

const v = (w, f0, f1, t, d, vol, x = {}) => ({ w, f: [f0, f1], t, d, v: vol, ...x });
const nz = (t, d, vol, type, f0, f1, q = 1, x = {}) => ({ w: 'noise', f: [0, 0], t, d, v: vol, flt: { type, f: [f0, f1], q }, ...x });
const semi = (n) => 2 ** (n / 12);
// 코인 금속음: 비조화 부분음(링). base Hz, 길이, 음량.
const PARTIALS = [[1, 1], [2.32, 0.62], [4.25, 0.42], [6.63, 0.26], [9.38, 0.14]];
const ring = (base, t, d, vol, x = {}) => PARTIALS.filter(([r]) => base * r < 14000).map(([r, a], i) => v('sine', base * r, base * r * 0.998, t, d / (1 + i * 0.45), vol * a, x));
const bell = (f, t, d, vol, idx = 3, r = 3.5, x = {}) => v('sine', f, f, t, d, vol, { fm: { r, i: idx, decay: d * 0.4 }, ...x });
const arp = (fn, notes, step, t0 = 0) => notes.flatMap((f, i) => fn(f, t0 + i * step, i));
const notes = (root, ...st) => st.map((s) => root * semi(s));
const MAJ = [0, 4, 7, 12, 16];

export const SFX_DEFS = {
  // ── 던지기 ──
  sfx_coin_pick: [v('triangle', 700, 1100, 0, 0.05, 0.3), ...ring(1900, 0.01, 0.16, 0.16), nz(0, 0.03, 0.15, 'highpass', 4000, 4000)],
  sfx_coin_whoosh: { voices: [nz(0, 0.42, 0.5, 'bandpass', 500, 3400, 1.8, { a: 0.18 }), v('sawtooth', 160, 640, 0, 0.4, 0.1, { a: 0.2, flt: { type: 'lowpass', f: [600, 3000], q: 2 } })] },
  sfx_coin_spin: { loop: 0.5, voices: [
    v('sine', 1480, 1480, 0, 0.5, 0.25, { fm: { r: 2.5, i: 2.2 }, trem: { hz: 8, depth: 0.7 } }),
    v('sine', 2220, 2220, 0, 0.5, 0.12, { fm: { r: 1.5, i: 1.4 }, trem: { hz: 8, depth: 0.6 } }),
    v('triangle', 740, 740, 0, 0.5, 0.12, { trem: { hz: 4, depth: 0.5 } }),
  ] },
  sfx_coin_tick: [v('sine', 3100, 2800, 0, 0.04, 0.3), v('square', 1550, 1500, 0, 0.012, 0.12)],
  sfx_coin_land: { voices: [nz(0, 0.03, 0.4, 'highpass', 3000, 3000), ...ring(1250, 0, 0.6, 0.3), v('sine', 240, 120, 0, 0.1, 0.35), nz(0, 0.1, 0.25, 'lowpass', 1800, 300)], fx: { reverb: { size: 0.4, mix: 0.5 } }, rv: 0.25 },
  sfx_coin_bounce: [nz(0, 0.02, 0.3, 'highpass', 3500, 3500), ...ring(1700, 0, 0.28, 0.24), v('sine', 300, 180, 0, 0.05, 0.2)],
  sfx_result_heads: { voices: [...ring(1568, 0, 0.5, 0.2), ...ring(2093, 0.1, 0.7, 0.22), bell(3136, 0.1, 0.6, 0.1, 2)], rv: 0.3, fx: { reverb: { size: 0.5, mix: 0.6 } } },
  sfx_result_tails: { voices: [...ring(1175, 0, 0.5, 0.2), ...ring(880, 0.1, 0.8, 0.22), v('sine', 220, 180, 0.1, 0.4, 0.12, { fm: { r: 2, i: 1 } })], rv: 0.3, fx: { reverb: { size: 0.5, mix: 0.6 } } },
  sfx_edge: { voices: [
    nz(0, 0.5, 0.3, 'highpass', 5000, 9000, 0.7, { a: 0.02 }),
    ...arp((f, t) => [bell(f, t, 0.6, 0.18, 4, 7)], notes(1046, 0, 4, 7, 12, 16, 19, 24), 0.05),
    v('sine', 130, 130, 0, 0.9, 0.3, { fm: { r: 2, i: 1.5 } }),
  ], rv: 0.5, sd: 0.3, fx: { delay: { time: 0.11, fb: 0.45, mix: 0.6 }, reverb: { size: 0.8, mix: 0.7 } }, gain: 1.1 },
  sfx_number_pop: [v('sine', 520, 980, 0, 0.07, 0.3), v('triangle', 1040, 1960, 0, 0.05, 0.12)],
  sfx_resonance: { voices: [bell(523, 0, 0.7, 0.28, 2.5, 2), bell(784, 0.02, 0.8, 0.2, 2, 3), v('triangle', 262, 262, 0, 0.5, 0.15, { vib: { hz: 5, cents: 15 } }), nz(0, 0.3, 0.08, 'bandpass', 3000, 6000, 3, { a: 0.1 })], rv: 0.35, fx: { reverb: { size: 0.7, mix: 0.6 } } },
  sfx_flip: [v('sawtooth', 220, 880, 0, 0.12, 0.2, { flt: { type: 'lowpass', f: [800, 5000], q: 4 } }), v('sine', 880, 440, 0.12, 0.18, 0.25, { fm: { r: 3, i: 3, decay: 0.1 } }), nz(0, 0.1, 0.15, 'bandpass', 2000, 6000, 3)],
  sfx_retoss: [...arp((f, t) => [v('square', f, f * 1.5, t, 0.07, 0.15, { flt: { type: 'lowpass', f: [3000, 800], q: 2 } })], notes(330, 0, 7, 12), 0.05), nz(0, 0.2, 0.2, 'bandpass', 800, 4000, 2, { a: 0.08 }), v('sine', 2000, 500, 0.12, 0.2, 0.12)],
  sfx_clone: { voices: [v('sawtooth', 440, 440, 0, 0.35, 0.16, { uni: [-14, 0, 14], flt: { type: 'lowpass', f: [3000, 700], q: 1 } }), v('sawtooth', 659, 659, 0.12, 0.33, 0.14, { uni: [-30, 0, 30], flt: { type: 'lowpass', f: [3000, 700], q: 1 } }), bell(1760, 0, 0.4, 0.08, 2, 1.01)], sd: 0.3, fx: { delay: { time: 0.09, fb: 0.5, mix: 0.7 } } },
  // ── 판정 ──
  sfx_call_hit: [...arp((f, t) => [v('square', f, f, t, 0.1, 0.18), v('triangle', f * 2, f * 2, t, 0.14, 0.08)], notes(659, 0, 7), 0.07), ...ring(2637, 0.07, 0.3, 0.1)],
  sfx_call_miss: [v('sawtooth', 311, 233, 0, 0.14, 0.22, { flt: { type: 'lowpass', f: [2000, 500], q: 2 } }), v('sawtooth', 233, 147, 0.12, 0.3, 0.24, { flt: { type: 'lowpass', f: [1600, 300], q: 2 } }), v('sine', 80, 60, 0.12, 0.3, 0.3)],
  sfx_bust_roll: { voices: [...Array.from({ length: 10 }, (_, i) => v('square', 600 + (i % 2) * 120, 580 + (i % 2) * 120, i * 0.045 * (1 + i * 0.05), 0.03, 0.12 + i * 0.012)), v('sawtooth', 90, 180, 0, 0.5, 0.12, { flt: { type: 'lowpass', f: [300, 1800], q: 3 } })] },
  sfx_safe: [...arp((f, t) => [v('triangle', f, f, t, 0.14, 0.22), bell(f * 2, t, 0.2, 0.05)], notes(523, 0, 4, 7), 0.065)],
  sfx_bust: { voices: [nz(0, 0.5, 0.5, 'lowpass', 3500, 100, 1), v('sawtooth', 200, 36, 0, 0.55, 0.38, { flt: { type: 'lowpass', f: [2500, 120], q: 3 } }), v('square', 150, 40, 0, 0.4, 0.15, { crush: { bits: 5, hold: 6 } }), v('sine', 60, 30, 0, 0.6, 0.45)], gain: 1.1 },
  // Rules v2(C1): 서스펜스 심장박동(착지 직전 20틱 슬로우와 같이) · 대박 정산
  sfx_heartbeat: { voices: [0, 0.17, 0.55, 0.72, 1.1, 1.27].flatMap((t, i) => { const big = i % 2 === 0; return [v('sine', big ? 74 : 62, big ? 40 : 36, t, 0.16, big ? 0.8 : 0.6), nz(t, 0.07, big ? 0.3 : 0.22, 'lowpass', 420, 110, 1)]; }), gain: 1.15 },
  sfx_cashout_big: { voices: [...arp((f, t) => ring(f, t, 0.45, 0.14), [1318, 1568, 1760, 2093, 2349, 2637, 3136, 3520], 0.045), v('square', 988, 988, 0.05, 0.12, 0.1), v('square', 1319, 1319, 0.16, 0.14, 0.11), v('square', 1760, 1760, 0.28, 0.4, 0.13), bell(2637, 0.3, 0.7, 0.12, 3), nz(0, 0.4, 0.12, 'highpass', 5000, 9000, 0.7, { a: 0.05 }), v('sine', 110, 110, 0, 0.5, 0.25, { fm: { r: 2, i: 1.2 } })], rv: 0.3, fx: { reverb: { size: 0.7, mix: 0.5 } }, gain: 1.05 },
  sfx_cashout: { voices: [...arp((f, t) => ring(f, t, 0.35, 0.12), [1568, 1760, 2093, 2349, 2637, 3136], 0.04), v('square', 988, 988, 0.05, 0.1, 0.1), v('square', 1319, 1319, 0.15, 0.3, 0.12)], rv: 0.2, fx: { reverb: { size: 0.5, mix: 0.4 } } },
  sfx_mult_up: [v('square', 440, 440, 0, 0.06, 0.15), v('square', 660, 660, 0.06, 0.06, 0.15), v('square', 880, 880, 0.12, 0.12, 0.17), v('sine', 1760, 3520, 0.1, 0.2, 0.1, { fm: { r: 2, i: 1.5 } })],
  // ── 전투 ──
  sfx_hit_light: [nz(0, 0.07, 0.45, 'bandpass', 2200, 900, 1.2), v('square', 260, 90, 0, 0.08, 0.22), v('sine', 150, 70, 0, 0.07, 0.3)],
  sfx_hit_heavy: { voices: [nz(0, 0.3, 0.6, 'lowpass', 2000, 120), v('sawtooth', 140, 32, 0, 0.32, 0.4), v('sine', 90, 36, 0, 0.28, 0.5), v('square', 520, 60, 0, 0.08, 0.2, { crush: { bits: 6, hold: 3 } })], gain: 1.15 },
  sfx_block: [v('sine', 1480, 1480, 0, 0.35, 0.22, { fm: { r: 2.76, i: 2, decay: 0.08 } }), ...ring(2400, 0, 0.18, 0.15), nz(0, 0.03, 0.3, 'highpass', 5000, 5000), v('square', 180, 120, 0, 0.05, 0.2)],
  sfx_heal: { voices: [...arp((f, t) => [v('triangle', f, f, t, 0.2, 0.18, { vib: { hz: 6, cents: 12 } }), bell(f * 2, t, 0.3, 0.06, 1.5, 2)], notes(523, ...MAJ), 0.06)], rv: 0.3, fx: { reverb: { size: 0.6, mix: 0.5 } } },
  sfx_status_buff: [v('sawtooth', 330, 990, 0, 0.18, 0.14, { flt: { type: 'lowpass', f: [500, 4000], q: 3 } }), v('triangle', 660, 1320, 0.06, 0.2, 0.15), bell(1980, 0.12, 0.3, 0.07, 2, 2)],
  sfx_status_debuff: [v('sawtooth', 440, 120, 0, 0.3, 0.2, { flt: { type: 'lowpass', f: [3500, 250], q: 4 }, det: 12 }), v('square', 233, 110, 0.04, 0.28, 0.1, { crush: { bits: 6, hold: 3 } })],
  sfx_vibe: { voices: [v('sine', 700, 700, 0, 0.55, 0.18, { fm: { r: 1.01, i: 5, decay: 0.3 }, vib: { hz: 14, cents: 80 } }), v('sine', 703, 703, 0, 0.55, 0.15, { fm: { r: 0.99, i: 4 }, vib: { hz: 11, cents: 90 } }), nz(0, 0.5, 0.1, 'bandpass', 1500, 400, 6, { a: 0.1 })], sd: 0.4, fx: { delay: { time: 0.075, fb: 0.55, mix: 0.7 } } },
  sfx_melt_tick: [v('sine', 420, 130, 0, 0.09, 0.3), v('sine', 260, 90, 0.05, 0.08, 0.2), nz(0, 0.04, 0.1, 'bandpass', 900, 500, 3)],
  sfx_enemy_die: { voices: [nz(0, 0.5, 0.4, 'bandpass', 5000, 300, 1.4, { crush: { bits: 5, hold: 2 } }), v('square', 800, 60, 0, 0.45, 0.2, { crush: { bits: 4, hold: 4 } }), ...Array.from({ length: 6 }, (_, i) => v('sine', 1800 - i * 220, 400, 0.04 * i, 0.12, 0.1)), v('sine', 110, 36, 0, 0.4, 0.35)], rv: 0.2, fx: { reverb: { size: 0.4, mix: 0.4 } } },
  sfx_player_hurt: [v('sawtooth', 340, 80, 0, 0.26, 0.3, { flt: { type: 'lowpass', f: [3500, 350], q: 2 }, vib: { hz: 25, depth: 14 } }), nz(0, 0.14, 0.4, 'bandpass', 1400, 400), v('sine', 100, 50, 0, 0.2, 0.35)],
  sfx_turn_start: [v('triangle', 262, 262, 0, 0.09, 0.2), v('triangle', 392, 392, 0.08, 0.09, 0.2), v('triangle', 523, 523, 0.16, 0.22, 0.22), bell(1046, 0.16, 0.3, 0.06, 1.5, 2)],
  sfx_turn_end: [v('triangle', 392, 392, 0, 0.1, 0.2), v('triangle', 262, 262, 0.09, 0.22, 0.22), v('sine', 131, 131, 0.09, 0.26, 0.2)],
  sfx_boss_phase: { voices: [v('sawtooth', 110, 41, 0, 0.9, 0.3, { flt: { type: 'lowpass', f: [3000, 150], q: 3 }, uni: [-20, 0, 20] }), v('sine', 55, 27, 0, 1, 0.5), nz(0, 0.7, 0.35, 'lowpass', 2500, 100), v('square', 440, 55, 0, 0.5, 0.1, { crush: { bits: 4, hold: 5 } }), bell(220, 0.05, 0.8, 0.12, 6, 1.41)], rv: 0.4, fx: { reverb: { size: 0.85, mix: 0.6 } }, gain: 1.15 },
  sfx_summon: { voices: [v('sine', 220, 1760, 0, 0.5, 0.22, { fm: { r: 2, i: 3 }, vib: { hz: 12, depth: 30 } }), nz(0, 0.45, 0.2, 'bandpass', 600, 5000, 2, { a: 0.3 }), ...ring(1320, 0.4, 0.5, 0.15)], rv: 0.3, fx: { reverb: { size: 0.6, mix: 0.5 } } },
  // ── 자원 ──
  sfx_mojo: [v('triangle', 392, 392, 0, 0.1, 0.2), v('triangle', 523, 523, 0.07, 0.1, 0.2), v('triangle', 659, 659, 0.14, 0.16, 0.2), bell(1318, 0.14, 0.3, 0.08, 2, 3)],
  sfx_luck_up: [v('sine', 660, 1320, 0, 0.12, 0.25), v('sine', 990, 1980, 0.06, 0.16, 0.2), bell(2640, 0.12, 0.3, 0.06, 1, 2)],
  sfx_luck_down: [v('sine', 660, 330, 0, 0.16, 0.25), v('sine', 495, 220, 0.06, 0.2, 0.2)],
  sfx_trip_up: { voices: [v('sawtooth', 200, 1200, 0, 0.35, 0.12, { flt: { type: 'lowpass', f: [400, 5000], q: 6 }, vib: { hz: 9, depth: 20 } }), v('sine', 1500, 3000, 0.1, 0.25, 0.12, { fm: { r: 3, i: 2 } })], sd: 0.3, fx: { delay: { time: 0.08, fb: 0.5, mix: 0.6 } } },
  sfx_trip_down: { voices: [v('sawtooth', 1200, 160, 0, 0.35, 0.12, { flt: { type: 'lowpass', f: [5000, 300], q: 6 }, vib: { hz: 9, depth: 20 } }), v('sine', 600, 200, 0, 0.3, 0.14, { fm: { r: 2, i: 2 } })], sd: 0.3, fx: { delay: { time: 0.08, fb: 0.5, mix: 0.6 } } },
  sfx_draw: [nz(0, 0.1, 0.3, 'bandpass', 1500, 4000, 1.6), v('sine', 500, 900, 0.03, 0.06, 0.16)],
  sfx_gold: [...ring(2349, 0, 0.35, 0.16), ...ring(3136, 0.06, 0.5, 0.18)],
  sfx_relic_get: { voices: [...arp((f, t) => [v('triangle', f, f, t, 0.22, 0.17), bell(f * 2, t, 0.35, 0.06, 2, 3)], notes(392, 0, 4, 7, 12, 16, 19), 0.075), v('sine', 4186, 4186, 0.45, 0.6, 0.08, { fm: { r: 2.01, i: 1 } }), v('sawtooth', 196, 196, 0, 0.7, 0.06, { flt: { type: 'lowpass', f: [600, 2200], q: 1 } })], rv: 0.35, fx: { reverb: { size: 0.7, mix: 0.6 } } },
  sfx_item_use: [nz(0, 0.12, 0.25, 'highpass', 3000, 7000), v('sine', 800, 1600, 0.02, 0.1, 0.2), v('triangle', 1200, 600, 0.1, 0.12, 0.15)],
  // ── UI ──
  sfx_ui_click: [v('square', 880, 440, 0, 0.04, 0.2), v('sine', 1760, 1200, 0, 0.03, 0.1)],
  sfx_ui_cancel: [v('square', 440, 220, 0, 0.06, 0.18), v('square', 330, 165, 0.05, 0.08, 0.14)],
  sfx_ui_hover: [v('sine', 1320, 1500, 0, 0.025, 0.12)],
  sfx_text_tick: [v('square', 1500, 1300, 0, 0.014, 0.08, { pw: 0.25 })],
  sfx_node_select: [v('triangle', 392, 523, 0, 0.1, 0.22), v('square', 784, 784, 0.05, 0.12, 0.1), bell(1568, 0.05, 0.22, 0.06, 1.5, 2)],
  sfx_shop_buy: [...ring(2093, 0, 0.3, 0.16), ...ring(2793, 0.05, 0.4, 0.18), v('square', 220, 110, 0, 0.06, 0.2), nz(0, 0.05, 0.15, 'lowpass', 1200, 300)],
  sfx_upgrade: { voices: [...arp((f, t) => [v('square', f, f, t, 0.08, 0.14), v('triangle', f * 2, f * 2, t, 0.1, 0.06)], notes(330, 0, 3, 5, 7, 10, 12, 15, 19), 0.045), ...ring(2637, 0.38, 0.5, 0.12)], rv: 0.25, fx: { reverb: { size: 0.5, mix: 0.4 } } },
  sfx_merge: { voices: [v('sawtooth', 220, 440, 0, 0.3, 0.14, { uni: [-25, 25], flt: { type: 'lowpass', f: [800, 3500], q: 2 } }), v('sawtooth', 330, 440, 0, 0.3, 0.12, { uni: [25, -25], flt: { type: 'lowpass', f: [800, 3500], q: 2 } }), ...ring(1760, 0.3, 0.5, 0.2), v('sine', 110, 55, 0.3, 0.15, 0.3)], rv: 0.2, fx: { reverb: { size: 0.5, mix: 0.4 } } },
  sfx_remove: [nz(0, 0.25, 0.35, 'bandpass', 4000, 300, 1.4, { crush: { bits: 6, hold: 2 } }), v('square', 600, 80, 0, 0.22, 0.15, { crush: { bits: 5, hold: 3 } })],
  sfx_unlock: { voices: [v('square', 262, 262, 0, 0.08, 0.14), v('square', 330, 330, 0.08, 0.08, 0.14), v('square', 392, 392, 0.16, 0.08, 0.14), ...ring(1568, 0.26, 0.7, 0.18), bell(784, 0.26, 0.7, 0.1, 2, 2)], rv: 0.35, fx: { reverb: { size: 0.65, mix: 0.5 } } },
  sfx_achievement: { voices: [...arp((f, t) => [v('square', f, f, t, 0.12, 0.13), v('triangle', f * 2, f * 2, t, 0.16, 0.08)], notes(523, 0, 4, 7, 12), 0.08), ...ring(3136, 0.3, 0.9, 0.16), bell(2093, 0.32, 0.9, 0.1, 2, 3), v('sine', 131, 131, 0, 0.7, 0.2)], rv: 0.35, sd: 0.15, fx: { delay: { time: 0.16, fb: 0.35, mix: 0.4 }, reverb: { size: 0.7, mix: 0.6 } } },
  ...SFX_HIT_DEFS, // FX65: 코인별 타격 사운드(battle/v2/hitfx/sfx_hit_defs.js)
};

/** 정의를 { voices, loop, gain, fx, sd, rv } 로 정규화. */
export function normalizeSfx(def) {
  return Array.isArray(def) ? { voices: def } : def;
}

export function sfxDuration(def) {
  const d = normalizeSfx(def);
  let end = 0;
  for (const x of d.voices) end = Math.max(end, x.t + x.d + (x.env ? x.env.r || 0 : 0));
  const tail = d.fx && d.fx.reverb ? 0.6 : d.fx && d.fx.delay ? 0.5 : 0;
  return d.loop || end + tail;
}

export const SFX_LIST = SFX_NAMES;
