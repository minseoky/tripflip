// INTRO3A 새 자산: 크기·앵커·충돌 박스·배치·포즈·스프라이트 격자를 고정한다(콘티 §3·§4.1 W1).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { ENVELOPES, envelopeMatrix, envelopeBoxes, envelopeSheet, PHOTO_FRAME, photoFrameBoxes, photoFrameMinY, strutTipWorld, photoFrameMesh, photoFrameMatrix, SHELF_TOP, DESK_TOP } from '../../../assets/intro3d/scene/clues.js';
import { BAG_HOLD, buildHeldBag, heldBagBoxes, bagPoint, gripMatrix } from '../../../assets/intro3d/scene/bag_held.js';
import { CANDY_PINCH } from '../../../assets/intro3d/scene/candy_pinch.js';
import { COUNTER, counterBoxes, counterState, counterBuilder, CAPFLOOR, capHeight, capfloorBuilder, MOOG_SPRITE, gridPlacement, spriteMatrix, moogTexture, buildArrival } from '../../../assets/intro3d/scene/arrival.js';
import { MOOG_BACK, MOOG_BACK_PAL } from '../../../assets/intro3d/scene/moog_back.js';
import { staticShapes, pinchScene, CANDY_REST, CANDY_R, DESK, obb, DESK_BAG_M } from '../../../assets/intro3d/scene/statics.js';
import { Builder } from '../../../assets/intro3d/scene/geom.js';
import { stream } from '../../../assets/intro3d/scene/prng.js';
import { buildRoom, SHELF_BOOKS_Z0, PHONE_REFLECT } from '../../../assets/intro3d/scene/room.js';
import { makeGlobals } from '../../../assets/intro3d/scene/materials.js';
import { solveHand, pinchOffset } from '../../../assets/intro3d/scene/actors.js';
import { capsule, penCapsuleShape, sdBox, ramenShapes } from '../../../assets/intro3d/scene/collide.js';
import { evaluateHold } from '../../intro3d/hold_bag_solve.mjs';
import { poseTimeline } from '../../intro3d/pinch_candy_solve.mjs';

const tl = JSON.parse(fs.readFileSync(new URL('../../../assets/intro3d/timeline.json', import.meta.url), 'utf8'));
const TRIP32 = ['#05030f', '#120a2a', '#1d1446', '#2a1f6b', '#3b2d8f', '#4a1a5c', '#2b0f3a', '#7a1f6e', '#c92c9a', '#ff4fd8', '#ffa6ec', '#0f5a7a', '#1aa0c8', '#34f0ff', '#9af6ff', '#2a6a1f', '#5fbf1e', '#a4f52a', '#d9ff85', '#7a4fe0', '#a673ff', '#cfb5ff', '#8a2a1a', '#e0501e', '#ff8a3a', '#ffc48a', '#d9a01a', '#ffe03a', '#fff7b0', '#5a5478', '#9a93b8', '#f2eefa'];
const tris = (b) => b.pos.length / 9;
const room = buildRoom(makeGlobals(), tl.meta.seed);
const byId = Object.fromEntries(room.map((o) => [o.userData.id, o]));
const triOf = (id) => byId[id].geometry.attributes.position.count / 3;

test('봉투 더미: DL 4장(맨 위 한 장만 뜯김), 띠 ≥ 봉투 폭 25 %, 모든 꼭짓점이 책상 안 ≥ 5 mm, 장마다 높이 증가', () => {
  const E = ENVELOPES;
  assert.equal(E.sheets.length, 4);
  assert.deepEqual(E.sheets.map((s) => !!s.torn), [false, false, false, true]);
  assert.ok(Math.abs(E.L - 0.22) < 1e-9 && Math.abs(E.W - 0.11) < 1e-9);
  assert.ok(E.band.w / E.W >= 0.25, `band ${E.band.w / E.W}`);
  assert.equal(E.colors.band, 0xe0501e);   // carpet_red 토큰
  for (let k = 0; k < 4; k++) {
    const m = envelopeMatrix(k);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = new THREE.Vector3(u * E.L / 2, 0, v * (E.W / 2 + (E.sheets[k].torn ? E.letter.out : 0))).applyMatrix4(m);
      assert.ok(p.x > DESK.x0 + 0.005 && p.x < DESK.x1 - 0.005 && p.z > DESK.z0 + 0.005 && p.z < DESK.z1 - 0.005, `sheet ${k} corner ${p.toArray()}`);
      assert.ok(Math.abs(p.y - (DESK_TOP + k * (E.T + E.gap))) < 1e-9);
    }
  }
});

