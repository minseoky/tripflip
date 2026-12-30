// INTRO2 정적 충돌 가드 — 렌더 전에 450프레임 전수(월드 좌표, 접힘·왜곡 전)로 침투 깊이를 잰다.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/collision_check.mjs [--out out/intro2/collision.json] [--frames 0-449]
// 위반 = 침투 > TOL(0.5 mm). 손가락끼리(같은 손)는 피부 눌림을 감안해 SELF_TOL(1.0 mm).
// 접힘(S3 fold)·방 왜곡은 물체별 뷰 공간 변형이다: 컵·뚜껑·젓가락은 한 메시('ramen')라 같은 가역 변환을 받으므로 상대 침투가 생기지 않는다
// (가역 사상은 교차 여부를 보존). 서로 다른 물체(예: 컵과 책상)가 접힘으로 겹쳐 보이는 것은 의도된 연출이라 여기서 재지 않는다.
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, handVisible, pinchOffset, restOffset } from '../../assets/intro3d/scene/actors.js';
import { ramenShapes, capsule, penCapsuleShape, penCapsuleCapsule, sdBox } from '../../assets/intro3d/scene/collide.js';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { meltDeformJS } from '../../assets/intro3d/scene/hand.js';

const TOL = 0.0005, SELF_TOL = 0.001;
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const out = opt('--out', 'out/intro2/collision.json');
const tl = JSON.parse(fs.readFileSync(opt('--timeline', 'assets/intro3d/timeline.json'), 'utf8'));
const [f0, f1] = opt('--frames', '0-449').split('-').map(Number);

// ---- 정적 형상(room.js 와 같은 수치) ----
const TOP = 0.74;
const DESK = { x0: -1.6, x1: -1.02, z0: -1.65, z1: -0.35, th: 0.03 };
const obb = (name, c, h, m) => { const inv = m.clone().invert(); return { name, sd: (p) => sdBox(p, c, h, inv) }; };
const M4 = (...ms) => ms.reduce((a, b) => a.multiply(b), new THREE.Matrix4());
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const sphere = (name, c, r) => ({ name, sd: (p) => p.distanceTo(c) - r });
const statics = [
  { name: 'desk', sd: (p) => sdBox(p, [(DESK.x0 + DESK.x1) / 2, TOP - DESK.th / 2, (DESK.z0 + DESK.z1) / 2], [(DESK.x1 - DESK.x0) / 2, DESK.th / 2, (DESK.z1 - DESK.z0) / 2]) },
  obb('phone', [0, 0, 0], [0.036, 0.0045, 0.075], M4(T(-1.4, TOP + 0.005, -1.08), new THREE.Matrix4().makeRotationY(0.32))),
  obb('bag', [0, 0.075, 0.004], [0.055, 0.075, 0.016], M4(T(-1.27, TOP + 0.002, -1.18), new THREE.Matrix4().makeRotationY(-0.5), new THREE.Matrix4().makeRotationX(-1.38))),
  sphere('candy_b', new THREE.Vector3(-1.165, TOP + 0.0085, -1.1), 0.0085),
  sphere('candy_c', new THREE.Vector3(-1.29, TOP + 0.026, -1.205), 0.0085),
  { name: 'receipts', sd: (p) => sdBox(p, [-1.42, TOP + 0.007, -0.83], [0.10, 0.007, 0.095]) },
  { name: 'bed', sd: (p) => sdBox(p, [1.1, 0.25, -0.955], [0.48, 0.25, 1.005]) },
  { name: 'floor', sd: (p) => p.y },
  { name: 'wall_left', sd: (p) => p.x + 1.6 },
  { name: 'wall_window', sd: (p) => p.z + 2.0 },
];
const ramen = ramenShapes(TOP);
const ramenSolids = [ramen.cup, ramen.lid];
const candyRest = [-1.205, TOP + 0.0085, -1.035];
const off = pinchOffset(tl, candyRest);
const restOffs = Object.fromEntries(tl.hands.map((hd) => [hd.id, restOffset(tl, hd)]));

function armCaps(st, id) {
  const { W, E, S } = st.fr;
  const fa = W.clone().sub(E).normalize(), ud = E.clone().sub(S).normalize();
  return [
    capsule(`${id}.forearm_skin`, W.clone().sub(fa.clone().multiplyScalar(0.012)), W.clone().sub(fa.clone().multiplyScalar(0.05)), 0.030),
    capsule(`${id}.sleeve`, W.clone().sub(fa.clone().multiplyScalar(0.05)), E, 0.044, 0.049),
    capsule(`${id}.upperarm`, E.clone().sub(ud.clone().multiplyScalar(0.03)), S.clone().add(ud.clone().multiplyScalar(0.07)), 0.052),
  ];
}

