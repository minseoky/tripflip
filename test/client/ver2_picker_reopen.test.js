// VER2: 보상 화면 refresh 가 유물 수령 때 두 번 불려 코인·소모품 카드가 사라졌다 다시 나타나던(등장 연출 되감김) 깜빡임 —
// 같은 항목으로 open 을 다시 부르면 등장 진행(enterTicks)을 유지하고, 항목이 바뀌면 되감는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';

let createPicker;
try { ({ createPicker } = await import('../../src/client/runscreens/picker.js')); } catch (e) { createPicker = null; }

const ctx = {
  content: { coinView: (c) => ({ id: c.id, name: c.id }), getRelic: (id) => ({ id, name: id, text: '' }), getItem: (id) => ({ id, name: id, text: '' }) },
  audio: { playSfx() {} }, cycle: { reduceFx: true }, fx: { burst() {} },
};

test('picker.open: 같은 항목 재호출은 등장 연출을 되감지 않는다', { skip: !createPicker }, () => {
  const p = createPicker(ctx, {}, { x: 0, y: 0, w: 100, h: 100 }, { layout: 'cols' });
  const entries = () => [{ kind: 'coin', id: 'C1' }, { kind: 'coin', id: 'C2' }];
  p.open({ entries: entries(), onPick() {} });
  for (let i = 0; i < 20; i++) p.update();
  assert.equal(p.enterTicks, 20);
  p.open({ entries: entries(), onPick() {} }); // refresh 가 다시 열어도
  assert.equal(p.enterTicks, 20);
  assert.ok(p.active);
  p.open({ entries: [{ kind: 'coin', id: 'C3' }], onPick() {} }); // 항목이 바뀌면 처음부터
  assert.equal(p.enterTicks, 0);
  p.close();
  p.open({ entries: [{ kind: 'coin', id: 'C3' }], onPick() {} }); // 닫았다 열어도 처음부터
  assert.equal(p.enterTicks, 0);
});
