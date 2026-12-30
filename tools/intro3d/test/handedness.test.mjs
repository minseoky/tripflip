// 좌우 일관성: 시나리오(SCENARIO.md) ↔ timeline(hands·shots[].hands) ↔ 메시 생성(handedness) ↔ 카메라 투영이 같은 좌우 정의를 쓰는지.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { buildHand, fingerChain, blendPose } from '../../../assets/intro3d/scene/hand.js';
import { armFrames, placeCamera, sideSign } from '../../../assets/intro3d/scene/rig.js';
import { solveHand, handVisible, pinchOffset, restOffset } from '../../../assets/intro3d/scene/actors.js';
import { evalTrack, handheld } from '../../../assets/intro3d/scene/timeline.js';

const root = new URL('../../../assets/intro3d/', import.meta.url);
const tl = JSON.parse(fs.readFileSync(new URL('timeline.json', root), 'utf8'));
const scen = fs.readFileSync(new URL('SCENARIO.md', root), 'utf8');
const I = new THREE.Matrix4();
const pose = blendPose(tl.handPoses.map((p) => p.fingers), tl.handRestPose);
const thumbX = (s) => new THREE.Vector3().setFromMatrixPosition(fingerChain(I, 'thumb', pose.thumb, s).seg[1]).x;

test('메시: 오른손 엄지는 손 로컬 −X(손등 위에서 내려다보면 화면 왼쪽), 왼손은 +X', () => {
  assert.ok(thumbX(1) < -0.02, `right thumb x ${thumbX(1)}`);
  assert.ok(thumbX(-1) > 0.02, `left thumb x ${thumbX(-1)}`);
});

test('투영: 손등이 위인 오른손을 위에서 보면 엄지 화면 왼쪽, 손바닥을 마주 보면 오른쪽(왼손은 반대)', () => {
  const cam = new THREE.PerspectiveCamera(40, 1, 0.01, 10);
  for (const [s, dorsalView, expectLeft] of [[1, true, true], [1, false, false], [-1, true, false], [-1, false, true]]) {
    // 손: 원점, 손가락 +Y(화면 위), 손등 +Z. 카메라를 손등 쪽(+Z) 또는 손바닥 쪽(−Z)에 둔다(up = +Y)
    cam.position.set(0, 0.08, dorsalView ? 0.5 : -0.5); cam.up.set(0, 1, 0); cam.lookAt(0, 0.08, 0); cam.updateMatrixWorld();
    const tm = new THREE.Vector3().setFromMatrixPosition(fingerChain(I, 'thumb', pose.thumb, s).seg[1]).project(cam);
    const pc = new THREE.Vector3(0, 0.045, 0).project(cam);
    assert.equal(tm.x < pc.x, expectLeft, `s=${s} dorsalView=${dorsalView}`);
  }
});

test('메시: 왼손은 미러 변환 없이 생성 — 모든 리그 행렬 det +1, 삼각형 감김이 양손 모두 바깥(부호 있는 부피 > 0, 크기 같음)', () => {
  const vol = (s) => {
    const d = buildHand({ H: I, A: I, pose, delays: null, s }, 3);
    // 손바닥 로프트(aTip −0.85..−0.07 정점, 뚜껑 포함)의 부호 있는 부피
    let v = 0;
    for (let t = 0; t < d.pos.length / 9; t++) {
      const ts = [0, 1, 2].map((k) => d.tip[3 * t + k]);
      if (!ts.every((x) => x <= -0.06 && x >= -0.86)) continue;
      const P = [0, 1, 2].map((k) => new THREE.Vector3(d.pos[9 * t + 3 * k], d.pos[9 * t + 3 * k + 1], d.pos[9 * t + 3 * k + 2]));
      v += P[0].dot(new THREE.Vector3().crossVectors(P[1], P[2])) / 6;
    }
    return v;
  };
  const vr = vol(1), vl = vol(-1);
  assert.ok(Math.abs(vr) > 1e-5);
  assert.ok(Math.sign(vr) === Math.sign(vl), `winding differs ${vr} ${vl}`);
  assert.ok(Math.abs(vr - vl) / Math.abs(vr) < 0.02, `volume ${vr} vs ${vl}`);
  for (const hd of tl.hands) for (const f of [130, 158, 209, 230, 300]) {
    if (!handVisible(tl, hd, f)) continue;
    const st = solveHand(tl, hd, f, null, false);
    for (const m of [st.fr.A, st.fr.H, st.fr.U]) assert.ok(Math.abs(m.determinant() - 1) < 1e-9);
  }
});

