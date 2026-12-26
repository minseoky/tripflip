// 막 보스 — 세 막의 테마를 D 단조로 변주해 인용하는 메들리 + 드럼 2배. 140bpm, 40소절 ≈ 69초.
import { ACT1_THEME, ACT2_THEME, ACT3_THEME_44, phr, every } from './motifs.js';

const FIN = [
  "1'/4 7/4 6/4 5/4", "4/4 5/4 6/4 7/4", "1'/2 2'/2 3'/2 2'/2 1'/8", "5/4 3/4 2/4 1/4",
  "6/4 5/4 4/4 3/4", "2/4 4/4 6/4 1'/4", "7/4 5/4 4/4 3/4", "5/16",
];
const FIN_SECS = ['fin'];

export default {
  id: 'bgm_boss', title: '막 보스', bpm: 140, stepsPerBar: 16, key: { root: 'D', scale: 'minor' },
  form: [
    { name: 'intro', bars: 4, prog: ['Dm', 'Dm', 'Bb', 'A'] },
    { name: 'T1', bars: 8, prog: ['Dm', 'Dm', 'Bb', 'Bb', 'Gm', 'Gm', 'A', 'A'] },
    { name: 'T2', bars: 8, prog: ['Dm', 'Eb', 'Dm', 'Eb', 'Gm', 'Eb', 'A', 'A'] },
    { name: 'T3', bars: 8, prog: ['Bb', 'C', 'Dm', 'Dm', 'Bb', 'C', 'A', 'A'] },
    { name: 'fin', bars: 8, prog: ['Dm', 'Bb', 'Gm', 'A'] },
    { name: 'out', bars: 4, prog: ['Dm', 'Dm', 'A', 'Dm'] },
  ],
  fx: { delay: { beats: 0.75, fb: 0.33, damp: 0.5, mix: 0.3 }, reverb: { size: 0.6, damp: 0.5, mix: 0.3 } },
  wobble: { hz: 0.3, depth: 0.0003, flutter: 0.0002 },
  layers: [
    { name: 'bass', kind: 'bass', inst: 'rockbass', center: 40, gain: 0.95, in: ['T1', 'T2', 'T3', 'fin', 'out'], pat: ['RrrRrrRrRrrRrrRr', 'RrrRrrRrRrrRrorR'] },
    { name: 'bass_i', kind: 'bass', inst: 'sub', center: 40, gain: 0.9, in: ['intro'], pat: 'R-------f-------' },
    { name: 'guitar', kind: 'comp', inst: 'guitar', center: 55, voices: 3, strum: 0.005, gain: 0.7, sd: 0.12, rv: 0.15, in: ['T1', 'T2', 'T3', 'fin', 'out'], pat: ['X.xxX.xxX.xxX.xx', 'X.xxX.xxX.xx.xXx'] },
    { name: 'strings', kind: 'pad', inst: 'pad', center: 62, voices: 4, gain: 0.8, rv: 0.4, in: ['intro', 'T2', 'T3', 'fin'] },
    { name: 'brass', kind: 'comp', inst: 'stab', center: 64, voices: 4, gain: 0.75, in: ['fin', 'intro'], pat: ['X--.X--.X-..X...', 'X--.X--.X-......'] },
    { name: 'q1', kind: 'lead', inst: 'lead_saw', motifs: { T: ACT1_THEME }, snap: true, center: 74, gain: 0.95, sd: 0.3, rv: 0.25, in: ['T1'], phrase: phr('T', 4) },
    { name: 'q2', kind: 'lead', inst: 'sitar', motifs: { T: ACT2_THEME }, snap: true, center: 74, gain: 1, sd: 0.3, rv: 0.25, in: ['T2'], phrase: phr('T', 4) },
    { name: 'q2b', kind: 'lead', inst: 'lead_saw', motifs: { T: ACT2_THEME }, snap: true, center: 62, gain: 0.5, rv: 0.3, in: ['T2'], phrase: phr('T', 4) },
    { name: 'q3', kind: 'lead', inst: 'lead_crush', motifs: { T: ACT3_THEME_44 }, snap: true, center: 74, gain: 0.95, sd: 0.3, rv: 0.25, in: ['T3'], phrase: phr('T', 4) },
    { name: 'q3b', kind: 'lead', inst: 'choir', motifs: { T: ACT3_THEME_44 }, snap: true, center: 62, gain: 0.8, rv: 0.5, in: ['T3'], phrase: phr('T', 4) },
    { name: 'fin', kind: 'lead', inst: 'lead_saw', motifs: { F: FIN }, snap: true, center: 74, gain: 1, sd: 0.3, rv: 0.3, in: FIN_SECS, phrase: phr('F', 8) },
    { name: 'fin2', kind: 'lead', inst: 'lead_pulse', motifs: { T: ACT1_THEME }, snap: true, center: 86, gain: 0.5, rv: 0.3, in: FIN_SECS, phrase: phr('T', 4) },
    { name: 'out', kind: 'lead', inst: 'lead_saw', motifs: { T: ACT1_THEME }, center: 74, gain: 0.8, rv: 0.4, sd: 0.3, in: ['out'], phrase: ['T.0', 'T.1', 'T.2', 'T.3'] },
    { name: 'riser', kind: 'hits', inst: 'riser', pat: 'X...............', fromBar: 3, len: 16, prob: 1, pan: 0, in: ['intro'], rv: 0.3, gain: 0.8 },
    { name: 'tom_i', kind: 'drums', in: ['intro'], gain: 0.9, pat: { tom: ['X...x...X...x.x.', 'X.x.x.x.X.x.xxxx'], kick: 'X.......X.......' } },
    { name: 'drums', kind: 'drums', in: ['T1', 'T2', 'T3', 'fin', 'out'], gain: 0.9, vel: { hat: 0.55 },
      fill: { every: 4, pat: { snare: 'x.x.x.xxxxxxxxxx', tom: '........x.x.x.xx' } },
      pat: { kick: ['X.xxX.x.X.xxX.x.', 'X.x.X.xxX.x.X.xx'], snare: '....X..o...oX..o', hat: 'XxxxXxxxXxxxXxxx', ohat: '..x...x...x...x.', crash: every(8, 'X...............') } },
    { name: 'drums_fin', kind: 'drums', in: ['fin'], gain: 0.7, pat: { snare: '..x...x...x...x.', clap: '....X.......X...', ride: 'x.x.x.x.x.x.x.x.' } },
  ],
};
