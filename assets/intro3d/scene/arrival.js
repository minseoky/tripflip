// INTRO3A 도착 장면 자산(콘티 §3 C8): 카운터 창구 변형(마키 하강·턱·번호표 함) · 버섯 갓 바닥 · 무그 뒷모습 스프라이트 쿼드 + 격자 정렬.
// 형상 정의(상수·꼭짓점 함수)를 메시와 단위 테스트가 같이 쓴다(props.js·clues.js 와 같은 규약). 글자·숫자·상표 0. 선택 B(촉수·번호표)는 없음(D3 = A).
// 좌표: 월드(m, +Y 위). 창 벽 z −2.0, 무그 마커 자리 (0, 0, −0.6). 상태 트랙(없으면 기본값 — schema.md §4.7):
//   counter.lower 0..1(마키 하강 + 창구가 바닥에서 솟음), capfloor.fill 0..1(갓이 웅덩이 자리에서 자람), moog.sprite step(표시), moog.fill 0..1(아래→위 색 채움)
import * as THREE from 'three';
import { Builder, M } from './geom.js';
import { makeMaterial } from './materials.js';
import { stream } from './prng.js';
import { MOOG_BACK, MOOG_BACK_PAL } from './moog_back.js';
import { GLIM_FRONT, GLIM_BACK, GLIM_ORDER, GLIM_PAL, GLIM_ORDER_ALPHA } from './glim_sprites.js';

const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// ---- 카운터 창구 ----
// 마키(room.js portal_neon: 바깥 시안 y 0.80–2.06, 안쪽 마젠타 0.93–1.93, 전구, 엠블럼 2.2)와 창틀(window_frame)이 drop 만큼 내려와 창구 틀이 되고
// (창틀 = 유리를 두른 흰 테, 가운데 살은 두 칸 창), 블라인드는 위로 말려 올라간다(창구가 열림). 내려간 창틀 위로 드러나는 창 구멍은 벽 패치(plug)가 페이드로 메운다.
// 창구 몸체(아래 판·턱·어두운 창 안쪽·유리 + 반달 구멍·번호표 함)는 바닥(y 0)을 기준으로 y 스케일 0 → 1 로 솟는다(바닥 아래는 바닥 면이 가린다).
export const COUNTER = {
  drop: 0.62,                       // 마키 하강량(m): 안쪽 마젠타 아래변 0.93 → 0.31(창구 판 뒤로 숨음), 엠블럼 2.2 → 1.58
  zWall: -2.0,
  base: { hx: 0.70, y1: 0.42, z0: -1.995, z1: -1.83, col: 0x8a2a1a, trim: 0xd9a01a },          // 아래 판(carpet_red 짙은 쪽 + 놋쇠 줄). 깊이 16.5 cm = 내려간 창턱(z −1.84 까지)을 감쌈
  ledge: { hx: 0.74, y0: 0.42, y1: 0.455, z0: -1.995, z1: -1.77, col: 0xd9a01a, edge: 0x8a5a10 },  // 턱(놋쇠): 판보다 6 cm 앞으로
  inside: { hx: 0.66, y0: 0.455, y1: 1.28, z: -1.985, col: 0x120a2a },                          // 창 안쪽 어둠 = 게임 바탕(PAL[1] bg_indigo)
  glass: { hx: 0.60, y0: 0.47, y1: 1.22, z: -1.975, col: 0x1d1446, hole: { x: -0.30, r: 0.085, seg: 10 } }, // 유리 판(한 단계 밝은 남색) + 왼쪽 칸 아래 반달 구멍(가운데 살을 피함)
  plug: { x0: -0.63, x1: 0.63, y0: 1.27, y1: 1.89, z: -1.997, col: 0x828b95 },                    // 창 구멍 위쪽(내려간 창틀 위) 벽 패치 — room.js COL.wall
  blindsTop: 1.835,                                                                                // 블라인드 말림 축(맨 위 날개 높이)
  ticket: { x: 0.50, w: 0.12, h: 0.17, d: 0.10, z: -1.82, col: 0xe0501e, face: 0x8a2a1a, slot: 0x05030f, tab: 0xf2eefa, button: 0xffe03a }, // 번호표 함(턱 위 오른쪽)
};

