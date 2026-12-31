// INTRO2 로우폴리 손·팔 — rig.js 행렬(손 H·전완 A·위팔 U)로 CPU 에서 매 프레임 같은 순서로 재생성. 녹아내림은 셰이더(GLSL_MELT).
// 손 로컬: +Y 손가락, +Z 손등, x = s·u(u = 척측 좌표, s 오른손 +1·왼손 −1) — 왼손은 미러 변환이 아니라 같은 해부 상수를 반대 측으로 놓아 만든다.
// 정점 속성: aTip(손가락 길이 비율, 손끝 1·뿌리 0·손바닥 음수·팔 −2), aAxis(링 중심, 월드), aStrand(둘레 위치별 시드 0..1),
//           aLow(아래를 향한 정도 0..1), aDelay(손가락별 녹는 지연). 식은 schema.md §4.3·§5.2.
import * as THREE from 'three';
import { stream } from './prng.js';
import { ANAT, DEG } from './rig.js';

export const ORDER = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const SKIN = 0xc8a48e, SKIN_PALM = 0xd2ae98, NAIL = 0xe6cec4, SLEEVE = 0x3c4553, CUFF = 0x313946, KNUCKLE = 0xbf9a86;
const SIDES = 8;
export const ARM_MELT_SPAN = 0.30;   // INTRO3D: 팔 녹음 u 가 0 이 되는 손목에서의 거리(m)

const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RX = (a) => new THREE.Matrix4().makeRotationX(a);
const RY = (a) => new THREE.Matrix4().makeRotationY(a);
const RZ = (a) => new THREE.Matrix4().makeRotationZ(a);
const mul = (...ms) => ms.reduce((a, b) => a.clone().multiply(b));
const posOf = (m) => new THREE.Vector3().setFromMatrixPosition(m);

// 포즈 보간: poses[] 사이를 실수 인덱스로(성분별 선형)
export function blendPose(poses, k) {
  const i = Math.max(0, Math.min(poses.length - 1, Math.floor(k)));
  const j = Math.min(poses.length - 1, i + 1);
  const s = Math.max(0, Math.min(1, k - i));
  const A = poses[i], B = poses[j], out = {};
  for (const f of ORDER) out[f] = A[f].map((v, n) => v + (B[f][n] - v) * s);
  return out;
}

// 손가락 관절 사슬(순수). 반환: 마디 시작 행렬 seg[0..2](로컬 +Y 가 마디 방향), 끝 tip, 지문 쪽 접촉점 pad.
// 손가락 pose = [mcp, pip, dip, spread(척측 +)], 엄지 pose = [abd(손바닥 쪽 벌림), flex(손바닥 가로질러 굽힘), mcp, ip]
export function fingerChain(H, f, pose, s) {
  let P, ang, spec;
  if (f === 'thumb') {
    spec = ANAT.thumb;
    const [abd, flex, mcp, ip] = pose;
    const roll = spec.roll0 + spec.rollFlex * flex + spec.rollAbd * abd;   // 대립하며 회내(지문이 손가락 쪽으로)
    P = mul(H, T(s * spec.cmc[0], spec.cmc[1], spec.cmc[2]), RZ(s * (spec.radial0 - flex) * DEG), RX(-(spec.palmar0 + abd) * DEG), RY(-s * roll * DEG));
    ang = [0, mcp, ip];
  } else {
    spec = ANAT.fingers[f];
    const [mcp, pip, dip, spread] = pose;
    P = mul(H, T(s * spec.mcp[0], spec.mcp[1], spec.mcp[2]), RZ(-s * spread * DEG));
    ang = [mcp, pip, dip];
  }
  const L = spec.len;
  const S0 = mul(P, RX(-ang[0] * DEG));
  const S1 = mul(S0, T(0, L[0], 0), RX(-ang[1] * DEG));
  const S2 = mul(S1, T(0, L[1], 0), RX(-ang[2] * DEG));
  const tip = mul(S2, T(0, L[2], 0));
  const r = spec.r, flat = f === 'thumb' ? 0.8 : ANAT.FLAT;
  // 지문 접촉점: 말단 마디 70% 지점의 손바닥 쪽 표면
  const pad = new THREE.Vector3(0, L[2] * 0.7, -r[2] * flat).applyMatrix4(S2);
  return { P, seg: [S0, S1, S2], tip, pad, len: L, r, flat, ang };
}

