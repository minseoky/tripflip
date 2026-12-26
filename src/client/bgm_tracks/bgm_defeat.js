// 패배 — 6초, 내려가는 신스 + 테이프 정지(원샷). A 단조 80bpm, 2소절 = 6초(끝 2.4초는 테이프가 멎는다).
const V = [
  '5/4 4/4 3/4 2/4',
  '3/4 1/4 6,/8',
];

export default {
  id: 'bgm_defeat', title: '패배', oneShot: true, tail: 0, bpm: 80, stepsPerBar: 16, key: { root: 'A', scale: 'minor' },
  form: [{ name: 'd', bars: 2, prog: ['Am', 'Fmaj7'] }],
  fx: { delay: { beats: 0.75, fb: 0.4, damp: 0.5, mix: 0.3 }, reverb: { size: 0.7, damp: 0.5, mix: 0.4 } },
  wobble: { hz: 0.8, depth: 0.0006, flutter: 0.0004 },
  tapeStop: { at: 3.4, dur: 2.5 },
  layers: [
    { name: 'fall', kind: 'pad', inst: 'fall', center: 62, voices: 3, gain: 1, rv: 0.4 },
    { name: 'lead', kind: 'lead', inst: 'lead_saw', motifs: { V }, center: 68, gain: 0.9, rv: 0.4, sd: 0.3, phrase: ['V.0', 'V.1'] },
    { name: 'sub', kind: 'bass', inst: 'sub', center: 40, gain: 0.9, pat: 'R---------------' },
    { name: 'tom', kind: 'drums', gain: 0.8, pat: { tom: ['X...............', '................'], kick808: ['X...............', '................'] } },
  ],
};
