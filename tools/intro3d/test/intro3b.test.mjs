// INTRO3B(C1–C4) — 컷 타임라인 해석(scene/cuts.js)·좌우 블록·연기 순서 고정.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { resolveTimeline } from '../../../assets/intro3d/scene/cuts.js';
import { fingerChain } from '../../../assets/intro3d/scene/hand.js';
import { placeCamera } from '../../../assets/intro3d/scene/rig.js';
import { solveHand, handVisible, pinchOffset, restOffset, candyList } from '../../../assets/intro3d/scene/actors.js';
import { evalTrack, handheld } from '../../../assets/intro3d/scene/timeline.js';
import { CANDY_REST } from '../../../assets/intro3d/scene/statics.js';

const root = new URL('../../../assets/intro3d/', import.meta.url);
const raw = JSON.parse(fs.readFileSync(new URL('timeline.json', root), 'utf8'));
const tl = resolveTimeline(raw);
const scen = fs.readFileSync(new URL('SCENARIO.md', root), 'utf8');
const MINE = ['c1', 'c2', 'c3', 'c4'];
const myShots = tl.shots.filter((s) => s.start <= 629);

test('해석: cuts 없으면 입력 그대로, c1–c4 는 0–629 를 빈틈없이 덮고 cN. 트랙 키는 자기 컷 범위 안', () => {
  const noCuts = { ...raw }; delete noCuts.cuts;
  assert.equal(resolveTimeline(noCuts), noCuts);
  const cs = raw.cuts.filter((c) => MINE.includes(c.id)).sort((a, b) => a.start - b.start);
  assert.deepEqual(cs.map((c) => [c.start, c.end]), [[0, 179], [180, 329], [330, 509], [510, 629]]);
  for (const [k, tr] of Object.entries(raw.tracks)) {
    const m = k.match(/^(c\d+)\./);
    if (!m || !MINE.includes(m[1])) continue;
    const c = cs.find((x) => x.id === m[1]);
    for (const key of tr.keys) assert.ok(key[0] >= c.start && key[0] <= c.end, `${k} key ${key[0]}`);
  }
  // 하드 컷: 컷 시작 프레임의 카메라 키에 cut 표시(앞 컷과 보간하지 않음)
  for (const c of cs.slice(1)) assert.ok(tl.tracks['cam.pos'].keys.some((k) => k[0] === c.start && k[2]?.cut), `cut ${c.id}`);
});

