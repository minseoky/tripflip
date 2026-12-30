// INTRO3A 삶의 단서 소품(콘티 §3 C1·C2, D2 = 중): 독촉 고지서 봉투 더미 · 뒤집힌 사진 액자.
// 형상 정의 하나를 메시(room 쪽 build*)와 충돌 형상(*Shapes)이 같이 쓴다(props.js 와 같은 규약). 글자·숫자·상표·얼굴·이미지 0.
// 좌표: 월드(m, +Y 위). 책상 DESK(x −1.6..−1.02, z −1.65..−0.35, 윗면 0.74). 앉은 사람은 +x 쪽에서 −x 를 보고, 사람의 왼쪽 = +z.
import * as THREE from 'three';

export const DESK_TOP = 0.74;
export const SHELF_TOP = 1.371;   // room.js 선반 상자(중심 y 1.36, 두께 0.022) 윗면

// ---- 봉투 더미: 책상 앞쪽 왼 모서리(사람 쪽 +x, 왼쪽 +z). 창 봉투 4장, 붉은 띠, 맨 위 한 장만 윗변이 뜯겨 편지가 삐져나옴 ----
// 봉투 로컬: u = 긴 변(길이 L), v = 짧은 변(폭 W, +v = 띠가 있는 윗변), y = 위. 윗면을 영역 격자로 나눠 칠한다(데칼 겹침 0 → z-fighting 0).
export const ENVELOPES = {
  cx: -1.165, cz: -0.49, yaw: 0.25,           // 더미 중심(월드)·더미 회전(rad, Y) — 책상 모서리 안쪽 ≥ 5 mm(테스트 고정)
  L: 0.22, W: 0.11, T: 0.0014, gap: 0.0002,   // DL 창 봉투(22×11 cm — 고지서 표준), 편지가 든 두께 1.4 mm, 장 사이 0.2 mm
  margin: 0.006,
  band: { w: 0.032, inset: 0.007 },           // 붉은 띠: 윗변에서 7 mm 안쪽, 폭 32 mm = 봉투 폭의 29 %(전역 135 단계 C2 근경에서 ≥ 3 내부 px, C1 원경은 '붉은 줄 무늬 종이'로 — §4.4)
  line: { w: 0.005, gap: 0.004 },             // 띠 아래 가는 붉은 줄(공문 봉투 이중 띠)
  win: { u0: -0.082, u1: 0.020, v0: -0.040, v1: -0.006 },   // 주소 창(반투명 종이색 — 비어 있음)
  sheets: [
    { dx: 0.005, dz: -0.006, yaw: -0.10, col: 0xe4e0d6 },
    { dx: -0.008, dz: 0.005, yaw: 0.08, col: 0xd5cab2 },     // 옅은 크라프트 — 서로 다른 곳에서 온 고지서
    { dx: 0.006, dz: 0.002, yaw: -0.035, col: 0xe8e5de },
    { dx: -0.002, dz: -0.003, yaw: 0.13, col: 0xe2ded3, torn: true },
  ],
  torn: { cut: 0.0045, teeth: 13, amp: 0.0026 },             // 뜯긴 윗변: 윗변에서 4.5 mm 아래까지 톱니(진폭 2.6 mm)
  letter: { u0: -0.088, u1: 0.084, out: 0.038, crease: 0.014, lift: 0.008, col: 0xf1efe9, crease_col: 0xd9d6ce, t: 0.0004 },
  colors: { band: 0xe0501e, line: 0x8a2a1a, win: 0xb3bcc2, side: 0xb9b3a6, opening: 0x6f6a60 },   // carpet_red 토큰(§2)
};

// 장 k 의 로컬→월드 행렬(바닥 높이 = 책상 + k·(T+gap))
export function envelopeMatrix(k) {
  const E = ENVELOPES, s = E.sheets[k];
  const y = DESK_TOP + k * (E.T + E.gap);
  return new THREE.Matrix4().makeTranslation(E.cx, y, E.cz)
    .multiply(new THREE.Matrix4().makeRotationY(E.yaw))
    .multiply(new THREE.Matrix4().makeTranslation(s.dx, 0, s.dz))
    .multiply(new THREE.Matrix4().makeRotationY(s.yaw));
}

