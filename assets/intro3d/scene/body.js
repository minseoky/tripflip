// INTRO3B 앉은 사람(보이지 않는 몸) — C3–C4 손 연기의 기준 틀과 충돌 가드용 머리·입. 렌더에는 그리지 않는다(몸통 모델 없음 제약).
// 몸 틀: 의자 축 A 를 중심으로 φ(트랙 body.yaw, 도) 만큼 오른쪽으로 돈다(위에서 시계 방향, φ = 0 이면 책상(−x)을 봄, 사람 오른쪽 = −z).
// body.lean(m) = 책상 쪽으로 숙임(눈·머리가 몸 틀 −x 로 lean, 아래로 lean/2). 좌표 = φ = 0 일 때의 월드 좌표로 적는다.
import * as THREE from 'three';

export const BODY = {
  A: [-0.66, 0, -0.95],                    // 의자 축(room.js chair)
  E0: [-0.82, 1.24, -0.97],                // 눈(1인칭 카메라 위치) — 스파이크 S3 눈높이 1.24
  mouth: [-0.84, 1.155, -0.97],            // 입술 가운데(눈 앞 2 cm·아래 8.5 cm)
  head: { c: [-0.755, 1.215, -0.97], r: [0.085, 0.115, 0.075] },   // 머리 타원체(반지름: 몸 틀 x 앞뒤·y 위아래·z 좌우) — 입술 앞면 ≈ x −0.84
  shoulderR: [-0.74, 1.04, -1.16], shoulderL: [-0.74, 1.04, -0.78],
};

const rotXZ = (v, phi) => { const c = Math.cos(phi), s = Math.sin(phi); return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c]; };
// 몸 틀 점 → 월드(φ 라디안, lean m)
export function bodyToWorld(p, phi, lean = 0) {
  const q = [p[0] - BODY.A[0], p[1] - BODY.A[1], p[2] - BODY.A[2]];
  const r = rotXZ(q, phi);
  return [r[0] + BODY.A[0], r[1] + BODY.A[1], r[2] + BODY.A[2]];
}
// 머리·눈·입은 숙임을 따른다(어깨는 따로 키)
export const leanOff = (lean) => [-lean, -lean * 0.5, 0];
export function headState(phiDeg, lean = 0) {
  const phi = phiDeg * Math.PI / 180, lo = leanOff(lean);
  const c = bodyToWorld(BODY.head.c.map((x, i) => x + lo[i]), phi);
  const mouth = bodyToWorld(BODY.mouth.map((x, i) => x + lo[i]), phi);
  const eye = bodyToWorld(BODY.E0.map((x, i) => x + lo[i]), phi);
  // 타원체 SDF(근사, 바깥에서 정확·안쪽 보수적): 월드 → 몸 틀 회전 역변환
  const inv = new THREE.Matrix4().makeRotationY(phi);   // three Ry(θ): x' = x cos + z sin → 우리 rotXZ(φ) 의 역
  const r = BODY.head.r;
  const sd = (p) => {
    const d = new THREE.Vector3(p.x - c[0], p.y - c[1], p.z - c[2]).applyMatrix4(inv);
    const k0 = Math.hypot(d.x / r[0], d.y / r[1], d.z / r[2]);
    const k1 = Math.hypot(d.x / (r[0] * r[0]), d.y / (r[1] * r[1]), d.z / (r[2] * r[2]));
    return k1 > 0 ? k0 * (k0 - 1) / k1 : -Math.min(...r);
  };
  return { c, mouth, eye, sd };
}