const rows = [], viol = [], maxBy = {};
const note = (f, pair, pen, tol = TOL) => {
  const mm = +(pen * 1000).toFixed(3);
  if (!(pair in maxBy) || mm > maxBy[pair].mm) maxBy[pair] = { mm, frame: f };
  if (pen > tol) viol.push({ frame: f, pair, mm });
};
for (let f = f0; f <= f1; f++) {
  const hands = [];
  for (const hd of tl.hands) {
    if (!handVisible(tl, hd, f)) continue;
    const o = hd.id === 'R' && f >= tl.candy.align.range[0] && f <= tl.candy.align.range[1] ? off : restOffs[hd.id];
    const st = solveHand(tl, hd, f, o);
    const fingers = st.caps().map((c) => capsule(`${hd.id}.${c.name}`, c.a, c.b, c.r));
    hands.push({ hd, st, fingers, arm: armCaps(st, hd.id) });
  }
  // 집은 캔디(오른손 R 에 붙음): 손 행렬 상대 변환
  const R = hands.find((h) => h.hd.id === 'R');
  let candy = new THREE.Vector3(...candyRest), held = false;
  if (R && f >= tl.candy.attachFrame && f < tl.candy.hideFrame) {
    const Ha = solveHand(tl, R.hd, tl.candy.attachFrame, off).fr.H;
    candy.applyMatrix4(R.st.fr.H.clone().multiply(Ha.clone().invert())); held = true;
  }
  const candyShape = sphere('candy_pick', candy, 0.0085);
  // ① 젓가락(정적) 대 컵·뚜껑·책상·서로
  for (const c of ramen.chops) {
    for (const sh of [...ramenSolids, statics[0]]) note(f, `${c.name}~${sh.name}`, penCapsuleShape(c, sh).pen);
  }
  note(f, 'chopstick0~chopstick1', penCapsuleCapsule(ramen.chops[0], ramen.chops[1]).pen);
  // ② 손·팔 대 물체(젓가락 포함)
  for (const h of hands) {
    const isMelting = h.hd.melt && evalTrack(tl.tracks['hand.melt'], f) > 0.001;
    for (const c of [...h.fingers, ...h.arm]) {
      for (const sh of [...statics, ...ramenSolids]) note(f, `${c.name}~${sh.name}`, penCapsuleShape(c, sh, 0.001).pen);
      for (const ch of ramen.chops) note(f, `${c.name}~${ch.name}`, penCapsuleCapsule(c, ch).pen);
      if (!held || h.hd.id !== 'R') { if (f < tl.candy.hideFrame) note(f, `${c.name}~candy_pick`, penCapsuleShape(c, candyShape, 0.001).pen); }
      else if (!isMelting) note(f, `${c.name}~candy_pick(held)`, penCapsuleShape(c, candyShape, 0.0005).pen);
    }
    // ③ 같은 손 손가락끼리(이웃 손가락·엄지 대 검지 — 같은 손가락의 이웃 마디는 관절에서 맞닿는 게 정상이라 제외)
    if (!isMelting) {
      for (let i = 0; i < h.fingers.length; i++) for (let j = i + 1; j < h.fingers.length; j++) {
        const a = h.fingers[i], b = h.fingers[j];
        const fa = a.name.replace(/\d+$/, ''), fb = b.name.replace(/\d+$/, '');
        if (fa === fb || a.name.includes('palm') || b.name.includes('palm')) continue;
        note(f, `${a.name}~${b.name}`, penCapsuleCapsule(a, b).pen, SELF_TOL);
      }
    }
  }
  if (hands.length === 2) for (const a of [...hands[0].fingers, ...hands[0].arm]) for (const b of [...hands[1].fingers, ...hands[1].arm]) note(f, `${a.name}~${b.name}`, penCapsuleCapsule(a, b).pen);
  // ④ 놓인 캔디 대 책상
  if (!held) note(f, 'candy_pick~desk', 0.0085 - statics[0].sd(candy));
  // ⑤ 물방울(S3): main.js 와 같은 식으로 위치를 내고, 바닥·책상·침대 아래로 보이면 위반(바닥 닿으면 숨김)
  if (R && R.hd.melt) {
    tl.drips.forEach((dp, i) => {
      if (f < dp.frame - dp.grow) return;
      const tf = Math.min(f, dp.frame);
      const hs = solveHand(tl, R.hd, tf, null).data.tipInfos[dp.finger];
      const melt = evalTrack(tl.tracks['hand.melt'], tf), dl = evalTrack(tl.tracks['hand.dripLen'], tf);
      const p = meltDeformJS([hs.p.x, hs.p.y, hs.p.z], [hs.axis.x, hs.axis.y, hs.axis.z], 1.0, hs.strand, hs.low, tl.melt.delays[dp.finger], melt, dl);
      const age = (f - dp.frame) / tl.meta.fps, s = f < dp.frame ? 1 : 1;
      const y = p[1] - 0.008 * s - (age > 0 ? 0.5 * 9.81 * age * age : 0);
      const visible = y > 0.0062;            // main.js: 바닥에 닿으면 숨김
      if (!visible) return;
      const c = new THREE.Vector3(p[0], y, p[2]);
      for (const sh of statics) note(f, `drop${i}~${sh.name}`, 0.0062 - sh.sd(c));
    });
  }
  rows.push(f);
}
const pairs = Object.entries(maxBy).sort((a, b) => b[1].mm - a[1].mm);
const res = { tol_mm: TOL * 1000, self_tol_mm: SELF_TOL * 1000, frames: [f0, f1], pinch_align_offset_mm: +(off.length() * 1000).toFixed(2),
  violations: viol.length, violation_frames: [...new Set(viol.map((v) => v.frame))], worst: viol.sort((a, b) => b.mm - a.mm).slice(0, 40),
  max_by_pair: Object.fromEntries(pairs.slice(0, 60)), chopsticks: Object.fromEntries(pairs.filter(([k]) => k.includes('chopstick'))) };
fs.writeFileSync(out, JSON.stringify(res, null, 1));
const byPair = {};
for (const v of viol) { const b = (byPair[v.pair] ||= { n: 0, max: 0, frames: [] }); b.n++; b.max = Math.max(b.max, v.mm); if (b.frames.length < 6) b.frames.push(v.frame); }
res.violations_by_pair = byPair;
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ violations: res.violations, frames: res.violation_frames.length, by_pair: byPair, chopsticks: Object.fromEntries(Object.entries(res.chopsticks).slice(0, 8)) }));
process.exitCode = res.violations ? 1 : 0;
