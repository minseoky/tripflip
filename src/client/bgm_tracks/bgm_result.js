// 결과·통계 — 허브의 느린 변주. C 장조 78bpm 스윙, 24소절 ≈ 74초.
import { HUB_A, HUB_B, phr } from './motifs.js';
import { HUB_APROG, HUB_BPROG } from './bgm_hub.js';

export default {
  id: 'bgm_result', title: '결과', bpm: 78, stepsPerBar: 16, swingUnit: 2, swing: 0.25, key: { root: 'C', scale: 'major' },
  form: [
    { name: 'A', bars: 8, prog: ['Cmaj9', 'Am9', 'Dm9', 'G13', 'Em7', 'A7b9', 'Dm7', 'G7'] },
    { name: 'A2', bars: 8, prog: HUB_APROG },
    { name: 'B', bars: 8, prog: HUB_BPROG },
  ],
  fx: { delay: { beats: 0.75, fb: 0.4, damp: 0.5, mix: 0.35 }, reverb: { size: 0.75, damp: 0.5, mix: 0.45 } },
  wobble: { hz: 0.25, depth: 0.0007, flutter: 0.0003 },
  layers: [
    { name: 'pad', kind: 'pad', inst: 'warmpad', center: 60, voices: 4, gain: 0.8, rv: 0.5 },
    { name: 'bass', kind: 'bass', inst: 'sub', center: 41, gain: 0.9, pat: ['R-------f-------', 'R-----t-f-----r-'] },
    { name: 'ep', kind: 'arp', inst: 'ep', rate: 4, shape: 'updown', octs: 2, center: 64, gate: 1.2, sd: 0.3, rv: 0.35, gain: 0.7, in: ['A'] },
    { name: 'comp', kind: 'comp', inst: 'ep', center: 62, voices: 4, gain: 0.7, sd: 0.25, rv: 0.35, strum: 0.015, in: ['A2', 'B'], pat: ['x-------..x-....', '........x-----..'] },
    { name: 'lead_a', kind: 'lead', inst: 'vibes', motifs: { A: HUB_A }, snap: true, center: 72, gain: 0.9, sd: 0.4, rv: 0.45, in: ['A2'], phrase: phr('A', 8) },
    { name: 'lead_b', kind: 'lead', inst: 'vibes', motifs: { B: HUB_B }, snap: true, center: 72, gain: 0.9, sd: 0.4, rv: 0.45, in: ['B'], phrase: phr('B', 8) },
    { name: 'drums', kind: 'drums', in: ['A2', 'B'], gain: 0.55, pat: { softkick: 'o.......o.......', brush: '....x.......x...', hat: 'x...x...x...x...' }, vel: { hat: 0.5, brush: 0.7 } },
    { name: 'sparkle', kind: 'hits', inst: 'sparkle', pat: '....x.......x...', notes: ['1', '3', '5', "1'"], center: 84, prob: 0.5, sd: 0.5, rv: 0.5, gain: 0.5, in: ['A', 'B'] },
  ],
};
