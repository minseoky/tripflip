// INTRO3D C6 카드 통로(콘티 §3 C6, 새 연출): 방이 안개 → 검정으로 꺼지는 동안 카지노 카드가 시선 축을 감싸는 나선 통로를 이루며
// 안개 속(먼 쪽)에서 카메라 쪽으로 흘러와 양옆으로 스쳐 지나간다. 카드는 **뷰 공간**에 놓인다(카메라에 붙은 통로 — 몸을 떠난 시점의 흐름).
// 결정적: 카드 i 의 자리는 (시드 PRNG 로 정한 상수, 흐름 위치 P(f)) 만의 함수. P(f) = Σ_{k≤f} speed·(0.35 + 0.65·cards(k)) (cards > 0 인 프레임만).
// 가드: 카메라에서 항상 0.55 m 밖(near 0.03 평면 통과 없음 — 콘티 리스크 "카드는 0.4 m 밖에서만"), 가까워지면 알파 페이드.
// 색 = 게임 팔레트 trip32 토큰만: 앞면 #f2eefa, 붉은 무늬 #e0501e, 앰버 #ffc48a·#d9a01a, 시안 #34f0ff, 검정 #05030f, 뒷면 carpet_red #8a2a1a + 테 #e0501e. 보라 0.
import * as THREE from 'three';
import { stream } from './prng.js';
import { makeMaterial } from './materials.js';

export const TUNNEL = {
  n: 56,                 // 카드 수
  w: 0.20, h: 0.28,      // 카드 크기(m) — 135 룩에서 가까운 카드가 내부 20 px 남짓으로 읽히게 실물(6.3×8.8 cm)보다 크게
  zFar: -6.0, zNear: -0.62,   // 뷰 공간 깊이(카메라 −z 앞) — 먼 쪽에서 태어나 가까운 쪽에서 사라짐
  rMin: 0.62, rMax: 1.15,     // 시선 축에서 반지름(m) — 화면 가운데(마키)는 비워 둠
  aspectY: 0.72,         // 세로 반지름 배율(16:9 화면에 맞춘 타원 통로)
  swirl: 1.9,            // 한 번 흐르는 동안 축을 도는 각(rad)
  speed: 1 / 52,         // 프레임당 흐름(주기) — 1.7 s 에 한 바퀴(카드 하나가 먼 쪽 → 가까운 쪽)
  emis: 0.55,            // 정점색 비례 자체 발광(안개 속에서도 카드 색이 읽히게)
  fogMul: 0.45,          // 카드는 안개를 절반만(붉은 뒷면이 푸른 안개와 섞여 보라로 뜨지 않게 — r3)
  minDist: 0.55,         // 가드: 카드 중심 ↔ 카메라 최소 거리
};
// r3: 뒷면을 carpet_red 어두운 #8a2a1a 로 두면 푸른 안개·알파 페이드와 섞여 자줏빛(지각 보라)으로 떴다 → 밝은 #e0501e + 앰버 테
const COLS = { face: 0xf2eefa, red: 0xe0501e, amber: 0xffc48a, gold: 0xd9a01a, cyan: 0x34f0ff, black: 0x05030f, back: 0xe0501e, rim: 0xffc48a };

