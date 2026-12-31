// INTRO3B 생성기 — 콘티 §4.1 W2(C1–C2) + W3(C3–C4)의 cuts[] 항목과 c1.–c4. 트랙을 계산해 timeline.json 에 쓴다(멱등).
// 손편집 금지: 수치를 바꾸려면 이 파일의 표(아래 DESIGN)를 고치고 다시 돌린다. 남의 컷(c5..)·스파이크 기본 트랙은 건드리지 않는다.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3b_build.mjs [--dry]
// 쓰는 방식: 줄 단위 수술(내 줄만 지우고 다시 넣음) — 다른 에이전트가 같은 파일의 다른 줄을 동시에 고쳐도 덮지 않게, 쓰기 직전에 다시 읽는다.
import fs from 'node:fs';
import * as THREE from 'three';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { CANDY_PINCH } from '../../assets/intro3d/scene/candy_pinch.js';
import { CANDY_REST } from '../../assets/intro3d/scene/statics.js';
import { solveHand } from '../../assets/intro3d/scene/actors.js';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { BODY, bodyToWorld, leanOff } from '../../assets/intro3d/scene/body.js';
import { BAG_HOLD, gripMatrix } from '../../assets/intro3d/scene/bag_held.js';
import { armFrames } from '../../assets/intro3d/scene/rig.js';

const TL_PATH = 'assets/intro3d/timeline.json';
const MINE = ['c1', 'c2', 'c3', 'c4'];
const r4 = (v) => (Array.isArray(v) ? v.map(r4) : typeof v === 'number' ? +v.toFixed(4) : v);
const D = Math.PI / 180;

// ---------------------------------------------------------------- 몸(의자) 좌표: C3–C4 의 앉은 사람
// 정본 = scene/body.js(BODY·bodyToWorld·머리 타원체 — 충돌 가드와 공용). φ = 의자를 오른쪽으로 돌린 각(위에서 시계 방향, 사람 오른쪽 = −z 쪽).
const rotXZ = (v, phi) => { const c = Math.cos(phi), s = Math.sin(phi); return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c]; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const lerp = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * t) : a + (b - a) * t);
const smooth = (t) => t * t * (3 - 2 * t);
// 몸 틀(φ = 0 월드 좌표로 적은 점) → φ 만큼 의자를 돌린 월드 점
const dirToWorld = (v, phi) => rotXZ(v, phi);

// 스파이크 S3 히어로(f215) → C4 끝 히어로: 스파이크 눈 Es·정면(−z) 을 몸 틀의 눈 E0·정면(−x)로 옮기는 강체 변환(φ = 0 기준, 회전 −90°)
const ES = [-0.08, 1.24, 0.14];
const spikeToBody = (p) => add(BODY.E0, rotXZ(sub(p, ES), -90 * D));
const spikeDirToBody = (v) => rotXZ(v, -90 * D);

// 창 가운데가 정면에 오는 의자 각 φe(눈이 의자 축을 따라 돌므로 고정점 반복)
const WINDOW_C = [0, 1.43, -2.0];
function phiFacingWindow() {
  let phi = 120 * D;
  for (let k = 0; k < 30; k++) {
    const e = bodyToWorld(BODY.E0, phi);
    const d = sub(WINDOW_C, e);
    // 정면 f(φ) = (−cos φ, −sin φ)
    phi = Math.atan2(-d[2], -d[0]);
  }
  return phi;
}

// ---------------------------------------------------------------- 표
const base = JSON.parse(fs.readFileSync(TL_PATH, 'utf8'));
const sp = (name, f) => evalTrack(base.tracks[name], f);   // 스파이크 기본 트랙(읽기만)

const cuts = [];
const tracks = {};   // 'c3.hand.wrist' → {interp, keys}
const T = (cut, name, keys, interp = 'qh') => { tracks[`${cut}.${name}`] = { interp, keys: keys.map((k) => (k[2] ? [k[0], r4(k[1]), k[2]] : [k[0], r4(k[1])])) }; };

const NEW_POSES = [
  { name: 'hold_b', fingers: { ...structuredClone(base.handPoses.find((p) => p.name === 'pinch_b').fingers), ...holdRest() }, note: 'INTRO3B 마젠타를 집은 채 들어 올림(C3): pinch_b 의 엄지·검지 그대로, 나머지 세 손가락만 hold 처럼 풀림' },
  { name: 'hold_c', fingers: { ...structuredClone(base.handPoses.find((p) => p.name === 'pinch_c').fingers), ...holdRest() }, note: 'INTRO3B 시안을 집은 채 들어 올림(C3–C4): pinch_c 의 엄지·검지 그대로, 나머지 세 손가락만 hold 처럼 풀림' },
  { name: 'rest_open', fingers: { ...structuredClone(base.handPoses.find((p) => p.name === 'rest_flat').fingers), thumb: [12, -15, 4, 4] }, note: 'INTRO3B 책상을 짚은 왼손(C3): rest_flat 손가락 + 엄지를 옆으로 폄(reach_open 엄지에 가깝게) — 가파른 어깨 너머 시점에서 엄지가 손바닥 밑에 숨지 않게(실루엣 5)' },
];
const NEW_POSE_NAMES = ['hold_b', 'hold_c', 'rest_open'];
function holdRest() { const h = base.handPoses.find((p) => p.name === 'hold').fingers; return { middle: h.middle.slice(), ring: h.ring.slice(), pinky: h.pinky.slice() }; }