test('봉투 더미: 충돌 OBB 5개(4장 + 편지), 맨 아래 장 = 책상 윗면, 컵·뚜껑·영수증·휴대폰·봉지·캔디와 떨어짐(≥ 3 mm)', () => {
  const boxes = envelopeBoxes();
  assert.equal(boxes.length, 5);
  const desk = staticShapes().find((s) => s.name === 'desk');
  const b0 = boxes[0], inv = b0.m.clone().invert();
  const bottom = new THREE.Vector3(b0.c[0], b0.c[1] - b0.h[1], b0.c[2]).applyMatrix4(b0.m);
  assert.ok(Math.abs(desk.sd(bottom)) < 1e-9); void inv;
  const { cup, lid } = ramenShapes(DESK_TOP);
  const others = [cup, lid, ...staticShapes().filter((s) => ['receipts', 'phone', 'bag', 'candy_b', 'candy_c'].includes(s.name))];
  // 각 OBB 의 꼭짓점·변 중점 표본이 다른 물체 SDF 밖 3 mm 이상
  for (const b of boxes) {
    for (let i = 0; i < 27; i++) {
      const s = [(i % 3) - 1, (Math.floor(i / 3) % 3) - 1, Math.floor(i / 9) - 1];
      const p = new THREE.Vector3(b.c[0] + s[0] * b.h[0], b.c[1] + s[1] * b.h[1], b.c[2] + s[2] * b.h[2]).applyMatrix4(b.m);
      for (const o of others) assert.ok(o.sd(p) > 0.003, `${b.name} ~ ${o.name} ${o.sd(p)}`);
    }
  }
});

test('뒤집힌 액자: 엎어 둠(앞면이 선반에 닿음 ±0.5 mm), 선반·책 사이 빈자리 안, 받침 다리 끝이 위로 ≥ 5 cm', () => {
  const P = PHOTO_FRAME;
  assert.equal(P.mode, 'facedown');
  assert.ok(Math.abs(photoFrameMinY() - SHELF_TOP) < 0.0005, `minY ${photoFrameMinY()}`);
  const M = photoFrameMatrix();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const p = new THREE.Vector3(sx * P.W / 2, sy * P.H / 2, 0).applyMatrix4(M);
    assert.ok(p.x > -1.59 + 0.005 && p.x < -1.35 - 0.005, `x ${p.x}`);
    assert.ok(p.z > -1.5 + 0.005 && p.z < SHELF_BOOKS_Z0 - 0.005, `z ${p.z}`);
  }
  const tip = strutTipWorld();
  assert.ok(tip.y > SHELF_TOP + P.D + 0.05, `strut tip ${tip.y}`);
  const boxes = photoFrameBoxes();
  assert.deepEqual(boxes.map((b) => b.name), ['photo_frame', 'photo_frame_strut']);
  const wall = staticShapes().find((s) => s.name === 'wall_left');
  for (const b of boxes) for (const s of [[-1, -1, -1], [1, 1, 1], [1, -1, 1], [-1, 1, -1]]) {
    assert.ok(wall.sd(new THREE.Vector3(b.c[0] + s[0] * b.h[0], b.c[1] + s[1] * b.h[1], b.c[2] + s[2] * b.h[2]).applyMatrix4(b.m)) > 0.005);
  }
});

