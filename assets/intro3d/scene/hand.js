// 로우폴리 오른손 — 관절 체인을 CPU 에서 포즈하고(매 프레임 같은 위상으로 재생성) 녹아내림은 셰이더(GLSL_MELT)가 한다.
// 손 로컬 좌표: +Y 손가락 방향, +Z 손등, +X 새끼 쪽(오른손 손등을 위로 놓으면 엄지가 -X). 단위 m.
// 정점 속성: aTip(손가락 길이 비율, 손끝 1·손가락 뿌리 0·손바닥 음수·팔 -2), aAxis(링 중심, 월드),
//           aStrand(링 둘레 위치별 시드 값 0..1, 손가락마다 같은 줄이 이어진다), aLow(아래를 향한 정도 0..1), aDelay(손가락별 녹는 지연).
import * as THREE from 'three';
import { stream } from './prng.js';

export const FINGERS = {
  index: { base: [-0.027, 0.086, 0.0], len: [0.043, 0.025, 0.020], r: [0.0088, 0.0080, 0.0072] },
  middle: { base: [-0.008, 0.090, 0.001], len: [0.047, 0.029, 0.021], r: [0.0092, 0.0083, 0.0074] },
  ring: { base: [0.011, 0.087, 0.0], len: [0.043, 0.027, 0.020], r: [0.0086, 0.0078, 0.0070] },
  pinky: { base: [0.028, 0.079, -0.001], len: [0.032, 0.020, 0.017], r: [0.0074, 0.0067, 0.0061] },
};
export const THUMB = { base: [-0.030, 0.016, -0.006], len: [0.040, 0.032, 0.027], r: [0.0125, 0.0102, 0.0093] };
export const ORDER = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const SIDES = 6;
export const SKIN = 0xc8a48e, NAIL = 0xe4c9be, SLEEVE = 0x3c4553, CUFF = 0x313946;

const D = Math.PI / 180;
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RX = (a) => new THREE.Matrix4().makeRotationX(a);
const RY = (a) => new THREE.Matrix4().makeRotationY(a);
const RZ = (a) => new THREE.Matrix4().makeRotationZ(a);
const mul = (...ms) => ms.reduce((a, b) => a.clone().multiply(b));

