// D3 전투 화면 순수 로직: 자동 저주 거부 문구·정산 경고 수·툴팁 칩/시너지 줄·도입 이벤트 timing.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cantTossLine, isAutoCurseReason } from '../../src/client/battle/cant_toss.js';
import { heldCurseCount } from '../../src/client/gfx/cursechip.js';
import { coinTipModel } from '../../src/client/gfx/coins.js';
import { introEvents } from '../../src/client/battle/v2/model.js';
import { contentV2 } from '../helpers/c1_v2.js';

const C = contentV2();
const view = (id) => C.coinView({ id, up: { H: 0, T: 0 }, merged: false });
const tagTexts = (m) => m.rows.filter((r) => r.kind === 'tags').map((r) => r.text).join('').replace(/ /g, '');

describe('D3 전투 화면', () => {
  test('curseAuto/curseCoin 둘 다 자동 저주 거부로 취급하고 시점별 문구를 낸다', () => {
    assert.ok(isAutoCurseReason('curseAuto') && isAutoCurseReason('curseCoin') && !isAutoCurseReason('tableFull'));
    assert.ok(cantTossLine('curseAuto', { timing: 'cashoutEnd' }).includes('정산'));
    assert.ok(cantTossLine('curseAuto', { timing: 'onBust' }).includes('터지'));
    assert.ok(cantTossLine('curseAuto', { timing: 'firstToss' }).includes('첫 코인'));
    assert.ok(cantTossLine('curseCoin').includes('저주'));
  });

  test('heldCurseCount: 손에 남으면 저주만, 상한 3', () => {
    const d = { hand: [{ id: 'CUR_rust_lock' }, { id: 'CUR_wet_fuse' }, { id: 'CUR_lead_slug' }, { id: 'BAS_jab' }] };
    assert.equal(heldCurseCount(C, d), 2);
    assert.equal(heldCurseCount(C, { hand: Array(5).fill({ id: 'CUR_rust_lock' }) }), 3);
    assert.equal(heldCurseCount(C, { hand: [{ id: 'BAS_jab' }] }), 0);
  });

  test('툴팁: 저주는 칩 행·시점 한 줄, 손에 남으면은 heldText 도, 지원 코인은 현재 저주 수 줄', () => {
    const lock = coinTipModel(view('CUR_rust_lock'), {});
    assert.ok(lock.rows.some((r) => r.kind === 'chip' && r.chip.timing === 'endTurnHeld'));
    assert.ok(tagTexts(lock).includes('직접던질수있어요'));
    assert.ok(tagTexts(lock).includes('손에남으면:손에서코인1장소멸'));
    const fee = coinTipModel(view('CUR_late_fee'), {});
    assert.ok(tagTexts(fee).includes('정산이끝난뒤에발동해요'));
    const candle = coinTipModel(view('COM_curse_candle'), { counts: { cursesOnTable: 2, cursesInHand: 0, curses: 4 } });
    assert.ok(tagTexts(candle).includes('판위저주코인2장'));
    assert.ok(!tagTexts(coinTipModel(view('COM_curse_candle'), {})).includes('보유'));
    assert.ok(!coinTipModel(view('BAS_jab'), { counts: { curses: 3 } }).rows.some((r) => r.kind === 'chip'));
  });

  test('첫 턴 도입 이벤트의 자동 toss 에 timing 이 붙는다', () => {
    const st = { enemies: [], turn: 1, player: { statuses: {}, block: 0, heat: 1 }, hand: [], table: [{ inst: 'k1', id: 'CUR_lead_slug', face: 'H', order: 1, heatAdded: 1 }] };
    const t = introEvents(C, st).find((e) => e.t === 'toss');
    assert.equal(t.auto, true);
    assert.equal(t.timing, 'firstToss');
  });
});
