// INTRO3D 생성기 — 콘티 §3 C5(630–899 녹아내림) · C6(900–1109 공간 붕괴·카드 통로)의 cuts[] 두 줄과 `c5.`·`c6.` 트랙을 timeline.json 에 쓴다(멱등).
// 수치 정본은 이 파일(손편집 금지 — 고치고 다시 돌린다). 남의 컷 줄·트랙은 건드리지 않음(쓰기 직전에 다시 읽고 내 줄만 교체 — intro3b/3c_build 와 같은 방식).
// 근거: docs/INTRO_STORYBOARD.md §3 C5·C6, schema.md §2.1(C4 → C5 인계: 스파이크 S3 트랙 재사용 변환)·§2.3(C6 끝 = C7 시작 인계 값), docs/INTRO3D.md §17.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3d_build.mjs [--dry]
import fs from 'node:fs';
import * as THREE from 'three';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { solveHand } from '../../assets/intro3d/scene/actors.js';
import { BODY, bodyToWorld } from '../../assets/intro3d/scene/body.js';

const TL_PATH = 'assets/intro3d/timeline.json';
const MINE = ['c5', 'c6'];
const D = Math.PI / 180;
const r4 = (v) => (Array.isArray(v) ? v.map(r4) : typeof v === 'number' ? +v.toFixed(4) : v);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * t) : a + (b - a) * t);
const add = (a, b) => a.map((x, i) => x + b[i]);
const sub = (a, b) => a.map((x, i) => x - b[i]);

// ---- 조정 노브(회차 기록: out/intro3/d/review_rounds.md) ----
export const KNOB = {
  pitchBlend: 0.5,
  yawBlend: 1.0,      // 시선 방위도 창(마키) 가운데 쪽으로 — 손·어깨는 눈 세로축으로 같이 돌림(몸통이 따라 돈 것)     // C5 시선을 스파이크 S3(아래 12°) → 창(마키) 높이 쪽으로 올리는 비율(콘티 "창은 화면 중심 축")
  wristFollow: 0.85,   // 시선을 올린 만큼 손목도 눈 기준으로 따라 올림(손이 화면 아래로 빠지지 않게) — 어깨는 그대로(IK)
  sink: -0.07,         // 2단(720–866) 손목 높이 변화(m, 음수 = 들어 올림): 녹은 살의 처짐(sag)만큼 손을 눈앞으로 더 들어 올려 봉지·손바닥이 화면 안에 남게
  fallFrom: 868, fallDy: -0.36, fallDz: -0.03, fallSide: -0.08,   // 아래 · 조금 앞(몸 틀 −x) · 사람 오른쪽(−z) — 몸 쪽으로 떨어지면 봉지가 머리 타원체를 침(r1 collision 874–879)   // 손이 화면 아래로 떨어져 나감(콘티 f899)
  meltEnd: 866, armFrom: 742, armEnd: 884, armMax: 0.6, dripLenMax: 0.22,
  // C6 카메라 레일: 몸을 떠나 마키 쪽으로 전진·상승(900–975) → 안개가 검게 덮인 뒤 C7 천장 쪽 시점으로 물러나며 오름(975–1109)
  railFwd: 0.28, railUp: 0.26, railTurn: 975,
  fogPeak: 1.15, portalFogMul: 0.3, splitDark: 0.12,
};
Object.assign(KNOB, JSON.parse(process.env.INTRO3D_KNOB || '{}'));

const base = JSON.parse(fs.readFileSync(TL_PATH, 'utf8'));
const sp = (name, s) => evalTrack(base.tracks[name], s);                          // 스파이크 기본 트랙(읽기만)
const c4 = (name, f = 629) => evalTrack(base.tracks['c4.' + name], f);             // C4 끝 값(INTRO3B 트랙)
const held = (name) => (base.tracks['c4.' + name] ? c4(name) : base.tracks[name] ? evalTrack(base.tracks[name], 0) : undefined);

// ---- 스파이크 S3 → C4 끝 몸 틀 변환(schema.md §2.1: p → bodyToWorld(spikeToBody(p), φ), 방향은 회전만) ----
const rotXZ = (v, phi) => { const c = Math.cos(phi), s = Math.sin(phi); return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c]; };
const ES = [-0.08, 1.24, 0.14];
const PHI = c4('body.yaw') * D;
const Tp = (p) => bodyToWorld(add(BODY.E0, rotXZ(sub(p, ES), -90 * D)), PHI);
const Td = (v) => rotXZ(rotXZ(v, -90 * D), PHI);
const HERO_LIFT = sub(c4('hand.wrist'), Tp(sp('hand.wrist', 215)));   // C4 히어로 = 스파이크 f215 + 손목 들어올림(INTRO3B) — C5 내내 유지

