// FX65: 코인별 타격 사운드 합성 정의(HIT_FX §4). sfx_defs.js 가 `...SFX_HIT_DEFS` 로 합친다.
//  길이 ≤ 0.35 s, gain ≤ 1.0(정규화 뒤 피크 ≤ 0.8). 톤 변형은 같은 id 에 semitone/vol 변조, 보이스가 달라지는 6톤만 별도 id.
//  sfx_defs.js 의 보이스 도우미는 비공개라(순환 import 방지) 같은 모양으로 여기 둔다.
const v = (w, f0, f1, t, d, vol, x = {}) => ({ w, f: [f0, f1], t, d, v: vol, ...x });
const nz = (t, d, vol, type, f0, f1, q = 1, x = {}) => ({ w: 'noise', f: [0, 0], t, d, v: vol, flt: { type, f: [f0, f1], q }, ...x });
const PARTIALS = [[1, 1], [2.32, 0.62], [4.25, 0.42], [6.63, 0.26], [9.38, 0.14]];
const ring = (base, t, d, vol, x = {}) => PARTIALS.filter(([r]) => base * r < 14000).map(([r, a], i) => v('sine', base * r, base * r * 0.998, t, d / (1 + i * 0.45), vol * a, x));
const bell = (f, t, d, vol, idx = 3, r = 3.5, x = {}) => v('sine', f, f, t, d, vol, { fm: { r, i: idx, decay: d * 0.4 }, ...x });

export const SFX_HIT_NAMES = Object.freeze([
  'sfx_hit_slash', 'sfx_hit_pierce', 'sfx_hit_blunt', 'sfx_hit_burst', 'sfx_hit_fire', 'sfx_hit_shock', 'sfx_hit_spore', 'sfx_hit_spike',
  'sfx_hit_sonic', 'sfx_hit_echo', 'sfx_hit_mirror', 'sfx_hit_star', 'sfx_hit_jackpot', 'sfx_hit_hex', 'sfx_hit_shadow', 'sfx_hit_chaos', 'sfx_hit_pick',
  // 보이스가 달라지는 톤(HIT_FX §7.2)
  'sfx_hit_pierce_beam', 'sfx_hit_blunt_drum', 'sfx_hit_burst_implode', 'sfx_hit_sonic_clap', 'sfx_hit_sonic_bell', 'sfx_hit_mirror_glass',
]);

const MIRROR = [...ring(2600, 0, 0.2, 0.18), nz(0, 0.06, 0.35, 'highpass', 7000, 7000), v('sine', 3000, 1200, 0, 0.08, 0.12)];
const SONIC_TAIL = v('sine', 110, 100, 0, 0.3, 0.2);

