// 허브(로비) — 라운지 재즈 칩튠 + 룰렛. C 장조 104bpm 스윙, 32소절 ≈ 74초.
import { HUB_A, HUB_B, phr } from './motifs.js';

export const HUB_APROG = ['Dm7', 'G7', 'Cmaj7', 'A7b9', 'Dm7', 'G7', 'Em7@8', 'A7@8', 'Dm7@8', 'G7@8'];
export const HUB_BPROG = ['Fmaj7', 'Fm6', 'Em7', 'A7', 'Dm7', 'G7', 'Cmaj7', 'C6@8', 'G7sus4@8'];

export default {
  id: 'bgm_hub', title: '허브', bpm: 104, stepsPerBar: 16, swingUnit: 2, swing: 0.3, key: { root: 'C', scale: 'major' },
  form: [
    { name: 'A', bars: 8, prog: HUB_APROG }, { name: 'A2', bars: 8, prog: HUB_APROG },
    { name: 'B', bars: 8, prog: HUB_BPROG }, { name: 'A3', bars: 8, prog: HUB_APROG },
  ],
  fx: { delay: { beats: 0.75, fb: 0.3, damp: 0.5, mix: 0.3 }, reverb: { size: 0.5, damp: 0.5, mix: 0.35 } },
  wobble: { hz: 0.2, depth: 0.0004, flutter: 0.0002 },
  layers: [
    { name: 'bass', kind: 'bass', inst: 'chipbass', center: 42, gain: 0.9, pat: ['R...t...f...s...', 'R...f...t...p...', 'R...t...f...n...', 'R...r...f...t...'] },
    { name: 'pad', kind: 'pad', inst: 'warmpad', center: 58, voices: 3, gain: 0.5, rv: 0.4 },
    { name: 'comp', kind: 'comp', inst: 'ep', center: 62, voices: 4, gain: 0.8, sd: 0.2, rv: 0.3, strum: 0.012,
      pat: ['x---..x-....x---', '..x-....x---..x-', 'x-----..x-..x---', '..x---x-....x-..'] },
    { name: 'lead_a', kind: 'lead', inst: 'lead_pulse', motifs: { A: HUB_A }, snap: true, center: 72, in: ['A2', 'A3'], sd: 0.25, rv: 0.25, gain: 0.9, phrase: phr('A', 8) },
    { name: 'lead_b', kind: 'lead', inst: 'lead_pulse', motifs: { B: HUB_B }, snap: true, center: 72, in: ['B'], sd: 0.25, rv: 0.25, gain: 0.9, phrase: phr('B', 8) },
    { name: 'vibes', kind: 'arp', inst: 'vibes', rate: 4, shape: 'updown', octs: 2, center: 70, gate: 0.9, sd: 0.3, rv: 0.4, gain: 0.55, in: ['B'] },
    { name: 'drums', kind: 'drums', gain: 0.7, fill: { every: 8, pat: { brush: '...xxx.xxx.xxx.x' } },
      pat: { ride: 'x...x.x.x...x.x.', hat: '....x.......x...', softkick: 'o...o...o...o...', brush: 'o.....o.....o...' }, vel: { ride: 0.55, hat: 0.7, softkick: 0.8 } },
    { name: 'tick', kind: 'drums', in: ['A2', 'A3'], gain: 0.4, pat: { tick: 'x...x...x...x...' } },
    { name: 'roulette', kind: 'drums', in: ['B'], fromBar: 6, gain: 0.55, pat: { tick: ['xxx.x.x..x..x...', 'x..x...x....x...'] } },
    { name: 'sparkle', kind: 'hits', inst: 'sparkle', in: ['B'], pat: '..x...x...x..x..', notes: ['1', '3', '5', "1'"], center: 84, prob: 0.5, rv: 0.5, sd: 0.4, gain: 0.5 },
  ],
};