// C5 시간 사상 s(f): 1단 630–720 = 스파이크 226–301(×1.2 리타임), 2단 720–868 = 스파이크 301–345 를 늘여(손·카메라 표류만 — 녹음은 따로)
const sOf = (f) => (f <= 720 ? 226 + (f - 630) / 1.2 : 301 + (Math.min(f, 868) - 720) * (44 / 148));
const WIN = [0, 1.43, -2.0];

// 카메라(1인칭): 눈 = 스파이크 눈의 변환, 시선 = 스파이크 시선의 방위 그대로 + 높낮이만 창 쪽으로 pitchBlend
function camAt(f) {
  const s = sOf(f);
  const eye = Tp(sp('cam.pos', s)), tg = Tp(sp('cam.target', s));
  const d = sub(tg, eye), L = Math.hypot(...d), h = Math.hypot(d[0], d[2]);
  const pS = Math.atan2(d[1], h);
  const w = sub(WIN, eye), pW = Math.atan2(w[1], Math.hypot(w[0], w[2]));
  const p = pS + (pW - pS) * KNOB.pitchBlend * sm(640, 790, f);
  const aS = Math.atan2(d[0], -d[2]), aW = Math.atan2(w[0], -w[2]);
  const a = aS + (aW - aS) * KNOB.yawBlend * sm(640, 790, f);
  const dir = [Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)];
  return { eye, target: add(eye, dir.map((x) => x * L)), dp: p - pS, da: a - aS, dir };
}
// 눈 기준 가로축으로 점을 a 만큼 들어 올림(시선을 올린 만큼 손목이 따라옴)
function pitchAbout(pnt, eye, dir, a) {
  const right = new THREE.Vector3(...dir).cross(new THREE.Vector3(0, 1, 0)).normalize();
  const v = new THREE.Vector3(...sub(pnt, eye)).applyAxisAngle(right, a);
  return add(eye, v.toArray());
}

// ---------------------------------------------------------------- C5
const tracks = {};
const T = (cut, name, keys, interp = 'qh') => { tracks[`${cut}.${name}`] = { interp, keys: keys.map((k) => (k[2] ? [k[0], r4(k[1]), k[2]] : [k[0], r4(k[1])])) }; };
const samp = (a, b, step) => { const out = []; for (let f = a; f < b; f += step) out.push(f); out.push(b); return out; };

const F5 = samp(630, 899, 6).concat([]).filter((v, i, a) => a.indexOf(v) === i);
function handAt5(f) {
  const s = sOf(f), cam = camAt(f);
  const yawE = (q) => add(cam.eye, new THREE.Vector3(...sub(q, cam.eye)).applyAxisAngle(new THREE.Vector3(0, 1, 0), -cam.da).toArray());
  let wrist = yawE(add(Tp(sp('hand.wrist', s)), HERO_LIFT));
  wrist = pitchAbout(wrist, cam.eye, cam.dir, cam.dp * KNOB.wristFollow);
  wrist = add(wrist, [0, -KNOB.sink * sm(720, KNOB.meltEnd, f), 0]);
  // 떨어져 나감: 녹아 무거워진 손이 아래·몸 쪽으로(몸 틀 +x = 뒤 → 월드로 회전)
  const fall = sm(KNOB.fallFrom, 899, f);
  wrist = add(wrist, add([0, KNOB.fallDy * fall, 0], rotXZ([KNOB.fallDz * fall, 0, KNOB.fallSide * fall], PHI)));
  return {
    wrist, shoulder: yawE(Tp(sp('hand.shoulder', s))), pole: new THREE.Vector3(...Td(sp('hand.pole', s))).applyAxisAngle(new THREE.Vector3(0, 1, 0), -cam.da).toArray(),
    pron: sp('hand.pron', s) + 12 * fall, flex: sp('hand.flex', s) + 10 * fall, dev: sp('hand.dev', s),
  };
}
// C4 → C5 경계(629/630) 연속: 630 에서 C4 끝 값과의 차를 60 f 동안 0 으로
const H629 = { wrist: c4('hand.wrist'), shoulder: c4('hand.shoulder'), pole: c4('hand.pole'), pron: c4('hand.pron'), flex: c4('hand.flex'), dev: c4('hand.dev') };
const H630raw = handAt5(630);
const blend0 = (name, f) => { const d = Array.isArray(H629[name]) ? sub(H629[name], H630raw[name]) : H629[name] - H630raw[name]; const k = 1 - sm(630, 690, f); return Array.isArray(d) ? d.map((x) => x * k) : d * k; };
const C629 = { pos: c4('cam.pos'), target: c4('cam.target') };
const camRaw630 = camAt(630);
const camBlend = (f) => ({ pos: sub(C629.pos, camRaw630.eye).map((x) => x * (1 - sm(630, 690, f))), target: sub(C629.target, camRaw630.target).map((x) => x * (1 - sm(630, 690, f))) });

