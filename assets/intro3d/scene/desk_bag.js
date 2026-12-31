// INTRO3B 책상 위 봉지(room.js 'bag')의 표면 정의 — 충돌 가드·집기 풀이용 얇은 껍질(삼각형). 수치는 room.js 와 같다(바꾸면 둘 다).
// 봉지 로컬: u 폭(0..1, x = (u−0.5)·W), v 아래 → 찢긴 윗변(0..1, y = v·H), 앞면(side +1, 도안·입술)은 월드 위쪽, 뒷면(−1)은 책상 쪽.
// 행렬 = T(−1.27, 0.742, −1.18)·Ry(−0.5)·Rx(−1.38): 바닥(v = 0)은 책상, 윗변은 11° 들려 책상 위 약 3 cm(엄지가 뒷면 아래로 들어갈 틈).
import * as THREE from 'three';
import { closestOnTri } from './collide.js';

export const DESK_BAG = { c: [-1.27, 0.742, -1.18], ry: -0.5, rx: -1.38, W: 0.11, H: 0.15, nu: 6, nv: 7 };
export const deskBagMatrix = () => new THREE.Matrix4().makeTranslation(...DESK_BAG.c).multiply(new THREE.Matrix4().makeRotationY(DESK_BAG.ry)).multiply(new THREE.Matrix4().makeRotationX(DESK_BAG.rx));
const puff = (u, v) => 0.016 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(v / 0.9, 1));
export function deskBagLocal(u, v, side) {
  const zz = side * puff(u, v) + (side > 0 && v > 0.8 ? 0.012 * (v - 0.8) / 0.2 : 0);
  return [(u - 0.5) * DESK_BAG.W, v * DESK_BAG.H, zz];
}
// 월드 삼각형(앞·뒷면 격자 + 아랫변 솔기는 두 면이 만나므로 생략)
export function deskBagTriangles(M = deskBagMatrix()) {
  const { nu, nv } = DESK_BAG, tris = [];
  const P = (u, v, s) => new THREE.Vector3(...deskBagLocal(u, v, s)).applyMatrix4(M);
  for (const s of [1, -1]) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv;
    const a = P(u0, v0, s), b = P(u1, v0, s), c = P(u1, v1, s), d = P(u0, v1, s);
    tris.push([a, b, c], [a, c, d]);
  }
  return tris;
}
// 껍질 '부호 없는' 거리 − 반두께(0.3 mm). 손가락 캡슐 침투 = r − 이 값
export function deskBagShell(M = deskBagMatrix(), name = 'bag_shell') {
  const tris = deskBagTriangles(M);
  return { name, tris, sd: (p) => { let best = Infinity; for (const [a, b, c] of tris) best = Math.min(best, p.distanceToSquared(closestOnTri(p, a, b, c))); return Math.sqrt(best) - 0.0003; } };
}