// 충돌용 캡슐(손가락 마디 15개 + 손바닥 상자 대용 캡슐 3개). 월드. {a, b, r, name}
export function handCapsules(H, pose, s) {
  const caps = [];
  for (const f of ORDER) {
    const c = fingerChain(H, f, pose[f], s);
    for (let k = 0; k < 3; k++) {
      if (f === 'thumb' && k === 0) continue;   // 중수골은 손바닥 살 안
      const a = posOf(c.seg[k]), b = k < 2 ? posOf(c.seg[k + 1]) : posOf(c.tip);
      // 끝 반구가 손끝을 넘지 않게 끝점을 반지름만큼 당긴다(마지막 마디)
      const rr = c.r[k] * c.flat;
      if (k === 2) b.sub(b.clone().sub(a).normalize().multiplyScalar(rr * 0.9));
      caps.push({ a, b, r: rr, name: `${f}${k}` });
    }
  }
  // 손바닥: 두께 방향 반지름 0.012 캡슐 3개(요측·가운데·척측 중수골 줄)
  for (const u of [-0.022, 0.0, 0.022]) {
    caps.push({ a: new THREE.Vector3(s * u, 0.012, 0).applyMatrix4(H), b: new THREE.Vector3(s * u, 0.078, 0).applyMatrix4(H), r: 0.0115, name: `palm${u}` });
  }
  return caps;
}

// 손바닥 단면(척측 u, 높이 z) — 손등은 완만한 아치, 손바닥 쪽은 무지구(요측 근위)·소지구(척측) 볼록, 가운데 오목
const PALM_SECS = [
  { y: 0.000, w: 0.0290, td: 0.0118, tp: 0.0128, thenar: 0.0030, hypo: 0.0015, tip: -0.85 },
  { y: 0.022, w: 0.0375, td: 0.0128, tp: 0.0140, thenar: 0.0070, hypo: 0.0030, tip: -0.62 },
  { y: 0.048, w: 0.0415, td: 0.0122, tp: 0.0122, thenar: 0.0045, hypo: 0.0030, tip: -0.38 },
  { y: 0.070, w: 0.0420, td: 0.0112, tp: 0.0108, thenar: 0.0010, hypo: 0.0018, tip: -0.18 },
  { y: 0.082, w: 0.0405, td: 0.0102, tp: 0.0100, thenar: 0.0000, hypo: 0.0008, tip: -0.07, knuckle: true },
];
const PALM_N = 12;
function palmSection(sec) {
  const pts = [];
  // 12점, 반시계(로컬 x-z, 오른손 u=x 기준): 척측 모서리 → 손등(척→요) → 요측 모서리 → 손바닥(요→척)
  for (let i = 0; i < PALM_N; i++) {
    const a = (i / PALM_N) * Math.PI * 2;      // 0 = 척측(+u), π/2 = 손등(+z)
    const cu = Math.cos(a), sz = Math.sin(a);
    const u = sec.w * Math.sign(cu) * Math.pow(Math.abs(cu), 0.7);   // 모서리를 둥근 사각에 가깝게
    let z;
    if (sz >= 0) z = sec.td * Math.pow(sz, 0.75) * (1 - 0.18 * (u / sec.w) ** 2);
    else {
      const t = -Math.pow(-sz, 0.75);
      const bulge = sec.thenar * Math.max(0, -u / sec.w - 0.15) / 0.85 + sec.hypo * Math.max(0, u / sec.w - 0.35) / 0.65;
      z = t * (sec.tp + bulge) * (1 - 0.1 * (u / sec.w) ** 2);
    }
    // MCP 너클 줄: 손가락 뿌리가 아치(가운데가 앞) — 끝 단면은 각 손가락 MCP 높이를 따라간다
    let y = sec.y;
    if (sec.knuckle) {
      const F = ANAT.fingers;
      const knots = [[F.index.mcp[0] - 0.012, F.index.mcp[1] - 0.012], [F.index.mcp[0], F.index.mcp[1]], [F.middle.mcp[0], F.middle.mcp[1]], [F.ring.mcp[0], F.ring.mcp[1]], [F.pinky.mcp[0], F.pinky.mcp[1]], [F.pinky.mcp[0] + 0.012, F.pinky.mcp[1] - 0.010]];
      let k = 0; while (k < knots.length - 2 && u > knots[k + 1][0]) k++;
      const [u0, y0] = knots[k], [u1, y1] = knots[k + 1];
      const tt = Math.min(Math.max((u - u0) / (u1 - u0), 0), 1);
      y = y0 + (y1 - y0) * tt - 0.006;
    }
    pts.push([u, y, z]);
  }
  return pts;
}

