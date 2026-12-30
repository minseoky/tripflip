// 충돌 가드: SDF·캡슐 기본기, 수정 전 젓가락-뚜껑 관통을 검출하는지(회귀), 현재 컵라면 세트가 접촉 0 침투인지.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { capsule, penCapsuleShape, penCapsuleCapsule, sdBox, ramenShapes } from '../../../assets/intro3d/scene/collide.js';
import { RAMEN, chopAxis, lidPoint } from '../../../assets/intro3d/scene/props.js';

test('SDF 기본: 상자 안 음수·밖 양수, 캡슐-평면 침투 = 반지름 − 거리', () => {
  assert.ok(sdBox(new THREE.Vector3(0, 0, 0), [0, 0, 0], [1, 1, 1]) < 0);
  assert.ok(Math.abs(sdBox(new THREE.Vector3(2, 0, 0), [0, 0, 0], [1, 1, 1]) - 1) < 1e-12);
  const floor = { name: 'floor', sd: (p) => p.y };
  const c = capsule('c', [0, 0.002, 0], [0.1, 0.002, 0], 0.003);
  assert.ok(Math.abs(penCapsuleShape(c, floor).pen - 0.001) < 1e-9);
  assert.ok(Math.abs(penCapsuleCapsule(capsule('a', [0, 0, 0], [1, 0, 0], 0.01), capsule('b', [0.5, 0.015, -1], [0.5, 0.015, 1], 0.01)).pen - 0.005) < 1e-9);
});

test('회귀: INTRO1 배치(뚜껑 원판을 컵 중심 근처에서 66° 세우고 젓가락이 그 평면을 가로지름)는 침투 > 0.5 mm 로 잡힌다', () => {
  // 수정 전 room.js: 뚜껑 = T(-0.02,0.106,0)·Rz(1.15) 반지름 0.052 원판, 젓가락 = T(0,0.11,0)·Ry(0.5)·Rz(-0.06) 상자(반폭 3 mm)
  const lidM = new THREE.Matrix4().makeTranslation(-0.02, 0.106, 0).multiply(new THREE.Matrix4().makeRotationZ(1.15));
  const tris = [];
  for (let k = 0; k < 16; k++) {
    const a0 = k / 16 * Math.PI * 2, a1 = (k + 1) / 16 * Math.PI * 2;
    tris.push([new THREE.Vector3(0, 0.0015, 0), new THREE.Vector3(Math.cos(a0) * 0.052, 0.0015, Math.sin(a0) * 0.052), new THREE.Vector3(Math.cos(a1) * 0.052, 0.0015, Math.sin(a1) * 0.052)].map((v) => v.applyMatrix4(lidM)));
  }
  const { sdSheet } = { sdSheet: (p) => Math.min(...tris.map(([a, b, c]) => { const t = new THREE.Triangle(a, b, c); const q = new THREE.Vector3(); t.closestPointToPoint(p, q); return p.distanceTo(q); })) - 0.0015 };
  const chopM = new THREE.Matrix4().makeTranslation(0, 0.11, 0).multiply(new THREE.Matrix4().makeRotationY(0.5)).multiply(new THREE.Matrix4().makeRotationZ(-0.06));
  const c = capsule('old', new THREE.Vector3(-0.105, 0, -0.008).applyMatrix4(chopM), new THREE.Vector3(0.105, 0, -0.008).applyMatrix4(chopM), 0.003);
  const pen = penCapsuleShape(c, { name: 'lid', sd: sdSheet }).pen;
  assert.ok(pen > 0.0005, `old penetration ${pen}`);
});

test('현재 컵라면: 젓가락은 열린 쪽 테에 얹힘(테 침투 ≤ 0.5 mm, 접촉 간격 ≤ 0.5 mm), 뚜껑·책상·서로와 침투 0', () => {
  const { cup, lid, chops } = ramenShapes(0.74);
  for (const c of chops) {
    const pc = penCapsuleShape(c, cup).pen;
    assert.ok(pc <= 0.0005 && pc >= -0.0005, `${c.name} cup ${pc}`);   // 닿아 있음(떠 있지도 파고들지도 않음)
    assert.ok(penCapsuleShape(c, lid).pen < -0.005, `${c.name} lid`);
  }
  assert.ok(penCapsuleCapsule(chops[0], chops[1]).pen < 0);
  // 손잡이 끝(굵은 쪽)이 −z(사람 오른쪽) — 오른손잡이가 놓은 방향
  for (const st of RAMEN.chop.sticks) { const ax = chopAxis(st); assert.ok(ax.a[2] < ax.b[2] && ax.rA > ax.rB); }
});

test('뚜껑: 붙은 쪽은 테 위(아랫면 = 테 윗면), 접힌 선에서 들뜸 ≤ 2 mm, 날개는 뒤로 젖혀져 젓가락 쪽(+u)으로 넘어오지 않음', () => {
  const L = RAMEN.lid;
  const far = lidPoint(-0.05, 0, -1);
  assert.ok(Math.abs(far[1] - RAMEN.rimTop) < 1e-9);
  const atCrease = lidPoint(L.crease, 0, -1);
  assert.ok(atCrease[1] - RAMEN.rimTop <= 0.002 && atCrease[1] - RAMEN.rimTop > 0.001);
  for (let u = L.crease; u <= L.R; u += 0.002) assert.ok(lidPoint(u, 0, 0)[0] <= L.crease + 1e-9, `flap leans back at u=${u}`);
});

test('컵 벽: 안쪽 벽은 모든 높이에서 바깥 벽보다 안쪽(≥ 0.8 mm) — 안쪽 면이 바깥으로 비치지 않게(r4 결함 회귀)', () => {
  const lerpR = (prof, y) => { for (let i = 0; i < prof.length - 1; i++) { const [r0, y0] = prof[i], [r1, y1] = prof[i + 1]; const lo = Math.min(y0, y1), hi = Math.max(y0, y1); if (y >= lo && y <= hi) return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return null; };
  for (let y = 0.009; y <= 0.1; y += 0.001) {
    const ro = lerpR(RAMEN.outer, y), ri = lerpR(RAMEN.inner, y);
    if (ro == null || ri == null) continue;
    assert.ok(ro - ri >= 0.0008, `y=${y.toFixed(3)} outer ${ro} inner ${ri}`);
  }
});
