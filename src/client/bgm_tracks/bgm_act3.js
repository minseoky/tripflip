// 3막 — 글리치 성가: 오르간 + 비트 크러시, 7/8(2+2+3). D 하모닉 마이너, 150bpm(4분). 52소절 ≈ 73초.
import { ACT3_THEME, phr, every } from './motifs.js';

const S = 14;
const Aprog = ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Gm', 'Bb', 'A'];
const HOLD = ['5/14', '3/14', '1/14', '7/14'];
const groove = ['A', 'A2', 'B', 'A3', 'A4'];
const chant = ['A2', 'B', 'A3'];

export default {
  id: 'bgm_act3', title: '3막', bpm: 150, stepsPerBar: S, key: { root: 'D', scale: 'harmonicMinor' },
  form: [
    { name: 'intro', bars: 4, prog: ['Dm'] },
    { name: 'A', bars: 8, prog: Aprog }, { name: 'A2', bars: 8, prog: Aprog },
    { name: 'B', bars: 8, prog: ['Gm', 'Dm', 'Bb', 'A7', 'Gm', 'Dm', 'Edim7', 'A7'] },
    { name: 'brk', bars: 8, prog: ['Dm', 'Bb', 'Gm', 'A7'] },
    { name: 'A3', bars: 8, prog: Aprog },
    { name: 'A4', bars: 8, prog: ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Gm', 'Bb', 'Dm'] },
  ],
  fx: { delay: { beats: 0.75, fb: 0.4, damp: 0.4, mix: 0.4 }, reverb: { size: 0.85, damp: 0.4, mix: 0.5 } },
  wobble: { hz: 0.4, depth: 0.0006, flutter: 0.0006, flutterHz: 7 },
  layers: [
    { name: 'organ_i', kind: 'comp', inst: 'organ', center: 56, voices: 3, gain: 0.7, rv: 0.4, in: ['intro'], pat: 'X-------------' },
    { name: 'organ', kind: 'comp', inst: 'organ', center: 58, voices: 4, gain: 0.7, rv: 0.35, in: groove, pat: ['X---x---X-x---', 'X---x---X-----'] },
    { name: 'choir', kind: 'pad', inst: 'choir', center: 62, voices: 3, gain: 0.8, rv: 0.6, in: ['intro', 'A2', 'B', 'A3', 'A4'] },
    { name: 'bass', kind: 'bass', inst: 'organbass', center: 40, gain: 0.9, in: ['A', 'A2', 'A3', 'A4'], pat: ['R.r.R.r.R.r.r.', 'R.r.R.r.R.o.r.'] },
    { name: 'acid', kind: 'bass', inst: 'acid', center: 40, gain: 0.8, in: ['B'], pat: ['R.rRr.R.rRr.R.', 'R.rRr.R.rRo.R.'] },
    { name: 'bass_brk', kind: 'bass', inst: 'sub', center: 40, gain: 0.8, in: ['brk', 'intro'], pat: 'R-------------' },
    { name: 'chant', kind: 'lead', inst: 'lead_crush', motifs: { T: ACT3_THEME }, snap: true, center: 74, gain: 0.85, sd: 0.3, rv: 0.4, in: chant, phrase: phr('T', 4) },
    { name: 'chant_low', kind: 'lead', inst: 'choir', motifs: { T: ACT3_THEME }, snap: true, center: 62, gain: 0.8, rv: 0.6, in: ['B', 'A3'], phrase: phr('T', 4, -2) },
    { name: 'chant_i', kind: 'lead', inst: 'choir', motifs: { T: ACT3_THEME }, snap: true, center: 62, gain: 0.7, rv: 0.6, in: ['A'], phrase: ['-', '-', '-', '-', ...phr('T', 4)] },
    { name: 'hold', kind: 'lead', inst: 'choir', motifs: { H: HOLD }, center: 74, gain: 0.8, rv: 0.6, sd: 0.3, in: ['brk'], phrase: phr('H', 4) },
    { name: 'glitch', kind: 'hits', inst: 'glitch', pat: '..x...x.x...x.', notes: ['1', '3', '5', "1'", '7'], center: 80, prob: 0.7, rv: 0.2, sd: 0.3, gain: 0.6, in: ['A2', 'B', 'A3'] },
    { name: 'glitch_brk', kind: 'hits', inst: 'glitch', pat: 'xxx.x.xx.x.xxx', notes: ['1', '3', '5', "1'", '7', "3'"], center: 76, prob: 0.8, sd: 0.4, gain: 0.7, in: ['brk', 'A4'] },
    { name: 'stutter', kind: 'arp', inst: 'glitchstab', rate: 1, shape: 'random', octs: 2, center: 70, mask: 'x.xx.x.xx.x.xx', gain: 0.5, sd: 0.3, in: ['brk'] },
    { name: 'drums', kind: 'drums', in: groove, gain: 0.85, vel: { hat: 0.6 }, fill: { every: 4, pat: { snare: '....X.....xxxx', tom: '........x.x.x.' } },
      pat: { kick: ['X...x...X.x...', 'X...x...X.....'], snare: '....X.....X...', hat: 'x.x.x.x.x.x.x.', rim: '..........o.o.', crash: every(8, 'X.............', S) } },
    { name: 'drums_brk', kind: 'drums', in: ['brk'], fromBar: 4, gain: 0.7, pat: { kick: 'X.......X.....', snare: '....o.....o.o.' } },
    { name: 'tick_i', kind: 'drums', in: ['intro'], gain: 0.5, pat: { tick: 'x.x.x.x.x.x.x.', woodblock: 'X...x...X.....' } },
  ],
};