// 손·팔 전체 메시(월드). params: {H, A, U, E, S, pose, delays, s, sleeve:true}
export function buildHand(params, seed) {
  const { H, A, pose, delays } = params;
  const s = params.s ?? 1;
  const rng = stream(seed, 'handcol' + (s < 0 ? 'L' : ''));
  const strandRng = stream(seed, 'strand' + (s < 0 ? 'L' : ''));
  const pos = [], col = [], tip = [], axis = [], strand = [], low = [], delay = [];
  const up = new THREE.Vector3(0, 1, 0);
  const colFace = (hex, vary = 0.03) => {
    const c = new THREE.Color(hex); const k = 1 + (rng() - 0.5) * 2 * vary;
    return [c.r * k, c.g * k, c.b * k];
  };
  const pushV = (v, c, t, ax, st, lw, dl) => {
    pos.push(v.x, v.y, v.z); col.push(...c); tip.push(t); axis.push(ax.x, ax.y, ax.z); strand.push(st); low.push(lw); delay.push(dl);
  };
  const lowOf = (p, c) => 0.5 - 0.5 * p.clone().sub(c).normalize().dot(up);
  // 링: m(행렬)·rx(가로 반폭)·rz(세로 반폭)·dz(중심을 로컬 z 로 밀기)
  const ringVerts = (ring, sides = SIDES) => {
    const ctr = new THREE.Vector3(0, 0, ring.dz || 0).applyMatrix4(ring.m);
    const out = [];
    for (let i = 0; i < sides; i++) {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      const lp = new THREE.Vector3(Math.cos(a) * ring.rx, 0, (ring.dz || 0) + Math.sin(a) * ring.rz).applyMatrix4(ring.m);
      out.push({ p: lp, c: ctr, low: lowOf(lp, ctr) });
    }
    return out;
  };
  const tube = (rings, strands, dl, hexAt, tipM, sides = SIDES, attr = null) => {
    const R = rings.map((r) => ringVerts(r, sides));
    for (let k = 0; k < R.length - 1; k++) {
      const P0 = R[k], P1 = R[k + 1];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const c = colFace(hexAt(k, i));
        const q = [[P0[i], rings[k].tip, i, k], [P0[j], rings[k].tip, j, k], [P1[j], rings[k + 1].tip, j, k + 1], [P1[i], rings[k + 1].tip, i, k + 1]];
        for (const n of [0, 1, 2, 0, 2, 3]) {
          const [v, t, si, rk] = q[n];
          // INTRO3D 팔·소매: 링 중심 축·둘레 시드·아래 정도·delay = 1 + u(링의 팔 위 위치) — armMelt 0 이면 변형 0(INTRO2 렌더 불변)
          if (attr && attr.armU) pushV(v.p, c, attr.tip, v.c, attr.strands[si], v.low, 1 + attr.armU[rk]);
          else if (attr) pushV(v.p, c, attr.tip, attr.axis, 0, 0, attr.delay); else pushV(v.p, c, t, v.c, strands[si], v.low, dl);
        }
      }
    }
    if (!tipM) return null;
    // 손끝 부채꼴(손끝 꼭짓점 속성은 하나 — 다르면 녹을 때 갈라진다)
    const last = R[R.length - 1];
    const tp = posOf(tipM), tc = last[0].c;
    // 손끝 꼭짓점 속성 = 마지막 링 평균(INTRO2 r2: 최댓값·low ≥ 0.6 으로 두면 녹을 때 꼭짓점만 20 cm 더 처져 바늘처럼 늘어남, 변 늘어남 93×)
    const tipLow = last.reduce((a, v) => a + v.low, 0) / last.length;
    const sTip = strands.reduce((a, v) => a + v, 0) / strands.length;
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const c = colFace(hexAt(R.length - 1, i));
      pushV(last[i].p, c, rings[rings.length - 1].tip, last[i].c, strands[i], last[i].low, dl);
      pushV(last[j].p, c, rings[rings.length - 1].tip, last[j].c, strands[j], last[j].low, dl);
      pushV(tp, c, 1.0, tc, sTip, tipLow, dl);
    }
    return { p: tp, axis: tc, strand: sTip, low: tipLow };
  };

  const tips = {}, tipInfos = {}, pads = {}, anchors = {};
  for (const f of ORDER) {
    const isThumb = f === 'thumb';
    const ch = fingerChain(H, f, pose[f], s);
    const [L1, L2, L3] = ch.len, [r1, r2, r3] = ch.r, fl = ch.flat;
    const Lt = isThumb ? L2 + L3 : L1 + L2 + L3;
    const [S0, S1, S2] = ch.seg;
    const half = (m, a) => mul(m, RX(-a * DEG / 2));
    const R = (m, rx, t, dz = 0, rz = null) => ({ m, rx, rz: rz ?? rx * fl, tip: t, dz });
    let rings;
    if (isThumb) {
      // 중수골(무지구 살): 굵게 시작해 MCP 로 가늘어짐 — aTip 은 손바닥 범위(음수)
      rings = [
        R(mul(S0, T(0, -0.004, 0)), r1 * 1.05, -0.5, -0.002),
        R(mul(S0, T(0, L1 * 0.45, 0)), r1 * 0.98, -0.25, -0.001),
        R(half(mul(S0, T(0, L1, 0)), ch.ang[1]), r2 * 1.12, 0.0),
        R(mul(S1, T(0, L2 * 0.5, 0)), r2 * 1.0, (L2 * 0.5) / Lt),
        R(half(mul(S1, T(0, L2, 0)), ch.ang[2]), r2 * 0.98, L2 / Lt, 0.0004),
        R(mul(S2, T(0, L3 * 0.45, 0)), r3 * 1.02, (L2 + L3 * 0.45) / Lt, -0.0008),
        R(mul(S2, T(0, L3 * 0.8, 0)), r3 * 0.86, (L2 + L3 * 0.8) / Lt, -0.0010),
        R(mul(S2, T(0, L3 * 0.95, 0)), r3 * 0.55, (L2 + L3 * 0.95) / Lt, -0.0010),
      ];
    } else {
      rings = [
        R(mul(ch.P, T(0, -0.014, 0)), r1 * 1.02, -0.12),
        R(half(S0, ch.ang[0]), r1 * 1.08, 0.0, 0.0012),                  // 너클(손등 쪽 돌출)
        R(mul(S0, T(0, L1 * 0.5, 0)), r1 * 0.95, (L1 * 0.5) / Lt),
        R(half(mul(S0, T(0, L1, 0)), ch.ang[1]), r1 * 0.97, L1 / Lt, 0.0006),
        R(mul(S1, T(0, L2 * 0.5, 0)), r2 * 0.92, (L1 + L2 * 0.5) / Lt),
        R(half(mul(S1, T(0, L2, 0)), ch.ang[2]), r2 * 0.95, (L1 + L2) / Lt, 0.0004),
        R(mul(S2, T(0, L3 * 0.45, 0)), r3 * 0.98, (L1 + L2 + L3 * 0.45) / Lt, -0.0006),  // 지문 살(손바닥 쪽)
        R(mul(S2, T(0, L3 * 0.8, 0)), r3 * 0.84, (L1 + L2 + L3 * 0.8) / Lt, -0.0008),
        R(mul(S2, T(0, L3 * 0.95, 0)), r3 * 0.52, (L1 + L2 + L3 * 0.95) / Lt, -0.0008),
      ];
    }
    const strands = Array.from({ length: SIDES }, () => strandRng());
    const dl = delays ? delays[f] : 1;
    // 손등 쪽 면(정점 1·2 사이 = +z)은 마디 위가 조금 어둡게(너클 주름)
    // 면 i 는 정점 i·i+1 사이: 0–2 손등(1 = +z 가운데, 손톱 자리), 4–6 손바닥 쪽
    const hexAt = (k, i) => (!isThumb && (k === 1 || k === 3) && i === 1 ? KNUCKLE : (i >= 4 && i <= 6 ? SKIN_PALM : SKIN));
    tipInfos[f] = tube(rings, strands, dl, hexAt, mul(S2, T(0, L3, -r3 * fl * 0.35)));
    // 손톱: 말단 마디 손등 면 위 0.5 mm(0.3–0.86 L3)
    const nr0 = ringVerts({ m: mul(S2, T(0, L3 * 0.32, 0)), rx: r3 * 0.98, rz: r3 * fl * 0.98, dz: 0 });
    const nr1 = ringVerts({ m: mul(S2, T(0, L3 * 0.88, 0)), rx: r3 * 0.80, rz: r3 * fl * 0.80, dz: -0.0004 });
    const lift = new THREE.Vector3(0, 0, 1).transformDirection(S2).multiplyScalar(0.0005);  // transformDirection 은 정규화(INTRO1 r1 교훈)
    const sh = (a, b, k) => a.p.clone().lerp(b.p, k).add(lift);
    const a = sh(nr0[1], nr0[2], 0.05), b = sh(nr0[2], nr0[1], 0.05), c2 = sh(nr1[2], nr1[1], 0.12), d = sh(nr1[1], nr1[2], 0.12);
    const t0 = isThumb ? (L2 + L3 * 0.32) / Lt : (L1 + L2 + L3 * 0.32) / Lt, t1 = isThumb ? (L2 + L3 * 0.88) / Lt : (L1 + L2 + L3 * 0.88) / Lt;
    const nc = colFace(NAIL, 0.015);
    const lw0 = (nr0[1].low + nr0[2].low) / 2, lw1 = (nr1[1].low + nr1[2].low) / 2;
    for (const [v, t, ax, st, lw] of [[a, t0, nr0[0].c, strands[1], lw0], [b, t0, nr0[0].c, strands[2], lw0], [c2, t1, nr1[0].c, strands[2], lw1], [a, t0, nr0[0].c, strands[1], lw0], [c2, t1, nr1[0].c, strands[2], lw1], [d, t1, nr1[0].c, strands[1], lw1]]) pushV(v, nc, t, ax, st, lw, dl);
    tips[f] = posOf(ch.tip);
    pads[f] = ch.pad;
  }

  // 손바닥: 단면 5장 로프트(H 로컬, x = s·u). 왼손은 점 순서를 뒤집어 로컬 x-z 에서도 반시계(감김 바깥) 유지
  {
    const toW = (q) => new THREE.Vector3(s * q[0], q[1], q[2]).applyMatrix4(H);
    const secs = PALM_SECS.map((sec) => { const pts = palmSection(sec).map(toW); return s < 0 ? pts.reverse() : pts; });
    const ctrs = PALM_SECS.map((sec) => new THREE.Vector3(0, sec.y, 0).applyMatrix4(H));
    const ps = Array.from({ length: PALM_N }, () => strandRng());
    const palmHex = (i) => { const a = ((s < 0 ? PALM_N - 1 - i : i) + 0.5) / PALM_N; return a > 0.5 ? SKIN_PALM : SKIN; };
    // INTRO3D 물방울 기점: 손바닥 가운데 단면(y 0.048)의 가장 아래 정점
    {
      let bi = 0, bl = -1; secs[2].forEach((v, i) => { const l = lowOf(v, ctrs[2]); if (l > bl) { bl = l; bi = i; } });
      anchors.palm = { p: secs[2][bi].clone(), axis: ctrs[2].clone(), strand: 0.7, low: bl, tip: PALM_SECS[2].tip, delay: delays ? delays.palm : 1 };
    }
    for (let k = 0; k < secs.length - 1; k++) for (let i = 0; i < PALM_N; i++) {
      const j = (i + 1) % PALM_N, c = colFace(palmHex(i));
      const q = [[secs[k][i], PALM_SECS[k].tip, ctrs[k], i], [secs[k][j], PALM_SECS[k].tip, ctrs[k], j], [secs[k + 1][j], PALM_SECS[k + 1].tip, ctrs[k + 1], j], [secs[k + 1][i], PALM_SECS[k + 1].tip, ctrs[k + 1], i]];
      for (const m of [0, 1, 2, 0, 2, 3]) { const [v, t, cc, si] = q[m]; pushV(v, c, t, cc, ps[si], lowOf(v, cc), delays ? delays.palm : 1); }
    }
    // 너클 쪽 뚜껑(손가락 튜브가 겹쳐 덮는다)
    const E = secs[secs.length - 1], ec = ctrs[ctrs.length - 1].clone();
    for (let i = 0; i < PALM_N; i++) {
      const c = colFace(SKIN), j = (i + 1) % PALM_N;
      pushV(E[i], c, -0.07, ec, ps[i], lowOf(E[i], ec), delays ? delays.palm : 1);
      pushV(E[j], c, -0.07, ec, ps[j], lowOf(E[j], ec), delays ? delays.palm : 1);
      pushV(ec, c, -0.07, ec, 0.5, 0.5, delays ? delays.palm : 1);
    }
    // 엄지-검지 물갈퀴: 엄지 근위 마디 뿌리 ↔ 검지 MCP 요측 ↔ 손바닥 요측 모서리(양면)
    const th = fingerChain(H, 'thumb', pose.thumb, s), ix = fingerChain(H, 'index', pose.index, s);
    const p0 = new THREE.Vector3(0, ANAT.thumb.len[0] * 0.95, 0).applyMatrix4(th.seg[0]);
    const p1 = new THREE.Vector3(0, ANAT.thumb.len[0] * 0.45, 0.004).applyMatrix4(th.seg[0]);
    const p2 = new THREE.Vector3(-s * 0.006, 0.004, 0.0).applyMatrix4(ix.P);
    const p3 = new THREE.Vector3(s * -0.036, 0.052, 0.0).applyMatrix4(H);
    const wc = p0.clone().add(p2).multiplyScalar(0.5), c = colFace(SKIN);
    for (const [x, y, z] of [[p0, p2, p3], [p0, p3, p1], [p0, p3, p2], [p0, p1, p3]]) for (const v of [x, y, z]) pushV(v, c, -0.3, wc, 0.5, lowOf(v, wc), delays ? delays.palm : 1);
  }

  // 손목·전완 피부(손목에서 A→H 로 부드럽게 굽힘) + 후드 소매(전완 → 팔꿈치 → 위팔). 녹지 않음(aTip −2)
  {
    const qA = new THREE.Quaternion().setFromRotationMatrix(A), qH = new THREE.Quaternion().setFromRotationMatrix(H);
    const W = posOf(A);
    const frameAt = (q, p) => new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1));
    const wristRing = (y, b, rx, rz) => {
      const q = qA.clone().slerp(qH, b);
      const ax = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      return { m: frameAt(q, W.clone().add(ax.multiplyScalar(y))), rx, rz, tip: -2, dz: 0 };
    };
    // INTRO3D 팔 구간 녹음: 링마다 팔 위 위치 u = 1 − (손목에서 거리)/0.30(손목 1 → 팔꿈치 0.17 → 위팔 0), 둘레 시드는 별도 스트림(앞 정점 색·시드 불변)
    const armRng = stream(seed, 'strandArm' + (s < 0 ? 'L' : ''));
    const armU = (d) => Math.min(1, Math.max(0, 1 - d / ARM_MELT_SPAN));
    const skinY = [-0.080, -0.050, -0.024, -0.008, 0.006];
    const attr = { tip: -2, armU: skinY.map((y) => armU(-y)), strands: Array.from({ length: 10 }, () => armRng()) };
    const skin = [wristRing(-0.080, 0, 0.0335, 0.0255), wristRing(-0.050, 0, 0.0315, 0.0225), wristRing(-0.024, 0.05, 0.0290, 0.0200), wristRing(-0.008, 0.3, 0.0280, 0.0185), wristRing(0.006, 0.75, 0.0290, 0.0150)];
    tube(skin, null, 1, () => SKIN, null, 10, attr);
    // 물방울 기점: 손목 피부 링(−2.4 cm)의 가장 아래 정점
    {
      const rv = ringVerts(skin[2], 10); let b = rv[0]; for (const v of rv) if (v.low > b.low) b = v;
      anchors.wrist = { p: b.p.clone(), axis: b.c.clone(), strand: 0.62, low: b.low, tip: -2, delay: 1 + attr.armU[2] };
    }
    if (params.E && params.S) {
      const E = params.E, S = params.S;
      const Za = new THREE.Vector3().setFromMatrixColumn(A, 2);
      // 소매 링 행렬: Y = 손 쪽을 향한 마디 축, Z = 전완 손등 방향을 축에 직교화(평행 이동) → 링 둘레 순서가 꼬이지 않는다
      const frameAxis = (Y, p, rx, rz) => {
        const Z = Za.clone().sub(Y.clone().multiplyScalar(Za.dot(Y))).normalize();
        const X = new THREE.Vector3().crossVectors(Y, Z);
        const m = new THREE.Matrix4().makeBasis(X, Y, Z); m.setPosition(p);
        return { m, rx, rz, tip: -2, dz: 0 };
      };
      const fa = W.clone().sub(E).normalize();     // 팔꿈치 → 손목
      const ud = E.clone().sub(S), ul = ud.length(); ud.normalize();   // 어깨 → 팔꿈치
      const onF = (d, rx, rz) => frameAxis(fa, W.clone().sub(fa.clone().multiplyScalar(d)), rx, rz);
      const onU = (d, rx, rz) => frameAxis(ud, E.clone().sub(ud.clone().multiplyScalar(d)), rx, rz);
      const bis = fa.clone().add(ud).normalize();
      const sl = [onF(0.040, 0.031, 0.025), onF(0.047, 0.040, 0.035), onF(0.100, 0.044, 0.039), onF(0.185, 0.046, 0.041),
        frameAxis(bis, E.clone().add(fa.clone().multiplyScalar(0.012)), 0.050, 0.045),
        onU(0.045, 0.051, 0.047), onU(Math.max(ul - 0.07, 0.08), 0.056, 0.050)];
      const fl = W.distanceTo(E);
      const slD = [0.040, 0.047, 0.100, 0.185, fl - 0.012, fl + 0.045, fl + Math.max(ul - 0.07, 0.08)];
      const attrS = { tip: -2, armU: slD.map(armU), strands: Array.from({ length: 9 }, () => armRng()) };
      tube(sl, null, 1, (k) => (k === 0 ? CUFF : SLEEVE), null, 9, attrS);
      // 물방울 기점: 소맷부리 바깥 링의 가장 아래 정점
      const rv = ringVerts(sl[1], 9); let b = rv[0]; for (const v of rv) if (v.low > b.low) b = v;
      anchors.cuff = { p: b.p.clone(), axis: b.c.clone(), strand: 0.55, low: b.low, tip: -2, delay: 1 + attrS.armU[1] };
    }
  }

  const pinchPad = pads.thumb.clone().add(pads.index).multiplyScalar(0.5);
  Object.assign(tipInfos, anchors);   // INTRO3D: 'palm'·'wrist'·'cuff' 물방울 기점(tip·delay 포함 — 손가락은 tip 1·손가락 delay)
  return { pos, col, tip, axis, strand, low, delay, tips, tipInfos, pads, pinchPad, padGap: pads.thumb.distanceTo(pads.index) };
}