test('봉지 구김 메시: 모든 정점이 OBB(grip·neck·body) 안, hold_bag(엄지 물갈퀴) 접촉 0–0.3 mm·다른 손가락 ≥ 0.5 mm 떨어짐·처짐(손바닥 + 요측 밖)·손등 투영 엄지 간격', () => {
  const m = buildHeldBag(), boxes = heldBagBoxes();
  assert.equal(m.tris, 316);
  assert.deepEqual(boxes.map((b) => b.name), ['bag_grip', 'bag_neck', 'bag_body']);
  const invs = boxes.map((b) => b.m.clone().invert());
  // 도안(코인·눈) 정점은 몸통 바깥 면 위 1.6 mm 까지 → body OBB + 2 mm 허용
  let worst = -Infinity;
  for (let i = 0; i < m.pos.length; i += 3) {
    const p = new THREE.Vector3(m.pos[i], m.pos[i + 1], m.pos[i + 2]);
    worst = Math.max(worst, Math.min(...boxes.map((b, k) => sdBox(p, b.c, b.h, invs[k]))));
  }
  assert.ok(worst <= 0.002, `vertex outside OBBs ${worst}`);
  const { rep } = evaluateHold({ thumb: BAG_HOLD.pose.thumb, c: BAG_HOLD.grip.c, e: BAG_HOLD.grip.euler }, true);
  assert.ok(rep.thumb_grip_mm >= 0 && rep.thumb_grip_mm <= 0.3, `thumb ${rep.thumb_grip_mm}`);
  assert.ok(rep.palm_grip_mm >= 0 && rep.palm_grip_mm <= 0.3, `palm ${rep.palm_grip_mm}`);
  assert.ok(rep.other_worst_mm <= -0.5, `other fingers ${rep.other_worst_mm}`);
  assert.ok(rep.thumb_other_mm <= 0.3 && rep.self_mm <= 0.5);
  assert.ok(rep.droop >= 0.9 && rep.droop_palmar >= 0.8, `bag hangs palm-side + radially out ${rep.droop}`);
  assert.ok(rep.thumb_index_gap2d_mm >= 7.5 && rep.thumb_tip_x_mm <= -52, `thumb visible in dorsal silhouette ${rep.thumb_index_gap2d_mm} ${rep.thumb_tip_x_mm}`);
  // timeline handPoses 'hold_bag' = BAG_HOLD.pose
  assert.deepEqual(tl.handPoses.find((p) => p.name === 'hold_bag').fingers, BAG_HOLD.pose);
  // 판 틀 직교·단위
  const G = gripMatrix(); assert.ok(Math.abs(new THREE.Matrix3().setFromMatrix4(G).determinant() - 1) < 1e-9);
  // 봉지 매개변수 연속(판 출구 v = vGrip 에서 목과 판이 이어짐)
  const S = BAG_HOLD.shape, a = bagPoint(0.5, S.vGrip + 1e-9, 1), b = bagPoint(0.5, S.vGrip - 1e-9, 1);
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-4);
});

test('캔디 b·c 집기: timeline 포즈 = candy_pinch.js, 지문 접촉 0–0.3 mm, 다른 마디·팔은 책상·봉지·남은 캔디와 침투 0, 관절 한계 0, 정렬 잔차 < 0.5 mm', () => {
  for (const [id, name] of [['candy_b', 'pinch_b'], ['candy_c', 'pinch_c']]) {
    const C = CANDY_PINCH[id];
    assert.deepEqual(tl.handPoses.find((p) => p.name === name).fingers, C.pose);
    const x = { thumb: C.pose.thumb, index: C.pose.index.slice(0, 3), curl: 1, pron: C.pron, flex: C.flex, dev: C.dev, wrist: C.wrist };
    const { tl: t } = poseTimeline(x);
    t.handPoses[t.handPoses.length - 1].fingers = C.pose;   // 풀이 결과 포즈 그대로(curl 재계산 없이)
    const hd = t.hands.find((h) => h.id === 'R');
    const S = pinchScene(id);
    assert.deepEqual(S.candy, CANDY_REST[id]);
    const off = pinchOffset(t, S.candy, 0);
    assert.ok(off.length() < 0.0005, `${id} residual align ${off.length()}`);   // 출력 반올림(0.1°·0.1 mm) 몫 — 런타임 pinchOffset 이 마저 맞춤
    const st = solveHand(t, hd, 0, null);
    assert.equal(st.viol.length, 0, `${id} limits ${JSON.stringify(st.viol)}`);
    const ball = { name: id, sd: (p) => p.distanceTo(new THREE.Vector3(...S.candy)) - CANDY_R };
    const W = st.fr.W, E = st.fr.E, Sh = st.fr.S, fa = W.clone().sub(E).normalize();
    const arm = [capsule('forearm', W.clone().sub(fa.clone().multiplyScalar(0.012)), W.clone().sub(fa.clone().multiplyScalar(0.05)), 0.030), capsule('sleeve', W.clone().sub(fa.clone().multiplyScalar(0.05)), E, 0.044, 0.049), capsule('upper', E, Sh, 0.052)];
    for (const c of [...st.caps().map((q) => capsule(q.name, q.a, q.b, q.r)), ...arm]) {
      const pc = penCapsuleShape(c, ball, 0.0005).pen;
      if (c.name === 'thumb2' || c.name === 'index2') assert.ok(pc >= 0 && pc <= 0.0003, `${id} ${c.name} contact ${pc}`);
      else assert.ok(pc < 0, `${id} ${c.name} touches candy ${pc}`);
      for (const sh of S.obstacles) assert.ok(penCapsuleShape(c, sh, 0.001).pen <= 0.0005, `${id} ${c.name}~${sh.name}`);
    }
    // 손목 타원 ≤ 0.85(풀이 규약)
    assert.ok(C.metrics.wrist_ellipse <= 0.85);
  }
});

