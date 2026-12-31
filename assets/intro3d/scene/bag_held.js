// INTRO3A 손에 쥔 봉지(콘티 §3 C4–C5: "봉지는 끝까지 쥐었다") — 구김 메시 + 충돌 OBB + hold_bag 포즈의 단일 정의.
// 봉지 윗변 뭉치는 엄지 물갈퀴(엄지 근위 마디 ↔ 검지 중수골·무지구 쪽 손바닥) 사이 얇은 판(grip)에 끼워져 있고, 목(neck)이 요측으로 빠져나와
// 몸통(body)이 손바닥 쪽 + 요측 밖(droopDir)으로 처진다. 엄지 끝은 요측 밖으로 나와 있고 네 손가락은 편 채(실루엣 5).
// 좌표: 손 로컬 H(+Y 손가락, +Z 손등, 오른손 +X = 척측). 봉지 틀 B = (a: 빠져나가는 방향, b: 봉지 폭, n: 판 법선 = 손바닥 → 엄지 쪽).
// 손 로컬 = grip.c + a·ea + b·eb + n·en. 수치는 tools/intro3d/hold_bag_solve.mjs 로 푼 값(엄지 근위 마디·손바닥 캡슐이 판에 0–0.3 mm 로 닿음).
import * as THREE from 'three';
import { stream } from './prng.js';
import { meltDeformJS, meltMaskJS } from './hand.js';

export const BAG_COL = { a: 0xe27aa8, b: 0x58c3d3, inner: 0x3a2a3a, coin: 0xe6a92a, eye: 0xf6f0e0, pupil: 0x2a1a10, crease: 0xc9658f };

export const BAG_HOLD = {
  // hold_bag 손 포즈(timeline handPoses 'hold_bag' 와 같아야 함 — 테스트가 고정): 네 손가락 = present 에 가깝게 편 채, 엄지만 판을 누름
  pose: {
    index: [6, 8, 4, -12], middle: [5, 7, 3, -2], ring: [7, 9, 4, 9], pinky: [10, 12, 6, 19],
    thumb: [0.9, 11.1, 1.6, 4.9],
  },
  grip: {
    c: [-0.0438, 0.0644, -0.005],         // 판 중심(손 로컬, m) — 엄지 물갈퀴(검지 중수골 요측)
    euler: [0.173, 3.5031, 0.0756],       // 판 틀 회전(XYZ, rad): 열 = (ea, eb, en). hold_bag_solve.mjs 15000 4 (2026-12-31)
    h: [0.0125, 0.0085, 0.0015],            // 반길이: a(빠져나가는 쪽)·b(폭)·n(두께 3 mm)
  },
  shape: { Wb: 0.104, Lb: 0.118, rho: 0.016, puff: 0.010, crumple: 0.0042, nu: 6, nv: 10, vGrip: 0.86, vNeck: 0.68 },
  contactMax: 0.0003,                       // 손 ↔ 판 접촉 허용(침투) 0.3 mm
  contactCaps: ['thumb1', 'thumb0', 'palm'], // 판에 닿아도 되는 캡슐(이름 접두): 엄지 근위·중수골(물갈퀴), 손바닥 — 풀이는 첫 항목을 접촉 대상으로
  droopDir: [-0.7, 0, -1],                  // 몸통이 처지는 방향(손 로컬): 손바닥 쪽 + 요측 밖 35° — 1인칭에서 손 가장자리 밖으로 보이게
};

// 판 틀 행렬(봉지 틀 → 손 로컬)
export function gripMatrix(hold = BAG_HOLD) {
  const g = hold.grip;
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(g.euler[0], g.euler[1], g.euler[2], 'XYZ'));
  m.setPosition(g.c[0], g.c[1], g.c[2]);
  return m;
}

