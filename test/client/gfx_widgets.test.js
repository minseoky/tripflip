// gfx/widgets.js 순수 부분 + UI 호스트 입력 로직(가짜 ctx, 캔버스 없이): 40px 입력 영역·슬라이더·리스트·탭·클릭/키보드/모달.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitRect, inRect, sliderValue, listClamp, tabLayout, createUi, MIN_TOUCH, touchMin } from '../../src/client/gfx/widgets.js';

const ctxFake = () => { const played = []; return { audio: { playSfx: (n) => played.push(n) }, played, cycle: { reduceFx: false, clock: { rainbow: 0 } } }; };
const down = (x, y) => ({ type: 'pointerdown', x, y, button: 0, pointerType: 'mouse' });
const up = (x, y) => ({ type: 'pointerup', x, y, button: 0, pointerType: 'mouse' });
const click = (ui, x, y) => { ui.onInput({ type: 'pointermove', x, y, pointerType: 'mouse' }); ui.onInput(down(x, y)); return ui.onInput(up(x, y)); };

test('hitRect: 작은 위젯은 중심을 유지한 채 40×40 이상', () => {
  const r = hitRect({ x: 100, y: 100, w: 16, h: 12 });
  assert.equal(r.w, MIN_TOUCH);
  assert.equal(r.h, MIN_TOUCH);
  assert.equal(r.x + r.w / 2, 108);
  assert.equal(r.y + r.h / 2, 106);
  assert.deepEqual(hitRect({ x: 0, y: 0, w: 100, h: 50 }), { x: 0, y: 0, w: 100, h: 50 });
  assert.ok(inRect(r, 88, 86) && !inRect(r, 128, 86));
});

test('sliderValue: 0~1 클램프, step 반올림', () => {
  const tr = { x: 100, w: 200 };
  assert.equal(sliderValue(tr, 50), 0);
  assert.equal(sliderValue(tr, 400), 1);
  assert.equal(sliderValue(tr, 200), 0.5);
  assert.equal(sliderValue(tr, 211, 0.05), 0.55);
});

test('listClamp·tabLayout', () => {
  assert.equal(listClamp(-5, 500, 100), 0);
  assert.equal(listClamp(999, 500, 100), 400);
  assert.equal(listClamp(10, 50, 100), 0);
  const lay = tabLayout(['가', '긴 이름의 탭'], 10, 2);
  assert.equal(lay[0].x, 10);
  assert.ok(lay[0].w >= 48);
  assert.equal(lay[1].x, 10 + lay[0].w + 2);
});

test('버튼: 눌렀다 같은 위젯에서 떼면 onClick + SFX, 밖에서 떼면 취소, 비활성은 무시', () => {
  const c = ctxFake();
  const ui = createUi(c);
  let n = 0;
  const b = ui.button({ x: 100, y: 100, w: 80, h: 24, label: '확인', onClick: () => { n++; } });
  assert.equal(click(ui, 140, 112), true);
  assert.equal(n, 1);
  assert.ok(c.played.includes('sfx_ui_click'));
  ui.onInput(down(140, 112));
  ui.onInput(up(300, 300));
  assert.equal(n, 1);
  b.disabled = true;
  click(ui, 140, 112);
  assert.equal(n, 1);
  // 높이 24 → 입력 영역 40: 시각 영역 밖 6px 도 눌린다
  b.disabled = false;
  click(ui, 140, 100 - 6);
  assert.equal(n, 2);
});

test('키보드: 방향키로 포커스 이동, Enter 로 활성, hotkey', () => {
  const c = ctxFake();
  const ui = createUi(c);
  const hits = [];
  ui.button({ x: 10, y: 10, w: 60, h: 24, label: 'A', onClick: () => hits.push('A') });
  ui.button({ x: 10, y: 50, w: 60, h: 24, label: 'B', onClick: () => hits.push('B') });
  ui.button({ x: 10, y: 90, w: 60, h: 24, label: 'C', hotkey: 'c', onClick: () => hits.push('C') });
  ui.onInput({ type: 'keydown', key: 'ArrowDown' });
  ui.onInput({ type: 'keydown', key: 'Enter' });
  ui.onInput({ type: 'keydown', key: 'ArrowDown' });
  ui.onInput({ type: 'keydown', key: ' ' });
  ui.onInput({ type: 'keydown', key: 'c' });
  assert.deepEqual(hits, ['A', 'B', 'C']);
});

