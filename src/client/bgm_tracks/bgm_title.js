// 타이틀 — 느린 사이키델릭 신스, 테이프 워블, 코인 딸랑임 리듬. A 도리안 80bpm, 24소절 = 72초.
import { phr } from './motifs.js';

const L8 = [
  '5/6 r/2 3/4 2/4', '1/8 3/4 5/4', '3/6 5/2 7/4 5/4', '7/8 2/4 4/4',
  '5/4 3/4 5/4 7/4', "1'/8 7/4 5/4", "4/6 6/2 1'/4 2'/4", "5/8 7/4 2'/4",
];
const M8 = [
  "1'/6 7/2 5/4 3/4", '2/4 4/4 5/8', '4/4 1/4 3/4 5/4', '3/8 5/4 7/4',
  '1/4 3/4 5/4 7/4', "7/4 2/4 4/4 1'/4", '5/8 3/4 2/4', '1/12 r/4',
];
const body = ['A', 'B', 'C'];

export default {
  id: 'bgm_title', title: '타이틀', bpm: 80, stepsPerBar: 16, key: { root: 'A', scale: 'dorian' },
  humanize: 0.006,
  form: [
    { name: 'intro', bars: 4, prog: ['Am9', 'Am9', 'Dadd9', 'Dadd9'] },
    { name: 'A', bars: 8, prog: ['Am9', 'Fmaj7', 'Cmaj7', 'Gadd9', 'Am9', 'Fmaj7', 'Dadd9', 'Em7'] },
    { name: 'B', bars: 8, prog: ['Fmaj7', 'Em7', 'Dm9', 'Cmaj7', 'Fmaj7', 'Gadd9', 'Am9', 'Am9'] },
    { name: 'C', bars: 4, prog: ['Am9', 'Fmaj7', 'Dadd9', 'Em7'] },
  ],
  fx: { delay: { beats: 0.75, fb: 0.5, damp: 0.45, mix: 0.5 }, reverb: { size: 0.88, damp: 0.45, mix: 0.55 } },
  wobble: { hz: 0.33, depth: 0.0013, flutter: 0.0005, flutterHz: 5.5 },
  layers: [
    { name: 'pad', kind: 'pad', inst: 'warmpad', center: 60, voices: 4, rv: 0.6, gain: 0.9 },
    { name: 'pad2', kind: 'pad', inst: 'pad', center: 66, voices: 3, rv: 0.5, gain: 0.55, in: body },
    { name: 'sub', kind: 'bass', inst: 'sub', pat: 'R---------------', center: 44, in: ['intro'], gain: 0.8 },
    { name: 'sub2', kind: 'bass', inst: 'sub', pat: ['R-----------f---', 'R---------t-r---'], center: 44, in: body },
    { name: 'arp_i', kind: 'arp', inst: 'fmbell', rate: 4, shape: 'up', octs: 2, center: 70, sd: 0.5, rv: 0.5, gain: 0.7, in: ['intro'] },
    { name: 'arp', kind: 'arp', inst: 'fmbell', rate: 2, shape: 'updown', octs: 2, center: 72, gate: 0.8, sd: 0.55, rv: 0.4, gain: 0.65, in: body },
    { name: 'coins', kind: 'hits', inst: 'coin', pat: 'x..x..x...x.x...', notes: ['1', '3', '5', "1'"], center: 84, prob: 0.85, sd: 0.5, rv: 0.45, gain: 0.55, in: body },
    { name: 'coins_i', kind: 'hits', inst: 'coin', pat: 'x.......x.......', notes: ['1', '5'], center: 84, prob: 1, sd: 0.5, rv: 0.5, gain: 0.5, in: ['intro'] },
    { name: 'lead', kind: 'lead', inst: 'vibes', motifs: { L: L8, M: M8 }, snap: true, center: 72, sd: 0.4, rv: 0.45, gain: 0.8, in: body,
      phrases: { A: phr('L', 8), B: phr('M', 8), C: phr('L', 8).slice(4) } },
    { name: 'lead2', kind: 'lead', inst: 'ep', motifs: { M: M8 }, snap: true, center: 60, rv: 0.3, gain: 0.5, in: ['B'], phrase: phr('M', 8) },
    { name: 'drums', kind: 'drums', in: body, gain: 0.55, vel: { hat: 0.5, shaker: 0.6 },
      pat: { kick: ['X.......x.x.....', 'X...............'], brush: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', shaker: 'o.o.xoo.o.o.xoo.' } },
  ],
};
