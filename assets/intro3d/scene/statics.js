// INTRO3A 정적 충돌 형상(월드 SDF)의 단일 정의 — collision_check.mjs(전수 가드)·pinch_candy_solve.mjs(집기 풀이)·단위 테스트가 같이 쓴다.
// 수치는 room.js 메시와 같다(책상·휴대폰·책상 위 봉지·캔디·영수증·침대) + INTRO3A 단서(봉투 더미·뒤집힌 액자)·도착(창구).
import * as THREE from 'three';
import { sdBox } from './collide.js';
import { envelopeBoxes, photoFrameBoxes } from './clues.js';
import { counterBoxes } from './arrival.js';

export const TOP = 0.74;
export const DESK = { x0: -1.6, x1: -1.02, z0: -1.65, z1: -0.35, th: 0.03 };
export const CANDY_R = 0.0085;      // 충돌 구 반지름(메시 = 정20면체 r 9.5 mm × y 0.82 — 집기 지문 간격 기준은 17 mm)
export const PINCH_GAP = 0.017;
// 캔디 정지 위치(room.js 가 이 값으로 메시를 놓는다). 먹는 순서 = 앰버(candy_pick) → 마젠타(candy_b) → 시안(candy_c)
export const CANDY_REST = {
  candy_pick: [-1.205, TOP + 0.0085, -1.035],
  candy_b: [-1.165, TOP + 0.0085, -1.1],
  // INTRO3A: 시안은 봉지 위(INTRO2 (−1.29, +0.026, −1.205) — 책상 위 봉지 OBB 안에 묻혀 집기 풀이 불가)에서 봉지 입구 밖 책상으로 '쏟아진' 자리로 옮김
  // INTRO3B: 4 cm 더 사람 쪽 맨 책상으로 — 봉지 시안 윗변(톱니)에 붙어 135 단계에서 같은 색으로 묻혀 '봉지를 집는' 것처럼 읽혔다(C3 r1 검토 f456–487)
  candy_c: [-1.15, TOP + 0.0085, -1.372],
};
export const CANDY_ORDER = ['candy_pick', 'candy_b', 'candy_c'];

const M4 = (...ms) => ms.reduce((a, b) => a.multiply(b), new THREE.Matrix4());
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
export const obb = (name, c, h, m) => { const inv = m.clone().invert(); return { name, sd: (p) => sdBox(p, c, h, inv) }; };
export const sphere = (name, c, r) => { const v = c.isVector3 ? c : new THREE.Vector3(...c); return { name, sd: (p) => p.distanceTo(v) - r }; };

// 책상 위 봉지(room.js 'bag': 반쯤 열린 파우치) OBB
export const DESK_BAG_M = () => M4(T(-1.27, TOP + 0.002, -1.18), new THREE.Matrix4().makeRotationY(-0.5), new THREE.Matrix4().makeRotationX(-1.38));

// 정적 형상 목록. without: 뺄 이름(예: 손에 쥔 뒤의 'bag', 먹은 캔디). 창구는 C8 에서만(withCounter)
export function staticShapes({ without = [], withCounter = false } = {}) {
  const list = [
    { name: 'desk', sd: (p) => sdBox(p, [(DESK.x0 + DESK.x1) / 2, TOP - DESK.th / 2, (DESK.z0 + DESK.z1) / 2], [(DESK.x1 - DESK.x0) / 2, DESK.th / 2, (DESK.z1 - DESK.z0) / 2]) },
    obb('phone', [0, 0, 0], [0.036, 0.0045, 0.075], M4(T(-1.4, TOP + 0.005, -1.08), new THREE.Matrix4().makeRotationY(0.32))),
    obb('bag', [0, 0.075, 0.004], [0.055, 0.075, 0.016], DESK_BAG_M()),
    sphere('candy_b', CANDY_REST.candy_b, CANDY_R),
    sphere('candy_c', CANDY_REST.candy_c, CANDY_R),
    { name: 'receipts', sd: (p) => sdBox(p, [-1.42, TOP + 0.007, -0.83], [0.10, 0.007, 0.095]) },
    { name: 'bed', sd: (p) => sdBox(p, [1.1, 0.25, -0.955], [0.48, 0.25, 1.005]) },
    { name: 'floor', sd: (p) => p.y },
    { name: 'wall_left', sd: (p) => p.x + 1.6 },
    { name: 'wall_window', sd: (p) => p.z + 2.0 },
    ...envelopeBoxes().map((b) => obb(b.name, b.c, b.h, b.m)),
    ...photoFrameBoxes().map((b) => obb(b.name, b.c, b.h, b.m)),
    ...(withCounter ? counterBoxes().map((b) => obb(b.name, b.c, b.h, new THREE.Matrix4())) : []),
  ];
  return list.filter((s) => !without.includes(s.name));
}

// 집기 풀이 장면: 캔디 id 를 집을 때 책상에 남은 것(앞서 먹은 캔디·지금 집는 캔디 제외)
export function pinchScene(id) {
  const eaten = CANDY_ORDER.slice(0, CANDY_ORDER.indexOf(id));
  const obstacles = staticShapes({ without: [...eaten, id, 'bed', 'floor', 'wall_left', 'wall_window'] });
  return { candy: CANDY_REST[id], obstacles };
}