// 창구 몸체 메시(로컬 = 월드, 바닥 y 0 기준으로 스케일). 반환 Builder
export function counterBuilder(seed) {
  const C = COUNTER, b = new Builder(stream(seed, 'counter'), 0.0);
  const { base, ledge, inside, glass, ticket } = C;
  // 아래 판 + 위 가장자리 놋쇠 줄(앞면만 색을 나눔: 같은 평면 겹침 없이 띠로 자름)
  b.box([0, base.y1 / 2, (base.z0 + base.z1) / 2], [2 * base.hx, base.y1, base.z1 - base.z0], base.col, { bottom: false, back: false }, 0.02);
  b.quad([-base.hx, base.y1 - 0.03, base.z1 + 0.0006], [base.hx, base.y1 - 0.03, base.z1 + 0.0006], [base.hx, base.y1 - 0.018, base.z1 + 0.0006], [-base.hx, base.y1 - 0.018, base.z1 + 0.0006], base.trim, 0);
  // 아래 판 세로 홈 3줄(판이 덩어리가 아니라 '카운터 앞판'으로 읽히게) — 앞면에서 0.6 mm 띄운 어두운 띠
  for (const x of [-0.35, 0, 0.35]) b.quad([x - 0.008, 0.04, base.z1 + 0.0006], [x + 0.008, 0.04, base.z1 + 0.0006], [x + 0.008, base.y1 - 0.06, base.z1 + 0.0006], [x - 0.008, base.y1 - 0.06, base.z1 + 0.0006], 0x5a1a10, 0);
  // 턱
  b.box([0, (ledge.y0 + ledge.y1) / 2, (ledge.z0 + ledge.z1) / 2], [2 * ledge.hx, ledge.y1 - ledge.y0, ledge.z1 - ledge.z0], ledge.col, { back: false, frontColor: ledge.edge }, 0.02);
  // 창 안쪽 어둠(벽 앞 1.5 cm 판)
  b.quad([-inside.hx, inside.y0, inside.z], [inside.hx, inside.y0, inside.z], [inside.hx, inside.y1, inside.z], [-inside.hx, inside.y1, inside.z], inside.col, 0);
  // 유리 판: 반달 구멍(아래 가운데)을 뺀 둘레를 부채꼴·사각으로 채움(구멍 안은 뒤의 어둠이 보임)
  const H = glass.hole, n = H.seg, hx0 = H.x;
  const yb = glass.y0, ring = [];
  for (let k = 0; k <= n; k++) { const a = Math.PI * k / n; ring.push([hx0 + Math.cos(a) * H.r, yb + Math.sin(a) * H.r]); }   // +x → −x
  const z = glass.z, gx = glass.hx, gy1 = glass.y1;
  // 구멍 위 반달 둘레 → 유리 위변으로 이어지는 띠(부채꼴 사다리꼴). 위변은 구멍 중심 기준 좌우 폭을 n 등분
  for (let k = 0; k < n; k++) {
    const [x0, y0] = ring[k], [x1, y1] = ring[k + 1];
    const tx0 = gx - (2 * gx) * k / n, tx1 = gx - (2 * gx) * (k + 1) / n;
    b.quad([x0, y0, z], [tx0, gy1, z], [tx1, gy1, z], [x1, y1, z], glass.col, 0);
  }
  // 구멍 좌우 아래 삼각(유리 아래변 y0 에서 반달 양 끝까지)
  b.quad([hx0 + H.r, yb, z], [gx, yb, z], [gx, gy1, z], [gx, gy1, z], glass.col, 0);
  b.quad([-gx, yb, z], [hx0 - H.r, yb, z], [-gx, gy1, z], [-gx, gy1, z], glass.col, 0);
  // 유리 가장자리 하이라이트 한 줄(왼쪽 위 → 빛 받는 모서리)
  b.quad([-gx, gy1 - 0.012, z + 0.0006], [gx * 0.2, gy1 - 0.012, z + 0.0006], [gx * 0.2, gy1 - 0.004, z + 0.0006], [-gx, gy1 - 0.004, z + 0.0006], 0x2a1f6b, 0);
  // 번호표 함: 상자 + 어두운 앞면 + 뽑는 구멍(검정) + 삐져나온 흰 번호표(글자 없음) + 둥근 누름 단추
  const T = ticket, ty0 = ledge.y1, cz = T.z;
  b.box([T.x, ty0 + T.h / 2, cz], [T.w, T.h, T.d], T.col, { bottom: false, frontColor: T.face }, 0.02);
  const zf = cz + T.d / 2 + 0.0006;
  b.quad([T.x - 0.03, ty0 + 0.085, zf], [T.x + 0.03, ty0 + 0.085, zf], [T.x + 0.03, ty0 + 0.097, zf], [T.x - 0.03, ty0 + 0.097, zf], T.slot, 0);
  // 번호표(종이): 구멍에서 앞으로 2.6 cm, 끝이 아래로 살짝 처짐(두께 0 판 2장 — 앞뒤)
  const tab = [[T.x - 0.022, ty0 + 0.091, zf], [T.x + 0.022, ty0 + 0.091, zf], [T.x + 0.022, ty0 + 0.082, zf + 0.026], [T.x - 0.022, ty0 + 0.082, zf + 0.026]];
  b.quad(tab[0], tab[3], tab[2], tab[1], T.tab, 0);
  b.quad(tab[0], tab[1], tab[2], tab[3], T.tab, 0);
  // 단추: 8각 원판(앞면 0.8 mm 띄움)
  const bx = T.x, by = ty0 + 0.045, br = 0.016;
  for (let k = 0; k < 8; k++) {
    const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2;
    b.tri([bx, by, zf + 0.0002], [bx + Math.cos(a0) * br, by + Math.sin(a0) * br, zf + 0.0002], [bx + Math.cos(a1) * br, by + Math.sin(a1) * br, zf + 0.0002], T.button, 0);
  }
  return b;
}

