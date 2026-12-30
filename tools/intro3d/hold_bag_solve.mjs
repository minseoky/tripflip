// INTRO3A hold_bag 풀이: 봉지 윗변 뭉치(얇은 판 grip)를 엄지 지문과 손바닥 사이에 눌러 쥔 포즈.
// 손 로컬(H = 단위)에서 엄지 각 4개 + 판 중심 3 + 판 회전 3 을 담금질 무작위 탐색으로 푼다(pinch_world_solve.mjs 와 같은 방식).
// 조건: 엄지 말단·손바닥 캡슐이 판에 0–0.3 mm 로 닿음, 다른 손가락은 봉지 OBB 전부에서 0.5 mm 이상 떨어짐, 엄지는 목·몸통에 0.3 mm 이하,
//       몸통이 손바닥 쪽(−Z_H)으로 처짐(손바닥이 아래인 히어로 포즈에서 아래), 엄지 끝이 검지에서 떨어져 있음(실루엣 5), 엄지 관절 한계 안.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/hold_bag_solve.mjs [iters=6000] [seed=3]  → JSON(bag_held.js BAG_HOLD 에 옮김)
import * as THREE from 'three';
import { handCapsules } from '../../assets/intro3d/scene/hand.js';
import { capsule, penCapsuleShape, penCapsuleCapsule, sdBox } from '../../assets/intro3d/scene/collide.js';
import { LIMITS } from '../../assets/intro3d/scene/rig.js';
import { BAG_HOLD, heldBagBoxes, gripMatrix } from '../../assets/intro3d/scene/bag_held.js';
import { stream } from '../../assets/intro3d/scene/prng.js';

const iters = +(process.argv[2] || 6000), seed = +(process.argv[3] || 3);
const I = new THREE.Matrix4();
const L = LIMITS;
const obbShape = (b) => { const inv = b.m.clone().invert(); return { name: b.name, sd: (p) => sdBox(p, b.c, b.h, inv) }; };

