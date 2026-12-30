// 관절 가동 범위: 검출기가 실제로 잡는지(음성 대조) + timeline 전체 450프레임에서 위반 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { armFrames, measureArm, limitViolations, LIMITS } from '../../../assets/intro3d/scene/rig.js';
import { solveHand, handVisible, pinchOffset, restOffset } from '../../../assets/intro3d/scene/actors.js';

const tl = JSON.parse(fs.readFileSync(new URL('../../../assets/intro3d/timeline.json', import.meta.url), 'utf8'));
const base = { handedness: 'right', shoulder: [0, 1.4, 0], wrist: [-0.3, 1.2, -0.05], pole: [0.2, -1, 0], pron: 30, flex: 0, dev: 0 };
const viol = (o) => limitViolations(measureArm(armFrames({ ...base, ...o })), null);

test('측정 = 입력(FK 왕복): 굴곡·편위·회내를 렌더 행렬에서 다시 재면 같은 값', () => {
  for (const [flex, dev, pron] of [[30, 10, 40], [-40, -12, -60], [0, 25, 80]]) {
    for (const hand of ['right', 'left']) {
      const m = measureArm(armFrames({ ...base, handedness: hand, flex, dev, pron }));
      assert.ok(Math.abs(m.flex - flex) < 1e-6 && Math.abs(m.dev - dev) < 1e-6 && Math.abs(m.pron - pron) < 1e-6, `${hand} ${JSON.stringify(m)}`);
    }
  }
});

test('한계 밖 자세는 위반으로 잡힌다(손목 4방향·합성·회내·도달·손가락)', () => {
  assert.equal(viol({}).length, 0);
  assert.ok(viol({ flex: LIMITS.wristFlex + 1 }).some((v) => v.includes('flex')));
  assert.ok(viol({ flex: -LIMITS.wristExt - 1 }).some((v) => v.includes('ext')));
  assert.ok(viol({ dev: LIMITS.wristUlnar + 1 }).some((v) => v.includes('ulnar')));
  assert.ok(viol({ dev: -LIMITS.wristRadial - 1 }).some((v) => v.includes('radial')));
  assert.ok(viol({ flex: 55, dev: 28 }).some((v) => v.includes('combined')));   // 각각은 범위 안, 합성은 밖
  assert.ok(viol({ pron: 90 }).some((v) => v.includes('pron')));
  assert.ok(viol({ wrist: [-0.8, 1.0, -0.1] }).some((v) => v.includes('reach')));
  const p = { index: [0, 0, 0, 0], middle: [0, 120, 0, 0], ring: [0, 0, 0, 0], pinky: [-5, 0, 0, 0], thumb: [0, 0, 0, 0] };
  const v = limitViolations(measureArm(armFrames(base)), p);
  assert.ok(v.some((x) => x.includes('middle pip')) && v.some((x) => x.includes('pinky mcp')));   // 과굽힘·과신전
});

test('INTRO1 의 손목(척측 73.5°)은 위반으로 잡힌다(회귀 가드)', () => {
  assert.ok(viol({ flex: 49.2, dev: 73.5 }).length >= 2);
});

test('timeline 전 프레임(0–449) 양손: 관절 위반 0, 손가락 포즈 전부 범위 안', () => {
  const off = pinchOffset(tl, [-1.205, 0.7485, -1.035]);
  const ro = Object.fromEntries(tl.hands.map((h) => [h.id, restOffset(tl, h)]));
  let n = 0;
  for (let f = 0; f < tl.meta.frames; f++) for (const hd of tl.hands) {
    if (!handVisible(tl, hd, f)) continue;
    const o = hd.id === 'R' && f >= tl.candy.align.range[0] && f <= tl.candy.align.range[1] ? off : ro[hd.id];
    const st = solveHand(tl, hd, f, o, false);
    assert.deepEqual(st.viol, [], `${hd.id} f${f}`);
    n++;
  }
  assert.ok(n > 300);
  for (const p of tl.handPoses) {
    const v = limitViolations({ flex: 0, dev: 0, pron: 0, elbow: 90, reach: 0, det: 1 }, p.fingers);
    assert.deepEqual(v, [], p.name);
  }
});
