// 하우스 — 카지노 빅밴드가 점점 깨지는 적응형 곡. B♭ 장조 118bpm 스윙, 32소절 ≈ 65초.
// 스테이지 0~3: 0=기본(베이스·브러시·피아노) / 1=+브라스·라이드 / 2=+크러시 리드·룰렛·킥 / 3=+붕괴(글리치·디튠·어택).
// 스템은 스테이지마다 하나, audio.setBgmStage(n) 이 n 이하 스템의 게인을 올린다.
import { phr, every } from './motifs.js';

const MA = [
  'r/2 1/2 3/2 5/2 6/4 5/2 3/2', '6,/4 3/2 5/2 6/4 5/2 3/2', '2/4 4/2 6/2 5/4 4/2 2/2', '5/4 7/2 5/2 3/4 2/2 1/2',
  '3/2 5/2 7/2 5/2 3/8', '6/2 5/2 3/2 2/2 3/4 5/4', '4/6 2/2 1/4 2/4', '3/2 4/2 5/2 7/2 5/8',
];
const MB = [
  '4/6 6/2 1\'/4 7/4', '4/4 4/4 2/4 1/4', '3/4 5/4 6/4 5/4', '6/4 5/4 3/4 2/4',
  '2/4 4/4 6/4 4/4', '5/4 3/4 2/4 5,/4', '3/4 5/2 6/2 6/4 5/2 3/2', '2/4 4/2 6/2 5/4 3/2 1/2',
];
const Aprog = ['Bb6', 'G7', 'Cm7', 'F7', 'Dm7', 'G7', 'Cm7', 'F7'];
const Bprog = ['Ebmaj7', 'Ebm6', 'Bb6', 'G7', 'Cm7', 'F7', 'Bb6@8', 'G7@8', 'Cm7@8', 'F7@8'];
const ALL = ['A', 'A2', 'B', 'A3'];

export default {
  id: 'bgm_house', title: '하우스', bpm: 118, stepsPerBar: 16, swingUnit: 2, swing: 0.3, key: { root: 'Bb', scale: 'major' },
  adaptive: true, stages: 4, rms: 0.15,
  form: [{ name: 'A', bars: 8, prog: Aprog }, { name: 'A2', bars: 8, prog: Aprog }, { name: 'B', bars: 8, prog: Bprog }, { name: 'A3', bars: 8, prog: Aprog }],
  fx: { delay: { beats: 0.75, fb: 0.32, damp: 0.5, mix: 0.3 }, reverb: { size: 0.55, damp: 0.5, mix: 0.3 } },
  wobble: { hz: 0.45, depth: 0.0004, flutter: 0.0002, flutterHz: 6 },
  stageWobble: [0.0003, 0.0006, 0.0016, 0.0035],
  layers: [
    // 스테이지 0
    { name: 'bass', kind: 'bass', stage: 0, inst: 'upright', center: 41, gain: 1, pat: ['R...t...f...s...', 'R...f...t...p...', 'R...t...f...n...', 'R...r...f...t...'] },
    { name: 'piano', kind: 'comp', stage: 0, inst: 'piano', center: 61, voices: 4, gain: 0.85, sd: 0.15, rv: 0.25, strum: 0.01,
      pat: ['x---..x-....x---', '..x-....x---..x-', 'x-----..x-..x---', '..x---x-....x-..'] },
    { name: 'brush', kind: 'drums', stage: 0, gain: 0.7, pat: { hat: '....x.......x...', softkick: 'o...o...o...o...', brush: 'x.x.x.x.x.x.x.x.' }, vel: { hat: 0.7, softkick: 0.7, brush: 0.7 } },
    { name: 'pad0', kind: 'pad', stage: 0, inst: 'warmpad', center: 58, voices: 3, gain: 0.45, rv: 0.4 },
    // 스테이지 1
    { name: 'brass', kind: 'comp', stage: 1, inst: 'brass', center: 60, voices: 4, gain: 0.8, sd: 0.1, rv: 0.25, strum: 0.004,
      pat: ['x.....x...x.....', '..x-..x.....x-..', 'x.....x.x-......', '..x...x...x-x...'] },
    { name: 'horn', kind: 'lead', stage: 1, inst: 'brass', motifs: { A: MA, B: MB }, snap: true, center: 70, gain: 0.8, sd: 0.2, rv: 0.3, in: ['A2', 'A3'], phrase: phr('A', 8) },
    { name: 'horn_b', kind: 'lead', stage: 1, inst: 'brass', motifs: { B: MB }, snap: true, center: 70, gain: 0.8, sd: 0.2, rv: 0.3, in: ['B'], phrase: phr('B', 8) },
    { name: 'ride', kind: 'drums', stage: 1, gain: 0.6, pat: { ride: 'x...x.x.x...x.x.', snare: '......o.....o.o.' }, vel: { ride: 0.55, snare: 0.6 },
      fill: { every: 8, pat: { snare: '...xxx.xxx.xxx.x' } } },
    // 스테이지 2
    { name: 'crushlead', kind: 'lead', stage: 2, inst: 'lead_crush', motifs: { A: MA }, snap: true, center: 82, gain: 0.7, sd: 0.35, rv: 0.3, in: ['A', 'A2', 'A3'], phrase: phr('A', 8) },
    { name: 'crushlead_b', kind: 'lead', stage: 2, inst: 'lead_crush', motifs: { B: MB }, snap: true, center: 82, gain: 0.7, sd: 0.35, rv: 0.3, in: ['B'], phrase: phr('B', 8) },
    { name: 'kick4', kind: 'drums', stage: 2, gain: 0.8, pat: { kick: 'X...X...X...X...', clap: '....x.......x...' }, vel: { kick: 0.9, clap: 0.6 } },
    { name: 'roulette', kind: 'drums', stage: 2, gain: 0.55, pat: { tick: ['x.x.x.x.x.x.x.x.', 'x..x..x..x..x.x.'] } },
    { name: 'vibes', kind: 'arp', stage: 2, inst: 'vibes', rate: 2, shape: 'updown', octs: 2, center: 74, gate: 0.8, sd: 0.4, rv: 0.4, gain: 0.5, in: ['B', 'A3'] },
    // 스테이지 3 — 붕괴
    { name: 'broken_stab', kind: 'comp', stage: 3, inst: 'glitchstab', center: 66, voices: 3, gain: 0.8, sd: 0.4, rv: 0.2, strum: 0.003,
      pat: ['x.x.x.x.x.x.x.xx', 'x..x..x..x..x.x.'] },
    { name: 'glitch', kind: 'hits', stage: 3, inst: 'glitch', pat: 'x.xx.x.x.xx.x.xx', notes: ['1', '3', '5', "1'", '6', "3'"], center: 82, prob: 0.75, sd: 0.4, rv: 0.1, gain: 0.7 },
    { name: 'acid', kind: 'bass', stage: 3, inst: 'acid', center: 41, gain: 0.8, pat: ['R.rRr.R.rRr.R.r.', 'R.rRr.R.rRo.R.rr'] },
    { name: 'wreck', kind: 'drums', stage: 3, gain: 0.75, pat: { kick808: 'X.....x.....X...', snare: '....X.......X..x', ohat: '..x...x...x...x.', crash: every(4, 'X...............') } },
    { name: 'riser', kind: 'hits', stage: 3, inst: 'riser', pat: 'X...............', fromBar: 7, len: 16, pan: 0, rv: 0.3, gain: 0.6 },
    { name: 'dis_pad', kind: 'pad', stage: 3, inst: 'fall', center: 70, voices: 2, gain: 0.55, rv: 0.4 },
  ],
};
