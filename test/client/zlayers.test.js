import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Z, createLayers, sortQueue } from '../../src/client/gfx/zlayers.js';

describe('zlayers', () => {
  it('계층 상수는 규약 순서(위가 큰 수)', () => {
    const order = ['WORLD', 'HUD', 'TRAY', 'HINT_LINE', 'BANNER', 'EXPLAIN_CARD', 'TOOLTIP', 'TUTORIAL_SPOT', 'MODAL', 'SYSTEM_TOAST'];
    for (let i = 1; i < order.length; i++) assert.ok(Z[order[i]] > Z[order[i - 1]], order[i]);
  });
  it('큐는 등록 순서와 무관하게 계층 순, 같은 계층은 등록 순', () => {
    const q = createLayers();
    const ran = [];
    q.add(Z.TOOLTIP, () => ran.push('tip'));
    q.add(Z.HINT_LINE, () => ran.push('hint1'));
    q.add(Z.MODAL, () => ran.push('modal'));
    q.add(Z.HINT_LINE, () => ran.push('hint2'));
    q.flush({});
    assert.deepEqual(ran, ['hint1', 'hint2', 'tip', 'modal']);
    assert.equal(q.size(), 0);
  });
  it('툴팁은 안내 줄·배너·해설 카드보다 뒤(위)에 그려지고 모달은 툴팁 위', () => {
    const q = createLayers();
    q.add(Z.TOOLTIP, () => {});
    q.add(Z.HINT_LINE, () => {});
    q.add(Z.BANNER, () => {});
    q.add(Z.EXPLAIN_CARD, () => {});
    q.add(Z.MODAL, () => {});
    const o = q.order();
    assert.ok(o.indexOf(Z.TOOLTIP) > o.indexOf(Z.HINT_LINE));
    assert.ok(o.indexOf(Z.TOOLTIP) > o.indexOf(Z.BANNER));
    assert.ok(o.indexOf(Z.TOOLTIP) > o.indexOf(Z.EXPLAIN_CARD));
    assert.ok(o.indexOf(Z.MODAL) > o.indexOf(Z.TOOLTIP));
    assert.equal(sortQueue([]).length, 0);
  });
});
