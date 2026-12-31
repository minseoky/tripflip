// INTRO3D(C5–C6) — 좌우 블록·카메라 투영·팔 구간 녹음 식·물방울·봉지 결합·카드 통로 가드·C6 → C7 인계 연속.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { resolveTimeline } from '../../../assets/intro3d/scene/cuts.js';
import { fingerChain, meltMaskJS, meltDeformJS, buildHand, DRIP_ANCHORS } from '../../../assets/intro3d/scene/hand.js';
import { placeCamera } from '../../../assets/intro3d/scene/rig.js';
import { solveHand, handVisible } from '../../../assets/intro3d/scene/actors.js';
import { evalTrack, handheld } from '../../../assets/intro3d/scene/timeline.js';
import { bagMeltAt, BAG_MELT } from '../../../assets/intro3d/scene/bag_held.js';
import { TUNNEL, cardPose, tunnelFlowPos } from '../../../assets/intro3d/scene/tunnel.js';

const root = new URL('../../../assets/intro3d/', import.meta.url);
const raw = JSON.parse(fs.readFileSync(new URL('timeline.json', root), 'utf8'));
const tl = resolveTimeline(raw);
const scen = fs.readFileSync(new URL('SCENARIO.md', root), 'utf8');
const P = (n, f) => evalTrack(tl.tracks[n], f);
const myShots = tl.shots.filter((s) => s.start >= 630 && s.end <= 1109);

test('c5·c6 컷: 630–899·900–1109 연속(cutIn false), cN. 트랙 키는 자기 컷 범위 안', () => {
  const cs = raw.cuts.filter((c) => ['c5', 'c6'].includes(c.id)).sort((a, b) => a.start - b.start);
  assert.deepEqual(cs.map((c) => [c.id, c.start, c.end, c.cutIn]), [['c5', 630, 899, false], ['c6', 900, 1109, false]]);
  for (const [k, tr] of Object.entries(raw.tracks)) {
    const m = k.match(/^(c[56])\./);
    if (!m) continue;
    const c = cs.find((x) => x.id === m[1]);
    for (const key of tr.keys) assert.ok(key[0] >= c.start && key[0] <= c.end, `${k} key ${key[0]}`);
  }
});

test('SCENARIO.md INTRO3D 기계 검사 블록 = 해석본 shots[].hands(C5–C6)', () => {
  const m = scen.match(/### 기계 검사 블록\(INTRO3D\)[\s\S]*?```json\n([\s\S]*?)```/);
  assert.ok(m, 'INTRO3D 블록 없음');
  assert.deepEqual(JSON.parse(m[1]), Object.fromEntries(myShots.map((s) => [s.id, s.hands])));
});

test('카메라 투영(C5 매 프레임): 손 위치·엄지 방향·손등·팔 들어오는 쪽이 블록과 같다', () => {
  const W = 1920, H = 1080, cam = new THREE.PerspectiveCamera(50, W / H, 0.03, 30);
  const proj = (v) => { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * W, (1 - (p.y * 0.5 + 0.5)) * H]; };
  let checked = 0;
  for (const shot of myShots) for (const spec of shot.hands) {
    const hd = tl.hands.find((h) => h.id === spec.hand);
    for (let f = Math.max(shot.start, spec.from ?? shot.start); f <= Math.min(shot.end, spec.until ?? shot.end); f++) {
      assert.ok(handVisible(tl, hd, f), `f${f} 보여야 함`);
      placeCamera(cam, P, handheld(tl.handheld, f, tl.meta.fps), f, W, H);
      const st = solveHand(tl, hd, f, null, false), Hm = st.fr.H;
      const pc = proj(new THREE.Vector3(0, 0.045, 0).applyMatrix4(Hm));
      const tm = proj(new THREE.Vector3().setFromMatrixPosition(fingerChain(Hm, 'thumb', st.spec.pose.thumb, st.fr.s).seg[1]));
      const el = proj(st.fr.E);
      const dx = tm[0] - pc[0], dy = tm[1] - pc[1];
      const dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      assert.ok(pc[0] / W >= spec.palmX[0] && pc[0] / W <= spec.palmX[1], `f${f} palmX ${pc[0] / W}`);
      assert.equal(dir, spec.thumb, `f${f} thumb`);
      const dors = new THREE.Vector3().setFromMatrixColumn(Hm, 2).dot(cam.position.clone().sub(new THREE.Vector3(0, 0.045, 0).applyMatrix4(Hm)).normalize());
      assert.equal(dors > 0, spec.dorsalToCamera, `f${f} dorsal`);
      const below = el[1] > H, leftOf = el[0] < pc[0];
      assert.equal(below ? (leftOf ? 'bottom-left' : 'bottom-right') : (leftOf ? 'left' : 'right'), spec.armFrom, `f${f} armFrom`);
      assert.equal(st.viol.length, 0, `f${f} 관절 ${st.viol}`);
      checked++;
    }
  }
  assert.ok(checked >= 225, `checked ${checked}`);
  // 900 부터 손 없음(C6–C8)
  for (const f of [900, 1000, 1109]) assert.ok(P('hand.visible', f) < 0.5);
});