for (const n of ['wrist', 'shoulder', 'pole', 'pron', 'flex', 'dev']) {
  T('c5', `hand.${n}`, F5.map((f) => { const h = handAt5(f)[n], b = blend0(n, f); return [f, Array.isArray(h) ? add(h, b) : h + b]; }));
}
T('c5', 'cam.pos', F5.map((f) => [f, add(camAt(f).eye, camBlend(f).pos)]));
T('c5', 'cam.target', F5.map((f) => [f, add(camAt(f).target, camBlend(f).target)]));
T('c5', 'hand.pose', [[630, 0], [899, 0]]);                // 팔레트 ['hold_bag'] — 봉지는 끝까지 쥠
T('c5', 'hand.visible', [[630, 1]], 'step');
T('c5', 'hand.tremor', [[630, 0.6], [899, 0.8]]);
// 녹아내림: 1단 = 스파이크 226–300 을 ×1.2 리타임(0.16 @ 673, 0.48 @ 719), 2단 → 1.0 @ meltEnd. 팔 구간 armMelt 742 → 884
T('c5', 'hand.melt', [[630, 0], [673, 0.16], [719, 0.48], [790, 0.8], [KNOB.meltEnd, 1.0], [899, 1.0]]);
T('c5', 'hand.armMelt', [[630, 0], [KNOB.armFrom, 0], [820, 0.55 * KNOB.armMax], [KNOB.armEnd, KNOB.armMax], [899, KNOB.armMax]]);
T('c5', 'hand.dripLen', [[630, 0.06], [719, 0.15], [KNOB.meltEnd, KNOB.dripLenMax], [899, KNOB.dripLenMax]]);
T('c5', 'hand.neon', [[630, 0], [647, 0], [719, 0.6], [790, 1.0]]);
// 카메라
T('c5', 'cam.fov', [[630, 60], [810, 72], [899, 70]]);
T('c5', 'cam.roll', [[630, 0], [700, -4], [790, 6], [860, -2], [899, -2]]);
T('c5', 'cam.shake', [[630, 0.6]]);
// 방(콘티 §3 C5 수치)
T('c5', 'room.stretchZ', [[630, 0], [636, 0], [780, 0.55], [860, 0.8], [899, 0.8]]);
T('c5', 'room.stretchY', [[630, 0], [648, 0], [760, 0.18], [860, 0.25]]);
T('c5', 'room.twist', [[630, 0], [654, 0], [760, 0.09], [820, -0.05], [880, 0.03], [899, 0.02]]);
T('c5', 'room.wobble', [[630, 0], [660, 0], [780, 0.025], [880, 0.02]]);
T('c5', 'fold.amount', [[630, 0], [666, 0], [880, 1.2]]);
T('c5', 'portal.glow', [[630, 0], [700, 0], [760, 0.3], [880, 0.55], [899, 0.56]]);   // r1: 0.7 은 채도 1.45 에서 유리가 평평한 노랑으로 포화
// 조명·색
T('c5', 'light.intensity', [[630, held('light.intensity')], [672, 2.4], [796, 2.0]]);
T('c5', 'fog.density', [[630, held('fog.density')], [672, 0.07], [796, 0.1]]);
T('c5', 'post.exposure', [[630, held('post.exposure')], [672, 1.0], [796, 1.1]]);
T('c5', 'post.sat', [[630, c4('post.sat')], [670, 0.6], [760, 1.1], [860, 1.45], [899, 1.45]]);
T('c5', 'post.split', [[630, 0], [672, 0], [790, 0.5], [880, 0.7]]);
T('c5', 'post.hue', [[630, 0], [684, 0], [790, 0.25], [880, -0.15], [899, -0.12]]);
T('c5', 'post.bloom', [[630, held('post.bloom')], [672, 0.35], [880, 0.6]]);
T('c5', 'post.tint', [[630, held('post.tint')], [660, held('post.tint')], [744, [1, 1, 1]]]);
T('c5', 'post.vignette', [[630, held('post.vignette')], [700, 0.7]]);
// lofi: 녹기 시작(630)부터 30 f 동안 1 → 0(INTRO2 규약) + 색수차 상승. 환각 왜곡·색수차는 INTRO2 파라미터(리타임)
T('c5', 'lofi.env', [[630, 1], [660, 0]]);
T('c5', 'post.ca', [[630, c4('post.ca')], [660, 2.2], [720, 6.0], [810, 9.0], [899, 9.0]]);
T('c5', 'post.lens', [[630, 0], [666, 0], [760, 0.12], [840, 0.18]]);
T('c5', 'post.ghost', [[630, 0], [666, 0], [720, 0.6], [814, 0.85]]);

