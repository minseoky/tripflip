// INTRO3B C4 봉지 집기 풀이(f582): 책상 봉지의 들린 윗변(책상 위 ≈ 3 cm)을 hold_bag 의 엄지 물갈퀴 판(grip)에 끼우는 오른손 자세.
// 판 틀(bag_held.js gripMatrix: a = 봉지 쪽으로 빠지는 방향, b = 폭, n = 손바닥 → 엄지 쪽)을 봉지 윗변에 맞춘다:
//   a ≈ 봉지 안쪽(−v), n ≈ ∓ 봉지 면 법선(엄지가 뒷면 아래 = 'under' / 앞면 위 = 'over'), 판 중심 = 윗변에서 v 로 inset 만큼 안쪽·두 면 가운데.
// 판을 n 축으로 ψ 만큼 돌리는 것을 허용(비스듬히 집기). 그 손 행렬을 팔(어깨 숙임·pole·회내·굴곡·편위)로 만들 수 있는지 회전 오차로 풀고,
// 손 캡슐 ↔ 책상·휴대폰·컵·영수증·봉투 침투 0, 손 ↔ 봉지 껍질(desk_bag.js) 물갈퀴 부위 1.5 mm·그 밖 0.5 mm 이하.
// 1차 시도(쥔 구김 봉지 전체를 책상 봉지에 겹치게 Horn 정합)는 팔이 만들 수 없는 손 방향(회전 오차 108°)이라 폐기 — 교체는 화면 밖에서(f600).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3b_grab_solve.mjs [iters=16000] [seed=5] [--write]  → tools/intro3d/intro3b_grab.json
import fs from 'node:fs';
import * as THREE from 'three';
import { armFrames, measureArm, limitViolations, LIMITS } from '../../assets/intro3d/scene/rig.js';
import { handCapsules } from '../../assets/intro3d/scene/hand.js';
import { capsule, penCapsuleShape, ramenShapes } from '../../assets/intro3d/scene/collide.js';
import { staticShapes, TOP } from '../../assets/intro3d/scene/statics.js';
import { gripMatrix } from '../../assets/intro3d/scene/bag_held.js';
import { deskBagMatrix, deskBagLocal, deskBagShell, DESK_BAG } from '../../assets/intro3d/scene/desk_bag.js';
import { stream } from '../../assets/intro3d/scene/prng.js';
import { BODY } from '../../assets/intro3d/scene/body.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const iters = +(args[0] || 16000), seed = +(args[1] || 5), write = process.argv.includes('--write');
const tl = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const pose = tl.handPoses.find((p) => p.name === 'hold_bag').fingers;
const L = LIMITS;
const M = deskBagMatrix();
const col = (i) => new THREE.Vector3().setFromMatrixColumn(M, i).normalize();
const U = col(0), V = col(1), N = col(2);
const Ginv = gripMatrix().clone().invert();
const shell = deskBagShell(M);
const obstacles = [...staticShapes({ without: ['bag', 'candy_pick', 'candy_b', 'candy_c', 'bed', 'floor', 'wall_left', 'wall_window'] }), ...(() => { const r = ramenShapes(TOP); return [r.cup, r.lid]; })()];
const WEB = ['thumb0', 'thumb1', 'palm', 'index0'];

function plateTarget(x) {
  const n0 = x.side === 'under' ? N.clone().negate() : N.clone();
  const a = V.clone().negate().applyAxisAngle(n0, x.psi * Math.PI / 180);
  const b = new THREE.Vector3().crossVectors(n0, a);
  const zMid = 0.006 * Math.max(0, x.inset - 0.8) / 0.2;
  const p = new THREE.Vector3(...deskBagLocal(0.5 + x.du, x.inset, 0)).setZ(zMid).applyMatrix4(M);
  const T = new THREE.Matrix4().makeBasis(a, b, n0); T.setPosition(p);
  return T.multiply(Ginv);   // H0 = 판 틀 · G⁻¹
}
const rotErr = (A, B) => { const a = new THREE.Quaternion().setFromRotationMatrix(A), b = new THREE.Quaternion().setFromRotationMatrix(B); return 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180 / Math.PI; };

