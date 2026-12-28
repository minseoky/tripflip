// D3: 저주 타이밍 칩 모델·지원 코인 시너지 줄(순수).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CHIP_STYLE, CHIP_ORDER, ICON_SIZE, iconGrid, curseChipOf, chipWidth, curseReads, synergyLine, curseCounts } from '../../src/client/gfx/cursechip.js';
import { CURSE_CHIPS } from '../../src/shared/v2/constants.js';
import { contentV2 } from '../helpers/c1_v2.js';

const C = contentV2();
const view = (id) => C.coinView({ id, up: { H: 0, T: 0 }, merged: false });

describe('저주 타이밍 칩', () => {
  test('라벨은 공유 상수와 같고, 4시점마다 색·아이콘이 모두 다르다(색약 구분)', () => {
    for (const t of CHIP_ORDER) assert.equal(CHIP_STYLE[t].label, CURSE_CHIPS[t]);
    assert.equal(new Set(CHIP_ORDER.map((t) => CHIP_STYLE[t].color)).size, 4);
    assert.equal(new Set(CHIP_ORDER.map((t) => CHIP_STYLE[t].icon)).size, 4);
    for (const t of CHIP_ORDER) {
      const g = iconGrid(CHIP_STYLE[t].icon);
      assert.equal(g.length, ICON_SIZE);
      assert.ok(g.every((r) => r.length === ICON_SIZE));
      assert.ok(g.join('').includes('1'));
    }
  });

  test('저주 18종 모두 칩이 있고 저주가 아니면 null', () => {
    const curses = C.listCoins({ rarity: 'curse' });
    assert.equal(curses.length, 18);
    for (const c of curses) {
      const chip = curseChipOf(view(c.id));
      assert.ok(chip, c.id);
      assert.equal(chip.timing, c.curse.timing);
    }
    assert.equal(curseChipOf(view('BAS_jab')), null);
    assert.equal(curseChipOf(null), null);
    assert.ok(curseChipOf(view('CUR_wet_fuse')).held.startsWith('손에 남으면'));
    assert.equal(curseChipOf(view('CUR_lead_slug')).held, null);
  });

  test('칩 폭은 글자 폭 + 아이콘 + 여백', () => {
    const chip = curseChipOf(view('CUR_lead_slug'));
    assert.equal(chipWidth(() => 30, chip), 3 + 7 + 3 + 30 + 3);
  });

  test('지원 코인: 저주 수를 읽는 코인만 시너지 줄이 있고 현재 값을 그대로 쓴다', () => {
    assert.deepEqual(curseReads(view('COM_curse_candle')), ['cursesOnTable']);
    assert.ok(curseReads(view('RAR_black_ledger')).includes('curses'));
    assert.ok(curseReads(view('COM_ash_broom')).length > 0);
    assert.deepEqual(curseReads(view('BAS_jab')), []);
    assert.deepEqual(curseReads(view('CUR_lead_slug')), []);
    assert.equal(synergyLine(view('BAS_jab'), {}), null);
    const l = synergyLine(view('COM_curse_candle'), { cursesOnTable: 2 });
    assert.equal(l.text, '판 위 저주 코인 2장');
    assert.equal(l.active, true);
    assert.equal(synergyLine(view('COM_curse_candle'), {}).active, false);
  });

  test('curseCounts: 손·판·전투 전체', () => {
    const state = { hand: [{ id: 'CUR_lead_slug' }, { id: 'BAS_jab' }], table: [{ id: 'CUR_hot_coal' }], drawPile: [{ id: 'CUR_rust_lock' }], discardPile: [] };
    assert.deepEqual(curseCounts(C, state), { cursesInHand: 1, cursesOnTable: 1, curses: 3 });
  });
});