// lofi 단계 프레임(색 깊이 5 → 6 bit → 끔): v = default·env 가 문턱(bits 표)을 처음 넘는 프레임 — 전역 135 가 내부 해상도는 계속 덮는다
const envAt = (f) => evalTrack(tracks['c5.lofi.env'], f);
const firstBelow = (thr) => { for (let f = 630; f <= 660; f++) if (base.lofi.default * envAt(f) < thr - 1e-9) return f; return null; };
const lofiStep1 = firstBelow(base.lofi.bits[0].min), lofiStep2 = firstBelow(base.lofi.bits[1].min);

// 물방울 16(콘티 §3 C5 오디오 drip 프레임 그대로): 1단 손가락 4 · 2단 손가락·손바닥·손목·소맷부리 12. 색 = neon_cmy 토큰(trip32)
const CY = '#34f0ff', MG = '#ff4fd8', AM = '#ffc48a';
const DRIPS = [
  [696, 'index', CY], [723, 'pinky', AM], [756, 'middle', MG], [780, 'ring', CY],
  [800, 'thumb', AM], [812, 'index', AM], [826, 'palm', CY], [838, 'middle', CY], [850, 'palm', AM], [858, 'wrist', CY],
  [866, 'pinky', CY], [872, 'wrist', AM], [880, 'cuff', CY], [886, 'palm', MG], [892, 'cuff', AM], [898, 'wrist', CY],
].map(([frame, finger, color]) => ({ finger, frame, grow: 12, color }));