// ======== C1 현실의 방 0–179: 스파이크 S1 푸시인(키 0·60·119) → 0·90·179 리타임, 휴대폰 알림 f50 한 번, flicker a·b·c ========
cuts.push({
  id: 'c1', start: 0, end: 179, cutIn: true,
  shots: [{ id: 'C1_room', start: 0, end: 179, cutIn: true, intent: '빈 원룸·형광등·단서 3개(뒤집힌 액자·붉은 띠 봉투 더미·꺼진 휴대폰), 느린 푸시인', hands: [] }],
  flicker: [
    { name: 'tube_flicker_a', shot: 'C1_room', frames: [31, 32], gain: [0.84, 0.93] },
    { name: 'tube_flicker_b', shot: 'C1_room', frames: [77], gain: [0.9] },
    { name: 'tube_flicker_c', shot: 'C1_room', frames: [101, 102, 103], gain: [0.92, 0.8, 0.94] },
  ],
  audioCues: [{ name: 'amb_room_hum', frame: 0 }, { name: 'tube_tick', frame: 31 }, { name: 'phone_buzz', frame: 50 }, { name: 'tube_tick', frame: 101 }],
  textHooks: [{ id: 'T1', from: 60, to: 170, key: 'intro.scenes[0].lines[0]' }],
});
T('c1', 'cam.pos', [[0, [0.6, 1.52, 1.05]], [90, [0.18, 1.52, 0.36]], [179, [-0.22, 1.58, -0.18]]]);
T('c1', 'cam.target', [[0, [-1.22, 0.84, -1.02]], [179, [-1.3, 0.74, -1.0]]]);
T('c1', 'cam.fov', [[0, 50], [179, 44]]);
T('c1', 'cam.roll', [[0, 0]]);
T('c1', 'cam.shake', [[0, 0]]);
T('c1', 'cam.ortho', [[0, 0]]);
T('c1', 'chair.visible', [[0, 1]], 'step');
T('c1', 'hand.visible', [[0, 0]], 'step');
T('c1', 'handL.visible', [[0, 0]], 'step');
// 알림 빛: f48 부터 5프레임에 켜지고(phone_buzz f50) f94 부터 꺼져 f104 에 완전히 꺼짐 — 그 뒤 다시는 켜지지 않는다
T('c1', 'phone.glow', [[0, 0], [48, 0], [53, 1], [94, 1], [104, 0]]);

// ======== C2 책상 단서 인서트 180–329: 책상 면 16 cm 위 횡이동 돌리(+z 끝 → 사람 쪽) + 끝 팬 15° — 캔디에서 시선이 멈춤 ========
const C2 = {
  // 사람 쪽 책상 앞 모서리(x ≈ −0.93) 바깥을 따라 −z 로 횡이동(0.62 m / 5 s ≈ 0.12 m/s), 벽 쪽을 보며 화면 오른쪽에서 물건이 차례로 들어옴:
  // 봉투 더미(붉은 띠) → 컵라면·젓가락 → 영수증 → 휴대폰 → 끝 팬 15°로 봉지·캔디에서 멈춤
  pos: [[180, [-0.92, 0.90, -0.30]], [230, [-0.925, 0.905, -0.51]], [280, [-0.93, 0.91, -0.72]], [329, [-0.93, 0.93, -0.92]]],
  target: [[180, [-1.42, 0.745, -0.50]], [230, [-1.46, 0.75, -0.76]], [280, [-1.45, 0.752, -1.00]], [300, [-1.38, 0.752, -1.08]], [329, [-1.22, 0.75, -1.12]]],
  fov: [[180, 34], [329, 34]],
};
cuts.push({
  id: 'c2', start: 180, end: 329, cutIn: true,
  shots: [{ id: 'C2_desk', start: 180, end: 329, cutIn: true, intent: '책상 높이 돌리: 컵라면 → 봉투 더미(붉은 띠) → 영수증 → 꺼진 휴대폰 → 봉지·캔디에서 멈춤', hands: [] }],
  flicker: [{ name: 'tube_flicker_d', shot: 'C2_desk', frames: [318], gain: [0.88] }],
  audioCues: [{ name: 'desk_creak', frame: 250 }, { name: 'tube_tick', frame: 318 }],
});
T('c2', 'cam.pos', C2.pos);
T('c2', 'cam.target', C2.target);
T('c2', 'cam.fov', C2.fov);
T('c2', 'cam.roll', [[180, 0]]);
T('c2', 'cam.shake', [[180, 0]]);