test('timeline: 손 정의 — R = right(녹는 손), L = left, handedness 만으로 측 결정', () => {
  const R = tl.hands.find((h) => h.id === 'R'), L = tl.hands.find((h) => h.id === 'L');
  assert.equal(R.handedness, 'right'); assert.equal(L.handedness, 'left');
  assert.equal(R.melt, true); assert.equal(L.melt, false);
  assert.equal(sideSign('right'), 1); assert.equal(sideSign('left'), -1);
  // 중립(엄지 위) 자세의 손등은 바깥쪽: 오른팔 어깨에서 앞으로 뻗으면(사람이 −z 를 봄) 바깥 = +x... 여기선 사람이 −x 를 보므로 오른쪽 = −z
  const fr = armFrames({ handedness: 'right', shoulder: [0, 1.4, 0], wrist: [-0.3, 1.2, -0.05], pole: [0.2, -1, 0], pron: 0, flex: 0, dev: 0 });
  const dz = new THREE.Vector3().setFromMatrixColumn(fr.H, 2);
  assert.ok(dz.z < -0.8, `right neutral dorsal should face the person's right (−z): ${dz.toArray()}`);
  const frL = armFrames({ handedness: 'left', shoulder: [0, 1.4, 0.4], wrist: [-0.3, 1.2, 0.45], pole: [0.2, -1, 0], pron: 0, flex: 0, dev: 0 });
  assert.ok(new THREE.Vector3().setFromMatrixColumn(frL.H, 2).z > 0.8);
  // 회내 90° 면 손바닥이 아래(손등 위)
  const fr90 = armFrames({ handedness: 'right', shoulder: [0, 1.4, 0], wrist: [-0.3, 1.2, -0.05], pole: [0.2, -1, 0], pron: 85, flex: 0, dev: 0 });
  assert.ok(new THREE.Vector3().setFromMatrixColumn(fr90.H, 2).y > 0.9);
});

test('SCENARIO.md 기계 검사 블록 = timeline.json shots[].hands', () => {
  const m = scen.match(/```json\n([\s\S]*?)```/);
  assert.ok(m, 'json block');
  const blk = JSON.parse(m[1]);
  for (const s of tl.shots) assert.deepEqual(blk[s.id], s.hands, s.id);
  // 시나리오 본문이 같은 좌우 단어를 쓰는지(표의 오른손 R·왼손 L)
  assert.match(scen, /오른손잡이/);
  assert.match(scen, /\*\*오른손 R\*\*/);
});

test('카메라 투영: 렌더 카메라에서 각 샷의 손 위치·엄지 방향·손등·팔 들어오는 쪽이 timeline 정의와 같다(매 프레임)', () => {
  const W = 1920, H = 1080, cam = new THREE.PerspectiveCamera(50, W / H, 0.03, 30);
  const P = (n, f) => evalTrack(tl.tracks[n], f);
  const off = pinchOffset(tl, [-1.205, 0.7485, -1.035]);
  const ro = Object.fromEntries(tl.hands.map((h) => [h.id, restOffset(tl, h)]));
  const proj = (v) => { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * W, (1 - (p.y * 0.5 + 0.5)) * H]; };
  let checked = 0;
  for (const shot of tl.shots) for (const spec of shot.hands) {
    const hd = tl.hands.find((h) => h.id === spec.hand);
    for (let f = Math.max(shot.start, spec.from ?? shot.start); f <= Math.min(shot.end, spec.until ?? shot.end); f++) {
      if (!handVisible(tl, hd, f)) continue;
      placeCamera(cam, P, handheld(tl.handheld, f, tl.meta.fps), f, W, H);
      const o = hd.id === 'R' && f >= tl.candy.align.range[0] && f <= tl.candy.align.range[1] ? off : ro[hd.id];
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
      const from = below ? (leftOf ? 'bottom-left' : 'bottom-right') : (leftOf ? 'left' : 'right');
      assert.equal(from, spec.armFrom, `${tag} armFrom`);
      checked++;
    }
  }
  assert.ok(checked > 300, `checked ${checked}`);
});
