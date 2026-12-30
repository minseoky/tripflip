// INTRO2 정적 충돌 가드 — 렌더 전에 450프레임 전수(월드 좌표, 접힘·왜곡 전)로 침투 깊이를 잰다.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/collision_check.mjs [--out out/intro2/collision.json] [--frames 0-449]
// 위반 = 침투 > TOL(0.5 mm). 손가락끼리(같은 손)는 피부 눌림을 감안해 SELF_TOL(1.0 mm).
// INTRO3A: 정적 형상은 scene/statics.js(봉투 더미·액자 포함), 캔디 여러 알(tl.candies[] — 없으면 tl.candy), 손에 쥔 봉지(bag.held 트랙):
//   봉지 판(grip) ↔ 엄지 근위·중수골·손바닥(BAG_HOLD.contactCaps) = 접촉(침투 ≤ 0.3 mm 허용), 봉지 OBB 전부 ↔ 다른 손가락·왼손 = TOL, 봉지 메시 정점 ↔ 정적 형상 = TOL(쥔 동안 책상 위 봉지는 제외).
// 접힘(S3 fold)·방 왜곡은 물체별 뷰 공간 변형이다: 컵·뚜껑·젓가락은 한 메시('ramen')라 같은 가역 변환을 받으므로 상대 침투가 생기지 않는다
// (가역 사상은 교차 여부를 보존). 서로 다른 물체(예: 컵과 책상)가 접힘으로 겹쳐 보이는 것은 의도된 연출이라 여기서 재지 않는다.
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, handVisible, pinchOffset, restOffset, candyList } from '../../assets/intro3d/scene/actors.js';
import { ramenShapes, capsule, penCapsuleShape, penCapsuleCapsule, sdBox } from '../../assets/intro3d/scene/collide.js';
import { staticShapes, sphere as sphereS, CANDY_REST, CANDY_R } from '../../assets/intro3d/scene/statics.js';
import { heldBagBoxesWorld, buildHeldBag, BAG_HOLD } from '../../assets/intro3d/scene/bag_held.js';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { meltDeformJS } from '../../assets/intro3d/scene/hand.js';

const TOL = 0.0005, SELF_TOL = 0.001, BAG_CONTACT_TOL = BAG_HOLD.contactMax;
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const out = opt('--out', 'out/intro2/collision.json');
const tl = JSON.parse(fs.readFileSync(opt('--timeline', 'assets/intro3d/timeline.json'), 'utf8'));
const [f0, f1] = opt('--frames', '0-449').split('-').map(Number);

