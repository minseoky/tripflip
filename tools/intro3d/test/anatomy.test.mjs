// 손 모델 단위 테스트: 해부 비율 상수(schema.md §4.3 표)와 실제 메시 치수가 사람 손 범위 안인지.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ANAT } from '../../../assets/intro3d/scene/rig.js';
import { buildHand, fingerChain, blendPose } from '../../../assets/intro3d/scene/hand.js';
import fs from 'node:fs';

const tl = JSON.parse(fs.readFileSync(new URL('../../../assets/intro3d/timeline.json', import.meta.url), 'utf8'));
const F = ANAT.fingers;
const flen = (f) => F[f].len.reduce((a, b) => a + b, 0);
const I = new THREE.Matrix4();

test('손가락 길이 순서: 검지 < 중지 > 약지 > 소지, 약지 ≥ 검지', () => {
  assert.ok(flen('index') < flen('middle'));
  assert.ok(flen('middle') > flen('ring'));
  assert.ok(flen('ring') > flen('pinky'));
  assert.ok(flen('ring') >= flen('index'));
});

test('손바닥 길이 ≈ 중지 길이의 0.9–1.0 배, 손 너비 ≈ 손 길이의 0.45(±0.03)', () => {
  const r = ANAT.palmLen / flen('middle');
  assert.ok(r >= 0.9 && r <= 1.0, `palm/middle ${r}`);
  const handLen = ANAT.palmLen + flen('middle');
  const b = ANAT.handBreadth / handLen;
  assert.ok(Math.abs(b - 0.45) <= 0.03, `breadth/length ${b}`);
  assert.ok(handLen > 0.17 && handLen < 0.2, `hand length ${handLen}`);
});

test('마디 비율: 근위 > 중위 > 말단(각 손가락), 엄지는 보이는 마디 2개(근위·말단) + 중수골', () => {
  for (const f of Object.keys(F)) {
    const [a, b, c] = F[f].len;
    assert.ok(a > b && b > c, f);
    assert.ok(b / a > 0.5 && b / a < 0.75 && c / a > 0.38 && c / a < 0.55, `${f} ratios ${b / a} ${c / a}`);
  }
  assert.equal(ANAT.thumb.len.length, 3);
  assert.ok(ANAT.thumb.len[1] > ANAT.thumb.len[2]);
});

test('MCP 아치: 중지 MCP 가 가장 멀고 소지 MCP 가 가장 가깝다, 손가락 사이 간격 0(맞닿음)~3 mm', () => {
  assert.ok(F.middle.mcp[1] > F.index.mcp[1] && F.middle.mcp[1] > F.ring.mcp[1] && F.ring.mcp[1] > F.pinky.mcp[1]);
  const order = ['index', 'middle', 'ring', 'pinky'];
  for (let i = 0; i < 3; i++) {
    const a = F[order[i]], b = F[order[i + 1]];
    const gap = (b.mcp[0] - a.mcp[0]) - a.r[0] - b.r[0];
    assert.ok(gap > -0.0015 && gap < 0.003, `${order[i]}-${order[i + 1]} gap ${gap}`);
  }
});

test('엄지 휴식 자세: 엄지 끝이 검지 MCP 와 PIP 사이 높이, 지문이 손가락 쪽(척측)을 향함(대립)', () => {
  const pose = blendPose(tl.handPoses.map((p) => p.fingers), 0);   // relaxed
  const th = fingerChain(I, 'thumb', pose.thumb, 1);
  const tipY = new THREE.Vector3().setFromMatrixPosition(th.tip).y;
  const ix = F.index;
  assert.ok(tipY > ix.mcp[1] - 0.01 && tipY < ix.mcp[1] + ix.len[0] + 0.005, `thumb tip y ${tipY}`);
  const padN = new THREE.Vector3(0, 0, -1).transformDirection(th.seg[2]);
  assert.ok(padN.x > 0.3, `pad normal ${padN.toArray()}`);   // 오른손: +X = 척측
});

test('집기 포즈: 엄지·검지 지문 간격이 캔디 두께(17±2.5 mm)', () => {
  const pose = tl.handPoses.find((p) => p.name === 'pinch').fingers;
  const t = fingerChain(I, 'thumb', pose.thumb, 1), i = fingerChain(I, 'index', pose.index, 1);
  const g = t.pad.distanceTo(i.pad);
  assert.ok(Math.abs(g - 0.0175) < 0.0025, `gap ${g}`);
});

test('메시: 녹지 않는 손(팔 제외)의 정점 범위가 손 길이·너비와 맞음', () => {
  const pose = tl.handPoses.find((p) => p.name === 'present').fingers;   // 편 손
  const d = buildHand({ H: I, A: I, pose, delays: tl.melt.delays, s: 1 }, 1);
  let x0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < d.tip.length; k++) if (d.tip[k] > -1.5) {
    x0 = Math.min(x0, d.pos[3 * k]); x1 = Math.max(x1, d.pos[3 * k]); y1 = Math.max(y1, d.pos[3 * k + 1]);
  }
  assert.ok(y1 > 0.17 && y1 < 0.2, `length ${y1}`);
  // 손가락 끝 높이(편 손): 중지 끝이 가장 높다
  const tips = d.tips;
  assert.ok(tips.middle.y > tips.index.y && tips.middle.y > tips.ring.y && tips.ring.y > tips.pinky.y);
  assert.ok(x1 - x0 > 0.08, `span ${x1 - x0}`);
});