// 윗면 영역: (u, v) → 색 키
function envelopeRegion(u, v) {
  const E = ENVELOPES, hv = E.W / 2;
  const bandHi = hv - E.band.inset, bandLo = bandHi - E.band.w;
  const lineHi = bandLo - E.line.gap, lineLo = lineHi - E.line.w;
  const inU = u > -E.L / 2 + E.margin && u < E.L / 2 - E.margin;
  if (inU && v > bandLo && v < bandHi) return 'band';
  if (inU && v > lineLo && v < lineHi) return 'line';
  if (u > E.win.u0 && u < E.win.u1 && v > E.win.v0 && v < E.win.v1) return 'win';
  return 'paper';
}

// 봉투 한 장(로컬). b: Builder(행렬 push 는 호출자). torn = 윗변 톱니 + 편지
export function envelopeSheet(b, k) {
  const E = ENVELOPES, s = E.sheets[k], C = E.colors, hv = E.W / 2, hu = E.L / 2;
  const bandHi = hv - E.band.inset, bandLo = bandHi - E.band.w, lineHi = bandLo - E.line.gap, lineLo = lineHi - E.line.w;
  const vTop = s.torn ? hv - E.torn.cut : hv;   // 뜯긴 장: 몸통 윗변(톱니는 이 위로 따로)
  const us = [-hu, -hu + E.margin, E.win.u0, E.win.u1, hu - E.margin, hu];
  const vs = [-hv, E.win.v0, E.win.v1, lineLo, lineHi, bandLo, bandHi, vTop].filter((v, i, a) => v <= vTop + 1e-9 && a.indexOf(v) === i).sort((p, q) => p - q);
  const col = { paper: s.col, band: C.band, line: C.line, win: C.win };
  const T = E.T;
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
    const u0 = us[i], u1 = us[i + 1], v0 = vs[j], v1 = vs[j + 1];
    const reg = envelopeRegion((u0 + u1) / 2, (v0 + v1) / 2);
    b.quad([u0, T, v1], [u1, T, v1], [u1, T, v0], [u0, T, v0], col[reg], reg === 'paper' ? 0.015 : 0.01);   // 윗면(+y)
  }
  // 아랫면: 윗면과 같은 u·v 분할의 외곽만 쓰는 한 장(책상에 닿아 안 보임)
  b.quad([-hu, 0, -hv], [hu, 0, -hv], [hu, 0, vTop], [-hu, 0, vTop], s.col, 0.0);
  // 옆면: 외곽을 윗면 분할점마다 끊어 T-접합 0
  const side = (a, c, hex) => b.quad([a[0], 0, a[1]], [c[0], 0, c[1]], [c[0], T, c[1]], [a[0], T, a[1]], hex, 0.0);
  for (let i = 0; i < us.length - 1; i++) side([us[i + 1], -hv], [us[i], -hv], C.side);                 // 아래 긴 변(-v)
  for (let j = 0; j < vs.length - 1; j++) { side([-hu, vs[j + 1]], [-hu, vs[j]], C.side); side([hu, vs[j]], [hu, vs[j + 1]], C.side); }
  if (!s.torn) { for (let i = 0; i < us.length - 1; i++) side([us[i], hv], [us[i + 1], hv], C.side); return; }
  // 뜯긴 윗변: vTop 위로 톱니 띠(윗면·아랫면·안쪽이 보이는 어두운 단면)
  const n = E.torn.teeth, amp = E.torn.amp;
  const tooth = (i) => vTop + (i % 2 ? amp : amp * 0.35) * (1 + 0.25 * Math.sin(i * 2.3));
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([-hu + (E.L * i) / n, i === 0 || i === n ? vTop + amp * 0.2 : tooth(i)]);
  for (let i = 0; i < n; i++) {
    const [ua, va] = pts[i], [uc, vc] = pts[i + 1];
    b.quad([ua, T, vTop], [ua, T, va], [uc, T, vc], [uc, T, vTop], s.col, 0.015);   // 톱니 윗면
    b.quad([ua, 0, va], [ua, 0, vTop], [uc, 0, vTop], [uc, 0, vc], s.col, 0.0);     // 톱니 아랫면
    b.quad([ua, 0, va], [uc, 0, vc], [uc, T, vc], [ua, T, va], C.opening, 0.0);     // 찢긴 단면(봉투 속 그늘)
  }
  side([-hu, vTop], [-hu, pts[0][1]], C.side); side([hu, pts[n][1]], [hu, vTop], C.side);
  // 편지(세 번 접은 빈 종이): 봉투 속(두께 가운데)에서 윗변 밖으로 out 만큼, 끝이 lift 만큼 들림. 접힌 선은 색 차이로만
  const Lt = E.letter, y0 = T / 2, vIn = vTop - 0.02, vOut = hv + Lt.out, vCr = hv + Lt.crease;
  const yAt = (v) => y0 + Math.max(0, (v - vTop) / (vOut - vTop)) * Lt.lift;
  const strip = (va, vb, hex) => {
    b.quad([Lt.u0, yAt(vb) + Lt.t / 2, vb], [Lt.u1, yAt(vb) + Lt.t / 2, vb], [Lt.u1, yAt(va) + Lt.t / 2, va], [Lt.u0, yAt(va) + Lt.t / 2, va], hex, 0.01);
    b.quad([Lt.u0, yAt(va) - Lt.t / 2, va], [Lt.u1, yAt(va) - Lt.t / 2, va], [Lt.u1, yAt(vb) - Lt.t / 2, vb], [Lt.u0, yAt(vb) - Lt.t / 2, vb], hex, 0.0);
  };
  strip(vIn, vTop, Lt.col); strip(vTop, vCr - 0.0012, Lt.col); strip(vCr - 0.0012, vCr + 0.0012, Lt.crease_col); strip(vCr + 0.0012, vOut, Lt.col);
  b.quad([Lt.u0, yAt(vOut) - Lt.t / 2, vOut], [Lt.u1, yAt(vOut) - Lt.t / 2, vOut], [Lt.u1, yAt(vOut) + Lt.t / 2, vOut], [Lt.u0, yAt(vOut) + Lt.t / 2, vOut], Lt.crease_col, 0.0);
}

