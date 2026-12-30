// 집기 프레임(attachFrame)을 월드에서 푼다: 지문 간격 = 캔디 두께, 지문이 서로를 향함, 정렬 뒤 손가락·손이 책상·봉지·휴대폰을 뚫지 않음,
// 손목 굴곡/편위·회내는 한계의 90% 안. 결과(집기 포즈 + attachFrame 키의 pron/flex/dev)를 출력 → timeline.json 에 옮긴다.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/pinch_world_solve.mjs [iters=2500]
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, pinchOffset } from '../../assets/intro3d/scene/actors.js';
import { capsule, penCapsuleShape, sdBox } from '../../assets/intro3d/scene/collide.js';
import { LIMITS } from '../../assets/intro3d/scene/rig.js';
import { stream } from '../../assets/intro3d/scene/prng.js';

const base = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const iters = +(process.argv[2] || 2500);
const F = base.candy.attachFrame, TOP = 0.74, GAP = 0.017;
const candy = [-1.205, TOP + 0.0085, -1.035];
const pinchIdx = base.handPoses.findIndex((p) => p.name === 'pinch');
const keyAt = (tr, f) => tr.keys.find((k) => k[0] === f);
const desk = { name: 'desk', sd: (p) => sdBox(p, [-1.31, TOP - 0.015, -1.0], [0.29, 0.015, 0.65]) };
const nrm = (S2) => new THREE.Vector3(0, 0, -1).transformDirection(S2);
const L = LIMITS;
function evaluate(x) {
  const tl = structuredClone(base);
  const pf = tl.handPoses[pinchIdx].fingers;
  pf.thumb = x.thumb; pf.index = [...x.index, -3];
  for (const f of ['middle', 'ring', 'pinky']) pf[f] = base.handPoses[pinchIdx].fingers[f].map((v, i) => (i < 3 ? Math.min(v * x.curl, [L.mcp, L.pip, L.dip][i][1] - 2) : v));
  keyAt(tl.tracks['hand.pron'], F)[1] = x.pron; keyAt(tl.tracks['hand.flex'], F)[1] = x.flex; keyAt(tl.tracks['hand.dev'], F)[1] = x.dev;
  const hd = tl.hands.find((h) => h.id === 'R');
  const off = pinchOffset(tl, candy);
  const st = solveHand(tl, hd, F, off);
  let pen = 0, touch = 0;
  const cs = new THREE.Vector3(...candy), ball = { name: 'candy', sd: (p) => p.distanceTo(cs) - 0.0085 };
  for (const c of st.caps()) {
    const cap = capsule(c.name, c.a, c.b, c.r);
    pen = Math.max(pen, penCapsuleShape(cap, desk, 0.001).pen + 0.0004);
    const pc = penCapsuleShape(cap, ball, 0.0005).pen;
    // 엄지·검지 말단은 캔디에 '닿음'(침투 0~0.3 mm), 다른 마디는 떨어져 있어야
    if (c.name === 'thumb2' || c.name === 'index2') touch += ((pc - 0.00015) / 0.0002) ** 2;
    else touch += (Math.max(0, pc + 0.0003) / 0.0002) ** 2;
  }
  const ch = (f) => import.meta && f;
  void ch;
  const gap = st.data.padGap;
  const P = st.data.pads;
  const dir = P.thumb.clone().sub(P.index).normalize();
  // 지문 법선은 손가락 사슬에서 다시 계산
  const { fingerChain } = HC;
  const ti = fingerChain(st.fr.H, 'index', st.spec.pose.index, st.fr.s), tt = fingerChain(st.fr.H, 'thumb', st.spec.pose.thumb, st.fr.s);
  const aim = (1 - nrm(ti.seg[2]).dot(dir)) + (1 + nrm(tt.seg[2]).dot(dir));
  const wr = Math.hypot(x.flex >= 0 ? x.flex / L.wristFlex : x.flex / L.wristExt, x.dev >= 0 ? x.dev / L.wristUlnar : x.dev / L.wristRadial);
  const prior = [[x.thumb[0], 38], [x.thumb[1], 25], [x.thumb[2], 18], [x.thumb[3], 15], [x.index[0], 40], [x.index[1], 45], [x.index[2], 22]].reduce((a, [v, p]) => a + ((v - p) / 20) ** 2, 0);
  const s = touch + 0.2 * ((gap - GAP) / 0.0015) ** 2 +(Math.max(0, pen) / 0.0003) ** 2 + 3 * aim + 0.3 * prior + 40 * Math.max(0, wr - 0.85) ** 2 + ((x.index[2] - 0.6 * x.index[1]) / 30) ** 2 + (off.length() / 0.03) ** 2;
  return { s, gap, pen, aim, wr, off: off.length() };
}
const HC = await import('../../assets/intro3d/scene/hand.js');
const p0 = base.handPoses[pinchIdx].fingers;
let x = { thumb: p0.thumb.slice(), index: p0.index.slice(0, 3), curl: 1.1, pron: keyAt(base.tracks['hand.pron'], F)[1], flex: keyAt(base.tracks['hand.flex'], F)[1], dev: keyAt(base.tracks['hand.dev'], F)[1] };
let best = evaluate(x);
const r = stream(11, 'pw');
const cl = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
for (let it = 0; it < iters; it++) {
  const k = 1 - 0.85 * it / iters;
  const y = {
    thumb: x.thumb.map((v, n) => cl(v + (r() - 0.5) * 10 * k, ...[L.thumbAbd, L.thumbFlex, L.thumbMcp, L.thumbIp][n])),
    index: x.index.map((v, n) => cl(v + (r() - 0.5) * 10 * k, ...[L.mcp, L.pip, L.dip][n])),
    curl: cl(x.curl + (r() - 0.5) * 0.1 * k, 0.9, 1.35),
    pron: cl(x.pron + (r() - 0.5) * 10 * k, -70, 80), flex: cl(x.flex + (r() - 0.5) * 10 * k, -50, 60), dev: cl(x.dev + (r() - 0.5) * 8 * k, -15, 30),
  };
  const e = evaluate(y);
  if (e.s < best.s) { best = e; x = y; }
}
const R1 = (a) => a.map((v) => +v.toFixed(1));
console.log(JSON.stringify({ thumb: R1(x.thumb), index: [...R1(x.index), -3], curl: +x.curl.toFixed(3), pron: +x.pron.toFixed(1), flex: +x.flex.toFixed(1), dev: +x.dev.toFixed(1),
  gap_mm: +(best.gap * 1000).toFixed(2), desk_pen_mm: +(best.pen * 1000).toFixed(2), aim: +best.aim.toFixed(3), wrist_ellipse: +best.wr.toFixed(3), align_mm: +(best.off * 1000).toFixed(1), score: +best.s.toFixed(3),
  others: Object.fromEntries(['middle', 'ring', 'pinky'].map((f) => [f, p0[f].map((v, i) => (i < 3 ? +Math.min(v * x.curl, [L.mcp, L.pip, L.dip][i][1] - 2).toFixed(1) : v))])) }));