// ======== C3 캔디 세 알 330–509: 왼쪽 어깨 너머, 점프컷 ×3 ========
// 집기 자세: 앰버 = 스파이크 S2 f158 그대로, 마젠타·시안 = candy_pinch.js(INTRO3A 풀이). 어깨·pole 은 세 번 모두 같은 앉은 자세.
const PB = CANDY_PINCH.candy_b, PC = CANDY_PINCH.candy_c;
const A1 = { wrist: sp('hand.wrist', 158), pron: sp('hand.pron', 158), flex: sp('hand.flex', 158), dev: sp('hand.dev', 158) };
// 포즈 팔레트(이 컷 안 색인 — 인접 색인끼리만 섞인다, 왼손 handL.pose 에도 적용): 0 relaxed · 1 reach_open · 2 pinch · 3 hold · 4 reach_open · 5 pinch_b · 6 hold_b · 7 reach_open · 8 pinch_c · 9 hold_c · 10 rest_open
const C3P = ['relaxed', 'reach_open', 'pinch', 'hold', 'reach_open', 'pinch_b', 'hold_b', 'reach_open', 'pinch_c', 'hold_c', 'rest_open'];   // 10 = 왼손(팔레트는 hand*.pose 모두에 적용)
const MOUTH_DIR = (w) => sub(BODY.mouth, w);
// 손목 키 표(프레임, 손목, 회내, 굴곡, 편위, 포즈 팔레트 값, 옵션)
const C3K = [
  // ① 앰버(330–401): 스파이크 120–209 — 다가감·집기 f368(= sp 158)·들어 올림·손바닥 뒤집기·입 쪽(화면 위)으로
  [330, [-1.00, 0.90, -1.18], 55, 0, 4, 0.4, { cut: true }],
  [350, [-1.12, 0.865, -1.115], 61, 4, 4, 1.0],
  [360, [-1.145, 0.848, -1.098], 62, 5, 4, 1.0],
  [368, A1.wrist, A1.pron, A1.flex, A1.dev, 2.0, { stop: true }],
  [374, add(A1.wrist, [0.02, 0.03, 0.0]), 50, 8, 2, 2.0],
  [384, [-1.09, 0.93, -1.06], 15, 9, 0, 3.0],
  [393, [-1.03, 1.00, -1.03], -20, 5, -3, 3.0],
  [401, [-0.97, 1.06, -1.01], -38, 2, -5, 3.0],
  // ② 마젠타(402–455): 점프컷 — 손이 다시 들어와 집기 f428 → 빠르게 입으로
  [402, add(PB.wrist, [0.06, 0.10, 0.02]), 58, 2, 2, 4.0, { cut: true }],
  [414, add(PB.wrist, [0.02, 0.035, 0.0]), 50, 3, 0, 4.4],
  [422, add(PB.wrist, [0.004, 0.012, 0.0]), 47, 2, -2, 4.85],
  [428, PB.wrist, PB.pron, PB.flex, PB.dev, 5.0, { stop: true }],
  [434, add(PB.wrist, [0.02, 0.035, 0.01]), 38, 6, 0, 6.0],
  [445, [-1.04, 0.97, -1.05], -5, 6, -3, 6.0],
  [455, [-0.97, 1.06, -1.01], -35, 2, -5, 6.0],
  // ③ 시안(456–509): 점프컷 — 집기 f480, f500 부터 화면 위로 빠짐
  [456, add(PC.wrist, [0.07, 0.11, 0.04]), 58, 2, 2, 7.0, { cut: true }],
  [468, add(PC.wrist, [0.02, 0.035, 0.01]), 50, 0, 2, 7.4],
  [475, add(PC.wrist, [0.004, 0.012, 0.0]), 47, -3, 2, 7.85],
  [480, PC.wrist, PC.pron, PC.flex, PC.dev, 8.0, { stop: true }],
  [486, add(PC.wrist, [0.02, 0.035, 0.01]), 38, 2, 2, 9.0],
  [497, [-1.04, 0.97, -1.10], -5, 5, -2, 9.0],
  [509, [-0.96, 1.07, -1.03], -35, 2, -5, 9.0],
];
const SH3 = BODY.shoulderR, POLE3 = [0.3, -0.8, -0.5];
cuts.push({
  id: 'c3', start: 330, end: 509, cutIn: true, poses: C3P,
  handDefs: { L: { restOn: { y: 0.74, frame: 330, gap: 0.0002 } } },
  shots: [
    { id: 'C3a_amber', start: 330, end: 401, cutIn: true, intent: '왼쪽 어깨 너머: 앰버 집기(f368) → 손바닥 뒤집어 입 쪽으로', hands: [{ hand: 'R', from: 330, until: 380, palmX: [0.42, 0.75], thumb: 'down', dorsalToCamera: true, armFrom: 'right' }, { hand: 'R', from: 381, until: 390, palmX: [0.42, 0.65], thumb: 'down', dorsalToCamera: false, armFrom: 'right' }, { hand: 'R', from: 391, until: 397, palmX: [0.45, 0.65], thumb: 'right', dorsalToCamera: false, armFrom: 'right' }, { hand: 'L', palmX: [0.12, 0.3], thumb: 'right', dorsalToCamera: true, armFrom: 'bottom-left' }] },
    { id: 'C3b_magenta', start: 402, end: 455, cutIn: true, jump: true, intent: '점프컷: 마젠타 집기(f428) → 빠르게 입으로', hands: [{ hand: 'R', from: 402, until: 437, palmX: [0.5, 0.7], thumb: 'down', dorsalToCamera: true, armFrom: 'right' }, { hand: 'R', from: 438, until: 446, palmX: [0.45, 0.65], thumb: 'down', dorsalToCamera: false, armFrom: 'right' }, { hand: 'R', from: 447, until: 449, palmX: [0.45, 0.6], thumb: 'right', dorsalToCamera: false, armFrom: 'right' }, { hand: 'L', palmX: [0.12, 0.3], thumb: 'right', dorsalToCamera: true, armFrom: 'bottom-left' }] },
    { id: 'C3c_cyan', start: 456, end: 509, cutIn: true, jump: true, intent: '점프컷: 시안 집기(f480) → 화면 위로 빠짐(f500~)', hands: [{ hand: 'R', from: 463, until: 477, palmX: [0.65, 0.85], thumb: 'left', dorsalToCamera: true, armFrom: 'right' }, { hand: 'R', from: 478, until: 484, palmX: [0.65, 0.85], thumb: 'down', dorsalToCamera: true, armFrom: 'right' }, { hand: 'R', from: 485, until: 491, palmX: [0.62, 0.82], thumb: 'left', dorsalToCamera: true, armFrom: 'right' }, { hand: 'R', from: 492, until: 500, palmX: [0.45, 0.72], thumb: 'down', dorsalToCamera: false, armFrom: 'right' }, { hand: 'L', palmX: [0.12, 0.3], thumb: 'right', dorsalToCamera: true, armFrom: 'bottom-left' }] },
  ],
  candies: [
    { id: 'candy_pick', attachFrame: 368, hideFrame: 402, align: { range: [330, 401] } },
    { id: 'candy_b', attachFrame: 428, hideFrame: 456, align: { range: [402, 455] } },
    { id: 'candy_c', attachFrame: 480, hideFrame: 538, align: { range: [456, 509] } },
  ],
  flicker: [
    { name: 'tube_flicker_c3a', shot: 'C3a_amber', frames: [376], gain: [0.88] },
    { name: 'tube_flicker_jump1', shot: 'C3b_magenta', frames: [402], gain: [0.86] },
    { name: 'tube_flicker_jump2', shot: 'C3c_cyan', frames: [456], gain: [0.86] },
  ],
  audioCues: [{ name: 'bag_rustle', frame: 338 }, { name: 'candy_pick', frame: 368 }, { name: 'candy_mouth', frame: 396 }, { name: 'candy_pick', frame: 428 }, { name: 'candy_mouth', frame: 450 }, { name: 'candy_pick', frame: 480 }, { name: 'roulette_far', frame: 500 }],
  textHooks: [{ id: 'T2', from: 470, to: 560, key: 'intro.scenes[0].lines[1]' }],
  silhouetteChecks: [
    { hand: 'L', frames: [330, 380, 430, 500], expect: 5, why: 'C3 책상을 짚은 왼손(손등 정면에 가까움)' },
    { hand: 'R', frames: [374, 434, 486], expect: 0, expectMax: 3, why: '대조군: 캔디를 집은 손(손가락이 말림)' },
  ],
});
// 카메라: 스파이크 S2(−0.62, 1.36, −0.74 → 캔디)보다 6 cm 낮고 더 내려다봄 — 보이지 않는 머리의 입이 화면 위 밖(y ≈ −0.07)에 와서
// 입으로 가는 손이 화면 위로 빠진다(스파이크 각도에서는 입이 화면 안 (0.76, 0.28) 이라 손이 허공의 빈 곳에 멈춰 보였다 — r0 검토).
T('c3', 'cam.pos', [[330, [-0.62, 1.30, -0.68]], [509, [-0.63, 1.295, -0.70]]]);
T('c3', 'cam.target', [[330, [-1.12, 0.72, -1.04]], [420, [-1.125, 0.72, -1.065]], [509, [-1.13, 0.722, -1.09]]]);
T('c3', 'cam.fov', [[330, 37], [509, 36]]);
T('c3', 'cam.roll', [[330, 0]]);
T('c3', 'cam.shake', [[330, 1]]);
T('c3', 'chair.visible', [[330, 0]], 'step');
T('c3', 'hand.visible', [[330, 1]], 'step');
T('c3', 'hand.tremor', [[330, 0.3], [509, 0.3]]);
T('c3', 'hand.wrist', C3K.map((k) => (k[6] ? [k[0], k[1], k[6]] : [k[0], k[1]])));
T('c3', 'hand.pron', C3K.map((k) => (k[6] ? [k[0], k[2], k[6]] : [k[0], k[2]])));
T('c3', 'hand.flex', C3K.map((k) => (k[6] ? [k[0], k[3], k[6]] : [k[0], k[3]])));
T('c3', 'hand.dev', C3K.map((k) => (k[6] ? [k[0], k[4], k[6]] : [k[0], k[4]])));
T('c3', 'hand.pose', C3K.map((k) => (k[6]?.cut ? [k[0], k[5], { cut: true }] : [k[0], k[5]])));
T('c3', 'hand.shoulder', [[330, SH3], [509, SH3]]);
T('c3', 'hand.pole', [[330, POLE3], [509, POLE3]]);
// 왼손: 스파이크 S2 그대로(정지, 책상 짚기)
// 손목만 9 cm 사람 오른쪽(−z)으로: 낮춘 C3 카메라에서 스파이크 자리는 화면 왼쪽 가장자리 밖(손바닥 x ≈ 0)이었다(r3 검토). 컵·봉투 더미와 ≥ 3 cm
// + 손목을 책상 앞 모서리 안쪽·사람 앞으로, 척측 편위 30°·신전 25°·회내 70°(손바닥이 책상에 납작): 가파른 어깨 너머 시점에서 손가락이 화면을 가로질러 보이게
// (스파이크 자세 그대로는 손가락이 카메라 반대쪽으로 겹쳐 실루엣 1–2 개 — r4 검토, intro3b_lhand_search.mjs 손가락 사이 화면 틈 ≥ 26 px). 손목 y 는 restOn 이 책상에 맞춤
const L = { wrist: [-1.08, 0.765, -0.76], shoulder: [-0.74, 1.04, -0.78], pole: [0.5, -0.2, 0.8], dev: 15, flex: -25, pron: 70 };   // pole: 팔꿈치를 옆·살짝 위로 — 소매가 책상 앞 모서리 위로 지나감
for (const n of ['tremor']) T('c3', `handL.${n}`, [[330, sp(`handL.${n}`, 120)], [509, sp(`handL.${n}`, 120)]]);
T('c3', 'handL.pose', [[330, C3P.indexOf('rest_open')], [509, C3P.indexOf('rest_open')]]);   // r4 결함: 스파이크 값 6(전역 rest_flat)을 그대로 넣어 팔레트 6 = hold_b(말린 손)가 됐었다
for (const n of ['wrist', 'shoulder', 'pole', 'dev', 'flex', 'pron']) T('c3', `handL.${n}`, [[330, L[n]], [509, L[n]]]);
T('c3', 'handL.visible', [[330, 1]], 'step');
T('c3', 'body.yaw', [[330, 0]]);   // 보이지 않는 몸(머리·입 충돌 가드, scene/body.js)
T('c3', 'body.lean', [[330, 0]]);
T('c3', 'post.sat', [[330, 0.5], [509, 0.5]]);
T('c3', 'post.ca', [[330, 0.6], [509, 0.7]]);