// 충돌용 OBB(월드): 장마다 상자 + 편지. {name, c(로컬 중심), h(반길이), m(로컬→월드)}
export function envelopeBoxes() {
  const E = ENVELOPES, out = [];
  E.sheets.forEach((s, k) => {
    const m = envelopeMatrix(k);
    const vTop = s.torn ? E.W / 2 - E.torn.cut + E.torn.amp : E.W / 2;
    out.push({ name: `envelope${k}`, c: [0, E.T / 2, (vTop - E.W / 2) / 2], h: [E.L / 2, E.T / 2, (vTop + E.W / 2) / 2], m });
    if (s.torn) {
      const Lt = E.letter, v0 = E.W / 2 - E.torn.cut - 0.02, v1 = E.W / 2 + Lt.out;
      out.push({ name: 'envelope_letter', c: [(Lt.u0 + Lt.u1) / 2, E.T / 2 + Lt.lift / 2, (v0 + v1) / 2], h: [(Lt.u1 - Lt.u0) / 2, Lt.lift / 2 + Lt.t, (v1 - v0) / 2], m });
    }
  });
  return out;
}

// ---- 뒤집힌 사진 액자: 선반 오른쪽 끝(C1 시점에서 오른쪽 = 월드 −z 끝). 얼굴·이미지 0 — 앞면은 보이지 않는다 ----
// mode 'facedown' = 앞면을 선반에 대고 엎어 둠(뒤판·받침 다리가 위로), 'turned' = 세운 채 뒤로 돌려 둠(뒤판·받침이 방 쪽).
// 액자 로컬: x = 가로(짧은 변 W), y = 세로(긴 변 H), z = 두께(앞면 −z, 뒤판 +z). 받침 다리는 뒤판 위쪽에 경첩.
export const PHOTO_FRAME = {
  mode: 'facedown',            // 콘티 §3 C1 "뒷면 받침이 보이게 엎어 둠" — 받침 다리가 위로 선 실루엣이 135 단계에서도 '엎은 액자'로 읽힘
  cx: -1.47, cz: -1.358,       // 선반 위 중심(월드), 선반 x −1.59..−1.35 · z −1.5..−0.5, 책은 z −1.21 부터(room.js SHELF_BOOKS_Z0)
  W: 0.20, H: 0.25, D: 0.02, rail: 0.02,         // A4 사진(8×10") 액자 바깥 치수, 몰딩 폭 20 mm — 4×6 은 C1 원경(135 단계)에서 받침만 2–3 px 로 남아 키움
  back: { inset: 0.003, col: 0x8a7458 },          // 뒤판(갈색 판지) — 몰딩 윗면보다 3 mm 안
  strut: { w: 0.05, len: 0.17, t: 0.004, hinge: 0.06, open: 58, col: 0x7a654b },      // 받침 다리: 위끝에서 60 mm 경첩, 58° 벌림
  tilt: 14,                    // turned: 뒤로 젖힌 각(도) — 받침 다리 끝과 액자 아래 모서리가 선반에 닿음
  yaw: -0.10,                  // 선반 위 돌림(rad)
  colors: { rail: 0x2f2a26, railTop: 0x3d3631, glassEdge: 0x7f8b8f, hinge: 0x55504a },
};