test('토글·슬라이더·탭', () => {
  const c = ctxFake();
  const ui = createUi(c);
  let tv = null; let sv = null; let tab = null;
  ui.toggle({ x: 20, y: 20, label: 'x', value: false, onChange: (v) => { tv = v; } });
  ui.slider({ x: 20, y: 80, w: 200, h: 14, value: 0.5, onChange: (v) => { sv = v; } });
  ui.tabs({ x: 20, y: 140, items: [{ id: 'a', label: '가' }, { id: 'b', label: '나' }], onChange: (id) => { tab = id; } });
  click(ui, 30, 30);
  assert.equal(tv, true);
  ui.onInput({ type: 'pointermove', x: 25, y: 87, pointerType: 'mouse' });
  ui.onInput(down(219, 87)); // 트랙 끝 근처
  assert.ok(sv > 0.9);
  ui.onInput({ type: 'pointermove', x: 30, y: 87, pointerType: 'mouse' });
  ui.onInput(up(30, 87));
  assert.ok(sv <= 0.1 + 1e-9);
  click(ui, 20 + 48 + 2 + 20, 150);
  assert.equal(tab, 'b');
});

test('모달: 아래 위젯 입력 차단, Esc 는 마지막 버튼(취소) 동작, 닫힘', () => {
  const c = ctxFake();
  const ui = createUi(c);
  let under = 0; let ok = 0; let cancel = 0;
  ui.button({ x: 10, y: 10, w: 60, h: 24, label: '아래', onClick: () => { under++; } });
  ui.modal({ title: '확인', body: '진행할까요?', buttons: [{ label: '예', onClick: () => { ok++; } }, { label: '아니오', onClick: () => { cancel++; } }] });
  assert.equal(ui.hasModal(), true);
  click(ui, 30, 20);
  assert.equal(under, 0);
  ui.onInput({ type: 'keydown', key: 'Escape' });
  assert.equal(cancel, 1);
  assert.equal(ui.hasModal(), false);
  click(ui, 30, 20);
  assert.equal(under, 1);
  assert.equal(ok, 0);
});

test('리스트: 휠 스크롤·행 선택', () => {
  const c = ctxFake();
  const ui = createUi(c);
  let sel = -1;
  const l = ui.list({ x: 10, y: 10, w: 200, h: 100, rowH: 20, items: Array.from({ length: 20 }, (_, i) => i), renderRow() {}, onSelect: (_, i) => { sel = i; } });
  ui.onInput({ type: 'wheel', x: 50, y: 50, dy: 100 });
  assert.equal(l.scroll, 20);
  ui.onInput({ type: 'wheel', x: 50, y: 50, dy: -100 });
  ui.onInput({ type: 'wheel', x: 50, y: 50, dy: -100 });
  assert.equal(l.scroll, 0);
  click(ui, 50, 10 + 45);
  assert.equal(sel, 2);
});

test('touchMin: 배율에 맞춰 화면 44css px 확보(40~56 제한)', () => {
  assert.equal(touchMin(1), 44);
  assert.equal(touchMin(2), MIN_TOUCH);
  assert.equal(touchMin(0.61), 56);
});

test('터치: 보이는 버튼 바깥 가장자리도 눌린다', () => {
  const c = { ...ctxFake(), touch: true, renderer: { viewport: { scale: 1 } } };
  const ui = createUi(c);
  let a = 0;
  let b = 0;
  ui.button({ x: 100, y: 100, w: 52, h: 26, label: 'A', onClick: () => { a++; } });
  ui.button({ x: 160, y: 100, w: 52, h: 26, label: 'B', onClick: () => { b++; } });
  const tap = (x, y) => { ui.onInput({ type: 'pointerdown', x, y, button: 0, pointerType: 'touch' }); ui.onInput({ type: 'pointerup', x, y, button: 0, pointerType: 'touch' }); };
  tap(126, 134); // A 아래 8px(보이는 영역 밖, 44px 영역 안)
  assert.equal(a, 1);
  tap(150, 134); // A 오른쪽 아래 모서리 바깥
  assert.equal(a, 2);
  tap(170, 95); // B 위 5px
  assert.equal(b, 1);
  tap(126, 150); // 영역 밖
  assert.equal(a + b, 3);
});
