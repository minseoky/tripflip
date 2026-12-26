// 승리 — 8초 팡파르 + 코인 쏟아짐(원샷). C 장조 140bpm, 4소절 ≈ 6.9초 + 꼬리 1.5초.
const V = [
  "5,/2 1/2 3/2 5/2 1'/8",
  "6/4 4/2 6/2 7/4 2'/4",
  "3'/4 1'/4 7/4 5/4",
  "1'/12 r/4",
];

export default {
  id: 'bgm_victory', title: '승리', oneShot: true, tail: 1.5, bpm: 140, stepsPerBar: 16, key: { root: 'C', scale: 'major' },
  form: [{ name: 'fan', bars: 4, prog: ['C', 'F@8', 'G@8', 'Am@8', 'G@8', 'C'] }],
  fx: { delay: { beats: 0.75, fb: 0.35, damp: 0.4, mix: 0.3 }, reverb: { size: 0.8, damp: 0.4, mix: 0.6 } },
  layers: [
    { name: 'brass', kind: 'lead', inst: 'brass', motifs: { V }, center: 72, gain: 1, rv: 0.3, sd: 0.1, phrase: ['V.0', 'V.1', 'V.2', 'V.3'] },
    { name: 'brass3', kind: 'lead', inst: 'brass', motifs: { V }, snap: true, center: 72, gain: 0.8, rv: 0.3, phrase: ['V.0-2', 'V.1-2', 'V.2-2', 'V.3-2'] },
    { name: 'brass5', kind: 'lead', inst: 'lead_saw', motifs: { V }, snap: true, center: 60, gain: 0.55, rv: 0.3, phrase: ['V.0-4', 'V.1-4', 'V.2-4', 'V.3-4'] },
    { name: 'stab', kind: 'comp', inst: 'stab', center: 62, voices: 4, gain: 0.7, rv: 0.25, pat: ['X.x.X---X.x.X---', 'X---X---X---X---', 'X---X-----X-X---', 'X---------------'] },
    { name: 'bass', kind: 'bass', inst: 'rockbass', center: 41, gain: 0.9, pat: ['R...r...R.r.r.r.', 'R...r...R...r.r.', 'R...r...R.r.f.r.', 'R---------------'] },
    { name: 'pad_end', kind: 'pad', inst: 'warmpad', center: 62, voices: 4, gain: 0.7, rv: 0.6, fromBar: 3, extend: 6 },
    { name: 'sub', kind: 'bass', inst: 'sub', center: 41, gain: 0.8, pat: 'R---------------' },
    { name: 'drums', kind: 'drums', gain: 0.85, pat: {
      kick: ['X...X...X...X...', 'X...X...X...X...', 'X...X...X...X.xx', 'X...............'],
      snare: ['....X.......X.xx', '....X.......X...', '....X.......xxxx', '................'],
      hat: 'x.x.x.x.x.x.x.x.', crash: ['X...............', '................', '................', 'X...............'], tom: ['................', '................', '..........x.x.xx', '................'] } },
    { name: 'coins', kind: 'hits', inst: 'coin', pat: 'xxxxxxxxxxxxxxxx', notes: ['1', '3', '5', "1'", "3'", "5'"], center: 90, prob: 0.55, sd: 0.4, rv: 0.4, gain: 0.8 },
    { name: 'coins_lo', kind: 'hits', inst: 'coin', pat: 'x.x.x.x.x.x.x.x.', notes: ['1', '5', "1'"], center: 78, prob: 0.6, sd: 0.3, rv: 0.4, gain: 0.65 },
    { name: 'sparkle_fin', kind: 'hits', inst: 'sparkle', fromBar: 3, pat: 'x.x.x.x.x.x.x.x.', notes: ["1'", "3'", "5'", "1''"], center: 90, prob: 0.9, sd: 0.5, rv: 0.5, gain: 0.7 },
  ],
};
