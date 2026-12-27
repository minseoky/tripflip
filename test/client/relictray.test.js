// gfx/relictray.js 순수 부분: 유물 줄 개수·+N 버튼 자리, 트레이 격자·스크롤·히트 테스트, 막/층 표기.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relicRowLayout, trayLayout, trayCellAt, actFloorLabel, runFloor, createRelicTray } from '../../src/client/gfx/relictray.js';
import { RELIC, ITEM } from '../../src/client/battle/geom.js';
import { runRelicRow } from '../../src/client/runscreens/hud.js';

test('유물 줄: 다 들어가면 +N 없음, 넘치면 +N 칸을 빼고 나머지만', () => {
  const a = relicRowLayout({ count: 5, x0: 88, itemsX: 492 });
  assert.equal(a.fit, 5); assert.equal(a.more, null); assert.equal(a.hidden, 0);
  const b = relicRowLayout({ count: 40, x0: 88, itemsX: 492 });
  assert.ok(b.fit >= 14); assert.equal(b.hidden, 40 - b.fit);
  const last = b.cells[b.cells.length - 1];
  assert.ok(b.more.x >= last.x + last.w); assert.ok(b.more.x + b.more.w <= 492 - 4);
});

test('전투·런 HUD 모두 유물 14개 이상을 한 줄에 보이고 넘쳐도 +N 으로 전부 접근', () => {
  const battle = relicRowLayout({ count: 30, x0: RELIC.x, itemsX: ITEM.x, y: RELIC.y });
  const run = runRelicRow(30);
  assert.ok(battle.fit >= 14, `battle ${battle.fit}`);
  assert.ok(run.fit >= 14, `run ${run.fit}`);
  for (const r of [battle, run]) assert.equal(r.fit + r.hidden, 30);
  assert.equal(runRelicRow(14).more, null);
  assert.equal(relicRowLayout({ count: 14, x0: RELIC.x, itemsX: ITEM.x }).more, null);
});

test('트레이: 12열 격자, 5줄까지 스크롤 없이, 그 이상은 scrollMax', () => {
  const t = trayLayout({ count: 30, anchorX: 84, top: 28 });
  assert.equal(t.cols, 12); assert.equal(t.rows, 3); assert.equal(t.scrollMax, 0); assert.equal(t.cells.length, 30);
  assert.equal(t.cells[11].y, t.cells[0].y); assert.ok(t.cells[12].y > t.cells[0].y);
  const big = trayLayout({ count: 70, anchorX: 84, top: 28 });
  assert.equal(big.rows, 6); assert.equal(big.visRows, 5); assert.equal(big.scrollMax, 1); assert.equal(big.cells.length, 60);
  const sc = trayLayout({ count: 70, anchorX: 84, top: 28, scroll: 5 });
  assert.equal(sc.scroll, 1); assert.equal(sc.cells[0].i, 12); assert.equal(sc.cells.length, 58);
  assert.ok(t.y === 28 && t.x >= 4 && t.x + t.w <= 636);
  assert.ok(t.cells.every((c) => c.x >= t.x && c.x + c.w <= t.x + t.w && c.y + c.h <= t.y + t.h));
});

test('트레이 히트 테스트: 칸 안은 인덱스, 틈·밖은 -1', () => {
  const t = trayLayout({ count: 20, anchorX: 84, top: 28 });
  const c = t.cells[13];
  assert.equal(trayCellAt(t, c.x + 3, c.y + 3), 13);
  assert.equal(trayCellAt(t, t.x + 1, t.y + 1), -1);
});

test('막/층 표기', () => {
  assert.equal(actFloorLabel(1, 3), '1막 3층');
  assert.equal(actFloorLabel(1, 0), '1막 1층');
  assert.equal(actFloorLabel(4, 2), '최종 2층');
  assert.equal(runFloor({ nodeId: 'a', map: { nodes: [{ id: 'a', row: 4 }] } }), 4);
  assert.equal(runFloor({ nodeId: null, map: { nodes: [] } }), 0);
});

test('컨트롤러: 호버로 열고, 밖으로 나가면 닫고, 클릭하면 고정·Esc 로 닫으며 열려 있는 동안 입력을 소비', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `R${i}`);
  const picked = [];
  const tray = createRelicTray({ getIds: () => ids, artOf: (id) => id, top: 28, anchorX: 84, onCell: (id) => picked.push(id) });
  const row = relicRowLayout({ count: 30, x0: RELIC.x, itemsX: ITEM.x, y: RELIC.y });
  tray.sync(row, 84);
  const mv = (x, y, pointerType = 'mouse') => ({ type: 'pointermove', x, y, pointerType });
  assert.equal(tray.onInput(mv(10, 100)), false);
  tray.onInput(mv(row.more.x + 3, row.more.y + 3));
  assert.ok(tray.isOpen());
  const L = tray.state().layout;
  const c = L.cells[2];
  assert.equal(tray.onInput(mv(c.x + 2, c.y + 2)), true);
  assert.equal(tray.state().hoverI, 2);
  assert.equal(tray.onInput({ type: 'pointerup', x: c.x + 2, y: c.y + 2, pointerType: 'mouse' }), true);
  assert.deepEqual(picked, ['R2']);
  assert.equal(tray.onInput(mv(600, 340)), false); // 고정 아님 → 닫히고 아래로 통과
  assert.ok(!tray.isOpen());
  // 클릭으로 고정
  tray.onInput({ type: 'pointerup', x: row.more.x + 3, y: row.more.y + 3, pointerType: 'mouse' });
  assert.ok(tray.isOpen() && tray.state().pinned);
  assert.equal(tray.onInput(mv(600, 340)), true); // 고정: 아래 입력 차단
  assert.equal(tray.onInput({ type: 'keydown', key: 'Escape' }), true);
  assert.ok(!tray.isOpen());
  // 바깥 클릭으로 닫힘(그 클릭은 소비)
  tray.onInput({ type: 'pointerup', x: row.more.x + 3, y: row.more.y + 3, pointerType: 'touch' });
  assert.ok(tray.isOpen());
  assert.equal(tray.onInput({ type: 'pointerup', x: 600, y: 340, pointerType: 'touch' }), true);
  assert.ok(!tray.isOpen());
});

test('컨트롤러: 터치는 첫 탭=선택, 같은 칸 다시 탭=동작 / 유물이 줄에 다 들어가면 닫힘', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `R${i}`);
  const picked = [];
  const tray = createRelicTray({ getIds: () => ids, artOf: (id) => id, top: 28, anchorX: 84, onCell: (id) => picked.push(id) });
  const row = relicRowLayout({ count: 30, x0: RELIC.x, itemsX: ITEM.x, y: RELIC.y });
  tray.sync(row, 84);
  tray.onInput({ type: 'pointerup', x: row.more.x + 3, y: row.more.y + 3, pointerType: 'touch' });
  const c = tray.state().layout.cells[0];
  const tap = { type: 'pointerup', x: c.x + 2, y: c.y + 2, pointerType: 'touch' };
  tray.onInput(tap);
  assert.deepEqual(picked, []); assert.equal(tray.state().selI, 0);
  tray.onInput(tap);
  assert.deepEqual(picked, ['R0']);
  tray.sync(relicRowLayout({ count: 5, x0: RELIC.x, itemsX: ITEM.x, y: RELIC.y }), 84);
  assert.ok(!tray.isOpen());
});