// 창구 충돌·배치 검사용 상자(월드, lower = 1): 아래 판·턱·번호표 함
export function counterBoxes() {
  const { base, ledge, ticket: T } = COUNTER;
  return [
    { name: 'counter_base', c: [0, base.y1 / 2, (base.z0 + base.z1) / 2], h: [base.hx, base.y1 / 2, (base.z1 - base.z0) / 2] },
    { name: 'counter_ledge', c: [0, (ledge.y0 + ledge.y1) / 2, (ledge.z0 + ledge.z1) / 2], h: [ledge.hx, (ledge.y1 - ledge.y0) / 2, (ledge.z1 - ledge.z0) / 2] },
    { name: 'counter_ticket', c: [T.x, ledge.y1 + T.h / 2, T.z], h: [T.w / 2, T.h / 2, T.d / 2] },
  ];
}

// counter.lower t → 마키 y 이동·창구 y 스케일·창 유리 빛 배율
export function counterState(t) {
  const s = smooth(0, 1, t);
  // INTRO3C: 창 유리 빛은 하강 초반(0–0.3)에 먼저 꺼지고, 벽 패치는 그 뒤(0.1–0.45)에 차오른다 — 내려가는 창틀 위로 노란 유리·반투명 혼합색
  // (주황·초록 양자화 띠, r1 1356–1373)이 드러나지 않게. 끝값(0·1)은 INTRO3A 와 같음
  return { marqueeDy: -COUNTER.drop * s, bodyScaleY: smooth(0.15, 1, t), glassK: 1 - smooth(0, 0.3, t), visible: t > 0.0005,
    blindsScaleY: 1 - smooth(0, 0.6, t), plugAlpha: smooth(0.1, 0.45, t) };
}

// ---- 버섯 갓 바닥(1막 「용해하는 버섯 달」의 발판) ----
// 낮은 돔(16각, 고리 4) + 테 밑 그늘 띠 + 앰버 점 7개(돔 표면 위 1.5 mm 6각 원판). 중심 = 무그 마커 자리.
export const CAPFLOOR = {
  c: [0, 0.003, -0.6], R: 0.62, H: 0.05, sides: 16,   // c.y 3 mm: 테가 바닥과 같은 평면에 놓이지 않게(z-fighting 0)
  rings: [1.0, 0.82, 0.58, 0.30],          // 반지름 비(바깥 → 안)
  colors: { rim: 0x0f5a7a, mid: 0x1aa0c8, top: 0x1aa0c8, under: 0x0b4660, dot: 0xffc48a },   // floor_cap 토큰(콘티 §2). under = 테 밑 띠(rim 보다 한 단계 어둡게 — 남보라로 양자화되지 않는 청록)
  dots: [[0.0, 0.42, 0.06], [1.15, 0.30, 0.05], [2.2, 0.47, 0.055], [3.25, 0.26, 0.045], [4.1, 0.44, 0.06], [5.2, 0.33, 0.05], [0.6, 0.12, 0.04]],   // [각 rad, 반지름 비, 점 반지름 m]
  lift: 0.0015,
};
// 돔 높이(중심에서 거리 r) — 테에서 0, 중심에서 H
export const capHeight = (r) => CAPFLOOR.H * Math.max(0, 1 - (r / CAPFLOOR.R) ** 2);