// 봉지 매개변수 (u ∈ [0,1] 폭, v ∈ [0,1] 아래→윗변, side ±1 앞뒤) → 봉지 틀 좌표 [a, b, n]
export function bagPoint(u, v, side, hold = BAG_HOLD) {
  const S = hold.shape, h = hold.grip.h;
  const Wg = 2 * h[1] * 0.9;
  // 구김: 결정적 사인 합(시드 고정 위상) — 몸통·목에서만, 판 안은 주름(pleat)만
  const cr = (uu, vv) => Math.sin(uu * 9.1 + vv * 4.3 + 0.7) * 0.55 + Math.sin(uu * 4.2 - vv * 11.7 + 2.1) * 0.35 + Math.sin(uu * 15.3 + vv * 7.9) * 0.18;
  if (v >= S.vGrip) {
    const t = (v - S.vGrip) / (1 - S.vGrip);           // 0 = 판 출구(+a 끝), 1 = 윗변(판 안쪽 끝)
    const a = h[0] - 2 * h[0] * t * 0.96;
    const b = (u - 0.5) * Wg;
    const pleat = Math.sin(u * Math.PI * 5) * h[2] * 0.45;   // 뭉친 주름(판 두께 안)
    const n = pleat + side * h[2] * 0.25;
    return [a, b, n];
  }
  if (v >= S.vNeck) {
    const s = (S.vGrip - v) / (S.vGrip - S.vNeck);     // 0 = 판 출구, 1 = 몸통 시작
    const phi = s * Math.PI / 2, rho = S.rho;
    const sm = s * s * (3 - 2 * s);
    const W = Wg + (S.Wb - Wg) * sm;
    const pf = S.puff * sm * Math.sin(Math.PI * Math.min(Math.max(u, 0), 1));
    // 판 출구에서 +a 로 나와 1/4 원을 그리며 +n(손바닥 쪽 = 처지는 방향)으로 꺾인다. 앞뒤 면은 굽은 경로의 법선으로 벌어짐
    const ca = Math.cos(phi), sa = Math.sin(phi);
    let a = h[0] + rho * sa, n = rho * (1 - ca);
    const nrmA = -sa, nrmN = ca;                       // 경로 법선(앞면 쪽)
    const pleat = Math.sin(u * Math.PI * 5) * h[2] * 0.45 * (1 - sm);
    const off = side * (h[2] * 0.25 * (1 - sm) + pf) + pleat + S.crumple * 0.6 * sm * cr(u, v);
    a += nrmA * off; n += nrmN * off;
    return [a, (u - 0.5) * W, n];
  }
  const s = (S.vNeck - v) / S.vNeck;                   // 0 = 몸통 위, 1 = 아랫변
  const W = S.Wb * (1 - 0.06 * s);
  const pf = S.puff * Math.sin(Math.PI * u) * Math.sin(Math.PI / 2 * Math.min(1, (1 - s) / 0.15));   // 아랫변(s=1) 솔기에서 0
  const a = h[0] + S.rho - side * pf - S.crumple * cr(u, v) * (0.6 + 0.4 * s);
  const n = S.rho + s * S.Lb + S.crumple * 0.35 * Math.sin(u * 6.3 + 1.1) * s;
  return [a, (u - 0.5) * W + S.crumple * 0.4 * Math.sin(v * 13.1 + u * 2.0) * s, n];
}

// 봉지 메시 삼각형(봉지 틀 → 손 로컬). 반환 {pos[], col[], uv[](u,v 메시 속성: 녹아내림 결합용)} — Builder 없이(손 로컬 정점 배열)
export function buildHeldBag(seed = 20261230, hold = BAG_HOLD) {
  const S = hold.shape, G = gripMatrix(hold);
  const rng = stream(seed, 'bag_held');
  const pos = [], col = [], uvs = [];
  const vcuts = [];
  // v 분할: 몸통 nv−4 칸, 목 2칸, 판 2칸 — 꺾이는 곳에 정점이 오도록
  const nb = S.nv - 4;
  for (let j = 0; j <= nb; j++) vcuts.push(S.vNeck * j / nb);
  vcuts.push(S.vNeck + (S.vGrip - S.vNeck) * 0.5, S.vGrip, S.vGrip + (1 - S.vGrip) * 0.5, 1);
  const P = (u, v, side) => { const [a, b, n] = bagPoint(u, v, side, hold); return new THREE.Vector3(a, b, n).applyMatrix4(G); };
  const shade = (hex, k) => { const c = new THREE.Color(hex); const f = k * (1 + (rng() - 0.5) * 0.08); return [c.r * f, c.g * f, c.b * f]; };
  const push = (vs, c, uv) => { for (let i = 0; i < 3; i++) { pos.push(vs[i].x, vs[i].y, vs[i].z); col.push(...c); uvs.push(uv[i][0], uv[i][1]); } };
  const quad = (A, B, C, D, c, ua) => { push([A, B, C], c, [ua[0], ua[1], ua[2]]); push([A, C, D], c, [ua[0], ua[2], ua[3]]); };
  for (const side of [1, -1]) {
    for (let i = 0; i < S.nu; i++) for (let j = 0; j < vcuts.length - 1; j++) {
      const u0 = i / S.nu, u1 = (i + 1) / S.nu, v0 = vcuts[j], v1 = vcuts[j + 1];
      const vm = (v0 + v1) / 2;
      const base = vm < 0.5 ? BAG_COL.a : BAG_COL.b;
      // 구김 명암: 칸마다 결정적 명도(접힌 면이 번갈아 밝고 어둡게)
      const k = 0.86 + 0.22 * (0.5 + 0.5 * Math.sin(i * 2.7 + j * 1.9 + (side > 0 ? 0 : 1.3)));
      const c = shade(vm >= S.vGrip ? BAG_COL.crease : base, k);
      const A = P(u0, v0, side), B = P(u1, v0, side), C = P(u1, v1, side), D = P(u0, v1, side);
      const ua = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      if (side > 0) quad(A, B, C, D, c, ua); else quad(B, A, D, C, c, [ua[1], ua[0], ua[3], ua[2]]);
    }
  }
  // 옆 솔기(u = 0, 1)와 아랫변(v = 0): 앞뒤 면을 잇는 띠
  for (const u of [0, 1]) for (let j = 0; j < vcuts.length - 1; j++) {
    const v0 = vcuts[j], v1 = vcuts[j + 1];
    const c = shade((v0 + v1) / 2 < 0.5 ? BAG_COL.a : BAG_COL.b, 0.78);
    quad(P(u, v0, 1), P(u, v1, 1), P(u, v1, -1), P(u, v0, -1), c, [[u, v0], [u, v1], [u, v1], [u, v0]]);
  }
  for (let i = 0; i < S.nu; i++) {
    const u0 = i / S.nu, u1 = (i + 1) / S.nu;
    quad(P(u0, 0, 1), P(u0, 0, -1), P(u1, 0, -1), P(u1, 0, 1), shade(BAG_COL.a, 0.72), [[u0, 0], [u0, 0], [u1, 0], [u1, 0]]);
  }
  // 앞면 도안: 코인 원판 + 눈 + 동공(책상 위 봉지와 같은 모티프, 글자 없음) — 몸통 앞면(+a 쪽 = side −1 면이 바깥)을 따라 0.6 mm 띄움
  const emb = (uc, vc, r, ry, hex, lift, seg) => {
    const ctr = (uu, vv) => { const p = P(uu, vv, -1), q = P(uu, vv, 1); const nrm = p.clone().sub(q).normalize(); return p.add(nrm.multiplyScalar(lift)); };
    const C0 = ctr(uc, vc);
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      const du = r / S.Wb, dv = ry / S.Lb * S.vNeck;
      const A = ctr(uc + Math.cos(a0) * du, vc + Math.sin(a0) * dv), B = ctr(uc + Math.cos(a1) * du, vc + Math.sin(a1) * dv);
      push([C0, B, A], shade(hex, 1), [[uc, vc], [uc, vc], [uc, vc]]);
    }
  };
  emb(0.5, 0.36, 0.026, 0.026, BAG_COL.coin, 0.0006, 12);
  emb(0.5, 0.36, 0.015, 0.008, BAG_COL.eye, 0.0011, 6);
  emb(0.5, 0.36, 0.006, 0.006, BAG_COL.pupil, 0.0016, 6);
  return { pos, col, uv: uvs, tris: pos.length / 9 };
}