test('캔디 정지 위치: 세 알 모두 책상 위(접촉), 시안은 책상 위 봉지 OBB 에서 ≥ 3 mm(집을 수 있는 자리), 메시 = statics 정본', () => {
  const desk = staticShapes().find((s) => s.name === 'desk');
  const bag = obb('bag', [0, 0.075, 0.004], [0.055, 0.075, 0.016], DESK_BAG_M());
  for (const [id, p] of Object.entries(CANDY_REST)) {
    assert.ok(Math.abs(desk.sd(new THREE.Vector3(...p)) - CANDY_R) < 1e-9, id);
    assert.deepEqual(byId[id].userData.rest, p);
  }
  assert.ok(bag.sd(new THREE.Vector3(...CANDY_REST.candy_c)) - CANDY_R > 0.003);
});

test('무그 뒷모습 64×64: trip32 색만, 얼굴 흔적 없음(뒤통수 행은 크림·라임만), 발바닥 행 = 59, 보라 ≤ 4 %', () => {
  assert.equal(MOOG_BACK.length, 64);
  for (const r of MOOG_BACK) assert.equal(r.length, 64);
  for (const h of Object.values(MOOG_BACK_PAL)) assert.ok(TRIP32.includes(h), h);
  assert.ok(!Object.values(MOOG_BACK_PAL).includes('#ff8a3a'));   // 넥타이 주황 없음
  const last = MOOG_BACK.map((r, i) => (r.replace(/\./g, '') ? i : -1)).filter((i) => i >= 0).pop();
  assert.equal(last, MOOG_SPRITE.footRow);
  // 뒤통수(갓 아래 ~ 목): 머리 윤곽 안쪽은 c/l/L 만
  for (let y = 31; y <= 40; y++) {
    const r = MOOG_BACK[y];
    let x0 = 31, x1 = 31;
    while (r[x0 - 1] !== '#') x0--;
    while (r[x1 + 1] !== '#') x1++;
    const inner = r.slice(x0, x1 + 1);
    assert.match(inner, /^[clL]+$/, `row ${y}: ${inner}`);
  }
  const all = MOOG_BACK.join(''), opaque = all.replace(/\./g, '').length, purple = (all.match(/p/g) || []).length;
  assert.ok(purple / opaque <= 0.04, `purple ${purple / opaque}`);
  const t = moogTexture();
  assert.equal(t.magFilter, THREE.NearestFilter); assert.equal(t.image.width, 64);
});