export function capfloorBuilder(seed) {
  const C = CAPFLOOR, b = new Builder(stream(seed, 'capfloor'), 0.03);
  const n = C.sides, rs = C.rings.map((k) => k * C.R);
  const P = (r, k) => { const a = (k / n) * Math.PI * 2; return [Math.cos(a) * r, capHeight(r), -Math.sin(a) * r]; };
  // 테 밑 그늘(바닥 위 2 mm 띠, 돔 바깥 3 cm) — 갓이 바닥에서 떠 보이지 않게
  for (let k = 0; k < n; k++) {
    const o0 = P(C.R + 0.03, k), o1 = P(C.R + 0.03, k + 1);
    b.quad([o0[0], -0.001, o0[2]], [o1[0], -0.001, o1[2]], P(C.R, k + 1), P(C.R, k), C.colors.under, 0.0);
  }
  for (let i = 0; i < rs.length - 1; i++) {
    const col = i === 0 ? C.colors.rim : C.colors.mid;
    for (let k = 0; k < n; k++) b.quad(P(rs[i], k), P(rs[i], k + 1), P(rs[i + 1], k + 1), P(rs[i + 1], k), col);
  }
  const top = [0, C.H, 0];
  for (let k = 0; k < n; k++) b.tri(top, P(rs[rs.length - 1], k), P(rs[rs.length - 1], k + 1), C.colors.top);
  // 점: 돔 표면 법선 방향으로 lift 만큼 띄운 6각 원판
  for (const [a, rk, pr] of C.dots) {
    const r = rk * C.R, cx = Math.cos(a) * r, cz = -Math.sin(a) * r;
    const hgt = (x, z) => capHeight(Math.hypot(x, z)) + C.lift;
    const c = [cx, hgt(cx, cz), cz];
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2 + a, a1 = ((k + 1) / 6) * Math.PI * 2 + a;
      const p0 = [cx + Math.cos(a0) * pr, 0, cz - Math.sin(a0) * pr], p1 = [cx + Math.cos(a1) * pr, 0, cz - Math.sin(a1) * pr];
      p0[1] = hgt(p0[0], p0[2]); p1[1] = hgt(p1[0], p1[2]);
      b.tri(c, p0, p1, C.colors.dot, 0.0);
    }
  }
  return b;
}

// ---- 무그 뒷모습 스프라이트 ----
export const MOOG_SPRITE = { texels: 64, footRow: 59, anchor: [0, CAPFLOOR.c[1] + CAPFLOOR.H, -0.6], silColor: 0x0a0812 };   // footRow = 발바닥 아래 윤곽 행(0 = 위)

export function moogTexture() {
  const N = MOOG_BACK.length, data = new Uint8Array(N * N * 4);
  const pal = Object.fromEntries(Object.entries(MOOG_BACK_PAL).map(([k, h]) => [k, [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]]));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ch = MOOG_BACK[y][x], i = ((N - 1 - y) * N + x) * 4;   // DataTexture 0 행 = 아래(uv v 0)
    if (ch === '.') continue;
    data.set([...pal[ch], 255], i);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;   // 하드웨어 sRGB → 선형(다른 색 상수의 linear() 와 같은 변환)
  t.needsUpdate = true;
  return t;
}