const c5 = {
  id: 'c5', start: 630, end: 899, cutIn: false, poses: ['hold_bag'],
  shots: [{ id: 'C5_melt', start: 630, end: 899, cutIn: false, intent: '1인칭 연속: 봉지를 쥔 손끝부터 녹아 시안·마젠타·앰버 가닥으로 늘어지고(1단) 손바닥 → 손목 → 소매·전완까지(2단), 물방울 16, 봉지는 점액에 눌린 채 끝까지 쥠, 방이 늘어나고 물건이 카드로 접히며 창이 마키로 점등 → 녹은 손이 화면 아래로 떨어져 나감', hands: [{ hand: 'R', from: 630, until: 858, palmX: [0.55, 0.75], thumb: 'down', dorsalToCamera: true, armFrom: 'bottom-right' }] }],
  flicker: [
    { name: 'tube_flicker_f', shot: 'C5_melt', frames: [703], gain: [0.78] },
    { name: 'tube_flicker_g', shot: 'C5_melt', frames: [780, 781], gain: [0.7, 0.84] },
    { name: 'tube_flicker_h', shot: 'C5_melt', frames: [846], gain: [0.82] },
  ],
  intendedSteps: [
    { name: 'lofi_res_up_1', frame: lofiStep1, bits: 6, note: 'lofi 램프: 5 bit → 6 bit 색 깊이(전역 240×135 내부 해상도는 그대로 — global 이 더 거칠어 우선)' },
    { name: 'lofi_res_up_2', frame: lofiStep2, bits: 0, note: 'lofi 램프: 색 깊이 양자화 끔(전역 135 는 그대로)' },
  ],
  intendedChanges: [
    { name: 'lofi_ramp', frames: [630, 660], maxAbsDL: 3, note: '녹기 시작(630)부터 1 s: 저화질(안개·거친 텍스처·그레인·디더)이 걷히며 매끈한 환각으로(INTRO2 규약)' },
    { name: 'c5_hallucination', frames: [660, 899], maxAbsDL: 4, note: '방이 늘어나고 비틀리며 채도·분할 톤·색수차·잔상이 오름, 물건이 카드로 접히고 창이 마키로 점등(연속 변화)' },
    { name: 'c5_hand_fall', frames: [KNOB.fallFrom, 899], maxAbsDL: 4, note: '녹은 손(봉지째)이 화면 아래로 떨어져 나감' },
  ],
  audioCues: [
    { name: 'melt_drone_in', frame: 630 }, ...DRIPS.map((d) => ({ name: 'drip', frame: d.frame })),
    { name: 'marquee_on', frame: 760 }, { name: 'roulette_far', frame: 810, note: '드론 안의 박자로 흡수' },
  ],
  textHooks: [{ id: 'T3', from: 640, to: 760, key: 'intro.scenes[1].lines[0]', slot: '하단 1/3(논리 y 300–340, 21:9 안전 안) — 봉지가 손에 보이는 구간, 영상 위 오버레이(글자는 게임이 얹음)' }],
  drips: DRIPS,
  silhouetteChecks: [{ hand: 'R', frames: [640, 660], expect: 5, bag: true, why: 'C5 1단 녹기 시작한 봉지 쥔 손등(네 손가락 + 엄지∪봉지) — 손끝이 녹아도 손가락 다섯이 읽힘' }, { hand: 'R', frames: [680], expect: 3, bag: true, why: 'C5 녹아 늘어진 손끝 가닥이 이웃 가닥과 닿아 성분이 합쳐짐(의도된 녹음, 시트에서 다섯 가닥 육안 확인) — 하한 3' }],
};

