// FX54: 상점 코인·유물·소모품 입력 통일 — 칸 한 번 누르기 = 선택(+하단 상세), 사는 건 「구매」 버튼뿐. 코인 탭이 떠다니는 툴팁을 고정하지 않는다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createUi } from '../../src/client/gfx/widgets.js';

const ctxFake = () => ({ audio: { playSfx() {} }, cycle: { reduceFx: false, clock: { rainbow: 0 } } });
const R = { x: 100, y: 54, w: 48, h: 84 };
const ptr = (type, pointerType, extra = {}) => ({ type, x: 120, y: 90, button: 0, pointerType, ...extra });

function setup(coin, opts) {
  const ui = createUi(ctxFake());
  const log = { selected: 0, bought: 0 };
  ui.add({ ...R, kindOf: coin ? 'coin' : 'relic', skey: 'k', activate: () => { log.selected++; }, render() {} });
  ui.tipRegion(R, () => {}, 'k', coin ? { coin: true, ...opts } : {});
  return { ui, log };
}
const tap = (ui, pt) => { ui.onInput(ptr('pointermove', pt)); ui.onInput(ptr('pointerdown', pt)); ui.onInput(ptr('pointerup', pt)); };

describe('상점 칸 입력(FX54)', () => {
  for (const pt of ['mouse', 'touch']) {
    for (const coin of [true, false]) {
      test(`${coin ? '코인' : '유물'} ${pt}: 한 번 누르면 선택되고 툴팁이 고정되지 않는다`, () => {
        const { ui, log } = setup(coin, { noTapPin: true });
        tap(ui, pt);
        assert.equal(log.selected, 1);
        assert.equal(ui.pinnedTip(), null);
      });
      test(`${coin ? '코인' : '유물'} ${pt}: 두 번 눌러도 선택만 두 번(구매 없음)`, () => {
        const { ui, log } = setup(coin, { noTapPin: true });
        tap(ui, pt); tap(ui, pt);
        assert.equal(log.selected, 2);
        assert.equal(log.bought, 0);
        assert.equal(ui.pinnedTip(), null);
      });
    }
  }
  test('코인 터치 길게 누르기 = 상세 툴팁(FX41 유지)', () => {
    const { ui } = setup(true, { noTapPin: true });
    ui.onInput(ptr('pointerdown', 'touch'));
    ui.onInput(ptr('longpress', 'touch'));
    assert.equal(ui.pinnedTip() && ui.pinnedTip().level, 'detail');
  });
  test('다른 화면의 코인 영역은 첫 탭 = 기본 툴팁 고정 그대로', () => {
    const { ui } = setup(true, {});
    tap(ui, 'touch');
    assert.equal(ui.pinnedTip().level, 'basic');
  });
  test('shop.js 는 더블탭 판정을 쓰지 않고 코인 툴팁 자체가 없다(FX57)', () => {
    const src = fs.readFileSync(new URL('../../src/client/scenes/shop.js', import.meta.url), 'utf8');
    assert.ok(!/createDoubleTap|dtap\.|ui_double_tap/.test(src));
    assert.ok(!/tipRegion\(slotRect/.test(src));
  });
});