// 액자 로컬 → 월드
export function photoFrameMatrix() {
  const P = PHOTO_FRAME, D = Math.PI / 180;
  const m = new THREE.Matrix4().makeTranslation(P.cx, SHELF_TOP, P.cz).multiply(new THREE.Matrix4().makeRotationY(P.yaw));
  if (P.mode === 'facedown') {
    // 앞면(−z)이 아래: 로컬 z → 월드 +y, 긴 변(y) → 월드 −z 방향. 두께 절반만큼 띄움
    return m.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, 0, P.D / 2));
  }
  // turned: 세워서 뒤판(+z)이 방(+x)을 보게. 아래 뒤 모서리를 축으로 뒤(받침 쪽)로 tilt 만큼 젖힘(앞 아래 모서리는 D·sin(tilt) 들림)
  const a = P.tilt * D;
  return m.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))
    .multiply(new THREE.Matrix4().makeRotationX(a))
    .multiply(new THREE.Matrix4().makeTranslation(0, P.H / 2, -P.D / 2));
}

// 받침 다리 행렬(액자 로컬): 경첩 = 뒤판 위끝에서 hinge 아래, 뒤판 면(+z = D/2 − inset)에서 open 각으로 벌어져 아래로 뻗음
export function strutMatrix() {
  const P = PHOTO_FRAME, st = P.strut, D = Math.PI / 180;
  let open = st.open;
  if (P.mode === 'turned') open = strutOpenTurned();
  return new THREE.Matrix4().makeTranslation(0, P.H / 2 - st.hinge, P.D / 2 - P.back.inset)
    .multiply(new THREE.Matrix4().makeRotationX(-open * D));   // 아래(−y)로 뻗은 다리를 +z(뒤)쪽으로 벌림: Rx(−o)·(0,−1,0) = (0, −cos o, +sin o)
}

