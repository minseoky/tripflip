// INTRO2 정적 충돌 가드(렌더 전 검사, 순수): 캡슐(손가락·팔·젓가락) 대 형상(상자·회전체·얇은 판·구) 침투 깊이.
// 침투 = 캡슐 축 위 표본점(0.5 mm 간격)에서 max(r(s) − SDF(p)). 얇은 판은 중간면까지 거리 − t/2. 단위 m.
// 정본 사용처: tools/intro3d/collision_check.mjs(450프레임 전수), 테스트 tools/intro3d/test/collide.test.mjs.
import * as THREE from 'three';
import { RAMEN, lidPoint, chopAxis } from './props.js';

const V = (a) => (a.isVector3 ? a : new THREE.Vector3(a[0], a[1], a[2]));

// ---- SDF 들 ----
export function sdBox(p, c, h, inv = null) {
  let q = p;
  if (inv) q = p.clone().applyMatrix4(inv);
  const dx = Math.abs(q.x - c[0]) - h[0], dy = Math.abs(q.y - c[1]) - h[1], dz = Math.abs(q.z - c[2]) - h[2];
  const ox = Math.max(dx, 0), oy = Math.max(dy, 0), oz = Math.max(dz, 0);
  return Math.hypot(ox, oy, oz) + Math.min(Math.max(dx, dy, dz), 0);
}
// 2D 다각형(닫힌, [r,y]) 부호 거리 — 안 음수
function sdPoly2(px, py, poly) {
  let d = Infinity, inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const ex = bx - ax, ey = by - ay, wx = px - ax, wy = py - ay;
    const t = Math.min(Math.max((wx * ex + wy * ey) / (ex * ex + ey * ey), 0), 1);
    d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
    if ((ay > py) !== (by > py) && px < ax + (py - ay) * (bx - ax) / (by - ay)) inside = !inside;
  }
  return inside ? -d : d;
}
export function sdRevolve(p, c, y0, poly) { return sdPoly2(Math.hypot(p.x - c[0], p.z - c[1]), p.y - y0, poly); }
export function closestOnTri(p, a, b, c) {   // INTRO3B: desk_bag.js 껍질 거리에서도 씀
  // Ericson, Real-Time Collision Detection 5.1.5
  const ab = b.clone().sub(a), ac = c.clone().sub(a), ap = p.clone().sub(a);
  const d1 = ab.dot(ap), d2 = ac.dot(ap);
  if (d1 <= 0 && d2 <= 0) return a.clone();
  const bp = p.clone().sub(b), d3 = ab.dot(bp), d4 = ac.dot(bp);
  if (d3 >= 0 && d4 <= d3) return b.clone();
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return a.clone().add(ab.multiplyScalar(d1 / (d1 - d3)));
  const cp = p.clone().sub(c), d5 = ab.dot(cp), d6 = ac.dot(cp);
  if (d6 >= 0 && d5 <= d6) return c.clone();
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return a.clone().add(ac.multiplyScalar(d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return b.clone().add(c.clone().sub(b).multiplyScalar((d4 - d3) / ((d4 - d3) + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  return a.clone().add(ab.multiplyScalar(vb * den)).add(ac.multiplyScalar(vc * den));
}
export function sdSheet(p, tris, halfT) {
  let d = Infinity;
  for (const [a, b, c] of tris) d = Math.min(d, p.distanceTo(closestOnTri(p, a, b, c)));
  return d - halfT;
}
export function segSegDist(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) return p1.distanceTo(p2);
  if (a <= 1e-12) { s = 0; t = Math.min(Math.max(f / e, 0), 1); } else {
    const c = d1.dot(r);
    if (e <= 1e-12) { t = 0; s = Math.min(Math.max(-c / a, 0), 1); } else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den !== 0 ? Math.min(Math.max((b * f - c * e) / den, 0), 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(Math.max(-c / a, 0), 1); } else if (t > 1) { t = 1; s = Math.min(Math.max((b - c) / a, 0), 1); }
    }
  }
  return p1.clone().add(d1.multiplyScalar(s)).distanceTo(p2.clone().add(d2.multiplyScalar(t)));
}

// ---- 형상 ----
// shape: {name, sd(p)} 또는 캡슐 {name, cap:{a,b,rA,rB}}
export function capsule(name, a, b, rA, rB = rA) { return { name, cap: { a: V(a), b: V(b), rA, rB } }; }

// 캡슐 대 SDF 형상 침투(m, 양수 = 겹침). step 0.5 mm
export function penCapsuleShape(cp, sh, step = 0.0005) {
  const { a, b, rA, rB } = cp.cap;
  const L = a.distanceTo(b), n = Math.max(2, Math.ceil(L / step) + 1);
  let worst = -Infinity, at = null;
  const p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    p.copy(a).lerp(b, t);
    const pen = (rA + (rB - rA) * t) - sh.sd(p);
    if (pen > worst) { worst = pen; at = p.clone(); }
  }
  return { pen: worst, at };
}
export function penCapsuleCapsule(c1, c2) {
  // 테이퍼는 보수적으로 두 반지름의 큰 쪽
  const d = segSegDist(c1.cap.a, c1.cap.b, c2.cap.a, c2.cap.b);
  return { pen: Math.max(c1.cap.rA, c1.cap.rB) + Math.max(c2.cap.rA, c2.cap.rB) - d };
}

// 컵라면 세트(월드): 컵(회전체 SDF), 뚜껑(얇은 판 삼각형), 젓가락 2(테이퍼 캡슐)
export function ramenShapes(deskTop) {
  const { cx, cz } = RAMEN;
  const off = new THREE.Vector3(cx, deskTop, cz);
  // 컵 단면 다각형(바깥 → 테 → 안쪽 → 바닥 안 → 축): 속이 빈 컵
  const poly = [[0, 0], ...RAMEN.outer.slice(0, -1), ...RAMEN.lip, ...RAMEN.inner.slice(1), [0, RAMEN.inner[RAMEN.inner.length - 1][1]]];
  const cup = { name: 'cup', sd: (p) => sdRevolve(p, [cx, cz], deskTop, poly) };
  const L = RAMEN.lid, tris = [];
  const cuts = [];
  for (let u = -L.R; u <= L.R + 1e-9; u += 0.002) cuts.push(Math.min(u, L.R));
  const vh = (u) => Math.sqrt(Math.max(L.R * L.R - u * u, 0));
  const P = (u, v) => V(lidPoint(u, v, 0)).add(off);
  for (let i = 0; i < cuts.length - 1; i++) {
    const u0 = cuts[i], u1 = cuts[i + 1], v0 = vh(u0), v1 = vh(u1);
    const q = [P(u0, -v0), P(u0, v0), P(u1, v1), P(u1, -v1)];
    // INTRO3A: 넓이 0 삼각형(가장자리 u = ±R 에서 v = 0 으로 모이는 칸)은 뺀다 — closestOnTri 가 0/0 = NaN 을 내 침투가 조용히 NaN(비교 false)이 되던 잠재 결함
    for (const t of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) if (t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).lengthSq() > 1e-16) tris.push(t);
  }
  const lid = { name: 'lid', sd: (p) => sdSheet(p, tris, L.t / 2), tris };
  const chops = RAMEN.chop.sticks.map((st, i) => {
    const ax = chopAxis(st);
    return capsule(`chopstick${i}`, V(ax.a).add(off), V(ax.b).add(off), ax.rA, ax.rB);
  });
  return { cup, lid, chops };
}
