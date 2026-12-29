// FX41: 코인 툴팁 2단(기본/상세) — 모델 필드 집합, 머무름 승격 없음, 더블탭 판정, 터치 카드 탭 흐름, 키워드 패널은 상세에서만.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contentV2, loadRawV2, useMeasure } from '../helpers/c1_v2.js';
import { coinTooltipModel, BASIC_FIELDS, oddsLine } from '../../src/client/coininfo.js';
import { coinTipModelBasic, coinTipModel, tipKeywordTexts } from '../../src/client/gfx/coins.js';
import { createTipPolicy } from '../../src/client/battle/v2/tipmode.js';
import { createDoubleTap, createCardTap, isTouchLike, DOUBLE_TAP_MS, DOUBLE_TAP_PX } from '../../src/client/tapgate.js';
import { tipState, setShift, currentTipLevel, withTipLevel } from '../../src/client/tipstate.js';
import { hintSeen, hintSeenPatch, HINT_BITS } from '../../src/client/explain/schedule.js';

const C = contentV2();
const raw = loadRawV2();
const coinIds = raw.coins.coins.map((c) => c.id);
const viewOf = (id, up = { H: 0, T: 0 }) => C.coinView({ id, up, merged: false });

describe('coinTooltipModel level (FX41)', () => {
  test('basic 은 이름·확률·저주 조건·앞/뒤 면 문구뿐 — 태그·상세·키워드 필드가 없다(코인 전수)', () => {
    for (const id of coinIds) {
      const m = coinTooltipModel(viewOf(id), { level: 'basic' });
      assert.deepEqual(Object.keys(m).sort(), [...BASIC_FIELDS].sort(), id);
      assert.equal(m.level, 'basic');
      assert.ok(m.name, id);
      assert.match(m.oddsText, /^앞 \d+% · 뒤 \d+% · 잭팟 (\d+%|없음)$/, id); // FX67: jackpot 0 코인은 "잭팟 없음"
      for (const f of ['H', 'T']) {
        assert.ok(m.faces[f].text, `${id} ${f}`);
        assert.deepEqual(Object.keys(m.faces[f]).sort(), ['diff', 'heat', 'label', 'text', 'up'], `${id} ${f} 필드`);
      }
      const v = viewOf(id);
      if (v.rarity === 'curse') assert.ok(m.curse && m.curse.timing && m.curse.tip, `${id} 저주 발동 조건`);
      else assert.equal(m.curse, null, id);
    }
  });

  test('detail 은 기본 + 태그 칩·면 상세·키워드 근거(chips/tagLine/jackpotTip)', () => {
    const d = coinTooltipModel(viewOf('BAS_jab'), { level: 'detail' });
    assert.equal(d.level, 'detail');
    for (const k of BASIC_FIELDS) assert.ok(k in d, k);
    for (const k of ['chips', 'tagLine', 'jackpotTip', 'subFlags', 'rarityLabel', 'upgraded']) assert.ok(k in d, k);
    assert.equal(coinTooltipModel(viewOf('BAS_jab')).level, 'detail', '기본값은 상세(FX30 호환)');
  });

  test('확률 줄은 faceOddsPct 와 같은 합 100', () => {
    const m = coinTooltipModel(viewOf('BAS_jab'), { level: 'basic' });
    assert.equal(m.odds.H + m.odds.T + m.odds.E, 100);
    assert.equal(m.oddsText, oddsLine(m.odds));
  });
});

describe('기본 툴팁 행(coinTipModelBasic)', () => {
  useMeasure();
  test('독침 핀: 면 줄에 키워드 밑줄 레이아웃(kl)이 없고 키워드 패널 텍스트도 비어 있다', () => {
    const v = viewOf('UNC_venom_pin');
    const m = coinTipModelBasic(v, {});
    const faces = m.rows.filter((r) => r.kind === 'face');
    assert.equal(faces.length, 2);
    for (const r of faces) assert.equal(r.kl, undefined, '밑줄 레이아웃 없음');
    assert.deepEqual(tipKeywordTexts('basic', m), []);
    const d = coinTipModel(v, {});
    assert.ok(tipKeywordTexts('detail', d).length >= 2, '상세는 면 문장을 키워드 패널로 넘긴다');
  });

  test('저주 코인은 타이밍 칩 + 한 줄, 그 밖 코인은 칩 행이 없다', () => {
    const curse = coinIds.map(viewOf).find((v) => v.rarity === 'curse');
    const mc = coinTipModelBasic(curse, {});
    assert.ok(mc.rows.some((r) => r.kind === 'chip'));
    assert.ok(mc.rows.some((r) => r.kind === 'tags' && r.text));
    assert.ok(!coinTipModelBasic(viewOf('BAS_jab'), {}).rows.some((r) => r.kind === 'chip'));
  });

  test('기본에는 등급 줄·전략 태그·잭팟 안내·안내 문구 행이 없다', () => {
    for (const id of coinIds) {
      const kinds = new Set(coinTipModelBasic(viewOf(id), {}).rows.map((r) => r.kind));
      for (const k of ['sub', 'strat', 'odds', 'hint']) assert.ok(!kinds.has(k), `${id} ${k}`);
      assert.ok(!coinTipModelBasic(viewOf(id), {}).rows.some((r) => r.kind === 'tags' && r.tone === 'unfold'), id);
    }
  });
});