// ======== C4 먹는 순간·환각 시작 510–629: 1인칭(의자 자리 눈) ========
// 스파이크 S3 카메라(방 가운데 (−0.08, 1.24, 0.14))는 책상 봉지(−1.27, −1.18)에서 1.7 m — 손이 닿지 않는다. 그래서 1인칭 눈을 의자 자리(BODY.E0)에 두고,
// 봉지를 쥔 뒤 의자를 오른쪽으로 φe(≈121°) 돌려 창(마키)을 정면에 둔다. 끝 히어로 = 스파이크 S3 f215 의 눈 기준 상대 배치(손목·어깨·pole·타깃)를 몸 틀로 옮긴 것.
// 단계: A 먹기 510–545(지문 중점 pad 를 입으로, f540 캔디 숨김) · B 내림·삼킴·깜빡임 545–562 · C 봉지 집기 562–582(손 물갈퀴 grip 을 봉지 윗변에, bag.grab 582)
//       · D 들어 올리며 고개·의자 회전 582–629(봉지는 f594–606 화면 아래 밖, 그 사이 f600 에 쥔 구김 봉지로 교체 → 히어로로 들어 올림)
const phiE = phiFacingWindow();
const HERO_F = 215;   // 스파이크 S3 히어로 기준 프레임(녹기 전)
const HERO_LIFT = [0, 0.065, 0];   // 히어로를 스파이크보다 3.5 cm 높게: 처진 봉지 아랫부분이 화면 안에 들어오게(INTRO3A 한계 §14.4)
const hero = {
  wrist: add(spikeToBody(sp('hand.wrist', HERO_F)), HERO_LIFT), shoulder: spikeToBody(sp('hand.shoulder', HERO_F)), pole: spikeDirToBody(sp('hand.pole', HERO_F)),
  pron: sp('hand.pron', HERO_F), flex: sp('hand.flex', HERO_F), dev: sp('hand.dev', HERO_F),
  target: add(spikeToBody(sp('cam.target', HERO_F)), [0, -0.06, 0]),
};
const C4P = ['hold_c', 'relaxed', 'reach_open', 'hold_bag'];
const M = BODY.mouth;
// 책상 봉지 윗변 가운데(room.js 'bag' 행렬, 앞면 입술 쪽 4 mm) — 집는 자리
const M_DESK = new THREE.Matrix4().makeTranslation(-1.27, 0.742, -1.18).multiply(new THREE.Matrix4().makeRotationY(-0.5)).multiply(new THREE.Matrix4().makeRotationX(-1.38));
const TOP_EDGE = new THREE.Vector3(0, 0.146, 0.004).applyMatrix4(M_DESK).toArray();
const GRIP_C = new THREE.Vector3(...BAG_HOLD.grip.c);
const GRAB = JSON.parse(fs.readFileSync('tools/intro3d/intro3b_grab.json', 'utf8'));   // 집기 자세(intro3b_grab_solve.mjs --write)
const SHL = GRAB.shoulder;   // 책상 쪽으로 숙인 오른 어깨(집기)
const BAG_V = new THREE.Vector3().setFromMatrixColumn(M_DESK, 1).normalize().toArray();
// 판(물갈퀴) a 축 = 봉지 안쪽으로 빠지는 방향(월드, 집기 자세) — 다가올 때는 그 반대쪽에서 판 평면을 따라 미끄러져 들어옴
const GRIP_A = (() => { const fr = armFrames({ handedness: 'right', shoulder: GRAB.shoulder, wrist: GRAB.wrist, pole: GRAB.pole, pron: GRAB.pron, flex: GRAB.flex, dev: GRAB.dev }); return new THREE.Vector3().setFromMatrixColumn(fr.H.clone().multiply(gripMatrix()), 0).normalize().toArray(); })();
const BAG_N = new THREE.Vector3().setFromMatrixColumn(M_DESK, 2).normalize().toArray();   // 봉지 앞면 법선(위쪽)   // 봉지 아래 → 윗변 방향
const ss = (a, b, f) => smooth(Math.min(1, Math.max(0, (f - a) / (b - a))));
// 키 표: f, φ(도), lean, target(몸 틀), wrist(몸 틀, pad/grip 이 있으면 풀이 초기값), shoulder, pole, pron, flex, dev, pose, o, pad|grip(월드 목표, φ = 0 구간만)
const C4K = [
  // A: 시선은 앞(아래 18°) — 손은 화면 오른쪽 아래 3분의 1 에서 들어와 화면 아래 가장자리(입)로 빠진다(콘티 '렌즈 아래 가장자리', 카메라 ≥ 0.12 m)
  { f: 510, phi: 0, lean: 0.0, target: [-1.32, 1.08, -1.08], wrist: [-1.08, 0.98, -1.10], shoulder: SH3, pole: POLE3, pron: -10, flex: 20, dev: -6, pose: 0, o: { cut: true }, pad: add(M, [-0.28, -0.14, -0.12]) },
  { f: 522, phi: 0, lean: 0.0, target: [-1.32, 1.07, -1.08], wrist: [-0.99, 1.00, -1.06], shoulder: SH3, pole: POLE3, pron: -18, flex: 22, dev: -7, pose: 0, pad: add(M, [-0.16, -0.09, -0.07]) },
  { f: 531, phi: 0, lean: 0.0, target: [-1.32, 1.10, -1.08], wrist: [-0.93, 1.03, -1.02], shoulder: SH3, pole: POLE3, pron: -20, flex: 18, dev: -8, pose: 0, pad: add(M, [-0.095, -0.055, -0.035]) },
  { f: 537, phi: 0, lean: 0.0, target: [-1.32, 1.17, -1.08], wrist: [-0.90, 1.05, -1.00], shoulder: SH3, pole: POLE3, pron: -22, flex: 14, dev: -8, pose: 0, pad: add(M, [-0.06, -0.045, -0.025]) },
  { f: 543, phi: 0, lean: 0.0, target: [-1.32, 1.11, -1.09], wrist: [-0.96, 0.99, -1.04], shoulder: SH3, pole: POLE3, pron: -10, flex: 10, dev: -4, pose: 0.4, pad: add(M, [-0.13, -0.09, -0.04]) },
  { f: 550, phi: 0, lean: 0.01, target: [-1.31, 1.01, -1.10], wrist: [-0.93, 0.89, -1.09], shoulder: SH3, pole: POLE3, pron: 10, flex: 6, dev: 0, pose: 1 },
  { f: 556, phi: 0, lean: 0.03, target: [-1.28, 0.88, -1.12], wrist: [-0.87, 0.81, -1.12], shoulder: SH3, pole: POLE3, pron: 30, flex: 0, dev: 0, pose: 1 },
  { f: 562, phi: 0, lean: 0.03, target: [-1.27, 0.85, -1.15], wrist: [-0.88, 0.82, -1.15], shoulder: SH3, pole: POLE3, pron: 45, flex: 0, dev: 0, pose: 1.4 },
  { f: 568, phi: 0, lean: 0.035, target: [-1.26, 0.82, -1.18], wrist: [-0.97, 0.87, -1.21], shoulder: [-0.77, 1.03, -1.168], pole: POLE3, pron: 58, flex: 6, dev: 0, pose: 2 },
  // 576: 윗변 바깥(봉지 +v 쪽 4.5 cm·위 2 cm)에서 물갈퀴를 벌리고 다가옴 → 582: 들린 윗변을 물갈퀴에 끼움(intro3b_grab_solve.mjs 풀이, 엄지가 뒷면 아래)
  { f: 576, phi: 0, lean: 0.04, target: [-1.25, 0.80, -1.21], wrist: add(GRAB.wrist, add(mul(BAG_N, 0.045), mul(GRIP_A, -0.02))), shoulder: lerp(SH3, GRAB.shoulder, 0.85), pole: GRAB.pole, pron: GRAB.pron, flex: GRAB.flex, dev: GRAB.dev, pose: 3 },
  { f: 579, phi: 0, lean: 0.04, target: [-1.25, 0.797, -1.215], wrist: add(GRAB.wrist, mul(BAG_N, 0.014)), shoulder: lerp(SH3, GRAB.shoulder, 0.95), pole: GRAB.pole, pron: GRAB.pron, flex: GRAB.flex, dev: GRAB.dev, pose: 3 },
  { f: 582, phi: 0, lean: 0.04, target: [-1.25, 0.795, -1.22], wrist: GRAB.wrist, shoulder: GRAB.shoulder, pole: GRAB.pole, pron: GRAB.pron, flex: GRAB.flex, dev: GRAB.dev, pose: 3, o: { stop: true } },
];
// D: 582 → 629 — 몸 틀 곡선을 4프레임마다 표본(의자 회전 φ 의 호를 현으로 자르지 않게)
const CHEST = [-0.90, 0.90, -1.10];   // 가슴 앞(무릎 위) — 고개가 창 쪽으로 돌 때 손·봉지가 화면 아래 밖에 있는 자리
for (const f of [586, 590, 594, 598, 602, 606, 610, 614, 618, 622, 626, 629]) {
  const g = C4K.find((k) => k.f === 582);
  const phi = ss(586, 625, f) * phiE / D;
  const tCam = ss(584, 612, f);
  const lift = ss(582, 596, f), rise = ss(604, 629, f);
  const wrist = lerp(lerp(g.wrist, CHEST, lift), hero.wrist, rise);
  C4K.push({ f, phi, lean: lerp(0.04, 0, ss(582, 602, f)), target: lerp(g.target, hero.target, tCam), wrist,
    shoulder: lerp(lerp(SHL, SH3, ss(582, 600, f)), hero.shoulder, rise), pole: lerp(lerp(g.pole, [0.5, -0.8, -0.2], lift), hero.pole, rise),
    pron: lerp(lerp(g.pron, 35, lift), hero.pron, rise), flex: lerp(lerp(g.flex, 10, lift), hero.flex, rise), dev: lerp(lerp(g.dev, 5, lift), hero.dev, rise), pose: 3 });
}
const eyeAt = (k) => bodyToWorld(add(BODY.E0, leanOff(k.lean)), k.phi * D);
cuts.push({
  id: 'c4', start: 510, end: 629, cutIn: true, poses: C4P,
  shots: [{ id: 'C4_pov', start: 510, end: 629, cutIn: true, intent: '1인칭: 시안 캔디를 입으로(f538 화면 아래로 — 먹음) → 깜빡임(f556–558 검정) → 봉지를 쥐고(f582) 룰렛 소리 쪽으로 의자를 돌려 창 앞에 봉지를 든 손', hands: [{ hand: 'R', from: 510, until: 534, palmX: [0.55, 0.75], thumb: 'down', dorsalToCamera: false, armFrom: 'bottom-right' }, { hand: 'R', from: 541, until: 545, palmX: [0.55, 0.75], thumb: 'down', dorsalToCamera: false, armFrom: 'bottom-right' }, { hand: 'R', from: 564, until: 569, palmX: [0.6, 0.75], thumb: 'down', dorsalToCamera: true, armFrom: 'bottom-right' }, { hand: 'R', from: 572, until: 587, palmX: [0.55, 0.72], thumb: 'left', dorsalToCamera: true, armFrom: 'right' }, { hand: 'R', from: 615, until: 629, palmX: [0.6, 0.8], thumb: 'down', dorsalToCamera: true, armFrom: 'bottom-right' }] }],
  flicker: [{ name: 'tube_flicker_e', shot: 'C4_pov', frames: [560, 561], gain: [0.72, 0.86] }],
  intendedSteps: [
    { name: 'blink_close', frame: 553, frames: [553, 554, 555], note: '눈꺼풀 닫힘 3프레임(553–555, post.blink 0.35·0.7·0.92)' },
    { name: 'blink_black', frame: 556, frames: [556, 557, 558], note: '검은 3프레임(556–558, 눈 감음)' },
    { name: 'blink_open', frame: 559, frames: [559, 560, 561, 562], note: '눈꺼풀 뜸 3프레임(559–561, 0.75·0.4·0.12) + 562 완전히 뜸' },
  ],
  intendedChanges: [{ name: 'c4_head_turn', frames: [584, 629], maxAbsDL: 4, note: '룰렛 소리 쪽으로 의자·고개를 121° 돌림(빠른 팬) — 책상 → 벽 → 창으로 평균 휘도가 프레임마다 ≤ 4 바뀜(지표 ① 예외, 튐 아님)' }],
  audioCues: [{ name: 'candy_mouth', frame: 538 }, { name: 'swallow', frame: 556 }, { name: 'bag_rustle', frame: 582 }, { name: 'roulette_far', frame: 600 }],
  silhouetteChecks: [{ hand: 'R', frames: [629], expect: 5, bag: true, why: 'C4 끝 히어로: 봉지를 쥔 손등(네 손가락 + 엄지∪봉지)' }],
});
const kk = (k, v) => (k.o ? [k.f, v, k.o] : [k.f, v]);
function emitC4() {
  T('c4', 'cam.pos', C4K.map((k) => (k.o?.cut ? [k.f, eyeAt(k), { cut: true }] : [k.f, eyeAt(k)])));
  T('c4', 'cam.target', C4K.map((k) => (k.o?.cut ? [k.f, bodyToWorld(add(k.target, leanOff(k.lean)), k.phi * D), { cut: true }] : [k.f, bodyToWorld(add(k.target, leanOff(k.lean)), k.phi * D)])));
  T('c4', 'hand.wrist', C4K.map((k) => kk(k, bodyToWorld(k.wrist, k.phi * D))));
  T('c4', 'hand.shoulder', C4K.map((k) => kk(k, bodyToWorld(k.shoulder, k.phi * D))));
  T('c4', 'hand.pole', C4K.map((k) => kk(k, dirToWorld(k.pole, k.phi * D))));
  T('c4', 'hand.pron', C4K.map((k) => kk(k, k.pron)));
  T('c4', 'hand.flex', C4K.map((k) => kk(k, k.flex)));
  T('c4', 'hand.dev', C4K.map((k) => kk(k, k.dev)));
  T('c4', 'hand.pose', C4K.map((k) => (k.o?.cut ? [k.f, k.pose, { cut: true }] : [k.f, k.pose])));
  T('c4', 'body.yaw', C4K.map((k) => kk(k, k.phi)));
  T('c4', 'body.lean', C4K.map((k) => kk(k, k.lean)));
}
T('c4', 'cam.fov', [[510, 58], [586, 58], [629, 60]]);
T('c4', 'cam.roll', [[510, 0]]);
T('c4', 'cam.shake', [[510, 0.6]]);
T('c4', 'hand.visible', [[510, 1]], 'step');
T('c4', 'handL.visible', [[510, 0]], 'step');
T('c4', 'hand.tremor', [[510, 0.35], [629, 0.6]]);
T('c4', 'bag.grab', [[510, 0], [582, 582]], 'step');
T('c4', 'bag.held', [[510, 0], [600, 1]], 'step');
// 깜빡임(3프레임 단위): 닫힘 553–555 · 검정 556–558 · 뜸 559–561
T('c4', 'post.blink', [[510, 0], [553, 0.35], [554, 0.7], [555, 0.92], [556, 1], [559, 0.75], [560, 0.4], [561, 0.12], [562, 0]], 'step');
T('c4', 'post.sat', [[510, 0.5], [629, 0.55]]);
T('c4', 'post.ca', [[510, 0.7], [629, 0.7]]);
emitC4();
// pad(지문 중점)·grip(봉지 물갈퀴 판 중심) 목표 맞춤: 그 키 프레임의 손을 풀어 차이만큼 손목 키를 옮김(φ = 0 구간 — 몸 틀 = 월드). 6회면 0.01 mm 아래
{
  const tmp = structuredClone(base);
  for (let it = 0; it < 6; it++) {
    emitC4();
    for (const [k, v] of Object.entries(tracks)) tmp.tracks[k] = v;
    tmp.cuts = [...(base.cuts || []).filter((c) => !MINE.includes(c.id)), ...cuts];
    tmp.handPoses = [...base.handPoses.filter((p) => !NEW_POSE_NAMES.includes(p.name)), ...NEW_POSES];
    const Rv = resolveTimeline(tmp), hdR = Rv.hands.find((h) => h.id === 'R');
    for (const k of C4K) {
      if (!k.pad && !k.grip) continue;
      const st = solveHand(Rv, hdR, k.f, null, true);
      const cur = k.pad ? st.data.pinchPad.clone() : GRIP_C.clone().applyMatrix4(st.fr.H);
      const want = new THREE.Vector3(...(k.pad || k.grip));
      k.wrist = add(k.wrist, want.sub(cur).toArray());
    }
  }
  emitC4();
}