// 격자 정렬(순수): 직교 카메라 C(pos·target·fov·화면 높이 비)에서 앵커를 시선면(카메라 오른쪽·위 축)으로 옮겨 쿼드 왼쪽 아래 모서리를
// '활성 격자'(snapH 행, 화면 세로 = 2·hy) 칸 경계에 붙인다. 텍셀 크기는 게임 격자(texelH 행 — 640×360 이면 360)의 한 칸.
//   반환 { size(m, 정사각), corner(월드, 쿼드 왼쪽 아래), right, up, cellTexel, cellSnap }
// 원근이 섞인 구간(ortho < 1)에서는 근사 — C8 은 ortho 1·흔들림 0 이라 정확(테스트가 투영으로 고정).
export function gridPlacement({ pos, target, fov, roll = 0 }, anchor, { texels = 64, texelH = 360, snapH = 360, footRow = 63 } = {}) {
  const P = new THREE.Vector3(...pos), T = new THREE.Vector3(...target), A = new THREE.Vector3(...anchor);
  const dir = T.clone().sub(P), dist = dir.length(); dir.normalize();
  let right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  let up = new THREE.Vector3().crossVectors(right, dir).normalize();
  if (roll) { const q = new THREE.Quaternion().setFromAxisAngle(dir, -roll * Math.PI / 180); right.applyQuaternion(q); up.applyQuaternion(q); }
  const hy = dist * Math.tan(fov * Math.PI / 360);
  const cellTexel = 2 * hy / texelH, cellSnap = 2 * hy / snapH;
  const size = texels * cellTexel;
  const d = A.clone().sub(T);
  const u = d.dot(right), v = d.dot(up);
  // 앵커 = 발바닥 아래 윤곽의 아래변 가운데: 쿼드 왼쪽 아래 = (u − size/2, v − (texels − 1 − footRow)·cellTexel)
  const u0 = u - size / 2, v0 = v - (texels - 1 - footRow) * cellTexel;
  const offU = 0, offV = snapH % 2 ? 0.5 : 0;   // 홀수 행 격자(135)는 화면 가운데가 칸 가운데
  const su = Math.round(u0 / cellSnap - offU) * cellSnap + offU * cellSnap;
  const sv = Math.round(v0 / cellSnap - offV) * cellSnap + offV * cellSnap;
  const corner = A.clone().add(right.clone().multiplyScalar(su - u)).add(up.clone().multiplyScalar(sv - v));
  return { size, corner, right, up, cellTexel, cellSnap, dist };
}

// 쿼드 행렬(로컬 단위 평면 [0,1]² → 월드): 열 = right·size, up·size, 법선
export function spriteMatrix(pl) {
  const n = new THREE.Vector3().crossVectors(pl.right, pl.up).normalize();
  return new THREE.Matrix4().makeBasis(pl.right.clone().multiplyScalar(pl.size), pl.up.clone().multiplyScalar(pl.size), n).setPosition(pl.corner);
}

