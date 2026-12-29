// FX59: 상점 방문당 면 강화는 1번만(제거의 removeUsed 와 같은 규칙).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';

const C = contentV2();

function shopRun(seed = 11) {
  let { run } = V.createRun(C, { seed, speciesId: 'SP_glim', dose: 0 });
  run = structuredClone(run);
  run.gold = 999;
  const node = run.map.nodes.find((n) => !n.visited && n.type !== 'boss');
  node.type = 'shop'; node.event = null; node.encounter = null;
  run.map.start = [node.id];
  run.nodeId = null;
  return V.dispatchRun(C, run, { type: 'selectNode', node: node.id }).run;
}
const reason = (run, a) => V.dispatchRun(C, run, a).events.find((e) => e.t === 'rejected')?.reason;
const ups = (run) => V.legalRunActions(C, run).filter((a) => a.type === 'buyUpgrade');

describe('FX59 · 상점 면 강화 1회', () => {
  test('새 상점은 upgradeUsed=false, 강화 후 true 이고 두 번째는 거부·합법 행동에서 빠진다', () => {
    const run = shopRun();
    assert.equal(run.shop.upgradeUsed, false);
    const first = ups(run)[0];
    assert.ok(first);
    const res = V.dispatchRun(C, run, first);
    assert.ok(!res.events.some((e) => e.t === 'rejected'));
    assert.equal(res.run.shop.upgradeUsed, true);
    assert.equal(ups(res.run).length, 0);
    assert.equal(reason(res.run, first), 'upgradeUsed');
    assert.equal(res.run.gold, run.gold - run.shop.services.upgrade);
  });
  test('옛 상점(필드 없음)은 false 로 취급한다', () => {
    const run = structuredClone(shopRun());
    delete run.shop.upgradeUsed;
    assert.ok(ups(run).length > 0);
    const res = V.dispatchRun(C, run, ups(run)[0]);
    assert.equal(res.run.shop.upgradeUsed, true);
  });
  test('세이브(JSON) 왕복 뒤에도 사용됨이 유지된다(새로고침 이어하기)', () => {
    const run = shopRun();
    const used = V.dispatchRun(C, run, ups(run)[0]).run;
    const back = JSON.parse(JSON.stringify(used));
    assert.equal(back.shop.upgradeUsed, true);
    assert.equal(ups(back).length, 0);
    assert.equal(reason(back, { type: 'buyUpgrade', inst: back.pouch.cards[0].inst, face: 'H' }), 'upgradeUsed');
  });
  test('제거는 강화와 별개로 쓸 수 있다', () => {
    const run = shopRun();
    const up = V.dispatchRun(C, run, ups(run)[0]).run;
    assert.ok(V.legalRunActions(C, up).some((a) => a.type === 'buyRemove'));
  });
});