test('SCENARIO.md INTRO3 기계 검사 블록 = 해석본 shots[].hands(C1–C4)', () => {
  const m = scen.match(/## 3\. INTRO3[^\n]*\n[\s\S]*?```json\n([\s\S]*?)```/);
  assert.ok(m, 'INTRO3 블록 없음');
  const block = JSON.parse(m[1]);
  const fromTl = Object.fromEntries(myShots.map((s) => [s.id, s.hands]));
  assert.deepEqual(block, fromTl);
});

test('카메라 투영(C3–C4 매 프레임): 손 위치·엄지 방향·손등·팔 들어오는 쪽이 블록과 같다', () => {
  const W = 1920, H = 1080, cam = new THREE.PerspectiveCamera(50, W / H, 0.03, 30);
  const P = (n, f) => evalTrack(tl.tracks[n], f);
  const cands = candyList(tl).filter(Boolean);
  const offs = cands.map((c) => pinchOffset(tl, CANDY_REST[c.id], c.attachFrame));
  const ro = Object.fromEntries(tl.hands.map((h) => [h.id, restOffset(tl, h)]));
  const proj = (v) => { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * W, (1 - (p.y * 0.5 + 0.5)) * H]; };
  let checked = 0;
  for (const shot of myShots) for (const spec of shot.hands) {
    const hd = tl.hands.find((h) => h.id === spec.hand);
    for (let f = Math.max(shot.start, spec.from ?? shot.start); f <= Math.min(shot.end, spec.until ?? shot.end); f++) {
      if (!handVisible(tl, hd, f)) continue;
      placeCamera(cam, P, handheld(tl.handheld, f, tl.meta.fps), f, W, H);
      const ci = cands.findIndex((c) => f >= c.align.range[0] && f <= c.align.range[1]);
      const o = hd.id === 'R' ? (ci >= 0 ? offs[ci] : null) : ro[hd.id];
      const st = solveHand(tl, hd, f, o, false);
      const Hm = st.fr.H;
      const pc = proj(new THREE.Vector3(0, 0.045, 0).applyMatrix4(Hm));
      const tm = proj(new THREE.Vector3().setFromMatrixPosition(fingerChain(Hm, 'thumb', st.spec.pose.thumb, st.fr.s).seg[1]));
      const el = proj(st.fr.E);
      const dx = tm[0] - pc[0], dy = tm[1] - pc[1];
      const dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      const tag = `${shot.id} ${hd.id} f${f}`;
      assert.ok(pc[0] / W >= spec.palmX[0] && pc[0] / W <= spec.palmX[1], `${tag} palmX ${pc[0] / W}`);
      assert.equal(dir, spec.thumb, `${tag} thumb`);
      const dors = new THREE.Vector3().setFromMatrixColumn(Hm, 2).dot(cam.position.clone().sub(new THREE.Vector3(0, 0.045, 0).applyMatrix4(Hm)).normalize());
      assert.equal(dors > 0, spec.dorsalToCamera, `${tag} dorsal`);
      const below = el[1] > H, leftOf = el[0] < pc[0];
      assert.equal(below ? (leftOf ? 'bottom-left' : 'bottom-right') : (leftOf ? 'left' : 'right'), spec.armFrom, `${tag} armFrom`);
      checked++;
    }
  }
  assert.ok(checked > 400, `checked ${checked}`);
});

test('연기 순서: 캔디 세 알(앰버 → 마젠타 → 시안)은 점프컷마다 하나씩, 시안은 C4 에서 입으로, 깜빡임 3·3·3, 봉지 집기 → 화면 밖 교체', () => {
  const c = tl.candies.map((x) => [x.id, x.attachFrame, x.hideFrame]);
  assert.deepEqual(c, [['candy_pick', 368, 402], ['candy_b', 428, 456], ['candy_c', 480, 538]]);
  const blink = (f) => evalTrack(tl.tracks['post.blink'], f);
  assert.deepEqual([552, 553, 554, 555].map((f) => blink(f) > 0 && blink(f) < 1), [false, true, true, true]);
  assert.deepEqual([556, 557, 558].map(blink), [1, 1, 1]);
  assert.deepEqual([559, 560, 561, 562].map((f) => blink(f) > 0 && blink(f) < 1), [true, true, true, false]);
  const grab = evalTrack(tl.tracks['bag.grab'], 600), heldAt = tl.tracks['bag.held'].keys.find((k) => k[1] === 1)[0];
  assert.ok(grab > 0 && grab < heldAt, `grab ${grab} held ${heldAt}`);
  // 오른손은 C3 부터 끝(629)까지 보임, 왼손은 C3 에만, 의자는 사람이 앉은 C3–C4 에서 숨김
  for (const f of [330, 509, 510, 629]) assert.ok(evalTrack(tl.tracks['hand.visible'], f) > 0.5, `R f${f}`);
  assert.ok(evalTrack(tl.tracks['handL.visible'], 400) > 0.5 && evalTrack(tl.tracks['handL.visible'], 520) < 0.5);
  assert.ok(evalTrack(tl.tracks['chair.visible'], 100) > 0.5 && evalTrack(tl.tracks['chair.visible'], 400) < 0.5);
  // 휴대폰: f50 알림 한 번, f104 뒤 다시 켜지지 않음
  const pg = (f) => evalTrack(tl.tracks['phone.glow'], f);
  assert.ok(pg(47) === 0 && pg(60) === 1);
  for (let f = 104; f < 630; f++) assert.equal(pg(f), 0, `phone f${f}`);
});
