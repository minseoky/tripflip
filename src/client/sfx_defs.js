// SFX 합성 정의(데이터). audio.js 가 Web Audio 오실레이터·노이즈·필터·엔벨로프로 재생한다.
// 보이스: { w:'square'|'triangle'|'sawtooth'|'sine'|'noise', f:[시작Hz, 끝Hz], t:시작초, d:길이초, v:음량(0~1),
//          a:어택초, flt:{ type, f:[시작Hz, 끝Hz], q }, vib:{ hz, depth(Hz) } }
// 최상위에서 Web Audio 에 접근하지 않는다(Node 테스트에서 import 가능).

const v = (w, f0, f1, t, d, vol, extra = {}) => ({ w, f: [f0, f1], t, d, v: vol, ...extra });
const noise = (t, d, vol, type, f0, f1, q = 1) => ({ w: 'noise', f: [0, 0], t, d, v: vol, flt: { type, f: [f0, f1], q } });
const arp = (w, freqs, step, d, vol) => freqs.map((f, i) => v(w, f, f, i * step, d, vol));

export const SFX_DEFS = Object.freeze({
  sfx_card_draw: [noise(0, 0.09, 0.35, 'bandpass', 1200, 3200, 1.5), v('triangle', 500, 760, 0.02, 0.06, 0.18)],
  sfx_card_play: [v('square', 320, 140, 0, 0.09, 0.22), noise(0, 0.07, 0.3, 'lowpass', 1800, 300)],
  sfx_card_hover: [v('triangle', 880, 1000, 0, 0.03, 0.14)],
  sfx_link: [v('square', 523, 523, 0, 0.08, 0.2), v('square', 784, 784, 0.08, 0.16, 0.22), v('triangle', 1568, 1568, 0.08, 0.2, 0.08)],
  sfx_expose: [noise(0, 0.28, 0.3, 'highpass', 5000, 700, 0.7), v('sawtooth', 220, 50, 0.22, 0.32, 0.28), noise(0.22, 0.3, 0.4, 'lowpass', 2400, 200)],
  sfx_hit_light: [noise(0, 0.07, 0.4, 'bandpass', 1600, 900, 1.2), v('square', 240, 110, 0, 0.08, 0.2)],
  sfx_hit_heavy: [noise(0, 0.24, 0.55, 'lowpass', 1500, 180), v('sawtooth', 130, 38, 0, 0.26, 0.4), v('square', 90, 40, 0, 0.14, 0.2)],
  sfx_block: [v('square', 720, 940, 0, 0.04, 0.2), v('triangle', 1480, 1400, 0.02, 0.16, 0.18), noise(0, 0.03, 0.2, 'highpass', 3000, 3000)],
  sfx_status_buff: [v('triangle', 440, 880, 0, 0.12, 0.24), v('triangle', 660, 1320, 0.07, 0.14, 0.2)],
  sfx_status_debuff: [v('sawtooth', 420, 140, 0, 0.24, 0.22, { flt: { type: 'lowpass', f: [2400, 500], q: 1 } }), v('square', 210, 90, 0.04, 0.2, 0.1)],
  sfx_poison_tick: [v('sine', 320, 190, 0, 0.07, 0.3), v('sine', 280, 170, 0.07, 0.08, 0.26), noise(0.02, 0.06, 0.1, 'bandpass', 900, 600, 2)],
  sfx_heal: arp('triangle', [523, 659, 784, 1047], 0.07, 0.16, 0.22).concat([v('sine', 2093, 2093, 0.2, 0.2, 0.06)]),
  sfx_enemy_die: [noise(0, 0.34, 0.45, 'lowpass', 1600, 160), v('square', 420, 48, 0, 0.34, 0.22), v('triangle', 210, 40, 0.05, 0.3, 0.2)],
  sfx_player_hurt: [v('sawtooth', 310, 95, 0, 0.22, 0.3, { flt: { type: 'lowpass', f: [3000, 400], q: 1 } }), noise(0, 0.1, 0.35, 'bandpass', 1000, 500)],
  sfx_turn_end: [v('triangle', 392, 392, 0, 0.1, 0.24), v('triangle', 262, 262, 0.1, 0.2, 0.24)],
  sfx_turn_start: [v('triangle', 262, 262, 0, 0.09, 0.22), v('triangle', 392, 392, 0.09, 0.09, 0.22), v('triangle', 523, 523, 0.18, 0.2, 0.24)],
  sfx_energy: [v('sine', 600, 1300, 0, 0.12, 0.26), v('square', 1600, 1600, 0.1, 0.06, 0.08)],
  sfx_gold: [v('square', 988, 988, 0, 0.06, 0.18), v('square', 1319, 1319, 0.06, 0.2, 0.18), v('triangle', 2637, 2637, 0.06, 0.2, 0.06)],
  sfx_relic_get: arp('triangle', [523, 659, 784, 1047, 1319], 0.08, 0.22, 0.22).concat([v('sine', 2093, 3136, 0.3, 0.4, 0.08), v('square', 262, 262, 0, 0.4, 0.06)]),
  sfx_ui_click: [v('square', 620, 330, 0, 0.045, 0.16)],
  sfx_ui_cancel: [v('square', 330, 190, 0, 0.07, 0.16), v('square', 220, 130, 0.05, 0.07, 0.12)],
  sfx_footstep: [noise(0, 0.05, 0.32, 'lowpass', 520, 260, 0.8)],
  sfx_door: [noise(0, 0.3, 0.3, 'lowpass', 380, 220), v('sawtooth', 160, 85, 0, 0.36, 0.1, { vib: { hz: 18, depth: 12 }, flt: { type: 'lowpass', f: [900, 400], q: 4 } })],
  sfx_chest: [v('square', 180, 120, 0, 0.07, 0.2), noise(0, 0.06, 0.25, 'lowpass', 900, 300)].concat(arp('triangle', [659, 784, 988], 0.07, 0.14, 0.18).map((x) => ({ ...x, t: x.t + 0.1 }))),
  sfx_text_tick: [v('square', 1100, 1000, 0, 0.018, 0.09)],
  sfx_madness_burst: [v('sawtooth', 70, 900, 0, 0.5, 0.26, { vib: { hz: 28, depth: 40 } }), noise(0.1, 0.5, 0.3, 'highpass', 800, 4500), v('square', 66, 200, 0, 0.5, 0.12, { detune: 30 })],
  sfx_boss_phase: [v('sawtooth', 110, 52, 0, 0.6, 0.3, { flt: { type: 'lowpass', f: [2000, 250], q: 2 } }), v('square', 220, 104, 0.04, 0.5, 0.12), noise(0.02, 0.45, 0.28, 'lowpass', 1200, 120)],
  sfx_stamp: [noise(0, 0.14, 0.5, 'lowpass', 1100, 150), v('sine', 120, 42, 0, 0.24, 0.5), v('triangle', 230, 120, 0.01, 0.12, 0.2)],
});

export function sfxDuration(def) {
  let end = 0;
  for (const x of def) end = Math.max(end, x.t + x.d);
  return end;
}