// GLSL_MELT 와 같은 식(감사·물방울 생성용). materials.js 를 바꾸면 여기도 바꾼다.
// INTRO3D armMelt(팔 구간 녹음, 기본 0 = INTRO2 식 그대로): 팔·소매(tip −2)는 delay = 1 + u(손목 1 → 0) 로 앞선이 손목 → 팔꿈치
export function meltMaskJS(tip, delay, melt, armMelt = 0) {
  if (tip < -1.5) return Math.min(Math.max((delay - 2 + armMelt) / 0.3, 0), 1);
  const p = Math.min(Math.max((melt - delay) / Math.max(1 - delay, 1e-3), 0), 1);
  const front = 1 - p * 1.45 - armMelt * 0.8;
  return Math.min(Math.max((tip - front) / 0.4, 0), 1);
}
export function meltDeformJS(p, axis, tip, strand, low, delay, melt, dripLen, armMelt = 0) {
  const m = meltMaskJS(tip, delay, melt, armMelt);
  const m2 = m * m;
  const r = [p[0] - axis[0], p[1] - axis[1], p[2] - axis[2]];
  const k = 1 - 0.5 * m * (1 - 0.6 * low);
  r[0] *= k; r[2] *= k; r[1] *= 1 - 0.25 * m;
  let sag = dripLen * m2 * (0.3 + 0.7 * low) * (0.6 + 0.8 * strand);
  if (tip < -1.5) sag *= 0.5;
  return [axis[0] + r[0], axis[1] + r[1] - sag, axis[2] + r[2]];
}

// INTRO3D 물방울 기점(손가락 끝 밖): drips[].finger 가 'palm'·'wrist'·'cuff' 면 이 정점에서 맺힘. 반환 = tipInfos 와 같은 형식 + tip·delay
export const DRIP_ANCHORS = ['palm', 'wrist', 'cuff'];
// 물방울이 맺히는 자리(녹아내림 변형 뒤 월드) — main.js·collision_check 공용. 손가락 끝은 INTRO2 그대로 tip 1·손가락 delay
export function dripAnchorPos(hs, finger, delays, melt, dripLen, armMelt = 0) {
  const tip = hs.tip ?? 1.0, delay = hs.delay ?? delays[finger];
  return meltDeformJS([hs.p.x, hs.p.y, hs.p.z], [hs.axis.x, hs.axis.y, hs.axis.z], tip, hs.strand, hs.low, delay, melt, dripLen, armMelt);
}