// ---- 정적 형상(room.js 와 같은 수치 — 정본 scene/statics.js) ----
const TOP = 0.74;
const sphere = (name, c, r) => ({ name, sd: (p) => p.distanceTo(c) - r });
const statics = staticShapes({ without: ['candy_b', 'candy_c'] });   // 캔디는 아래에서 알마다(집힘·먹음 상태에 따라)
const desk = statics.find((x) => x.name === 'desk');
const ramen = ramenShapes(TOP);
const ramenSolids = [ramen.cup, ramen.lid];
const candies = candyList(tl).map((c) => ({ ...c, rest: CANDY_REST[c.id] }));
const offs = candies.map((c) => pinchOffset(tl, c.rest, c.attachFrame));
const offAt = (f) => { const i = candies.findIndex((c) => f >= c.align.range[0] && f <= c.align.range[1]); return i >= 0 ? offs[i] : null; };
const off = offs[0];
const restOffs = Object.fromEntries(tl.hands.map((hd) => [hd.id, restOffset(tl, hd)]));
// 다른 캔디(이 목록에 없는 책상 위 캔디)는 정지 구 그대로
const idleCandies = Object.keys(CANDY_REST).filter((id) => !candies.some((c) => c.id === id)).map((id) => sphereS(id, CANDY_REST[id], CANDY_R));
const bagMesh = buildHeldBag(tl.meta.seed);
const bagVerts = [];
for (let i = 0; i < bagMesh.pos.length; i += 9) bagVerts.push(new THREE.Vector3((bagMesh.pos[i] + bagMesh.pos[i + 3] + bagMesh.pos[i + 6]) / 3, (bagMesh.pos[i + 1] + bagMesh.pos[i + 4] + bagMesh.pos[i + 7]) / 3, (bagMesh.pos[i + 2] + bagMesh.pos[i + 5] + bagMesh.pos[i + 8]) / 3));
for (let i = 0; i < bagMesh.pos.length; i += 3) bagVerts.push(new THREE.Vector3(bagMesh.pos[i], bagMesh.pos[i + 1], bagMesh.pos[i + 2]));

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
    const o = hd.id === 'R' ? offAt(f) : restOffs[hd.id];
    const st = solveHand(tl, hd, f, o);
    const fingers = st.caps().map((c) => capsule(`${hd.id}.${c.name}`, c.a, c.b, c.r));
    hands.push({ hd, st, fingers, arm: armCaps(st, hd.id) });
  }
  // 캔디(알마다): attachFrame 부터 오른손 R 에 붙음(손 행렬 상대 변환), hideFrame 부터 없음
  const R = hands.find((h) => h.hd.id === 'R');
  const candyNow = candies.map((c, i) => {
    if (f >= c.hideFrame) return null;
    const p = new THREE.Vector3(...c.rest);
    let held = false;
    if (R && f >= c.attachFrame) {
      const Ha = solveHand(tl, R.hd, c.attachFrame, offs[i]).fr.H;
      p.applyMatrix4(R.st.fr.H.clone().multiply(Ha.clone().invert())); held = true;
    }
    return { id: c.id, shape: sphere(c.id, p, CANDY_R), held, p };
  }).filter(Boolean);
  // 손에 쥔 봉지(bag.held): 손 로컬 OBB·정점 → 월드
  const bagHeld = R && tl.tracks['bag.held'] && evalTrack(tl.tracks['bag.held'], f) > 0.5;
  const bagBoxes = bagHeld ? heldBagBoxesWorld(R.st.fr.H).map((b) => { const inv = b.m.clone().invert(); return { ...b, sd: (p) => sdBox(p, b.c, b.h, inv) }; }) : [];
  const staticsNow = [...(bagHeld ? statics.filter((x) => x.name !== 'bag') : statics), ...idleCandies];
  // ① 젓가락(정적) 대 컵·뚜껑·책상·서로
  for (const c of ramen.chops) {
    for (const sh of [...ramenSolids, desk]) note(f, `${c.name}~${sh.name}`, penCapsuleShape(c, sh).pen);
  }
  note(f, 'chopstick0~chopstick1', penCapsuleCapsule(ramen.chops[0], ramen.chops[1]).pen);
  // ② 손·팔 대 물체(젓가락 포함)·캔디·쥔 봉지
  for (const h of hands) {
    const isMelting = h.hd.melt && evalTrack(tl.tracks['hand.melt'], f) > 0.001;
    for (const c of [...h.fingers, ...h.arm]) {
      for (const sh of [...staticsNow, ...ramenSolids]) note(f, `${c.name}~${sh.name}`, penCapsuleShape(c, sh, 0.001).pen);
      for (const ch of ramen.chops) note(f, `${c.name}~${ch.name}`, penCapsuleCapsule(c, ch).pen);
      for (const cd of candyNow) {
        if (!cd.held || h.hd.id !== 'R') note(f, `${c.name}~${cd.id}`, penCapsuleShape(c, cd.shape, 0.001).pen);
        else if (!isMelting) note(f, `${c.name}~${cd.id}(held)`, penCapsuleShape(c, cd.shape, 0.0005).pen);
      }
      for (const b of bagBoxes) {
        if (isMelting && h.hd.id === 'R') continue;   // 녹는 동안 봉지는 점액에 눌려 손과 함께 처짐(C5 결합 — 메시 수준 변형)
        const base = c.name.replace(/^[RL]\./, '');
        const contact = h.hd.id === 'R' && b.contact && BAG_HOLD.contactCaps.some((k) => base.startsWith(k));
        note(f, `${c.name}~${b.name}`, penCapsuleShape(c, b, 0.0007).pen, contact ? BAG_CONTACT_TOL : TOL);
      }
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
  for (const cd of candyNow) if (!cd.held) note(f, `${cd.id}~desk`, CANDY_R - desk.sd(cd.p));
  // ④' 쥔 봉지 메시(정점·면 중심) 대 정적 형상·컵(쥔 손이 봉지를 책상·벽에 박지 않게)
  if (bagHeld) {
    const H = R.st.fr.H;
    const wv = bagVerts.map((v) => v.clone().applyMatrix4(H));
    for (const sh of [...staticsNow, ...ramenSolids]) { let w = -Infinity; for (const p of wv) w = Math.max(w, -sh.sd(p)); note(f, `bag_held~${sh.name}`, w); }
  }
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
const res = { tol_mm: TOL * 1000, self_tol_mm: SELF_TOL * 1000, bag_contact_tol_mm: BAG_CONTACT_TOL * 1000, frames: [f0, f1], pinch_align_offset_mm: +(off.length() * 1000).toFixed(2),
  violations: viol.length, violation_frames: [...new Set(viol.map((v) => v.frame))], worst: viol.sort((a, b) => b.mm - a.mm).slice(0, 40),
  max_by_pair: Object.fromEntries(pairs.slice(0, 60)), chopsticks: Object.fromEntries(pairs.filter(([k]) => k.includes('chopstick'))) };
fs.writeFileSync(out, JSON.stringify(res, null, 1));
const byPair = {};
for (const v of viol) { const b = (byPair[v.pair] ||= { n: 0, max: 0, frames: [] }); b.n++; b.max = Math.max(b.max, v.mm); if (b.frames.length < 6) b.frames.push(v.frame); }
res.violations_by_pair = byPair;
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ violations: res.violations, frames: res.violation_frames.length, by_pair: byPair, chopsticks: Object.fromEntries(Object.entries(res.chopsticks).slice(0, 8)) }));
process.exitCode = res.violations ? 1 : 0;
