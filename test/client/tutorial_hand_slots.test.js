// FX13 회귀: 손패 칸 고정(DY-10) 뒤 튜토리얼 구멍(허용 영역)이 코인의 실제 칸과 어긋나 throw2 에서 막히던 버그.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandTable } from '../../src/client/battle/handtable.js';
import * as R from '../../src/client/tutorial/battle_rects.js';
import { handSlots } from '../../src/client/battle/geom.js';

const mk = (ids) => ids.map((id, i) => ({ inst: `t${i}`, id }));

test('코인이 빠져도 slotOf 는 원래 칸·칸 수를 돌려주고, 그 구멍이 실제 코인 중심을 포함한다', () => {
  const ht = createHandTable({ ctx: {}, content: {}, viewOf: () => ({}) });
  const v = { disp: { hand: mk(['a', 'b', 'c', 'd', 'e']), table: [], enemies: [] }, dragInst: null };
  ht.update(v);
  v.disp.hand = v.disp.hand.filter((c) => c.inst !== 't0'); // 첫 코인을 던짐 → 4장
  ht.update(v);
  const dart = v.disp.hand.find((c) => c.id === 'e');
  const sl = ht.slotOf(dart.inst);
  assert.deepEqual(sl, { i: 4, n: 5 });
  const hole = R.handCoinRect(sl.i, sl.n);
  const real = handSlots(5)[4];
  assert.ok(real.cx >= hole.x && real.cx <= hole.x + hole.w && real.cy >= hole.y && real.cy <= hole.y + hole.h);
  // 낡은 계산(현재 장수 4 의 마지막 칸)은 실제 코인 중심(cx)을 놓친다
  const stale = R.handCoinRect(3, 4);
  assert.ok(!(real.cx >= stale.x && real.cx <= stale.x + stale.w));
});