test('팔 구간 녹음: armMelt 0 이면 팔·소매 변형 0·손 식은 INTRO2 그대로, 1 이면 손목 > 팔꿈치 > 위팔(0)', () => {
  const arm = (u, am) => meltMaskJS(-2, 1 + u, 1, am);
  for (const u of [0, 0.3, 0.9, 1]) assert.equal(arm(u, 0), 0);
  assert.equal(meltMaskJS(-2, 1, 1, 0.99), 0);   // 옛 정점 속성(delay 1)도 변형 0
  for (const t of [1, 0.5, -0.4, -0.85]) for (const m of [0, 0.3, 1]) assert.equal(meltMaskJS(t, 0.35, m, 0), Math.min(Math.max((t - (1 - 1.45 * Math.min(Math.max((m - 0.35) / 0.65, 0), 1))) / 0.4, 0), 1));
  assert.ok(arm(1, 1) === 1 && arm(0.17, 1) > 0.3 && arm(0.17, 1) < 0.8 && arm(0, 1) === 0);
  assert.equal(meltMaskJS(-0.85, 0.35, 1, 1), 1);   // 팔 녹음이 끝나면 손바닥 뿌리까지 다 녹음
  // 실제 메시: armMelt 0 → 팔 정점 위치 불변, 팔 정점 aDelay ∈ [1, 2]
  const st = solveHand(tl, tl.hands[0], 700, null, true), d = st.data;
  let n = 0;
  for (let i = 0; i < d.tip.length; i++) if (d.tip[i] < -1.5) {
    n++;
    assert.ok(d.delay[i] >= 1 && d.delay[i] <= 2);
    const p = [d.pos[3 * i], d.pos[3 * i + 1], d.pos[3 * i + 2]], ax = [d.axis[3 * i], d.axis[3 * i + 1], d.axis[3 * i + 2]];
    const q = meltDeformJS(p, ax, d.tip[i], d.strand[i], d.low[i], d.delay[i], 1, 0.26, 0);
    assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-9);
  }
  assert.ok(n > 100);
  for (const k of DRIP_ANCHORS) assert.ok(d.tipInfos[k] && Number.isFinite(d.tipInfos[k].tip), k);
});

test('C5 녹음 트랙: lofi 630 → 660 램프다운, 녹음 1.0 은 866, dripLen ≤ 0.26, 물방울 16(콘티 프레임)', () => {
  assert.equal(P('lofi.env', 629), 1); assert.equal(P('lofi.env', 630), 1); assert.equal(P('lofi.env', 660), 0);
  for (let f = 631; f <= 660; f++) assert.ok(P('lofi.env', f) <= P('lofi.env', f - 1));
  assert.equal(P('hand.melt', 629), 0); assert.ok(P('hand.melt', 866) >= 0.999);
  for (let f = 630; f <= 899; f++) assert.ok(P('hand.dripLen', f) <= 0.26 + 1e-9);
  const dr = tl.drips.filter((d) => d.frame >= 630 && d.frame <= 899);
  assert.deepEqual(dr.map((d) => d.frame), [696, 723, 756, 780, 800, 812, 826, 838, 850, 858, 866, 872, 880, 886, 892, 898]);
  const pal = ['#34f0ff', '#ff4fd8', '#ffc48a'];
  for (const d of dr) assert.ok(pal.includes(d.color), d.color);
  assert.ok(tl.textHooks.some((t) => t.id === 'T3' && t.from === 640 && t.to === 760));
  // 봉지: 끝까지 쥠(bag.held 1, 손 보임) — 899 까지
  for (const f of [630, 760, 899]) assert.ok(P('bag.held', f) > 0.5 && P('hand.visible', f) > 0.5);
});