export const SFX_HIT_DEFS = {
  // 슥 — 공기 + 짧은 몸통
  sfx_hit_slash: [nz(0, 0.12, 0.5, 'bandpass', 6000, 1500, 2), v('sawtooth', 1800, 300, 0, 0.08, 0.15, { flt: { type: 'lowpass', f: [6000, 800], q: 2 } }), v('sine', 220, 90, 0.02, 0.07, 0.25)],
  sfx_hit_pierce: [v('square', 2400, 600, 0, 0.05, 0.2), nz(0, 0.04, 0.3, 'highpass', 7000, 7000), v('sine', 900, 200, 0.03, 0.09, 0.25)],
  sfx_hit_pierce_beam: [v('square', 2400, 600, 0, 0.05, 0.2), nz(0, 0.04, 0.3, 'highpass', 7000, 7000), v('sine', 900, 200, 0.03, 0.09, 0.25), v('sawtooth', 1200, 1200, 0, 0.12, 0.1, { fm: { r: 1.5, i: 2 } })],
  // 퍽
  sfx_hit_blunt: [nz(0, 0.12, 0.5, 'lowpass', 1200, 200, 1), v('sine', 120, 45, 0, 0.16, 0.5), v('square', 300, 80, 0, 0.05, 0.15, { crush: { bits: 6, hold: 3 } })],
  sfx_hit_blunt_drum: [nz(0, 0.12, 0.5, 'lowpass', 1200, 200, 1), v('sine', 120, 45, 0, 0.16, 0.5), v('square', 300, 80, 0, 0.05, 0.15, { crush: { bits: 6, hold: 3 } }), v('sine', 80, 60, 0, 0.25, 0.4)],
  // 펑
  sfx_hit_burst: { voices: [nz(0, 0.3, 0.55, 'lowpass', 4000, 150, 1), v('sine', 80, 30, 0, 0.25, 0.45), nz(0.02, 0.08, 0.25, 'highpass', 5000, 3000)], gain: 1.0 },
  // 상승음 0.1 s → 본체(0.1 s 뒤): 총 0.35 s 상한 안
  sfx_hit_burst_implode: { voices: [v('sine', 300, 1200, 0, 0.1, 0.15), nz(0.1, 0.22, 0.55, 'lowpass', 4000, 150, 1), v('sine', 80, 30, 0.1, 0.22, 0.45), nz(0.12, 0.08, 0.25, 'highpass', 5000, 3000)], gain: 1.0 },
  // 화르륵 + 탁탁 4개
  sfx_hit_fire: { voices: [nz(0, 0.3, 0.4, 'bandpass', 900, 2500, 0.8, { a: 0.03 }), v('sine', 160, 60, 0, 0.14, 0.3), ...[0, 1, 2, 3].map((i) => v('square', 3000 + i * 400, 800, 0.03 * i, 0.015, 0.08))], gain: 1.0 },
  // 찌직
  sfx_hit_shock: [v('square', 2800, 2200, 0, 0.06, 0.22, { crush: { bits: 4, hold: 2 } }), nz(0, 0.1, 0.35, 'highpass', 4000, 2000), v('sawtooth', 440, 110, 0, 0.12, 0.18, { vib: { hz: 60, depth: 40 } })],
  // 퍼프
  sfx_hit_spore: [nz(0, 0.22, 0.4, 'lowpass', 1600, 400, 1, { a: 0.04 }), v('sine', 260, 140, 0, 0.18, 0.25, { fm: { r: 0.5, i: 1 } }), v('triangle', 900, 500, 0.04, 0.1, 0.1)],
  // 티딕
  sfx_hit_spike: [v('triangle', 1600, 400, 0, 0.06, 0.2), v('triangle', 1700, 450, 0.025, 0.06, 0.16), v('triangle', 1500, 380, 0.05, 0.06, 0.12), nz(0, 0.05, 0.3, 'highpass', 6000, 6000)],
  // 종
  sfx_hit_sonic: [bell(880, 0, 0.3, 0.25, 3, 2.76), bell(1320, 0.01, 0.25, 0.15, 2, 3.5), SONIC_TAIL],
  sfx_hit_sonic_bell: [bell(1760, 0, 0.3, 0.25, 3, 2.76), bell(2640, 0.01, 0.25, 0.15, 2, 3.5), SONIC_TAIL],
  sfx_hit_sonic_clap: [nz(0, 0.05, 0.4, 'bandpass', 2500, 1200, 1), bell(880, 0.04, 0.26, 0.25, 3, 2.76), bell(1320, 0.05, 0.25, 0.15, 2, 3.5), v('sine', 110, 100, 0.04, 0.26, 0.2)],
  // 탁·탁·탁 — 점점 작게
  sfx_hit_echo: [v('square', 700, 500, 0, 0.06, 0.2), nz(0, 0.04, 0.2, 'bandpass', 2000, 2000, 2), v('square', 700, 500, 0.08, 0.05, 0.12), v('square', 700, 500, 0.16, 0.05, 0.07)],
  // 쨍
  sfx_hit_mirror: MIRROR,
  sfx_hit_mirror_glass: [...MIRROR, nz(0.03, 0.12, 0.3, 'bandpass', 5000, 2500, 1.5)],
  // 띠링
  sfx_hit_star: [v('triangle', 1568, 1568, 0, 0.08, 0.18), v('triangle', 2349, 2349, 0.04, 0.1, 0.15), bell(3136, 0.06, 0.2, 0.1, 2, 2), nz(0, 0.05, 0.2, 'highpass', 8000, 8000)],
  // 금속 짤랑 + 저음
  sfx_hit_jackpot: [...ring(2093, 0, 0.3, 0.2), ...ring(3136, 0.05, 0.3, 0.18), v('square', 523, 523, 0, 0.05, 0.12), v('sine', 90, 60, 0, 0.12, 0.3)],
  // 먹: 기존 status_debuff 계열이지만 짧고 낮다
  sfx_hit_hex: [v('sawtooth', 330, 90, 0, 0.3, 0.25, { flt: { type: 'lowpass', f: [2500, 200], q: 3 }, det: 14 }), v('sine', 70, 40, 0, 0.25, 0.35), nz(0, 0.2, 0.2, 'bandpass', 600, 300, 4)],
  // 먹먹한 툭
  sfx_hit_shadow: [nz(0, 0.25, 0.35, 'lowpass', 700, 120, 1, { a: 0.05 }), v('sine', 140, 50, 0.02, 0.2, 0.4), v('sine', 2000, 400, 0, 0.05, 0.06)],
  // 달그락 + 멈춤
  sfx_hit_chaos: [v('square', 660, 640, 0, 0.03, 0.15), v('square', 990, 960, 0.04, 0.03, 0.15), v('square', 440, 430, 0.08, 0.03, 0.15), nz(0, 0.1, 0.3, 'bandpass', 1500, 4000, 2), v('sine', 150, 70, 0.1, 0.08, 0.3)],
  // 무작위 고르기 큐
  sfx_hit_pick: [v('sine', 1200, 1800, 0, 0.03, 0.12), v('sine', 1500, 2100, 0.05, 0.03, 0.1)],
};