describe('툴팁 정책: 머무름 승격 없음', () => {
  test('0.2/1/2.5/4/8 초 가만히 있어도 기본 그대로, Shift 일 때만 상세', () => {
    const p = createTipPolicy();
    assert.equal(p.level(), 'basic');
    assert.equal(p.level({ shift: true }), 'detail');
    assert.equal(p.level({ touchLong: true }), 'detail');
  });
});

describe('더블탭 판정', () => {
  test('같은 대상·≤350ms·이동 ≤8px 만 더블', () => {
    const d = createDoubleTap();
    assert.equal(d.tap('a', 10, 10, 1000), false);
    assert.equal(d.tap('a', 10 + DOUBLE_TAP_PX, 10, 1000 + DOUBLE_TAP_MS), true);
    assert.equal(d.tap('a', 10, 10, 1100), false, '더블 뒤 세 번째 탭은 새로 시작');
    assert.equal(d.tap('b', 10, 10, 1200), false, '대상이 다르면 아님');
    assert.equal(d.tap('b', 10, 10, 1200 + DOUBLE_TAP_MS + 1), false, '350ms 초과');
    assert.equal(d.tap('b', 30, 10, 1200 + DOUBLE_TAP_MS + 100), false, '8px 초과');
    assert.equal(d.tap(null, 0, 0, 5000), false);
    assert.equal(d.tap(null, 0, 0, 5100), false, '대상 없음은 더블이 되지 않는다');
  });
});

describe('createCardTap: 터치 카드 탭 흐름', () => {
  test('마우스는 항상 선택, 터치는 탭=미리보기·더블탭=선택·롱프레스=상세·상세 재탭=닫힘·빈 곳=해제', () => {
    const m = createCardTap();
    assert.equal(m.tap('c0', 5, 5, 'mouse', 0), 'select');
    assert.equal(m.pin(), null);
    assert.equal(isTouchLike('touch') && isTouchLike('pen') && !isTouchLike('mouse') && !isTouchLike(undefined), true);
    const t = createCardTap();
    assert.equal(t.tap('c0', 5, 5, 'touch', 0), 'preview');
    assert.deepEqual(t.pin(), { key: 'c0', level: 'basic' });
    assert.equal(t.tap('c0', 6, 5, 'touch', 200), 'select');
    assert.equal(t.pin(), null);
    t.longpress('c1');
    assert.deepEqual(t.pin(), { key: 'c1', level: 'detail' });
    assert.equal(t.tap('c1', 5, 5, 'pen', 1000), 'close');
    assert.equal(t.pin(), null);
    assert.equal(t.tap('c2', 5, 5, 'pen', 2000), 'preview');
    assert.equal(t.tap(null, 90, 90, 'touch', 2100), 'away');
    assert.equal(t.pin(), null);
    assert.equal(t.tap('c2', 5, 5, 'touch', 3000), 'preview');
    assert.equal(t.tap('c2', 5, 5, 'touch', 3000 + DOUBLE_TAP_MS + 50), 'preview', '느린 두 번째 탭은 더블이 아니다');
  });
});

describe('tipstate', () => {
  test('Shift 면 상세, 위젯이 정한 단계가 우선, 끝나면 되돌린다', () => {
    setShift(false);
    assert.equal(currentTipLevel(), 'basic');
    setShift(true);
    assert.equal(currentTipLevel(), 'detail');
    assert.equal(withTipLevel('basic', () => currentTipLevel()), 'basic');
    setShift(false);
    assert.equal(withTipLevel('detail', () => currentTipLevel()), 'detail');
    assert.equal(tipState.forced, null);
  });
});

describe('안내 한 번만', () => {
  test('상세 툴팁·더블탭 안내 비트가 HINT_BITS 에 있고 기록·판정이 맞는다', () => {
    for (const id of ['ui_tip_detail', 'ui_double_tap']) {
      assert.ok(HINT_BITS.includes(id));
      let s = { tutorialSeen: {} };
      assert.equal(hintSeen(s, id), false);
      s = { ...s, ...hintSeenPatch(s, id) };
      assert.equal(hintSeen(s, id), true);
    }
  });
});
