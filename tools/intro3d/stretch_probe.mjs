// ⑥ 변 늘어남 진단: 프레임 f 에서 늘어남 비가 큰 변 상위 N 개의 정점 속성(aTip·aDelay·aLow·길이).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/stretch_probe.mjs 370 [N]
import fs from 'node:fs';
import { solveHand } from '../../assets/intro3d/scene/actors.js';
import { meltDeformJS } from '../../assets/intro3d/scene/hand.js';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
const tl = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const f = +process.argv[2], N = +(process.argv[3] || 8);
const hd = tl.hands.find((h) => h.id === 'R');
const d = solveHand(tl, hd, f).data;
const melt = evalTrack(tl.tracks['hand.melt'], f), dl = evalTrack(tl.tracks['hand.dripLen'], f);
const n = d.pos.length / 3, def = [];
for (let i = 0; i < n; i++) def.push(meltDeformJS([d.pos[3 * i], d.pos[3 * i + 1], d.pos[3 * i + 2]], [d.axis[3 * i], d.axis[3 * i + 1], d.axis[3 * i + 2]], d.tip[i], d.strand[i], d.low[i], d.delay[i], melt, dl));
const L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const P = (i) => [d.pos[3 * i], d.pos[3 * i + 1], d.pos[3 * i + 2]];
const rows = [];
for (let t = 0; t < n; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
  const i = t + a, j = t + b, l0 = L(P(i), P(j)), l1 = L(def[i], def[j]);
  if (l0 > 0.002) rows.push({ ratio: +(l1 / l0).toFixed(1), l0: +(l0 * 1000).toFixed(1), l1: +(l1 * 1000).toFixed(1), tip: [d.tip[i], d.tip[j]].map((x) => +x.toFixed(2)), delay: d.delay[i], low: [d.low[i], d.low[j]].map((x) => +x.toFixed(2)) });
}
rows.sort((x, y) => y.ratio - x.ratio);
console.log(JSON.stringify({ melt, dl, top: rows.slice(0, N) }, null, 0));
