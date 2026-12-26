// 2막 — 사막 사이키델릭 록. E 프리지안 도미넌트, 시타르풍 톱니파, 132bpm. 40소절 ≈ 73초.
import { ACT2_THEME, phr, every } from './motifs.js';

// B 섹션(Am G F E ×2) 시타르 선율: 앞 4소절은 코드 구성음 중심, 뒤 4소절은 8분음표 장식 후 코드 음에 안착
const BM_FIX = [
  '4/4 5/4 6/4 5/4', '5/4 7/4 5/4 4/4', '6/4 4/4 2/4 4/4', '1/4 3/4 5/4 3/4',
  '6/2 5/2 4/2 5/2 6/8', '7/2 5/2 4/2 5/2 7/8', '6/2 4/2 2/2 4/2 6/8', '5/2 3/2 2/2 3/2 1/8',
];
const rock = ['A', 'A2', 'B', 'A3'];
const Aprog = ['E5', 'E5', 'F', 'F', 'E5', 'E5', 'D', 'E5'];

export default {
  id: 'bgm_act2', title: '2막', bpm: 132, stepsPerBar: 16, key: { root: 'E', scale: 'phrygianDominant' },
  form: [
    { name: 'intro', bars: 4, prog: ['E5'] },
    { name: 'A', bars: 8, prog: Aprog }, { name: 'A2', bars: 8, prog: Aprog },
    { name: 'B', bars: 8, prog: ['Am', 'G', 'F', 'E'] },
    { name: 'A3', bars: 8, prog: Aprog },
    { name: 'outro', bars: 4, prog: ['E5'] },
  ],
  fx: { delay: { beats: 0.75, fb: 0.45, damp: 0.4, mix: 0.4 }, reverb: { size: 0.6, damp: 0.5, mix: 0.3 } },
  wobble: { hz: 0.3, depth: 0.0008, flutter: 0.0003 },
  layers: [
    { name: 'tanpura', kind: 'arp', inst: 'pluck', rate: 4, shape: [0, 2, 1, 2], octs: 2, center: 52, gate: 1.8, sd: 0.3, rv: 0.4, gain: 0.7, in: ['intro', 'A', 'outro'] },
    { name: 'drone', kind: 'pad', inst: 'pad', center: 52, voices: 2, rv: 0.5, gain: 0.8, in: ['intro', 'A', 'B', 'outro'] },
    { name: 'bass_drone', kind: 'bass', inst: 'organbass', center: 40, pat: 'R---------------', in: ['intro', 'A', 'outro'], gain: 0.8 },
    { name: 'bass', kind: 'bass', inst: 'rockbass', center: 40, pat: ['R.rrR.rrR.rrR.rr', 'R.rrR.rrR.rr..R.'], in: ['A2', 'B', 'A3'], gain: 0.9 },
    { name: 'guitar', kind: 'comp', inst: 'guitar', center: 56, voices: 3, strum: 0.006, gain: 0.7, in: ['A2', 'A3'], sd: 0.15, rv: 0.15,
      pat: ['X.xxX.xxX.xxX.xx', 'X.xxX.xxX.xx..X.'] },
    { name: 'guitar_b', kind: 'comp', inst: 'guitar', center: 56, voices: 3, strum: 0.01, gain: 0.7, in: ['B'], sd: 0.2, rv: 0.2, pat: 'X---------------' },
    { name: 'sitar', kind: 'lead', inst: 'sitar', motifs: { T: ACT2_THEME }, snap: true, center: 76, sd: 0.4, rv: 0.3, gain: 1, in: ['A2', 'A3'], phrase: phr('T', 4) },
    { name: 'sitar_i', kind: 'lead', inst: 'sitar', motifs: { T: ACT2_THEME }, center: 76, sd: 0.5, rv: 0.5, gain: 0.8, in: ['A'], phrase: ['-', '-', '-', '-', ...phr('T', 4)] },
    { name: 'sitar_b', kind: 'lead', inst: 'sitar', motifs: { B: BM_FIX }, snap: true, center: 76, sd: 0.4, rv: 0.3, gain: 1, in: ['B'], phrase: phr('B', 8) },
    { name: 'lead_o', kind: 'lead', inst: 'lead_saw', motifs: { T: ACT2_THEME }, center: 64, sd: 0.3, rv: 0.4, gain: 0.55, in: ['outro'], phrase: phr('T', 4) },
    { name: 'tabla', kind: 'drums', in: ['intro', 'A', 'outro'], gain: 0.7, pat: { tabla: ['x..o.x..x.o.x...', 'x.o..x.ox...o.x.'], conga: '....o...o...x.o.', shaker: 'oxoxoxoxoxoxoxox' } },
    { name: 'drums', kind: 'drums', in: rock, gain: 0.85, vel: { hat: 0.7, shaker: 0.5, conga: 0.6, tabla: 0.7 },
      fill: { every: 4, pat: { snare: '....X..o..xxxxxx', tom: '..........x.x.x.' } },
      pat: { kick: ['X.....x.X.x.....', 'X.....x.X.x...x.'], snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.', shaker: 'oxoxoxoxoxoxoxox', tabla: '..o...o...o...o.', crash: every(8, 'X...............') } },
  ],
};