// 카드 한 장 메시(로컬: 가운데 원점, +z 앞면). 무늬 kind: 0 다이아(붉은) · 1 코인-눈(앰버+시안 동공) · 2 하트 근사(붉은) · 3 스페이드 근사(검정)
function cardGeometry(kind) {
  const pos = [], col = [];
  const c3 = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const tri = (a, b, c, hex) => { for (const v of [a, b, c]) pos.push(...v); for (let i = 0; i < 3; i++) col.push(...c3(hex)); };
  const quad = (x0, y0, x1, y1, z, hex, back = false) => {
    if (!back) { tri([x0, y0, z], [x1, y0, z], [x1, y1, z], hex); tri([x0, y0, z], [x1, y1, z], [x0, y1, z], hex); }
    else { tri([x0, y0, z], [x1, y1, z], [x1, y0, z], hex); tri([x0, y0, z], [x0, y1, z], [x1, y1, z], hex); }
  };
  const W = TUNNEL.w / 2, H = TUNNEL.h / 2, zf = 0.0015, zb = -0.0015, zp = 0.003;
  quad(-W, -H, W, H, zf, COLS.face);                              // 앞면
  quad(-W, -H, W, H, zb, COLS.rim, true);                         // 뒷면 테
  quad(-W * 0.78, -H * 0.84, W * 0.78, H * 0.84, zb - 0.001, COLS.back, true);   // 뒷면 안쪽(카펫 붉은색)
  // 가운데 무늬(135 룩에서 덩어리로 읽히는 크기 — 카드 폭의 55 %)
  const r = W * 0.55;
  if (kind === 0) { tri([0, -r * 1.3, zp], [r, 0, zp], [0, r * 1.3, zp], COLS.red); tri([0, -r * 1.3, zp], [0, r * 1.3, zp], [-r, 0, zp], COLS.red); }
  else if (kind === 1) {
    const seg = 8;
    for (let k = 0; k < seg; k++) { const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2; tri([0, 0, zp], [Math.cos(a0) * r, Math.sin(a0) * r, zp], [Math.cos(a1) * r, Math.sin(a1) * r, zp], COLS.amber); }
    for (let k = 0; k < 6; k++) { const a0 = k / 6 * Math.PI * 2, a1 = (k + 1) / 6 * Math.PI * 2, q = r * 0.42; tri([0, 0, zp + 0.001], [Math.cos(a0) * q, Math.sin(a0) * q, zp + 0.001], [Math.cos(a1) * q, Math.sin(a1) * q, zp + 0.001], COLS.cyan); }
  } else if (kind === 2) {
    tri([-r, r * 0.2, zp], [r, r * 0.2, zp], [0, -r * 1.15, zp], COLS.red);
    tri([-r, r * 0.2, zp], [-r * 0.5, r * 0.75, zp], [0, r * 0.2, zp], COLS.red); tri([0, r * 0.2, zp], [r * 0.5, r * 0.75, zp], [r, r * 0.2, zp], COLS.red);
  } else {
    tri([-r, -r * 0.2, zp], [0, r * 1.15, zp], [r, -r * 0.2, zp], COLS.black);
    tri([-r * 0.18, -r * 0.2, zp], [r * 0.18, -r * 0.2, zp], [0, -r * 1.0, zp], COLS.black);
  }
  // 모서리 작은 무늬 2(앰버 점) — 카드로 읽히는 단서
  for (const [sx, sy] of [[-1, 1], [1, -1]]) { const cx = sx * W * 0.72, cy = sy * H * 0.8, q = W * 0.12; quad(cx - q, cy - q, cx + q, cy + q, zp, kind === 3 ? COLS.black : COLS.gold); }
  return { pos, col };
}

export function buildTunnel(G, seed) {
  const rng = stream(seed, 'tunnel_cards');
  const geos = [0, 1, 2, 3].map((k) => { const d = cardGeometry(k), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(d.col, 3)); return g; });
  const out = [];
  for (let i = 0; i < TUNNEL.n; i++) {
    const spec = {
      phase: (i + 0.6 * rng()) / TUNNEL.n,                 // 흐름 위상(카드끼리 고르게 + 흔들림)
      theta: i * 2.39996 + 0.4 * rng(),                    // 황금각 — 통로 둘레에 고르게
      r: TUNNEL.rMin + (TUNNEL.rMax - TUNNEL.rMin) * rng(),
      roll0: rng() * Math.PI * 2, rollRate: (rng() - 0.5) * 5.0,   // 흐르는 동안 카드 자체 회전(rad/주기)
      tumble: (rng() - 0.5) * 2.2, kind: Math.floor(rng() * 4) % 4,
    };
    const m = new THREE.Mesh(geos[spec.kind], makeMaterial(G, { side: THREE.DoubleSide, transparent: true, emisVert: TUNNEL.emis, noSnap: true }));
    m.name = 'tcard_' + i; m.userData = { id: 'tcard_' + i, foldable: false, tunnel: spec };
    m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false;
    m.renderOrder = 2;
    m.material.userData.local.uFogMul.value = TUNNEL.fogMul;
    out.push(m);
  }
  return out;
}

const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// 흐름 위치 P(f): cards 트랙(0..1)이 켜진 프레임만 누적(순수 — 프레임 번호와 트랙만의 함수)
export function tunnelFlowPos(cardsAt, f) {
  let P = 0;
  for (let k = 0; k <= f; k++) { const c = cardsAt(k); if (c > 0) P += TUNNEL.speed * (0.35 + 0.65 * c); }
  return P;
}

// 카드 하나의 뷰 공간 자리(행렬 로컬→뷰)·알파(0..1, cards 배율 전). 순수
export function cardPose(spec, P) {
  const t = ((spec.phase + P) % 1 + 1) % 1;
  const z = TUNNEL.zFar + (TUNNEL.zNear - TUNNEL.zFar) * t;
  const th = spec.theta + TUNNEL.swirl * t;
  // 반지름은 깊이에 비례해 넓힘(각 반지름 ≥ atan(rMin/1.4) ≈ 24°) — 먼 카드가 시선 축(마키 유리 안)으로 모이지 않게(proxy r0 검토)
  const rr = spec.r * Math.max(1, -z / 1.4);
  const x = Math.cos(th) * rr, y = Math.sin(th) * rr * TUNNEL.aspectY;
  const alpha = smooth(0, 0.22, t) * (1 - smooth(0.8, 1.0, t));
  // 앞면이 대체로 통로 안쪽(축)을 보게 + 흐르며 돌고 뒤집힘
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(spec.tumble * (0.6 + t), -Math.atan2(x, 1.2) * 0.6, spec.roll0 + spec.rollRate * t, 'XYZ'));
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
  return { m, alpha, t, dist: Math.hypot(x, y, z) };
}
