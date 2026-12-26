// BGM 미리 렌더 계획(순수)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bgmPlan, actTrack, bossTrack } from '../../src/client/bgm_plan.js';
import { TRACKS } from '../../src/client/bgm_tracks/index.js';

const run = (act, visited) => ({ act, visitedNodes: Array.from({ length: visited }, (_, i) => `n${i}`) });

test('actTrack·bossTrack: 막 → 곡 ID', () => {
  assert.equal(actTrack(1), 'bgm_act1');
  assert.equal(actTrack(3), 'bgm_act3');
  assert.equal(actTrack(4), 'bgm_act3');
  assert.equal(bossTrack(2), 'bgm_boss');
  assert.equal(bossTrack(4), 'bgm_house');
});

test('bgmPlan: 허브·종족 선택에서는 1막 곡, 전투 중엔 승패 곡', () => {
  assert.deepEqual(bgmPlan('hub', null), ['bgm_act1']);
  assert.deepEqual(bgmPlan('speciesSelect', null), ['bgm_act1']);
  assert.deepEqual(bgmPlan('battle', run(1, 1)), ['bgm_victory', 'bgm_defeat']);
  assert.deepEqual(bgmPlan('map', run(1, 1)), []);
});

test('bgmPlan: 막 앞부분엔 가벼운 곡만, 뒷부분엔 보스곡·다음 막 곡', () => {
  assert.deepEqual(bgmPlan('runMap', run(1, 2)), ['bgm_victory']);
  assert.deepEqual(bgmPlan('runMap', run(1, 7)), ['bgm_boss', 'bgm_act2', 'bgm_victory']);
  assert.deepEqual(bgmPlan('shop', run(3, 8)), ['bgm_boss', 'bgm_house', 'bgm_victory']);
  assert.deepEqual(bgmPlan('rest', run(4, 7)), ['bgm_house', 'bgm_victory']);
  assert.deepEqual(bgmPlan('runMap', null), []);
});

test('bgmPlan: 계획의 모든 곡 ID 가 실제 트랙으로 존재', () => {
  for (const sc of ['hub', 'speciesSelect', 'daily', 'runMap', 'shop', 'rest', 'event', 'reward', 'battle', 'result']) {
    for (const act of [1, 2, 3, 4]) for (const v of [0, 7]) for (const id of bgmPlan(sc, run(act, v))) assert.ok(TRACKS[id], `${sc}/${act}: ${id}`);
  }
});
