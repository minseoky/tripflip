// FX59: 상점 칸 흐림 트랙 — 구매 때 바뀌지 않는 칸은 움직이지 않고, 첫 등록은 입장 애니 없이 바로 값이다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createDimTrack, DIM_FRAMES } from '../../src/client/scenes/shop_dim.js';

describe('FX59 · 상점 흐림 트랙', () => {
  test('첫 등록은 즉시 그 값(애니 없음)', () => {
    const d = createDimTrack();
    d.set('coin:0', 1);
    d.set('coin:1', 0);
    assert.equal(d.get('coin:0'), 1);
    assert.deepEqual(d.moving(), []);
  });
  test('목표가 바뀐 칸만 움직이고 다른 칸은 틱마다 그대로다', () => {
    const d = createDimTrack();
    for (let i = 0; i < 5; i++) d.set(`coin:${i}`, 0);
    d.set('coin:4', 1); // 구매로 칩이 줄어 이 칸만 살 수 없게 됨
    for (let i = 0; i < 5; i++) d.set(`coin:${i}`, i === 4 ? 1 : 0); // 매 프레임 같은 목표를 다시 알려도 변화 없음
    d.tick();
    assert.deepEqual(d.moving(), ['coin:4']);
    for (let i = 0; i < 4; i++) assert.equal(d.get(`coin:${i}`), 0);
    assert.ok(d.get('coin:4') > 0 && d.get('coin:4') < 1);
  });
  test('DIM_FRAMES 안에 목표에 닿는다', () => {
    const d = createDimTrack();
    d.set('a', 0);
    d.set('a', 1);
    for (let i = 0; i < DIM_FRAMES; i++) d.tick();
    assert.equal(d.get('a'), 1);
    assert.deepEqual(d.moving(), []);
  });
});