// ---------------------------------------------------------------- C6
// C6 끝(1109) = C7 시작(1110) 인계 값(schema.md §2.3, INTRO3C 트랙에서 직접 읽음 — 바뀌면 따라감)
const c7 = (name) => evalTrack(base.tracks['c7.' + name], 1110);
const v899 = (name) => (tracks['c5.' + name] ? evalTrack(tracks['c5.' + name], 899) : held(name));
const E5 = v899('cam.pos'), T5 = v899('cam.target');
const fwd = (() => { const w = sub(WIN, E5); const h = Math.hypot(w[0], w[2]); return [w[0] / h, 0, w[2] / h]; })();
const P1 = add(E5, add(fwd.map((x) => x * KNOB.railFwd * 0.55), [0, KNOB.railUp * 0.5, 0]));
const P2 = add(E5, add(fwd.map((x) => x * KNOB.railFwd), [0, KNOB.railUp, 0]));
const PE = c7('cam.pos'), TE = c7('cam.target');
const P3 = lerp(P2, PE, 0.42).map((x, i) => (i === 1 ? x + 0.04 : x));
T('c6', 'cam.pos', [[900, E5], [935, P1], [KNOB.railTurn, P2], [1045, P3], [1109, PE]]);
T('c6', 'cam.target', [[900, T5], [950, [0, 1.38, -2.0]], [1010, [0, 1.3, -2.0]], [1109, TE]]);
T('c6', 'cam.fov', [[900, v899('cam.fov')], [1000, 66], [1109, c7('cam.fov')]]);
T('c6', 'cam.roll', [[900, v899('cam.roll')], [955, 4], [1030, -2], [1100, 0], [1109, c7('cam.roll')]]);
T('c6', 'cam.shake', [[900, 0.6], [1109, c7('cam.shake')]]);
T('c6', 'cam.ortho', [[900, 0], [1109, c7('cam.ortho')]]);
T('c6', 'hand.visible', [[900, 0]], 'step');
T('c6', 'bag.desk', [[900, 0]], 'step');   // 책상 위 봉지(손이 화면을 떠나면 bag.held 가 꺼져 다시 보이던 것)를 숨김 — 봉지는 끝까지 손에 있었다
// 접힌 물체 흐름(통로) + 카드 통로
T('c6', 'tunnel.flow', [[900, 0], [930, 0], [985, 1], [1050, 1], [1100, 0], [1109, 0]]);
T('c6', 'tunnel.cards', [[900, 0], [918, 0], [970, 1], [1088, 1], [1108, 0], [1109, 0]]);   // r2: 1060 → 1080 까지 유지 — 카드가 일찍 빠지면 검은 화면에 마키 마젠타 관만 남아 지각 보라 > 8 %
// 안개 → 검정(벽·바닥·천장이 꺼짐), 마키만 남음(portal.fogMul) → C7 인계 0.6
T('c6', 'fog.density', [[900, v899('fog.density')], [940, 0.3], [1010, KNOB.fogPeak], [1070, KNOB.fogPeak], [1109, c7('fog.density')]]);
T('c6', 'portal.fogMul', [[900, 1], [935, 1], [990, KNOB.portalFogMul], [1070, KNOB.portalFogMul], [1109, 1]]);
T('c6', 'portal.glow', [[900, v899('portal.glow')], [990, 1.0], [1109, c7('portal.glow')]]);
T('c6', 'fold.amount', [[900, v899('fold.amount')], [1109, c7('fold.amount')]]);
T('c6', 'light.intensity', [[900, v899('light.intensity')], [1060, 1.5], [1109, c7('light.intensity')]]);
T('c6', 'light.flat', [[900, 0], [1100, 0.4], [1109, c7('light.flat')]]);
T('c6', 'light.flatGain', [[900, held('light.flatGain') ?? c7('light.flatGain')], [1000, c7('light.flatGain')], [1109, c7('light.flatGain')]]);
T('c6', 'light.shadowK', [[900, held('light.shadowK') ?? 0.75], [1109, c7('light.shadowK')]]);
T('c6', 'post.sat', [[900, v899('post.sat')], [1109, c7('post.sat')]]);
T('c6', 'post.split', [[900, v899('post.split')], [1000, 0.45], [1040, KNOB.splitDark], [1096, KNOB.splitDark], [1109, c7('post.split')]]);   // r2: 검은 통로에서 분할 톤(중간 마젠타)이 마키 관·안개를 보라로 밀어 지각 보라 13 % — 어두운 구간만 낮춤
T('c6', 'post.hue', [[900, v899('post.hue')], [1060, 0], [1109, c7('post.hue')]]);
T('c6', 'post.bloom', [[900, v899('post.bloom')], [1109, c7('post.bloom')]]);
T('c6', 'post.exposure', [[900, v899('post.exposure')], [1109, c7('post.exposure')]]);
T('c6', 'post.vignette', [[900, v899('post.vignette')], [1109, c7('post.vignette')]]);
T('c6', 'post.contrast', [[900, held('post.contrast') ?? 1], [1109, c7('post.contrast')]]);
T('c6', 'post.tint', [[900, [1, 1, 1]], [1109, c7('post.tint')]]);
T('c6', 'post.ca', [[900, v899('post.ca')], [1109, c7('post.ca')]]);
T('c6', 'post.lens', [[900, v899('post.lens')], [1109, c7('post.lens')]]);
T('c6', 'post.ghost', [[900, v899('post.ghost')], [1109, c7('post.ghost')]]);
T('c6', 'room.stretchZ', [[900, v899('room.stretchZ')], [1109, c7('room.stretchZ')]]);
T('c6', 'room.stretchY', [[900, v899('room.stretchY')], [1109, c7('room.stretchY')]]);
T('c6', 'room.twist', [[900, v899('room.twist')], [1060, 0], [1109, c7('room.twist')]]);
T('c6', 'room.wobble', [[900, v899('room.wobble')], [1109, c7('room.wobble')]]);
const c6 = {
  id: 'c6', start: 900, end: 1109, cutIn: false,
  shots: [{ id: 'C6_tunnel', start: 900, end: 1109, cutIn: false, intent: '공간 붕괴·카드 통로: 카메라가 몸을 떠나 마키 쪽으로 오르고, 카드가 된 물건들과 카지노 카드가 시선 축을 감싸는 통로로 흘러와 스쳐 지나감, 벽·바닥·천장은 안개 → 검정, 마키만 남음 → C7 천장 쪽 시점으로', hands: [] }],
  intendedChanges: [
    { name: 'c6_fog_to_black', frames: [900, 1070], maxAbsDL: 3, note: '안개가 짙어지며 방이 검게 꺼짐(마키만 남음)' },
    { name: 'c6_tunnel_flow', frames: [918, 1100], maxAbsDL: 4, note: '카드 통로 — 카드가 흘러와 스쳐 지나감(지표 ② 튐 예외: 카드는 카메라 0.55 m 밖, 알파 페이드)' },
    { name: 'c6_to_c7', frames: [1070, 1109], maxAbsDL: 3, note: '안개가 C7 인계 값(0.6)으로 엷어지며 C7 시점으로' },
  ],
  audioCues: [
    ...[930, 941, 952, 962, 973, 984, 995, 1006, 1017, 1028, 1039, 1050].map((frame) => ({ name: 'fold_snap', frame })),
    { name: 'tunnel_rush', frame: 990 }, { name: 'drone_pitch_up', frame: 1040 },
  ],
};