test('봉지 점액 결합: 녹기 전 변위 0, 녹으며 아래로 처짐, 네온 혼합 ≤ 0.3', () => {
  const H = solveHand(tl, tl.hands[0], 800, null, false).fr.H;
  const z = bagMeltAt(H, 0, 0.1, 0);
  assert.ok(Math.hypot(...z.sag) < 1e-9 && z.droop === 0 && z.neon === 0);
  let prev = 0;
  for (const m of [0.4, 0.6, 0.8, 1.0]) {
    const b = bagMeltAt(H, m, 0.22, 0.5);
    assert.ok(b.sag[1] <= prev + 1e-9, `m ${m} sag ${b.sag[1]}`); prev = b.sag[1];
    assert.ok(b.neon <= BAG_MELT.neonMax + 1e-9);
  }
});

test('카드 통로: 카메라 0.55 m 밖(near 평면 통과 없음), 1109 에 흐름·카드 0(C7 인계), 결정적', () => {
  for (let i = 0; i < 400; i++) {
    const st = cardPose({ phase: i / 400, theta: i * 2.4, r: TUNNEL.rMin, roll0: 0, rollRate: 1, tumble: 0.5 }, 0.37);
    assert.ok(st.dist >= TUNNEL.minDist, `dist ${st.dist}`);
    assert.ok(-st.m.elements[14] >= -TUNNEL.zNear - 1e-9);
  }
  // 반지름이 깊이에 비례: 먼 카드도 시선 축에서 각 반지름 ≥ 20°
  for (const ph of [0.0, 0.1, 0.3]) { const st = cardPose({ phase: ph, theta: 1.0, r: TUNNEL.rMin, roll0: 0, rollRate: 0, tumble: 0 }, 0); const e = st.m.elements; assert.ok(Math.atan2(Math.hypot(e[12], e[13] / TUNNEL.aspectY), -e[14]) >= 20 * Math.PI / 180 - 1e-6); }
  assert.equal(P('tunnel.cards', 1109), 0); assert.equal(P('tunnel.flow', 1109), 0);
  assert.equal(P('tunnel.cards', 899), 0);
  const cardsAt = (k) => P('tunnel.cards', k);
  assert.equal(tunnelFlowPos(cardsAt, 1000), tunnelFlowPos(cardsAt, 1000));
  assert.ok(tunnelFlowPos(cardsAt, 1050) > tunnelFlowPos(cardsAt, 1000));
});

test('C6 끝(1109) = C7 시작(1110): C7 이 정의한 모든 트랙이 1109→1110 에서 이어짐', () => {
  const names = Object.keys(raw.tracks).filter((k) => k.startsWith('c7.')).map((k) => k.slice(3));
  const big = [];
  for (const n of names) {
    const a = P(n, 1109), b = P(n, 1110);
    const d = Array.isArray(a) ? Math.max(...a.map((x, i) => Math.abs(x - b[i]))) : Math.abs(a - b);
    const tol = n === 'cam.pos' || n === 'cam.target' ? 0.004 : n === 'cam.fov' ? 0.06 : n.startsWith('post.') || n.startsWith('room.') || n === 'fog.density' ? 0.01 : 1e-6;
    if (d > tol) big.push(`${n} ${d}`);
  }
  assert.deepEqual(big, []);
  // 자산 상태: 마키 안개 배율 1(기본), 책상 봉지 숨김 유지
  assert.equal(P('portal.fogMul', 1109), 1);
  assert.equal(P('bag.desk', 1200), 0);
});

test('C4 → C5 경계(629/630): 카메라·손목 연속(1프레임 차 ≤ 이웃 프레임 차의 2배 + 1 mm)', () => {
  for (const n of ['cam.pos', 'cam.target', 'hand.wrist', 'hand.shoulder']) {
    const d = (a, b) => Math.hypot(...P(n, a).map((x, i) => x - P(n, b)[i]));
    assert.ok(d(629, 630) <= 2 * Math.max(d(628, 629), d(630, 631)) + 0.001, `${n} ${d(628, 629)} ${d(629, 630)} ${d(630, 631)}`);
  }
});