// ---------------------------------------------------------------- 쓰기(줄 수술)
export const BUILD = { cuts, tracks, phiE, hero, BODY };
const dry = process.argv.includes('--dry');

function write() {
  let text = fs.readFileSync(TL_PATH, 'utf8');   // 쓰기 직전에 다시 읽기
  const lines = text.split('\n');
  const mineTrack = (l) => MINE.some((c) => l.trimStart().startsWith(`"${c}.`));
  const mineCut = (l) => MINE.some((c) => new RegExp(`^\\{\\s*"id":\\s*"${c}"`).test(l.trimStart()));
  let out = lines.filter((l) => !mineTrack(l) && !mineCut(l));
  // handPoses: hold_b·hold_c 가 없으면 pinch_c 줄 뒤에
  for (const p of NEW_POSES) {
    if (out.some((l) => l.includes(`"name": "${p.name}"`))) {
      const i = out.findIndex((l) => l.includes(`"name": "${p.name}"`));
      out[i] = '    ' + JSON.stringify(p).replace(/","/g, '", "').replace(/":/g, '": ') + (out[i].trimEnd().endsWith(',') ? ',' : '');
      continue;
    }
    let i = out.findIndex((l) => l.includes('"name": "pinch_c"'));
    for (const q of NEW_POSES) { const j = out.findIndex((l) => l.includes(`"name": "${q.name}"`)); if (j > i) i = j; }
    if (!out[i].trimEnd().endsWith(',')) out[i] = out[i] + ',';
    out.splice(i + 1, 0, '    ' + JSON.stringify(p).replace(/","/g, '", "').replace(/":/g, '": '));
    // 다음 줄이 배열 끝(])이 아니면 쉼표가 필요
    if (!out[i + 2].trim().startsWith(']')) out[i + 1] += ',';
  }
  // cuts 배열: 없으면 "shots" 앞에 만든다
  let ci = out.findIndex((l) => l.startsWith('  "cuts": ['));
  if (ci < 0) {
    const si = out.findIndex((l) => l.startsWith('  "shots": ['));
    out.splice(si, 0, '  "cuts": [', '  ],');
    ci = si;
  }
  const cutLines = cuts.map((c) => '    ' + JSON.stringify(c));
  out.splice(ci + 1, 0, ...cutLines.map((l) => l + ','));
  // cuts 배열 안 마지막 항목 쉼표 정리
  let ce = ci + 1; while (!out[ce].startsWith('  ]')) ce++;
  for (let i = ci + 1; i < ce; i++) out[i] = out[i].replace(/,\s*$/, '') + (i < ce - 1 ? ',' : '');
  // tracks: "tracks": { 다음 줄에 내 트랙(한 줄씩)
  const ti = out.findIndex((l) => l.startsWith('  "tracks": {'));
  const trLines = Object.entries(tracks).map(([k, v]) => `    "${k}": ${JSON.stringify(v)},`);
  out.splice(ti + 1, 0, ...trLines);
  text = out.join('\n');
  const parsed = JSON.parse(text);              // 유효 JSON 확인
  resolveTimeline(parsed);                       // 해석 가능 확인(키 범위·보간 일치)
  if (!dry) fs.writeFileSync(TL_PATH, text);
  return parsed;
}
const parsed = write();
const R = resolveTimeline(parsed);
// 요약: 키 프레임별 관절 위반(정렬 전 — 정밀 검사는 rig_check)
const hd = R.hands.find((h) => h.id === 'R');
const bad = [];
for (const f of [...new Set([...C3K.map((k) => k[0]), ...C4K.map((k) => k.f)])]) {
  const st = solveHand(R, hd, f, null, false);
  if (st.viol.length) bad.push([f, st.viol]);
}
console.log(JSON.stringify({ dry, cuts: cuts.map((c) => c.id), tracks: Object.keys(tracks).length, phiE_deg: +(phiE / D).toFixed(2), hero_wrist_world: r4(bodyToWorld(hero.wrist, phiE)), key_violations: bad }, null, 1));