export function evaluateHold(x, detail = false) {
  const hold = structuredClone(BAG_HOLD);
  hold.pose.thumb = x.thumb; hold.grip.c = x.c; hold.grip.euler = x.e;
  const caps = handCapsules(I, hold.pose, 1).map((c) => capsule(c.name, c.a, c.b, c.r));
  const boxes = heldBagBoxes(hold).map((b) => ({ ...b, sh: obbShape(b) }));
  let s = 0;
  const rep = {};
  const pen = (c, b) => penCapsuleShape(c, b.sh, 0.0007).pen;
  const grip = boxes[0];
  // ① 접촉: 엄지 말단 ↔ 판, 손바닥 ↔ 판(가장 깊은 손바닥 캡슐)
  const pt = pen(caps.find((c) => c.name === 'thumb2'), grip);
  const pp = Math.max(...caps.filter((c) => c.name.startsWith('palm')).map((c) => pen(c, grip)));
  s += ((pt - 0.00015) / 0.0001) ** 2 + ((pp - 0.00015) / 0.0001) ** 2;
  rep.thumb_grip_mm = pt * 1000; rep.palm_grip_mm = pp * 1000;
  // ② 떨어짐
  let worstOther = -1, worstThumb = -1, worstPalm = -1;
  for (const c of caps) {
    const isThumb = c.name.startsWith('thumb'), isPalm = c.name.startsWith('palm');
    for (const b of boxes) {
      if (b === grip && (c.name === 'thumb2' || isPalm)) continue;
      const p = pen(c, b);
      if (isThumb || isPalm) {
        const lim = 0.0003;
        if (p > lim) s += ((p - lim) / 0.0001) ** 2;
        if (isThumb) worstThumb = Math.max(worstThumb, p); else worstPalm = Math.max(worstPalm, p);
      } else {
        const lim = -0.0008;   // 0.8 mm 여유(가드 0.5 mm 보다 엄격)
        if (p > lim) s += ((p - lim) / 0.0001) ** 2;
        worstOther = Math.max(worstOther, p);
      }
    }
  }
  rep.other_worst_mm = worstOther * 1000; rep.thumb_other_mm = worstThumb * 1000; rep.palm_other_mm = worstPalm * 1000;
  // ③ 엄지 ↔ 다른 손가락(같은 손, 1.0 mm 허용) + 실루엣: 엄지 끝과 검지 축 거리 ≥ 22 mm
  const th = caps.filter((c) => c.name.startsWith('thumb'));
  const fingers = caps.filter((c) => !c.name.startsWith('thumb') && !c.name.startsWith('palm'));
  let selfW = -1;
  for (const a of th) for (const b of fingers) { const p = penCapsuleCapsule(a, b).pen; selfW = Math.max(selfW, p); if (p > 0.0005) s += ((p - 0.0005) / 0.0002) ** 2; }
  rep.self_mm = selfW * 1000;
  const t2 = caps.find((c) => c.name === 'thumb2'), i0 = caps.find((c) => c.name === 'index0'), i1 = caps.find((c) => c.name === 'index1');
  const sep = Math.min(segD(t2, i0), segD(t2, i1));
  if (sep < 0.022) s += ((0.022 - sep) / 0.002) ** 2;
  rep.thumb_index_sep_mm = sep * 1000;
  // ④ 처짐 방향: 판 법선 en(몸통이 뻗는 쪽)이 −Z_H, 빠져나가는 방향 ea 는 요측(−X)
  const G = gripMatrix(hold);
  const ea = new THREE.Vector3().setFromMatrixColumn(G, 0), en = new THREE.Vector3().setFromMatrixColumn(G, 2);
  s += 4 * (1 - en.dot(new THREE.Vector3(0, 0, -1))) ** 2 + 2 * Math.max(0, 0.6 - ea.dot(new THREE.Vector3(-1, 0, 0))) ** 2;
  rep.droop = en.z; rep.exit_radial = -ea.x;
  // ⑤ 엄지 자연스러움(관절 한계의 85% 안 + 기준값 근처)
  const lims = [L.thumbAbd, L.thumbFlex, L.thumbMcp, L.thumbIp];
  x.thumb.forEach((v, i) => { const [lo, hi] = lims[i], m = (hi - lo) * 0.85 + lo; if (v > m) s += ((v - m) / 3) ** 2; if (v < lo) s += ((lo - v) / 3) ** 2; });
  s += 0.05 * x.thumb.reduce((a, v, i) => a + ((v - [40, 15, 25, 15][i]) / 20) ** 2, 0);
  return detail ? { s, rep } : s;
}
function segD(a, b) { return penCapsuleCapsule(a, b).pen * -1 + Math.max(a.cap.rA, a.cap.rB) + Math.max(b.cap.rA, b.cap.rB); }

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = stream(seed, 'hold_bag');
  const cl = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  let x = { thumb: BAG_HOLD.pose.thumb.slice(), c: BAG_HOLD.grip.c.slice(), e: BAG_HOLD.grip.euler.slice() };
  let best = evaluateHold(x);
  for (let it = 0; it < iters; it++) {
    const k = 1 - 0.9 * it / iters;
    const y = {
      thumb: x.thumb.map((v, n) => cl(v + (r() - 0.5) * 8 * k, ...[L.thumbAbd, L.thumbFlex, L.thumbMcp, L.thumbIp][n])),
      c: x.c.map((v) => v + (r() - 0.5) * 0.004 * k),
      e: x.e.map((v) => v + (r() - 0.5) * 0.12 * k),
    };
    const e = evaluateHold(y);
    if (e < best) { best = e; x = y; }
  }
  const { rep } = evaluateHold(x, true);
  const R = (a, d) => a.map((v) => +v.toFixed(d));
  console.log(JSON.stringify({ thumb: R(x.thumb, 1), c: R(x.c, 4), euler: R(x.e, 4), score: +best.toFixed(4), ...Object.fromEntries(Object.entries(rep).map(([k2, v]) => [k2, +v.toFixed(3)])) }));
}
