// BGM 악기 프리셋: ctx { f(Hz), dur(게이트 초), vel(0~1) } → 보이스 스펙 배열(t=0 기준). dsp.js 보이스 문법.
const v = (w, f, d, vol, x = {}) => ({ w, f: [f, f], t: 0, d, v: vol, ...x });
const nz = (d, vol, type, f0, f1, q = 1, x = {}) => ({ w: 'noise', f: [0, 0], t: 0, d, v: vol, flt: { type, f: [f0, f1], q }, ...x });
const adsr = (a, d, s, r) => ({ a, d, s, r });
const PARTIALS = [[1, 1], [2.32, 0.62], [4.25, 0.42], [6.63, 0.26]];

export const INSTRUMENTS = {
  // ── 베이스 ──
  sub: ({ f, dur, vel }) => [v('sine', f, dur, 0.3 * vel, { env: adsr(0.008, 0.1, 0.85, 0.08) }), v('triangle', f * 2, dur, 0.14 * vel, { env: adsr(0.005, 0.08, 0.5, 0.06) })],
  fbass: ({ f, dur, vel }) => [
    v('sawtooth', f, dur * 0.9, 0.4 * vel, { env: adsr(0.003, 0.12, 0.45, 0.05), flt: { type: 'lowpass', f: [2600, 260], q: 5, t: 0.11 } }),
    v('sine', f, dur, 0.17 * vel, { env: adsr(0.004, 0.1, 0.8, 0.05) }),
  ],
  acid: ({ f, dur, vel }) => [v('sawtooth', f, dur, 0.42 * vel, { env: adsr(0.003, 0.1, 0.6, 0.04), flt: { type: 'lowpass', f: [3400, 240], q: 9, t: 0.14 }, drive: 1.6 })],
  upright: ({ f, dur, vel }) => [
    v('triangle', f, dur * 1.1 + 0.15, 0.34 * vel, { a: 0.006 }),
    v('sine', f * 2, 0.18, 0.1 * vel, { a: 0.004 }),
    nz(0.025, 0.08 * vel, 'bandpass', 1400, 900, 2),
  ],
  chipbass: ({ f, dur, vel }) => [v('pulse', f, dur, 0.28 * vel, { pw: 0.25, env: adsr(0.004, 0.05, 0.7, 0.04) }), v('triangle', f, dur, 0.2 * vel, { env: adsr(0.004, 0.05, 0.9, 0.04) })],
  rockbass: ({ f, dur, vel }) => [v('sawtooth', f, dur, 0.4 * vel, { env: adsr(0.004, 0.08, 0.7, 0.05), flt: { type: 'lowpass', f: [900, 500], q: 2, t: 0.1 }, drive: 2 }), v('sine', f, dur, 0.14 * vel, { env: adsr(0.004, 0.08, 0.9, 0.05) })],
  organbass: ({ f, dur, vel }) => [v('sine', f, dur, 0.22 * vel, { env: adsr(0.01, 0.05, 1, 0.08) }), v('sine', f * 2, dur, 0.14 * vel, { env: adsr(0.01, 0.05, 1, 0.08) }), v('square', f, dur, 0.1 * vel, { env: adsr(0.01, 0.05, 0.8, 0.08), flt: { type: 'lowpass', f: [500, 500], q: 1 } })],
  // ── 코드·패드 ──
  pad: ({ f, dur, vel }) => [v('sawtooth', f, dur, 0.1 * vel, { uni: [-14, -5, 5, 14], env: adsr(0.7, 0.6, 0.8, 1.0), flt: { type: 'lowpass', f: [500, 1800], q: 1.2, t: dur }, vib: { hz: 0.3, cents: 5 } })],
  warmpad: ({ f, dur, vel }) => [v('triangle', f, dur, 0.18 * vel, { uni: [-9, 9], env: adsr(0.5, 0.5, 0.85, 0.7) }), v('sine', f * 2, dur, 0.04 * vel, { env: adsr(0.6, 0.5, 0.8, 0.7) })],
  choir: ({ f, dur, vel }) => [
    v('sawtooth', f, dur, 0.16 * vel, { uni: [-8, 8], env: adsr(0.3, 0.3, 0.85, 0.5), flt: { type: 'bandpass', f: [760, 760], q: 4 }, vib: { hz: 5.4, cents: 14 } }),
    v('sawtooth', f, dur, 0.1 * vel, { uni: [-8, 8], env: adsr(0.3, 0.3, 0.85, 0.5), flt: { type: 'bandpass', f: [1250, 1250], q: 5 }, vib: { hz: 5.4, cents: 14 } }),
    v('sine', f, dur, 0.1 * vel, { env: adsr(0.3, 0.3, 0.85, 0.5) }),
  ],
  organ: ({ f, dur, vel }) => [
    v('sine', f, dur, 0.18 * vel, { env: adsr(0.01, 0.05, 1, 0.1), vib: { hz: 6, cents: 5 } }),
    v('sine', f * 2, dur, 0.14 * vel, { env: adsr(0.01, 0.05, 1, 0.1), vib: { hz: 6, cents: 5 } }),
    v('sine', f * 3, dur, 0.09 * vel, { env: adsr(0.01, 0.05, 1, 0.1), det: 6 }),
    v('sine', f * 4, dur, 0.06 * vel, { env: adsr(0.01, 0.05, 1, 0.1) }),
    v('sine', f * 0.5, dur, 0.1 * vel, { env: adsr(0.01, 0.05, 1, 0.1) }),
  ],
  ep: ({ f, dur, vel }) => [
    v('sine', f, dur + 0.5, 0.26 * vel, { fm: { r: 1, i: 1.6, decay: 0.35 }, env: adsr(0.004, 0.7, 0.2, 0.3) }),
    v('sine', f * 2, 0.3, 0.05 * vel, { fm: { r: 14, i: 1.2, decay: 0.03 }, env: adsr(0.002, 0.1, 0, 0.1) }),
  ],
  piano: ({ f, dur, vel }) => [
    v('sine', f, dur + 0.4, 0.22 * vel, { fm: { r: 2, i: 2.2, decay: 0.2 }, env: adsr(0.003, 0.9, 0.12, 0.25) }),
    v('triangle', f, dur, 0.1 * vel, { env: adsr(0.003, 0.4, 0.1, 0.2) }),
    nz(0.02, 0.04 * vel, 'bandpass', 2500, 2500, 1),
  ],
  brass: ({ f, dur, vel }) => [v('sawtooth', f, dur, 0.2 * vel, { uni: [-9, 9], env: adsr(0.04, 0.1, 0.85, 0.12), flt: { type: 'lowpass', f: [500, 3200], q: 1.5, t: 0.13 } })],
  stab: ({ f, dur, vel }) => [v('sawtooth', f, dur, 0.18 * vel, { uni: [-7, 7], env: adsr(0.008, 0.08, 0.3, 0.08), flt: { type: 'lowpass', f: [3500, 700], q: 2, t: 0.18 } })],
  clav: ({ f, dur, vel }) => [v('pulse', f, dur, 0.2 * vel, { pw: 0.2, env: adsr(0.002, 0.06, 0.15, 0.05), flt: { type: 'bandpass', f: [2400, 1500], q: 2, t: 0.1 } })],
  guitar: ({ f, dur, vel }) => [v('sawtooth', f, dur, 0.26 * vel, { uni: [-5, 5], drive: 5, env: adsr(0.004, 0.1, 0.7, 0.08), flt: { type: 'lowpass', f: [2400, 1800], q: 1.2 } })],
  glitchstab: ({ f, dur, vel }) => [v('pulse', f, dur, 0.18 * vel, { pw: 0.35, crush: { bits: 4, hold: 3 }, env: adsr(0.002, 0.05, 0.5, 0.03) })],
  fall: ({ f, dur, vel }) => [v('sawtooth', f, dur, 0.15 * vel, { f: [f, f * 0.6], glide: dur, uni: [-12, 12], env: adsr(0.05, 0.3, 0.8, 0.5), flt: { type: 'lowpass', f: [2800, 350], q: 2, t: dur } })],
  // ── 리드·멜로디 ──
  lead_saw: ({ f, dur, vel }) => [v('sawtooth', f, dur, 0.2 * vel, { uni: [-10, 10], env: adsr(0.012, 0.1, 0.7, 0.16), flt: { type: 'lowpass', f: [3200, 2400], q: 1.6 }, vib: { hz: 5.2, cents: 9 } })],
  lead_pulse: ({ f, dur, vel }) => [v('pulse', f, dur, 0.17 * vel, { pw: 0.25, env: adsr(0.005, 0.06, 0.65, 0.08), vib: { hz: 5.8, cents: 7 } })],
  lead_square: ({ f, dur, vel }) => [v('square', f, dur, 0.15 * vel, { env: adsr(0.005, 0.05, 0.7, 0.06) }), v('triangle', f * 2, dur, 0.05 * vel, { env: adsr(0.005, 0.05, 0.5, 0.06) })],
  lead_crush: ({ f, dur, vel }) => [v('pulse', f, dur, 0.16 * vel, { pw: 0.125, crush: { bits: 5, hold: 2 }, det: -18, env: adsr(0.004, 0.05, 0.6, 0.05) }), v('square', f, dur, 0.1 * vel, { crush: { bits: 4, hold: 3 }, det: 24, env: adsr(0.004, 0.05, 0.5, 0.05) })],
  marimba: ({ f, dur, vel }) => [v('sine', f, 0.35, 0.3 * vel, { fm: { r: 4, i: 1.8, decay: 0.05 }, env: adsr(0.002, 0.3, 0, 0.05) })],
  vibes: ({ f, dur, vel }) => [v('sine', f, dur + 0.7, 0.26 * vel, { fm: { r: 4, i: 1.1, decay: 0.3 }, trem: { hz: 5, depth: 0.35 }, env: adsr(0.003, 1.2, 0.1, 0.4) })],
  fmbell: ({ f, dur, vel }) => [v('sine', f, dur + 0.5, 0.24 * vel, { fm: { r: 3.5, i: 2.6, decay: 0.3 }, env: adsr(0.002, 0.8, 0.08, 0.5) }), v('sine', f * 2, 0.6, 0.06 * vel, { env: adsr(0.002, 0.4, 0, 0.3) })],
  sitar: ({ f, dur, vel }) => [
    v('sawtooth', f, dur + 0.25, 0.26 * vel, { glide: 0.05, f: [f * 0.96, f], env: adsr(0.003, 0.5, 0.18, 0.2), flt: { type: 'lowpass', f: [5200, 700], q: 2.5, t: 0.35 } }),
    v('sine', f * 2, 0.25, 0.1 * vel, { fm: { r: 3.01, i: 4, decay: 0.12 }, env: adsr(0.002, 0.2, 0, 0.1) }),
    v('triangle', f * 2, dur, 0.05 * vel, { env: adsr(0.01, 0.2, 0.3, 0.2), det: 3 }),
  ],
  pluck: ({ f, dur, vel }) => [v('sawtooth', f, 0.3, 0.2 * vel, { env: adsr(0.002, 0.22, 0, 0.08), flt: { type: 'lowpass', f: [4000, 500], q: 2, t: 0.2 } })],
  flute: ({ f, dur, vel }) => [v('triangle', f, dur, 0.24 * vel, { env: adsr(0.05, 0.08, 0.8, 0.12), vib: { hz: 5, cents: 14 } }), nz(dur, 0.025 * vel, 'bandpass', f * 2, f * 2, 3, { a: 0.03 })],
  // ── 효과·타악 ──
  bubble: ({ f, vel }) => [{ w: 'sine', f: [f, f * 1.9], t: 0, d: 0.13, v: 0.34 * vel, a: 0.004 }, { w: 'sine', f: [f * 2, f * 3.6], t: 0, d: 0.07, v: 0.08 * vel, a: 0.004 }],
  coin: ({ f, vel }) => PARTIALS.map(([r, a], i) => ({ w: 'sine', f: [f * r, f * r * 0.998], t: 0, d: 0.5 / (1 + i * 0.5), v: 0.14 * a * vel, a: 0.002 })),
  sparkle: ({ f, vel }) => [v('sine', f, 0.6, 0.16 * vel, { fm: { r: 5.1, i: 2, decay: 0.15 }, a: 0.002 })],
  glitch: ({ f, dur, vel }) => [v('pulse', f, Math.min(dur, 0.06), 0.18 * vel, { pw: 0.5, crush: { bits: 3, hold: 5 }, a: 0.001 }), nz(0.03, 0.12 * vel, 'highpass', 5000, 5000, 1, { crush: { bits: 3, hold: 4 } })],
  riser: ({ dur, vel }) => [nz(dur, 0.3 * vel, 'bandpass', 400, 8000, 2.5, { a: dur * 0.9 })],
  // ── 드럼 ──
  kick: ({ vel }) => [{ w: 'sine', f: [160, 44], t: 0, d: 0.3, v: 0.6 * vel, a: 0.002, glide: 0.09 }, nz(0.012, 0.25 * vel, 'lowpass', 3000, 3000)],
  softkick: ({ vel }) => [{ w: 'sine', f: [110, 48], t: 0, d: 0.22, v: 0.4 * vel, a: 0.004, glide: 0.07 }],
  kick808: ({ vel }) => [{ w: 'sine', f: [120, 42], t: 0, d: 0.6, v: 0.6 * vel, a: 0.002, glide: 0.12 }],
  snare: ({ vel }) => [nz(0.2, 0.5 * vel, 'bandpass', 2200, 1600, 0.7), { w: 'triangle', f: [210, 150], t: 0, d: 0.11, v: 0.4 * vel, a: 0.001, glide: 0.08 }],
  rim: ({ vel }) => [{ w: 'square', f: [1700, 1700], t: 0, d: 0.02, v: 0.14 * vel, a: 0.001 }, nz(0.02, 0.2 * vel, 'bandpass', 2800, 2800, 2)],
  clap: ({ vel }) => [0, 0.011, 0.022].map((t) => nz(0.015, 0.3 * vel, 'bandpass', 1500, 1500, 1.2, { t })).concat([nz(0.14, 0.3 * vel, 'bandpass', 1400, 900, 1.2, { t: 0.03 })]),
  brush: ({ vel }) => [nz(0.16, 0.2 * vel, 'bandpass', 5500, 4000, 0.7, { a: 0.04 })],
  hat: ({ vel }) => [nz(0.045, 0.3 * vel, 'highpass', 7500, 7500, 0.8)],
  ohat: ({ vel }) => [nz(0.24, 0.26 * vel, 'highpass', 7000, 7000, 0.8)],
  ride: ({ vel }) => [...PARTIALS.map(([r, a]) => ({ w: 'square', f: [3400 * r * 0.5, 3400 * r * 0.5], t: 0, d: 0.5, v: 0.025 * a * vel, a: 0.001, flt: { type: 'highpass', f: [6000, 6000], q: 1 } })), nz(0.4, 0.07 * vel, 'highpass', 8000, 8000, 0.8)],
  crash: ({ vel }) => [nz(1.6, 0.3 * vel, 'highpass', 5000, 3500, 0.7, { a: 0.004 })],
  tom: ({ f, vel }) => [{ w: 'sine', f: [f, f * 0.55], t: 0, d: 0.28, v: 0.42 * vel, a: 0.002, glide: 0.1 }, nz(0.03, 0.12 * vel, 'bandpass', 1500, 1500, 1)],
  shaker: ({ vel }) => [nz(0.07, 0.2 * vel, 'bandpass', 6500, 6500, 1.5, { a: 0.015 })],
  cowbell: ({ vel }) => [v('square', 540, 0.25, 0.1 * vel, { flt: { type: 'bandpass', f: [900, 900], q: 3 } }), v('square', 810, 0.2, 0.08 * vel, { flt: { type: 'bandpass', f: [900, 900], q: 3 } })],
  conga: ({ f, vel }) => [{ w: 'sine', f: [f * 1.2, f], t: 0, d: 0.18, v: 0.45 * vel, a: 0.002, glide: 0.04 }, nz(0.02, 0.15 * vel, 'bandpass', 2000, 2000, 1)],
  tabla: ({ f, vel }) => [{ w: 'sine', f: [f * 1.5, f], t: 0, d: 0.35, v: 0.4 * vel, a: 0.002, glide: 0.18, fm: { r: 1.5, i: 1.2, decay: 0.1 } }],
  tick: ({ vel }) => [v('square', 2600, 0.012, 0.14 * vel, { a: 0.001 }), nz(0.012, 0.15 * vel, 'highpass', 4000, 4000, 1)],
  woodblock: ({ f, vel }) => [{ w: 'sine', f: [f, f * 0.9], t: 0, d: 0.06, v: 0.3 * vel, a: 0.001 }, nz(0.01, 0.1 * vel, 'bandpass', 3000, 3000, 2)],
};

/** 드럼 악기 이름(피치 없음 취급). */
export const DRUM_NAMES = ['kick', 'softkick', 'kick808', 'snare', 'rim', 'clap', 'brush', 'hat', 'ohat', 'ride', 'crash', 'tom', 'shaker', 'cowbell', 'conga', 'tabla', 'tick', 'woodblock', 'bubble', 'coin', 'sparkle', 'glitch', 'riser'];
