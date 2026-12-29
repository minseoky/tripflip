// FX55: 보상 유물 수령 → 유물 줄로 날아 들어가는 연출 모델(순수) + 보상 화면 배치.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flyTicks, flyPose, FLY } from '../../src/client/runscreens/flytray.js';
import { rewardRight } from '../../src/client/runscreens/reward_layout.js';

const from = { x: 100, y: 200, w: 192, h: 76 };
const to = { x: 96, y: 16 };

test('지속 시간: 일반 0.5~0.7초(60틱 기준 30~42틱), reduceFx 는 짧은 페이드', () => {
  assert.ok(flyTicks(false) >= 30 && flyTicks(false) <= 42);
  assert.ok(flyTicks(true) < flyTicks(false));
});

test('경로: 시작은 카드 중심·크기 1, 끝은 도착점·작은 크기, 호 곡선으로 위로 솟는다', () => {
  const p0 = flyPose({ from, to, t: 0 });
  assert.equal(p0.scale, 1);
  assert.equal(p0.x, 196);
  assert.equal(p0.y, 238);
  assert.equal(p0.done, false);
  const pe = flyPose({ from, to, t: flyTicks(false) });
  assert.equal(pe.x, to.x);
  assert.equal(pe.y, to.y);
  assert.ok(pe.scale < 0.25);
  assert.equal(pe.done, true);
  const mid = flyPose({ from, to, t: Math.round(flyTicks(false) * 0.6) });
  const lineY = p0.y + (to.y - p0.y) * ((mid.x - p0.x) / (to.x - p0.x));
  assert.ok(mid.y < lineY, '직선보다 위로 휜다');
});

test('경로 단조: 크기는 줄기만 하고 x·y 가 도착점에서 멀어지지 않는다', () => {
  let prev = null;
  for (let t = 0; t <= flyTicks(false); t++) {
    const p = flyPose({ from, to, t });
    if (prev) {
      assert.ok(p.scale <= prev.scale + 1e-9, `scale t=${t}`);
      assert.ok(p.x <= prev.x + 1e-9, `x t=${t}`);
    }
    prev = p;
  }
});

test('reduceFx: 이동·축소 없이 제자리 페이드, 끝에 done', () => {
  const a = flyPose({ from, to, t: 3, reduceFx: true });
  assert.equal(a.x, 196);
  assert.equal(a.y, 238);
  assert.equal(a.scale, 1);
  assert.ok(a.alpha < 1 && a.alpha > 0);
  assert.equal(flyPose({ from, to, t: flyTicks(true), reduceFx: true }).done, true);
  assert.equal(flyPose({ from, to, t: flyTicks(true), reduceFx: true }).alpha, 0);
});

test('도착 반짝: 끝난 뒤 FLY.flash 틱 동안만 양수', () => {
  const end = flyTicks(false);
  assert.equal(flyPose({ from, to, t: end - 1 }).flash, 0);
  assert.ok(flyPose({ from, to, t: end + 2 }).flash > 0);
  assert.equal(flyPose({ from, to, t: end + FLY.flash }).flash, 0);
});

test('수령 뒤 보상 배치: 유물 칸이 없으면 소모품이 그 자리를 이어 받는다', () => {
  const before = rewardRight({ relicMode: 'auto', relicN: 1, hasItem: true });
  const after = rewardRight({ relicMode: 'none', relicN: 0, hasItem: true });
  assert.ok(after.item.y < before.item.y);
  assert.equal(after.relic, null);
});