test('스프라이트 격자 정렬: C8 직교 카메라에서 쿼드 = 게임 격자 64 칸(1080p 192 px), 모서리가 활성 격자(360·135) 칸 경계에, 발 = 앵커', () => {
  const at = (n) => { const k = tl.tracks[n].keys; return k[k.length - 1][1]; };
  const cam = { pos: at('cam.pos'), target: at('cam.target'), fov: at('cam.fov'), roll: 0 };
  for (const snapH of [360, 135]) {
    const pl = gridPlacement(cam, MOOG_SPRITE.anchor, { texels: 64, footRow: MOOG_SPRITE.footRow, snapH, texelH: 360 });
    // 직교 투영(placeCamera 의 ortho 행렬과 같은 크기)
    const c = new THREE.OrthographicCamera(-pl.dist * Math.tan(cam.fov * Math.PI / 360) * 16 / 9, pl.dist * Math.tan(cam.fov * Math.PI / 360) * 16 / 9, pl.dist * Math.tan(cam.fov * Math.PI / 360), -pl.dist * Math.tan(cam.fov * Math.PI / 360), 0.05, 30);
    c.position.set(...cam.pos); c.lookAt(...cam.target); c.updateMatrixWorld();
    const M = spriteMatrix(pl);
    const px = (u, v) => { const p = new THREE.Vector3(u, v, 0).applyMatrix4(M).project(c); return [(p.x * 0.5 + 0.5) * 1920, (0.5 - p.y * 0.5) * 1080]; };
    const [x0, y0] = px(0, 0), [x1, y1] = px(1, 1);
    assert.ok(Math.abs((y0 - y1) - 192) < 1e-6 && Math.abs((x1 - x0) - 192) < 1e-6, `size ${x1 - x0}×${y0 - y1}`);
    const k = 1080 / snapH;
    for (const v of [x0, y0]) assert.ok(Math.abs(v / k - Math.round(v / k)) < 1e-6, `snap ${snapH}: ${v / k}`);
    // 발바닥 행(59) 아래변이 앵커 투영에서 활성 격자 반 칸 안
    const a = new THREE.Vector3(...MOOG_SPRITE.anchor).project(c), ay = (0.5 - a.y * 0.5) * 1080, ax = (a.x * 0.5 + 0.5) * 1920;
    const footY = y0 - (64 - 1 - MOOG_SPRITE.footRow) * 3;
    assert.ok(Math.abs(footY - ay) <= k / 2 + 1e-6 && Math.abs((x0 + x1) / 2 - ax) <= k / 2 + 1e-6, `anchor ${ax},${ay} vs ${(x0 + x1) / 2},${footY}`);
  }
});

test('창구: 판·턱·번호표 함이 차례로 쌓임(바닥 → 판 위 → 턱 위), 창 벽 앞, 마키 안쪽 아래변은 하강 뒤 판 뒤로 숨음, lower 0 = 숨김', () => {
  const [base, ledge, ticket] = counterBoxes();
  assert.ok(Math.abs(base.c[1] - base.h[1]) < 1e-9);
  assert.ok(Math.abs((ledge.c[1] - ledge.h[1]) - (base.c[1] + base.h[1])) < 1e-9);
  assert.ok(Math.abs((ticket.c[1] - ticket.h[1]) - (ledge.c[1] + ledge.h[1])) < 1e-9);
  for (const b of [base, ledge, ticket]) assert.ok(b.c[2] - b.h[2] >= COUNTER.zWall - 1e-9);
  assert.ok(ticket.c[0] + ticket.h[0] < COUNTER.ledge.hx && ticket.c[2] + ticket.h[2] <= COUNTER.ledge.z1);
  assert.ok(0.93 - COUNTER.drop < COUNTER.base.y1 && 0.93 - COUNTER.drop > 0);   // 안쪽 마젠타 아래변(room.js rectLine 0.93)
  assert.ok(COUNTER.zWall + 0.045 < COUNTER.base.z1);                           // 네온(창 벽 +4.5 cm)이 판 앞면 뒤
  assert.equal(counterState(0).visible, false);
  assert.ok(Math.abs(counterState(1).marqueeDy + COUNTER.drop) < 1e-12 && counterState(1).bodyScaleY === 1 && counterState(1).glassK === 0);
  for (let t = 0; t < 1; t += 0.05) assert.ok(counterState(t + 0.05).marqueeDy <= counterState(t).marqueeDy);   // 단조 하강
  assert.ok(counterState(1).blindsScaleY === 0 && counterState(1).plugAlpha === 1 && counterState(0).plugAlpha === 0);
  // 내려간 창틀(room.js: 창 구멍 y 0.98–1.88, 위 틀 1.88 − 0.045) 윗변 위로 드러나는 구멍을 패치가 덮고, 패치 아래변은 창 안쪽 어둠 판 위변보다 아래
  assert.ok(COUNTER.plug.y0 <= COUNTER.inside.y1 && COUNTER.plug.y1 >= 1.88 && COUNTER.plug.x0 <= -0.62 && COUNTER.plug.x1 >= 0.62);
  assert.ok(1.88 - COUNTER.drop >= COUNTER.inside.y1 - 0.06);   // 내려간 창틀 위변 ≈ 어둠 판 위변(틈 없음)
  assert.ok(Math.abs(COUNTER.glass.hole.x) - COUNTER.glass.hole.r > 0.015 + 0.01);   // 반달 구멍이 가운데 살(폭 3 cm)을 피함
  // 내려간 창틀(room.js window_frame: 창턱 y 0.95–0.98·z −2.0..−1.84, 아래 틀 y 0.98–1.025·z −2.05..−1.93)이 판 안에 묻힘(판 앞면·윗면 밖으로 안 나옴)
  assert.ok(COUNTER.base.z1 >= -1.84 + 0.005 && 1.025 - COUNTER.drop < COUNTER.base.y1);
  assert.ok(tris(counterBuilder(1)) <= 200, `counter tris ${tris(counterBuilder(1))}`);
});