// ---- INTRO3C 글림 도착 스프라이트(CHAR1 §2.4 2안: 정면 · 눈부터 → 돌아서 뒷모습) ----
// 3D 쿼드가 아니라 마지막 픽셀 패스(post.js PIXEL)에서 게임 논리 격자(640×360) 칸 단위로 덮는다 — 노출 램프·블룸·비네트·팔레트 양자화를
// 받지 않으므로 화면의 글림 픽셀 = species_glim.png ×scale 와 바이트 동일(캐릭터 일관성·이음 팔레트 100 %).
//   anchor = 발 아래 바닥점(월드). 직교 카메라로 투영한 화면 칸에 발바닥 행(footRow) 아래변을 맞추고 칸 정수로 반올림.
// anchor z +0.30: 창구 앞 카펫 끝(C8 에서 카펫이 이 자리까지 펼쳐짐) — 직교 화면에서 머리 위로 창구 유리가 보이는 높이(정지 렌더로 맞춤)
export const GLIM_SPRITE = { texels: 64, footRow: 61, scale: 2, anchor: [0, 0.004, 0.22], silColor: 0x05030f };
// 아틀라스 128×64 RGBA(행 0 = 스프라이트 맨 위 — texelFetch 로 직접 주소): 왼쪽 64 = 정면, 오른쪽 64 = 뒷모습.
// 알파 바이트 = 0 투명, 1 + 채움 순서색인(0..61, 순서 = 색인/10 단계). 뒷모습은 순서 0(항상 색).
export function glimAtlasData() {
  const W = 128, N = 64, data = new Uint8Array(W * N * 4);
  const rgb = (k) => { const h = GLIM_PAL[k]; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const f = GLIM_FRONT[y][x], b = GLIM_BACK[y][x];
    if (f !== '.') data.set([...rgb(f), 1 + GLIM_ORDER_ALPHA.indexOf(GLIM_ORDER[y][x])], (y * W + x) * 4);
    if (b !== '.') data.set([...rgb(b), 1], (y * W + N + x) * 4);
  }
  return data;
}
export function glimTexture() {
  const t = new THREE.DataTexture(glimAtlasData(), 128, 64, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;   // 픽셀 패스 출력이 이미 sRGB 값 — 변환 없이 그대로 씀
  t.needsUpdate = true;
  return t;
}
// 화면 배치(순수): 앵커의 NDC(ndcX, ndcY) → 논리 격자 칸 좌상단 [x0, y0](위 원점) · 칸/텍셀 scale
export function glimRect(ndcX, ndcY, grid = [640, 360], S = GLIM_SPRITE) {
  const lx = (ndcX * 0.5 + 0.5) * grid[0], ly = (1 - (ndcY * 0.5 + 0.5)) * grid[1];
  return [Math.round(lx - (S.texels / 2) * S.scale), Math.round(ly - (S.footRow + 1) * S.scale), S.scale];
}

// ---- INTRO3C 도착 바닥 B: 붉은 카펫 + 번호표 줄(주인님 확정 2026-12-31 — 버섯 갓 capfloor 대신) ----
// 번호표 함(창구 턱 오른쪽 x 0.50)에서 글림 발밑까지 카펫 위에 흩어진 흰 번호표 몇 장(글자·숫자 0 — 한쪽 끝 붉은 띠만).
// 먼저 온 손님들이 뽑고 버린 표 — 줄 서는 곳이라는 것만 보인다. floor.fill t: 표 i 가 순서대로 (t·n − i) 로 커지며 놓임(창구 쪽 → 앞)
export const TICKETS = {
  w: 0.12, d: 0.06, y: 0.0062, band: 0.028, col: 0xf2eefa, bandCol: 0xe0501e,
  // [x, z, yaw rad] — 창구 → 앞(글림 발밑 오른쪽)
  list: [[0.40, -1.60, 0.5], [0.33, -1.20, -0.35], [0.36, -0.80, 0.9], [0.30, -0.40, 0.15], [0.38, -0.04, -0.6]],
};
export function ticketBuilder(seed) {
  const T = TICKETS;
  return T.list.map(([x, z, yaw]) => {
    const tb = new Builder(stream(seed, 'ticket'), 0.0);
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (u, v) => [x + u * c - v * s, T.y, z + u * s + v * c];
    const hw = T.w / 2, hd = T.d / 2, ub = hw - T.band;
    tb.quad(P(-hw, hd), P(ub, hd), P(ub, -hd), P(-hw, -hd), T.col, 0);
    tb.quad(P(ub, hd), P(hw, hd), P(hw, -hd), P(ub, -hd), T.bandCol, 0);
    return { tb, c: [x, T.y, z] };
  });
}
export function ticketScale(t, i, n = TICKETS.list.length) { return smooth(0, 1, t * (n + 1) - i - 0.5); }

// ---- 메시 묶음(main.js 가 장면에 넣음) ----
function meshOf(G, geo, opts, id, extra = {}) {
  const m = new THREE.Mesh(geo, makeMaterial(G, { side: THREE.DoubleSide, ...opts }));
  m.name = id; m.userData = { id, ...extra };
  return m;
}
export function buildArrival(G, seed) {
  const counter = meshOf(G, counterBuilder(seed).geometry(), {}, 'counter', { foldable: false });
  const P = COUNTER.plug, pb = new Builder(stream(seed, 'counter_plug'), 0.0);
  pb.quad([P.x0, P.y0, P.z], [P.x1, P.y0, P.z], [P.x1, P.y1, P.z], [P.x0, P.y1, P.z], P.col, 0);
  const plug = meshOf(G, pb.geometry(), { transparent: true }, 'counter_plug', { foldable: false });
  plug.renderOrder = -1;   // INTRO3C: 반투명 정렬에서 마키 네온(앞, 깊이 안 씀)보다 먼저 그림 — 페이드 중 네온·엠블럼이 패치에 덮이던 결함(r1 1384–1392)
  const capfloor = meshOf(G, capfloorBuilder(seed).geometry(), { noSnap: true }, 'capfloor', { foldable: false });   // 점 1.5 mm 겹면 → 스냅 제외
  capfloor.position.set(...CAPFLOOR.c);
  // 스프라이트: 단위 평면 [0,1]²(uv 그대로), 행렬은 매 프레임 gridPlacement 로
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(18).fill(1), 3));
  const sprite = meshOf(G, g, { unlit: true, noSnap: true, map: moogTexture(), silColor: MOOG_SPRITE.silColor, noShadow: true }, 'moog_sprite', { foldable: false });
  sprite.matrixAutoUpdate = false;
  sprite.frustumCulled = false;
  // INTRO3C 번호표(표마다 메시 — 중심 기준 스케일로 놓임)
  const tickets = ticketBuilder(seed).map(({ tb, c }, i) => {
    return meshOf(G, tb.geometry(), { noSnap: true, noShadow: true, emissive: 0xf2eefa, emissiveK: 0.15 }, 'ticket_' + i, { foldable: false, center: c });
  });
  for (const m of [counter, plug, capfloor, sprite, ...tickets]) m.visible = false;
  return [counter, plug, capfloor, sprite, ...tickets];
}
