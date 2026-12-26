// 1막 — 둥실한 버섯 펑크. F 도리안 120bpm, 물방울 퍼커션. 36소절 = 72초.
import { ACT1_THEME, phr, every } from './motifs.js';

const body = ['A', 'A2', 'B', 'A3'];
const Aprog = ['Fm9', 'Fm9', 'Bb9', 'Bb9', 'Fm9', 'Fm9', 'Ebmaj7', 'Cm7'];

export default {
  id: 'bgm_act1', title: '1막', bpm: 120, stepsPerBar: 16, key: { root: 'F', scale: 'dorian' },
  form: [
    { name: 'intro', bars: 4, prog: ['Fm9'] },
    { name: 'A', bars: 8, prog: Aprog }, { name: 'A2', bars: 8, prog: Aprog },
    { name: 'B', bars: 8, prog: ['Abmaj7', 'Bb9', 'Gm7', 'Cm7', 'Abmaj7', 'Bb9', 'Cm7', 'C7b9'] },
    { name: 'A3', bars: 8, prog: Aprog },
  ],
  fx: { delay: { beats: 0.75, fb: 0.38, damp: 0.5, mix: 0.35 }, reverb: { size: 0.6, damp: 0.5, mix: 0.3 } },
  wobble: { hz: 0.25, depth: 0.0005, flutter: 0.0002 },
  layers: [
    { name: 'bass', kind: 'bass', inst: 'fbass', center: 42, gain: 0.95, in: body, pat: ['R..r..t.R.o..r.f', 'R.r.....R..r.t.f', 'R..r..t.R.o..r.f', 'R.r..r..R.t.f.p.'] },
    { name: 'bass_i', kind: 'bass', inst: 'sub', center: 42, gain: 0.8, in: ['intro'], pat: 'R-------r-------' },
    { name: 'pad', kind: 'pad', inst: 'warmpad', center: 58, voices: 4, gain: 0.55, rv: 0.4, in: body },
    { name: 'clav', kind: 'comp', inst: 'clav', center: 66, voices: 3, gain: 0.75, sd: 0.2, rv: 0.2, in: body,
      pat: ['..x..x...x.x..x.', '..x...x..x.x...x'] },
    { name: 'bubbles', kind: 'hits', inst: 'bubble', notes: ['1', '3', '5', '6', "1'"], center: 72, pat: 'x...x.x...x..x..', prob: 0.85, sd: 0.5, rv: 0.45, gain: 0.8 },
    { name: 'bubbles_hi', kind: 'hits', inst: 'bubble', notes: ['3', '5', "1'", "3'"], center: 84, pat: '..x.....x..x..x.', prob: 0.6, sd: 0.5, rv: 0.5, gain: 0.55, in: ['A2', 'B', 'A3'] },
    { name: 'marimba', kind: 'lead', inst: 'marimba', motifs: { T: ACT1_THEME }, snap: true, center: 72, sd: 0.35, rv: 0.3, gain: 0.95, in: ['A2', 'A3'], phrase: phr('T', 4) },
    { name: 'marimba_hi', kind: 'lead', inst: 'fmbell', motifs: { T: ACT1_THEME }, snap: true, center: 84, sd: 0.4, rv: 0.4, gain: 0.5, in: ['A3'], phrase: phr('T', 4) },
    { name: 'lead_b', kind: 'lead', inst: 'lead_square', motifs: { T: ACT1_THEME }, snap: true, center: 72, sd: 0.4, rv: 0.3, gain: 0.8, in: ['B'], phrase: phr('T', 4, 2) },
    { name: 'drums', kind: 'drums', in: body, gain: 0.85, fill: { every: 4, pat: { snare: '....o.o.xxxxxxxx' } }, vel: { hat: 0.6, shaker: 0.7, ohat: 0.7 },
      pat: { kick: ['X.....x...x.....', 'X..x..x.....x...'], snare: '....X..o...oX..o', hat: 'XoxoXoxoXoxoXoxo', ohat: '..............x.', shaker: 'oxoxoxoxoxoxoxox', crash: every(8, 'X...............') } },
    { name: 'drums_i', kind: 'drums', in: ['intro'], gain: 0.7, pat: { shaker: 'xoxoxoxoxoxoxoxo', kick: 'X...............', rim: '....x.......x...' } },
  ],
};