test('버섯 갓 바닥: 돔 높이(중심 H, 테 0), 점은 갓 안, floor_cap 토큰, 무그 앵커 = 갓 꼭대기', () => {
  assert.equal(capHeight(0), CAPFLOOR.H); assert.equal(capHeight(CAPFLOOR.R), 0);
  for (const [, rk, pr] of CAPFLOOR.dots) assert.ok(rk * CAPFLOOR.R + pr < CAPFLOOR.R * 0.95);
  assert.deepEqual([CAPFLOOR.colors.rim, CAPFLOOR.colors.mid, CAPFLOOR.colors.dot], [0x0f5a7a, 0x1aa0c8, 0xffc48a]);
  assert.deepEqual(MOOG_SPRITE.anchor, [CAPFLOOR.c[0], CAPFLOOR.c[1] + CAPFLOOR.H, CAPFLOOR.c[2]]);
  assert.ok(tris(capfloorBuilder(1)) <= 200, `capfloor tris ${tris(capfloorBuilder(1))}`);
});

test('방 통합: 새 물체 id 등록, fold[] 의 id 가 모두 장면에 있음, 휴대폰 반사 띠는 화면 안, 면 수 = 스파이크 소품 밀도(≤ 600, 컵라면 472)', () => {
  for (const id of ['envelopes', 'photo_frame', 'phone_reflect']) assert.ok(byId[id], id);
  for (const fo of tl.fold) assert.ok(byId[fo.id], `fold ${fo.id}`);
  assert.equal(byId.envelopes.material.userData.base.noSnap, true);
  const R = PHONE_REFLECT;
  for (const bd of R.bands) assert.ok(bd.z0 - R.skew > -0.068 && bd.z1 < 0.068 && bd.z0 < bd.z1);
  const arr = buildArrival(makeGlobals(), tl.meta.seed);
  // INTRO3C: 도착 바닥 B 번호표 5장(ticket_0..4)이 뒤에 붙음 — intro3c.test.mjs 가 번호표 형상을 따로 검사
  assert.deepEqual(arr.map((o) => o.userData.id), ['counter', 'counter_plug', 'capfloor', 'moog_sprite', 'ticket_0', 'ticket_1', 'ticket_2', 'ticket_3', 'ticket_4']);
  assert.ok(arr.every((o) => o.visible === false));
  const dens = Object.fromEntries(['ramen', 'bag', 'receipts', 'envelopes', 'photo_frame'].map((id) => [id, triOf(id)]));
  for (const id of ['envelopes', 'photo_frame']) assert.ok(dens[id] <= 600, JSON.stringify(dens));   // 컵라면 472 와 같은 급(봉투는 4장)
});
