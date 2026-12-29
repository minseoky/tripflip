// FX30: 코인 정보 모델(coinTooltipModel) — 코인 전수 × 일반/강화/저주에서 필수 필드 누락 0, 강화 전/후 차이, 이벤트 결과 칩의 코인 참조.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../src/shared/v2/index.js';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { coinTooltipModel, diffParts, coinTipFor, beforeUpgradeView } from '../../src/client/coininfo.js';
import { coinTipModel } from '../../src/client/gfx/coins.js';
import { summarizeEvents } from '../../src/client/runscreens/model.js';

const C = contentV2();
const coinIds = loadRawV2().coins.coins.map((c) => c.id);

describe('coinTooltipModel(FX30)', () => {
  test('코인 전수 × 일반/앞면 강화/뒷면 강화/양면 강화: 필수 필드 누락 0', () => {
    assert.ok(coinIds.length >= 150, `코인 ${coinIds.length}종`);
    let n = 0;
    for (const id of coinIds) {
      for (const up of [{ H: 0, T: 0 }, { H: 1, T: 0 }, { H: 0, T: 1 }, { H: 1, T: 1 }]) {
        const card = { id, up, merged: false };
        const view = C.coinView(card);
        const before = {};
        for (const f of ['H', 'T']) before[f] = beforeUpgradeView(C, card, f);
        const m = coinTooltipModel(view, { before: before.H || before.T });
        n++;
        assert.ok(m.name && m.rarityLabel && m.subFlags, `${id} 이름·등급·유형`);
        for (const f of ['H', 'T']) {
          assert.ok(m.faces[f].text && m.faces[f].text.length > 0, `${id} ${f} 효과 문구`);
          assert.equal(m.faces[f].up, !!up[f], `${id} ${f} 강화 표시`);
        }
        assert.deepEqual(m.upgraded, ['H', 'T'].filter((f) => up[f]), `${id} 강화된 면 목록`);
        assert.ok(m.odds && m.odds.H > 0 && m.odds.T >= 0 && m.odds.E >= 0, `${id} 확률`);
        assert.ok(m.jackpotTip, `${id} 잭팟 문구`);
        if (view.rarity === 'curse') assert.ok(m.curse && m.chips.some((c) => c.kind === 'curse'), `${id} 저주 타이밍 칩`);
        else assert.equal(m.curse, null);
        if (view.strat && view.strat.length) assert.ok(m.chips.some((c) => c.kind === 'tag'), `${id} 태그 칩`);
        if (view.job && view.jobInfo) assert.ok(m.chips.some((c) => c.kind === 'job'), `${id} 직업 칩`);
      }
    }
    assert.equal(n, coinIds.length * 4);
  });

  test('강화 면은 강화 전/후 문구가 다르면 diff 로 나온다(바뀐 숫자만 changed)', () => {
    let diffs = 0;
    for (const id of coinIds) {
      for (const f of ['H', 'T']) {
        const card = { id, up: { H: 0, T: 0, [f]: 1 }, merged: false };
        const view = C.coinView(card);
        const b = beforeUpgradeView(C, card, f);
        const m = coinTooltipModel(view, { before: b });
        const d = m.faces[f].diff;
        if (b && b.faces[f].text !== view.faces[f].text) {
          assert.ok(d, `${id} ${f} diff 없음`);
          assert.equal(d.parts.map((p) => p.text).join(''), d.to);
          assert.ok(d.parts.some((p) => p.changed), `${id} ${f} 바뀐 조각`);
          diffs++;
        }
        assert.equal(m.faces[f === 'H' ? 'T' : 'H'].diff, null, '강화 안 된 면에는 diff 없음');
      }
    }
    assert.ok(diffs > 100, `diff ${diffs}건`);
  });

  test('diffParts: 숫자만 바뀌면 그 조각만 changed, 같으면 빈 배열', () => {
    assert.deepEqual(diffParts('피해 6', '피해 8'), [{ text: '피해 ', changed: false }, { text: '8', changed: true }]);
    assert.deepEqual(diffParts('피해 6', '피해 6'), []);
    assert.deepEqual(diffParts('🔥1 피해 4', '🔥2 피해 4').filter((p) => p.changed).map((p) => p.text), ['🔥2'], 'FX58: 배지 토큰은 한 토막');
    assert.deepEqual(diffParts('🔥1 방어 4', '🔥1 방어 6').map((p) => p.text), ['🔥1', ' 방어 ', '6']);
    assert.ok(diffParts('🔥→2 방어 4', '🔥→3 방어 4').every((p) => !/^[🔥→]+$/u.test(p.text)), '불꽃만 떨어진 토막 없음');
    assert.equal(diffParts('방어 3', '방어 3 열기 1').every((p) => p.changed), true, '구조가 달라지면 통째로 강조');
  });

  test('상세 툴팁 모델(coinTipModel)은 diff 가 있으면 강화 전/후 행을 더한다', () => {
    const id = coinIds.find((x) => { const v = C.coinView({ id: x, up: { H: 1, T: 0 }, merged: false }); const b = C.coinView({ id: x, up: { H: 0, T: 0 }, merged: false }); return v.faces.H.text !== b.faces.H.text; });
    const card = { id, up: { H: 1, T: 0 }, merged: false };
    const t = coinTipFor(C, { pouch: { cards: [{ ...card, inst: 'c1' }] } }, { id, inst: 'c1' });
    assert.ok(t.diff && t.diff.H && !t.gone);
    const plain = coinTipModel(t.view, {});
    const withDiff = coinTipModel(t.view, { diff: t.diff });
    assert.equal(withDiff.rows.filter((r) => r.kind === 'diff').length, 1);
    assert.equal(plain.rows.filter((r) => r.kind === 'diff').length, 0);
    assert.ok(withDiff.h > plain.h);
  });
});

describe('이벤트 결과 칩의 코인 참조(FX30)', () => {
  const run0 = () => V.createRun(C, { seed: 7, speciesId: 'SP_glim', dose: 0 }).run;
  test('획득·강화·합성·변환 칩은 coin{id,inst} 를 달고, 제거·그 밖의 칩은 달지 않는다', () => {
    const ev = [
      { t: 'coinAdded', inst: 'i1', id: 'BAS_jab' },
      { t: 'coinUpgraded', inst: 'i2', id: 'BAS_jab', face: 'T' },
      { t: 'coinMerged', inst: 'i3', removed: 'i4', id: 'BAS_jab' },
      { t: 'coinTransformed', inst: 'i5', from: 'BAS_jab', to: 'BAS_jab' },
      { t: 'coinRemoved', id: 'BAS_jab' },
      { t: 'gold', delta: 5 },
    ];
    const ch = summarizeEvents(ev, C);
    assert.deepEqual(ch.map((c) => !!c.coin), [true, true, true, true, false, false]);
    assert.deepEqual(ch[1].coin, { id: 'BAS_jab', inst: 'i2', face: 'T' });
  });
  test('coinTipFor: 주머니에 없는 코인(제거·합성으로 사라짐)은 기본 모습으로 폴백', () => {
    const r = run0();
    const t = coinTipFor(C, r, { id: 'BAS_jab', inst: 'nope' });
    assert.ok(t.view && t.view.name && t.gone && t.diff === null);
    const c = r.pouch.cards[0];
    const t2 = coinTipFor(C, r, { id: c.id, inst: c.inst });
    assert.equal(t2.view.name, C.coinView(c).name);
  });
});