function evaluate(x, full = false) {
  const H0 = plateTarget(x);
  const W = new THREE.Vector3().setFromMatrixPosition(H0).toArray();
  const fr = armFrames({ handedness: 'right', shoulder: x.S, wrist: W, pole: x.pole, pron: x.pron, flex: x.flex, dev: x.dev });
  const m = measureArm(fr), viol = limitViolations(m, pose);
  const err = rotErr(fr.H, H0);
  let s = (err / 6) ** 2;
  const fl = m.flex >= 0 ? m.flex / L.wristFlex : -m.flex / L.wristExt, dv = m.dev >= 0 ? m.dev / L.wristUlnar : -m.dev / L.wristRadial;
  const ell = Math.hypot(fl, dv);
  s += 80 * Math.max(0, ell - 0.85) ** 2 + 80 * Math.max(0, Math.abs(m.pron) / 85 - 0.9) ** 2 + (viol.length ? 40 : 0);
  let pen = -1, bagWeb = -1, bagOther = -1;
  const caps = handCapsules(fr.H, pose, fr.s).map((c) => capsule(c.name, c.a, c.b, c.r));
  for (const c of caps) {
    for (const o of obstacles) pen = Math.max(pen, penCapsuleShape(c, o, 0.003).pen);
    {
      const pb = penCapsuleShape(c, shell, full ? 0.001 : 0.005).pen;
      if (WEB.some((w) => c.name.startsWith(w))) bagWeb = Math.max(bagWeb, pb); else bagOther = Math.max(bagOther, pb);
    }
  }
  s += (Math.max(0, pen + 0.0004) / 0.0002) ** 2 + (Math.max(0, bagWeb - 0.0015) / 0.0003) ** 2 + (Math.max(0, bagOther - 0.0003) / 0.0002) ** 2;
  s += 0.3 * (new THREE.Vector3(...x.S).distanceTo(new THREE.Vector3(...BODY.shoulderR)) / 0.06) ** 2 + 0.2 * (x.psi / 25) ** 2;
  return { s, err, ell, pen, bagWeb, bagOther, viol, m, W };
}

const r = stream(seed, 'grab2');
const cl = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
let bestAll = null;
for (const side of ['under', 'over']) {
  let x = { side, psi: 0, inset: 0.94, du: 0, S: [-0.785, 1.025, -1.17], pole: [0.3, -0.8, -0.5], pron: 60, flex: 10, dev: 0 };
  // 거친 격자로 시작점
  let best = evaluate(x);
  for (const psi of [-30, -15, 0, 15, 30]) for (const pron of [-60, -20, 20, 50, 80]) for (const flex of [-40, -10, 20, 50]) for (const dev of [-15, 0, 20])
    for (const pole of [[0.3, -0.8, -0.5], [0.8, -0.5, 0], [0, -1, 0], [0.6, -0.3, -0.7]]) {
      const y = { ...x, psi, pron, flex, dev, pole };
      const e = evaluate(y);
      if (e.s < best.s) { best = e; x = y; }
    }
  for (let it = 0; it < iters; it++) {
    const k = 1 - 0.9 * it / iters;
    const y = { ...x,
      psi: cl(x.psi + (r() - 0.5) * 16 * k, -40, 40), inset: cl(x.inset + (r() - 0.5) * 0.03 * k, 0.86, 0.98), du: cl(x.du + (r() - 0.5) * 0.1 * k, -0.25, 0.25),
      S: [cl(x.S[0] + (r() - 0.5) * 0.02 * k, -0.90, -0.72), cl(x.S[1] + (r() - 0.5) * 0.02 * k, 0.96, 1.05), cl(x.S[2] + (r() - 0.5) * 0.02 * k, -1.24, -1.10)],
      pole: (() => { const p = x.pole.map((v) => v + (r() - 0.5) * 0.3 * k); const n = Math.hypot(...p); return p.map((v) => v / n); })(),
      pron: cl(x.pron + (r() - 0.5) * 20 * k, -84, 84), flex: cl(x.flex + (r() - 0.5) * 16 * k, -55, 65), dev: cl(x.dev + (r() - 0.5) * 12 * k, -19, 33) };
    const e = evaluate(y);
    if (e.s < best.s) { best = e; x = y; }
  }
  const fin = evaluate(x, true);
  console.error(side, 'score', fin.s.toFixed(3), 'rotErr', fin.err.toFixed(1), 'pen', (fin.pen * 1000).toFixed(2), 'web', (fin.bagWeb * 1000).toFixed(2), 'other', (fin.bagOther * 1000).toFixed(2), 'ell', fin.ell.toFixed(2));
  if (!bestAll || fin.s < bestAll.fin.s) bestAll = { x, fin };
}
const { x, fin } = bestAll;
const R4 = (a) => (Array.isArray(a) ? a.map((v) => +v.toFixed(4)) : +a.toFixed(2));
const out = { side: x.side, psi: R4(x.psi), inset: +x.inset.toFixed(3), du: +x.du.toFixed(3), wrist: R4(fin.W), shoulder: R4(x.S), pole: R4(x.pole), pron: R4(x.pron), flex: R4(x.flex), dev: R4(x.dev),
  metrics: { rot_err_deg: +fin.err.toFixed(1), wrist_ellipse: +fin.ell.toFixed(3), hand_obstacle_pen_mm: +(fin.pen * 1000).toFixed(2), bag_web_pen_mm: +(fin.bagWeb * 1000).toFixed(2), bag_other_pen_mm: +(fin.bagOther * 1000).toFixed(2), viol: fin.viol, elbow: +fin.m.elbow.toFixed(1), measured: { flex: +fin.m.flex.toFixed(1), dev: +fin.m.dev.toFixed(1), pron: +fin.m.pron.toFixed(1) }, score: +fin.s.toFixed(3) } };
console.log(JSON.stringify(out, null, 1));
if (write) fs.writeFileSync('tools/intro3d/intro3b_grab.json', JSON.stringify(out, null, 1) + '\n');