// 충돌 OBB(손 로컬): grip = 판(정의 그대로), neck·body = 메시 정점의 봉지 틀 경계 상자 + 0.3 mm(메시가 OBB 안에 있음을 테스트가 고정)
export function heldBagBoxes(hold = BAG_HOLD) {
  const S = hold.shape, G = gripMatrix(hold), h = hold.grip.h;
  const bound = (v0, v1) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let j = 0; j <= 24; j++) for (let i = 0; i <= 24; i++) for (const side of [1, -1]) {
      const p = bagPoint(i / 24, v0 + (v1 - v0) * j / 24, side, hold);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    }
    const pad = 0.0003;
    return { c: lo.map((l, k) => (l + hi[k]) / 2), h: lo.map((l, k) => (hi[k] - l) / 2 + pad) };
  };
  const neck = bound(S.vNeck, S.vGrip), body = bound(0, S.vNeck);
  return [
    { name: 'bag_grip', c: [0, 0, 0], h: h.slice(), m: G, contact: true },
    { name: 'bag_neck', c: neck.c, h: neck.h, m: G },
    { name: 'bag_body', c: body.c, h: body.h, m: G },
  ];
}

// INTRO3D 봉지–점액 결합(C5, 콘티 "봉지는 손바닥 점액에 눌린 채 끝까지 남는다"): 판 중심을 손바닥 정점처럼 녹인 변위 = 봉지 전체 평행이동,
// 아랫변 추가 처짐 droop = dripLen·m²·0.3(위 → 아래 제곱으로), 네온 혼합 상한 0.3(봉지 색 유지 — 가닥과 구분). 순수(main.js·가드·테스트 공용)
export const BAG_MELT = { tip: -0.23, low: 0.5, strand: 0.5, droopK: 0.3, neonMax: 0.3 };
export function bagMeltAt(H, melt, dripLen, armMelt = 0, palmDelay = 0.35, hold = BAG_HOLD) {
  const g = new THREE.Vector3(...hold.grip.c).applyMatrix4(H);
  const ax = new THREE.Vector3(0, hold.grip.c[1], 0).applyMatrix4(H);   // 판 높이의 손바닥 축(링 중심)
  const p = meltDeformJS(g.toArray(), ax.toArray(), BAG_MELT.tip, BAG_MELT.strand, BAG_MELT.low, palmDelay, melt, dripLen, armMelt);
  const m = meltMaskJS(BAG_MELT.tip, palmDelay, melt, armMelt);
  return { sag: [p[0] - g.x, p[1] - g.y, p[2] - g.z], droop: dripLen * m * m * BAG_MELT.droopK, neon: BAG_MELT.neonMax * m, mask: m };
}

// 손 행렬 H(월드)에 붙인 OBB 들(월드 SDF 용): m_world = H · m
export function heldBagBoxesWorld(H, hold = BAG_HOLD) {
  return heldBagBoxes(hold).map((b) => ({ ...b, m: H.clone().multiply(b.m) }));
}