// turned 모드: 다리 끝이 선반(액자 아래 모서리와 같은 높이)에 닿는 벌림 각을 푼다 — 액자가 실제로 서 있을 수 있는 각
export function strutOpenTurned() {
  const P = PHOTO_FRAME, st = P.strut, D = Math.PI / 180;
  const a = P.tilt * D;
  // 액자 로컬에서 경첩 p = (0, H/2 − hinge, D/2 − inset)(원점 = 액자 중심, turned 행렬은 아래 뒤 모서리(z = +D/2) 기준으로 Rx(a))
  // 월드 높이(선반 기준) h(q) = (q.y + H/2)·cos a − (q.z − D/2)·sin a. 다리 끝 = p + len·(0, −cos o, sin o)
  const py = P.H / 2 - st.hinge, pz = P.D / 2 - P.back.inset;
  let lo = 0, hi = 89;
  const tipH = (o) => (py - st.len * Math.cos(o * D) + P.H / 2) * Math.cos(a) - (pz + st.len * Math.sin(o * D) - P.D / 2) * Math.sin(a);
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (tipH(mid) > 0) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

// 액자 메시(로컬). 몰딩 4개 + 뒤판 + 앞 유리 테두리(엎어진 쪽은 안 보임) + 받침 다리(쐐기) + 경첩
export function photoFrameMesh(b) {
  const P = PHOTO_FRAME, C = P.colors, hw = P.W / 2, hh = P.H / 2, hd = P.D / 2, r = P.rail;
  const faces = { topColor: C.railTop };
  b.box([0, hh - r / 2, 0], [P.W, r, P.D], C.rail, faces, 0.03);
  b.box([0, -hh + r / 2, 0], [P.W, r, P.D], C.rail, faces, 0.03);
  b.box([-hw + r / 2, 0, 0], [r, P.H - 2 * r, P.D], C.rail, faces, 0.03);
  b.box([hw - r / 2, 0, 0], [r, P.H - 2 * r, P.D], C.rail, faces, 0.03);
  // 뒤판: 몰딩 안쪽을 메우는 판(뒤 면이 몰딩 뒤 면보다 inset 안). 앞쪽은 어두운 유리 면(보이지 않음 — 이미지 없음)
  const zb = hd - P.back.inset;
  b.quad([-hw + r, -hh + r, zb], [hw - r, -hh + r, zb], [hw - r, hh - r, zb], [-hw + r, hh - r, zb], P.back.col, 0.03);
  b.quad([hw - r, -hh + r, -hd + 0.002], [-hw + r, -hh + r, -hd + 0.002], [-hw + r, hh - r, -hd + 0.002], [hw - r, hh - r, -hd + 0.002], C.glassEdge, 0.0);
  // 받침 다리: 얇은 판(경첩에서 아래로 len), 끝 쪽이 조금 좁은 사다리꼴 + 경첩 띠
  const st = P.strut;
  b.push(strutMatrix());
  const w0 = st.w / 2, w1 = st.w * 0.38, L = st.len, t = st.t;
  const q = [[-w0, 0], [w0, 0], [w1, -L], [-w1, -L]];
  b.quad([q[0][0], q[0][1], t], [q[3][0], q[3][1], t], [q[2][0], q[2][1], t], [q[1][0], q[1][1], t], st.col, 0.02);   // 바깥 면
  b.quad([q[0][0], q[0][1], 0], [q[1][0], q[1][1], 0], [q[2][0], q[2][1], 0], [q[3][0], q[3][1], 0], st.col, 0.02);  // 안쪽 면
  for (let i = 0; i < 4; i++) { const a = q[i], c = q[(i + 1) % 4]; b.quad([a[0], a[1], 0], [a[0], a[1], t], [c[0], c[1], t], [c[0], c[1], 0], 0x5e4e3a, 0.0); }
  b.pop();
  b.box([0, hh - st.hinge + 0.003, zb + 0.0012], [st.w * 1.15, 0.008, 0.0024], C.hinge, { back: false }, 0.0);   // 뒤판에 붙은 면은 생략(같은 평면 z-fighting 0)
}

// 충돌용 OBB(월드): 액자 몸통 + 받침 다리
export function photoFrameBoxes() {
  const P = PHOTO_FRAME, M = photoFrameMatrix(), st = P.strut;
  const sm = M.clone().multiply(strutMatrix());
  return [
    { name: 'photo_frame', c: [0, 0, 0], h: [P.W / 2, P.H / 2, P.D / 2], m: M },
    { name: 'photo_frame_strut', c: [0, -st.len / 2, st.t / 2], h: [st.w / 2, st.len / 2, st.t / 2], m: sm },
  ];
}

// 액자의 월드 꼭짓점 최저 높이(선반 위에 놓였는지 테스트용)
export function photoFrameMinY() {
  const M = photoFrameMatrix(), P = PHOTO_FRAME;
  let minY = Infinity;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) minY = Math.min(minY, new THREE.Vector3(sx * P.W / 2, sy * P.H / 2, sz * P.D / 2).applyMatrix4(M).y);
  return minY;
}
export function strutTipWorld() {
  const M = photoFrameMatrix().multiply(strutMatrix());
  return new THREE.Vector3(0, -PHOTO_FRAME.strut.len, 0).applyMatrix4(M);
}