// fwd·dorsal 벡터로 손 기준 행렬(schema.md §4.3)
export function handMatrix(wrist, fwd, dorsal) {
  const Y = new THREE.Vector3(...fwd).normalize();
  const X = new THREE.Vector3().crossVectors(Y, new THREE.Vector3(...dorsal)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  const m = new THREE.Matrix4().makeBasis(X, Y, Z);
  m.setPosition(wrist[0], wrist[1], wrist[2]);
  return m;
}

// 팔뚝 행렬: 원점 = 손목, +Y = 팔꿈치 반대(손 쪽), 손등 방향은 손 행렬의 +Z 를 팔뚝 축에 직교화
export function armMatrix(H, armDir) {
  const Y = new THREE.Vector3(...armDir).normalize().negate();
  const dz = new THREE.Vector3().setFromMatrixColumn(H, 2);
  const X = new THREE.Vector3().crossVectors(Y, dz).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  const m = new THREE.Matrix4().makeBasis(X, Y, Z);
  m.setPosition(new THREE.Vector3().setFromMatrixPosition(H));
  return m;
}

// 포즈 보간: poses[] 사이를 실수 인덱스로
export function blendPose(poses, k) {
  const i = Math.max(0, Math.min(poses.length - 1, Math.floor(k)));
  const j = Math.min(poses.length - 1, i + 1);
  const s = Math.max(0, Math.min(1, k - i));
  const A = poses[i], B = poses[j], out = {};
  for (const f of ORDER) out[f] = A[f].map((v, n) => v + (B[f][n] - v) * s);
  return out;
}

// 링 목록(행렬·반지름·aTip) — 한 손가락
function fingerRings(H, f, pose, isThumb) {
  const spec = isThumb ? THUMB : FINGERS[f];
  const [L1, L2, L3] = spec.len, [r1, r2, r3] = spec.r, Lt = L1 + L2 + L3;
  let P, a1, a2, a3;
  if (isThumb) {
    // pose: [z, roll, flex0, mcp, ip]
    const [z, roll, flex0, mcp, ip] = pose;
    P = mul(H, T(...spec.base), RZ(z * D), RY(roll * D));
    a1 = flex0; a2 = mcp; a3 = ip;
  } else {
    // pose: [mcp, pip, dip, spread]
    const [mcp, pip, dip, spread] = pose;
    P = mul(H, T(...spec.base), RZ(-spread * D));
    a1 = mcp; a2 = pip; a3 = dip;
  }
  const F1 = mul(P, RX(-a1 * D));
  const F2 = mul(F1, T(0, L1, 0), RX(-a2 * D));
  const F3 = mul(F2, T(0, L2, 0), RX(-a3 * D));
  const rk = isThumb ? r1 * 1.1 : r1 * 1.06;
  return {
    rings: [
      { m: mul(P, T(0, -0.016, 0)), r: rk * 1.02, tip: -0.12 },
      { m: mul(P, RX(-a1 * D / 2)), r: rk, tip: 0 },
      { m: mul(F1, T(0, L1 * 0.5, 0)), r: r1 * 0.97, tip: (L1 * 0.5) / Lt },
      { m: mul(F1, T(0, L1, 0), RX(-a2 * D / 2)), r: r1 * 1.0, tip: L1 / Lt },
      { m: mul(F2, T(0, L2 * 0.5, 0)), r: r2 * 0.95, tip: (L1 + L2 * 0.5) / Lt },
      { m: mul(F2, T(0, L2, 0), RX(-a3 * D / 2)), r: r2 * 0.98, tip: (L1 + L2) / Lt },
      { m: mul(F3, T(0, L3 * 0.5, 0)), r: r3 * 0.95, tip: (L1 + L2 + L3 * 0.5) / Lt },
      { m: mul(F3, T(0, L3 * 0.86, 0)), r: r3 * 0.78, tip: (L1 + L2 + L3 * 0.86) / Lt },
    ],
    tipM: mul(F3, T(0, L3, 0)),
    F3, L3, r3,
  };
}

// 손 전체 메시 데이터(월드 좌표). params: {H, pose, delays}
export function buildHand(params, seed) {
  const { H, pose, delays } = params;
  // 팔뚝 기준 행렬: armDir(손목→팔꿈치, 월드)가 있으면 손목에서 굽힌다. 없으면 손 축과 같은 방향.
  const A = params.armDir ? armMatrix(H, params.armDir) : H;
  const rng = stream(seed, 'handcol');
  const strandRng = stream(seed, 'strand');
  const pos = [], col = [], tip = [], axis = [], strand = [], low = [], delay = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Vector3();
  const colFace = (hex, vary = 0.035) => {
    const c = new THREE.Color(hex); const k = 1 + (rng() - 0.5) * 2 * vary;
    return [c.r * k, c.g * k, c.b * k];
  };
  const pushV = (v, c, t, ax, s, lw, dl) => {
    pos.push(v.x, v.y, v.z); col.push(...c); tip.push(t); axis.push(ax.x, ax.y, ax.z); strand.push(s); low.push(lw); delay.push(dl);
  };
  // 링 정점(월드)과 방사 방향
  const ringVerts = (ring, flatZ = 0.86) => {
    const ctr = new THREE.Vector3().setFromMatrixPosition(ring.m);
    const out = [];
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      const lp = new THREE.Vector3(Math.cos(a) * ring.r, 0, Math.sin(a) * ring.r * flatZ).applyMatrix4(ring.m);
      const rd = tmp.copy(lp).sub(ctr).normalize();
      out.push({ p: lp, c: ctr, low: 0.5 - 0.5 * rd.dot(up) });
    }
    return out;
  };
  const tubes = (rings, tipM, strands, dl, hexAt) => {
    const R = rings.map((r) => ringVerts(r));
    for (let k = 0; k < R.length - 1; k++) {
      const A = R[k], B = R[k + 1];
      for (let i = 0; i < SIDES; i++) {
        const j = (i + 1) % SIDES;
        const c = colFace(hexAt(k, i));
        const quad = [[A[i], rings[k].tip, i], [A[j], rings[k].tip, j], [B[j], rings[k + 1].tip, j], [B[i], rings[k + 1].tip, i]];
        for (const n of [0, 1, 2, 0, 2, 3]) { const [v, t, si] = quad[n]; pushV(v.p, c, t, v.c, strands[si], v.low, dl); }
      }
    }
    // 손끝 뚜껑(부채꼴)
    const last = R[R.length - 1];
    const tp = new THREE.Vector3().setFromMatrixPosition(tipM);
    const tc = new THREE.Vector3().setFromMatrixPosition(rings[rings.length - 1].m);
    const fdir = tmp.copy(tp).sub(tc).normalize();
    const tipLow = 0.5 - 0.5 * fdir.dot(up);
    // 손끝 꼭짓점은 모든 부채꼴 삼각형이 공유하므로 속성이 하나여야 한다(다르면 녹을 때 갈라진다)
    const sTip = Math.max(...strands), lTip = Math.max(tipLow, 0.6);
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      const c = colFace(hexAt(R.length - 1, i));
      pushV(last[i].p, c, rings[rings.length - 1].tip, last[i].c, strands[i], last[i].low, dl);
      pushV(last[j].p, c, rings[rings.length - 1].tip, last[j].c, strands[j], last[j].low, dl);
      pushV(tp, c, 1.0, tc, sTip, lTip, dl);
    }
    return { p: tp, axis: tc, strand: sTip, low: lTip };
  };

  const tips = {}, tipInfos = {};
  for (const f of ORDER) {
    const isThumb = f === 'thumb';
    const { rings, tipM, F3, L3, r3 } = fingerRings(H, f, pose[f], isThumb);
    const strands = Array.from({ length: SIDES }, () => strandRng());
    const dl = delays[f];
    const tipInfo = tubes(rings, tipM, strands, dl, () => SKIN);
    // 손톱: 손등쪽 평면(링 정점 1·2 사이 면) 위 얇은 사각형
    const nailRing0 = { m: mul(F3, T(0, L3 * 0.30, 0)), r: r3 * 0.97 };
    const nailRing1 = { m: mul(F3, T(0, L3 * 0.86, 0)), r: r3 * 0.80 };
    const n0 = ringVerts(nailRing0), n1 = ringVerts(nailRing1);
    // transformDirection 은 정규화하므로 단위 방향을 구한 뒤 길이를 곱한다(INTRO1 r1 결함: 손톱이 1m 떠 있었음)
    const lift = new THREE.Vector3(0, 0, 1).transformDirection(F3).multiplyScalar(0.0009);
    const shrink = (a, b, k) => a.p.clone().lerp(b.p, k).add(lift);
    const spec = isThumb ? THUMB : FINGERS[f], Lt = spec.len[0] + spec.len[1] + spec.len[2];
    const tip0 = (spec.len[0] + spec.len[1] + L3 * 0.30) / Lt, tip1 = (spec.len[0] + spec.len[1] + L3 * 0.86) / Lt;
    // 손등 쪽 면은 정점 1(60°)과 2(120°) 사이(+Z)
    const a = shrink(n0[1], n0[2], 0.12), b = shrink(n0[2], n0[1], 0.12), c2 = shrink(n1[2], n1[1], 0.1), d = shrink(n1[1], n1[2], 0.1);
    const nc = colFace(NAIL, 0.02);
    const ax0 = n0[0].c, ax1 = n1[0].c;
    const lw0 = (n0[1].low + n0[2].low) / 2, lw1 = (n1[1].low + n1[2].low) / 2;
    for (const [v, t, ax, s, lw] of [[a, tip0, ax0, strands[1], lw0], [b, tip0, ax0, strands[2], lw0], [c2, tip1, ax1, strands[2], lw1], [a, tip0, ax0, strands[1], lw0], [c2, tip1, ax1, strands[2], lw1], [d, tip1, ax1, strands[1], lw1]]) pushV(v, nc, t, ax, s, lw, dl);
    tipInfos[f] = tipInfo;
    tips[f] = new THREE.Vector3().setFromMatrixPosition(tipM);
    tips[f + '_pad'] = new THREE.Vector3(0, L3 * 0.75, -r3 * 0.9).applyMatrix4(F3);
  }

  // 손바닥: 단면 로프트(손목 → 손가락 뿌리), 8각 납작
  {
    const secs = [
      { y: -0.004, w: 0.031, t: 0.0135, tip: -0.85 },
      { y: 0.03, w: 0.041, t: 0.0155, tip: -0.6 },
      { y: 0.062, w: 0.043, t: 0.0145, tip: -0.3 },
      { y: 0.086, w: 0.042, t: 0.012, tip: -0.06 },
    ];
    const n = 8;
    const ring = (s) => {
      const ctr = new THREE.Vector3(0.0, s.y, 0).applyMatrix4(H);
      const out = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.PI / n;
        const x = Math.cos(a) * s.w, z = Math.sin(a) * s.t;
        // 손가락 뿌리 선은 가운데가 조금 앞(아치)
        const y = s.y + (s.tip > -0.1 ? -Math.abs(x) * 0.12 : 0);
        const p = new THREE.Vector3(x, y, z).applyMatrix4(H);
        const rd = p.clone().sub(ctr).normalize();
        out.push({ p, c: ctr, low: 0.5 - 0.5 * rd.dot(up) });
      }
      return out;
    };
    const R = secs.map(ring);
    const ps = Array.from({ length: n }, () => strandRng());
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = R[k], B = R[k + 1], c = colFace(SKIN);
      const q = [[A[i], secs[k].tip, i], [A[j], secs[k].tip, j], [B[j], secs[k + 1].tip, j], [B[i], secs[k + 1].tip, i]];
      for (const m of [0, 1, 2, 0, 2, 3]) { const [v, t, si] = q[m]; pushV(v.p, c, t, v.c, ps[si], v.low, delays.palm); }
    }
    // 손가락 뿌리 쪽 뚜껑
    const E = R[R.length - 1], ec = E[0].c;
    for (let i = 0; i < n; i++) {
      const c = colFace(SKIN);
      pushV(E[i].p, c, secs[3].tip, ec, ps[i], E[i].low, delays.palm);
      pushV(E[(i + 1) % n].p, c, secs[3].tip, ec, ps[(i + 1) % n], E[(i + 1) % n].low, delays.palm);
      pushV(ec, c, secs[3].tip, ec, 0.5, 0.5, delays.palm);
    }
  }

  // 손목·팔뚝(피부) + 후드 소매(녹지 않음: aTip -2)
  {
    const lathe = (prof, sides, hex, flat) => {
      const R = prof.map(([r, y]) => {
        const out = [];
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * Math.PI * 2;
          out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r * flat).applyMatrix4(A));
        }
        return out;
      });
      const ax = new THREE.Vector3().setFromMatrixPosition(A);
      for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides, c = colFace(typeof hex === 'function' ? hex(k) : hex, 0.03);
        const q = [R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]];
        for (const m of [0, 1, 2, 0, 2, 3]) pushV(q[m], c, -2, ax, 0, 0, 1);
      }
    };
    lathe([[0.024, -0.12], [0.023, -0.05], [0.025, 0.004]], 8, SKIN, 0.75);
    lathe([[0.056, -0.62], [0.05, -0.3], [0.043, -0.09], [0.038, -0.065], [0.03, -0.065]], 9, (k) => (k >= 2 ? CUFF : SLEEVE), 0.85);
  }

  const pinch = tips.thumb.clone().add(tips.index).multiplyScalar(0.5);
  const pinchPad = tips.thumb_pad.clone().add(tips.index_pad).multiplyScalar(0.5);
  return { pos, col, tip, axis, strand, low, delay, tips, tipInfos, pinch, pinchPad };
}

// GLSL_MELT 와 같은 식(감사·물방울 생성용). materials.js 를 바꾸면 여기도 바꾼다.
export function meltMaskJS(tip, delay, melt) {
  const p = Math.min(Math.max((melt - delay) / Math.max(1 - delay, 1e-3), 0), 1);
  const front = 1 - p * 1.45;
  return Math.min(Math.max((tip - front) / 0.4, 0), 1);
}
export function meltDeformJS(p, axis, tip, strand, low, delay, melt, dripLen) {
  const m = meltMaskJS(tip, delay, melt);
  const m2 = m * m;
  const r = [p[0] - axis[0], p[1] - axis[1], p[2] - axis[2]];
  const k = 1 - 0.5 * m * (1 - 0.6 * low);
  r[0] *= k; r[2] *= k; r[1] *= 1 - 0.25 * m;
  const sag = dripLen * m2 * (0.3 + 0.7 * low) * (0.6 + 0.8 * strand);
  return [axis[0] + r[0], axis[1] + r[1] - sag, axis[2] + r[2]];
}