// 정의는 c6 에만 있는 트랙: c5 시작에 C4 끝(또는 스파이크 0프레임) 값을 고정 — 해석기가 630 키를 넣어 C4 구간과 보간하지 않게
for (const name of Object.keys(tracks).filter((k) => k.startsWith('c6.')).map((k) => k.slice(3))) {
  if (tracks['c5.' + name]) continue;
  // bag.desk: C5 는 이미 손에 쥔 봉지(600 교체) — 0. 앞 컷(C1–C4)은 스파이크 기본 트랙 tracks['bag.desk'] = 1(INTRO3E: 기본 트랙 없이 c5 첫 값 0 이 0–629 로 번져 책상 봉지가 사라졌던 결함)
  const v = name === 'bag.desk' ? 0 : held(name);
  const first = tracks['c6.' + name].keys[0][1];
  T('c5', name, [[630, v !== undefined ? v : first]], tracks['c6.' + name].interp);
}

// ---------------------------------------------------------------- 쓰기(줄 수술)
const cuts = [c5, c6];
const dry = process.argv.includes('--dry');
function write() {
  let text = fs.readFileSync(TL_PATH, 'utf8');   // 쓰기 직전에 다시 읽기
  const lines = text.split('\n');
  const mineTrack = (l) => MINE.some((c) => l.trimStart().startsWith(`"${c}.`));
  const mineCut = (l) => MINE.some((c) => new RegExp(`^\\{\\s*"id":\\s*"${c}"`).test(l.trimStart()));
  const out = lines.filter((l) => !mineTrack(l) && !mineCut(l));
  const ci = out.findIndex((l) => l.startsWith('  "cuts": ['));
  if (ci < 0) throw new Error('timeline.json 에 cuts 배열이 없다');
  let ce = ci + 1; while (!out[ce].startsWith('  ]')) ce++;
  // c4 줄 뒤(없으면 끝)에 넣는다 — 해석기는 start 로 정렬하지만 파일도 순서대로
  let at = out.slice(ci + 1, ce).findIndex((l) => /^\{\s*"id":\s*"c4"/.test(l.trimStart()));
  at = at >= 0 ? ci + 2 + at : ce;
  out.splice(at, 0, ...cuts.map((c) => '    ' + JSON.stringify(c)));
  ce += cuts.length;
  for (let i = ci + 1; i < ce; i++) out[i] = out[i].replace(/,\s*$/, '') + (i < ce - 1 ? ',' : '');
  const ti = out.findIndex((l) => l.startsWith('  "tracks": {'));
  out.splice(ti + 1, 0, ...Object.entries(tracks).map(([n, v]) => `    "${n}": ${JSON.stringify(v)},`));
  text = out.join('\n');
  const parsed = JSON.parse(text);
  resolveTimeline(parsed);
  if (!dry) fs.writeFileSync(TL_PATH, text);
  return parsed;
}
const parsed = write();
const R = resolveTimeline(parsed);
const hd = R.hands.find((h) => h.id === 'R');
const bad = [];
for (let f = 630; f <= 899; f++) { const st = solveHand(R, hd, f, null, false); if (st.viol.length) bad.push([f, st.viol]); }
export const BUILD = { cuts, tracks, KNOB };
console.log(JSON.stringify({ dry, cuts: R.cutTable, frames: R.meta.frames, tracks: Object.keys(tracks).length, lofiSteps: [lofiStep1, lofiStep2], heroLift: r4(HERO_LIFT), c5_end_cam: r4(E5), joint_violations_630_899: bad.length, first: bad.slice(0, 5) }, null, 1));
