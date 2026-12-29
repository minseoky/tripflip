// FX56: 이벤트가 말하는 코인·유물·소모품을 호버/탭으로 확인 — 참조 도출·데이터 가드·카드 모델·칩 배치·터치 입력.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { deriveRefs, resolveRefs, refKey, entryRef, catInfo, refCardRows, phraseSpan, chipFold, refOfEffect } from '../../src/client/runscreens/eventrefs.js';
import { choicePreview, summarizeEvents } from '../../src/client/runscreens/model.js';
import { chipRowLayout, phraseRect, addChipWidgets, CHIP_H } from '../../src/client/scenes/event_refchips.js';
import { choiceLayout } from '../../src/client/scenes/event_layout.js';
import { coinTooltipModel } from '../../src/client/coininfo.js';
import { createUi } from '../../src/client/gfx/widgets.js';

const content = contentV2();
const raw = loadRawV2().events;
const events = raw.events ?? raw;
const choices = events.flatMap((ev) => ev.choices.map((c, i) => ({ ev, c, i })));
const combatRewardRefs = (c) => [...(c.effects || []), ...((c.chance && [...(c.chance.effects || []), ...(c.chance.else || [])]) || [])]
  .filter((e) => e.op === 'combat' && e.rewards && e.rewards.relic).map((e) => `cat:${e.rewards.relic}_relic`);

describe('참조 도출', () => {
  test('효과 → 참조: 고정 코인·유물·소모품은 id, 무작위·범주는 cat', () => {
    assert.deepEqual(refOfEffect({ op: 'addCoin', coin: 'CUR_rust_lock' }), { kind: 'coin', id: 'CUR_rust_lock' });
    assert.deepEqual(refOfEffect({ op: 'addCoin', coin: 'randomCurse' }), { kind: 'cat', cat: 'coin_curse' });
    assert.deepEqual(refOfEffect({ op: 'coinChoice', count: 2, rarity: 'rare' }), { kind: 'cat', cat: 'coin_rare', count: 2 });
    assert.deepEqual(refOfEffect({ op: 'relic', kind: 'any', id: 'REL_moth_wings' }), { kind: 'relic', id: 'REL_moth_wings' });
    assert.deepEqual(refOfEffect({ op: 'relic', kind: 'any', rarity: 'curse' }), { kind: 'cat', cat: 'curse_relic' });
    assert.deepEqual(refOfEffect({ op: 'relic', kind: 'common', rarity: 'uncommon' }), { kind: 'cat', cat: 'uncommon_relic' });
    assert.deepEqual(refOfEffect({ op: 'item' }), { kind: 'cat', cat: 'item_random' });
    assert.deepEqual(refOfEffect({ op: 'item', id: 'ITM_trip_candy' }), { kind: 'item', id: 'ITM_trip_candy' });
    assert.equal(refOfEffect({ op: 'removeCoin', scope: 'choose' }), null);
    assert.equal(refOfEffect({ op: 'gold', n: 3 }), null);
  });

  test('불길한 선물 상자: 확률 분기 양쪽의 참조가 모두 나온다', () => {
    const ev = events.find((e) => e.id === 'EV_ominous_gift');
    assert.deepEqual(deriveRefs(ev.choices[0]).map((r) => r.key), ['cat:coin_rare', 'coin:CUR_mimic_mold', 'cat:curse_relic']);
    assert.deepEqual(deriveRefs(ev.choices[0]).map((r) => r.branch), ['win', 'win', 'else']);
    assert.deepEqual(deriveRefs(ev.choices[1]).map((r) => r.key), ['cat:item_random', 'coin:CUR_rust_lock']);
    assert.deepEqual(deriveRefs(ev.choices[2]), []);
  });
});

describe('이벤트 전수 가드(데이터 refs)', () => {
  test('효과에서 뽑은 참조는 전부 refs 에 있고, refs 의 구절은 라벨에 실제로 있다', () => {
    for (const { ev, c, i } of choices) {
      const have = new Set((c.refs || []).map((en) => refKey(entryRef(en))));
      for (const d of deriveRefs(c)) assert.ok(have.has(d.key), `${ev.id}#${i + 1} 「${c.label}」: refs 에 ${d.key} 없음`);
      const allowed = new Set([...deriveRefs(c).map((d) => d.key), ...combatRewardRefs(c)]);
      for (const en of c.refs || []) {
        const key = refKey(entryRef(en));
        assert.ok(allowed.has(key), `${ev.id}#${i + 1}: 효과에 없는 참조 ${key}`);
        assert.ok(phraseSpan(c.label, en.text, en.nth || 0), `${ev.id}#${i + 1}: 라벨에 「${en.text}」(nth ${en.nth || 0}) 없음 — ${c.label}`);
        assert.ok(['coin', 'relic', 'item', 'cat'].includes(entryRef(en).kind));
      }
    }
  });

  test('모든 id 가 실재하고 범주는 카드가 있다 — 이름이 비는 참조 0', () => {
    let n = 0;
    for (const { ev, c, i } of choices) {
      const rs = resolveRefs(c, content);
      assert.equal(rs.length, (c.refs || []).length, `${ev.id}#${i + 1}: 해석 안 되는 refs`);
      for (const r of rs) { assert.ok(r.name && r.name.length > 0); n++; }
    }
    assert.ok(n >= 50, `연결한 참조 ${n}`);
  });

  test('같은 선택지 안 refs 키는 중복되지 않는다', () => {
    for (const { ev, c, i } of choices) {
      const keys = (c.refs || []).map((en) => refKey(entryRef(en)));
      assert.equal(new Set(keys).size, keys.length, `${ev.id}#${i + 1}`);
    }
  });

  test('저주 코인/유물처럼 일반명으로 쓰인 구절이 실제 id 에 연결된다', () => {
    const gift = events.find((e) => e.id === 'EV_ominous_gift');
    const r = resolveRefs(gift.choices[0], content);
    const mold = r.find((x) => x.key === 'coin:CUR_mimic_mold');
    assert.equal(mold.text, '저주 코인 1');
    assert.equal(mold.name, content.getCoin('CUR_mimic_mold').name);
    assert.ok(mold.curse);
    const shake = resolveRefs(gift.choices[1], content);
    assert.equal(shake.find((x) => x.kind === 'coin').name, content.getCoin('CUR_rust_lock').name);
  });
});

describe('참조 카드 모델', () => {
  test('코인: 기본 단계 모델(coinTooltipModel)이 이름·확률·면을 낸다', () => {
    const m = coinTooltipModel(content.coinView({ id: 'CUR_mimic_mold', up: { H: 0, T: 0 }, merged: false }), { level: 'basic' });
    assert.equal(m.name, content.getCoin('CUR_mimic_mold').name);
    assert.ok(m.faces && m.odds);
  });

  test('유물·소모품: 도감과 같은 이름·설명', () => {
    const rr = refCardRows({ kind: 'relic', id: 'REL_moth_wings' }, content);
    assert.equal(rr[0].text, content.getRelic('REL_moth_wings').name);
    assert.equal(rr[1].text, content.getRelic('REL_moth_wings').text);
    const ir = refCardRows({ kind: 'item', id: 'ITM_trip_candy' }, content);
    assert.equal(ir[0].text, '식힘 캔디');
    assert.equal(ir[1].text, content.getItem('ITM_trip_candy').text);
  });

  test('범주 카드: 후보 수는 효과 데이터에서, 정체(특정 이름)는 노출하지 않는다', () => {
    assert.match(catInfo('coin_rare', 3).lines[0], /3장 중 하나를 골라요/);
    assert.match(catInfo('coin_rare', 1).lines[0], /한 장이 나와요/);
    const names = [...content.listCoins().map((c) => c.name), ...content.listRelics().map((r) => r.name), ...content.listItems().map((i) => i.name)].filter((n) => n.length >= 3);
    for (const cat of ['coin_rare', 'coin_uncommon', 'coin_any', 'coin_curse', 'xform_rare', 'xform_uncommon', 'item_random', 'common_relic', 'uncommon_relic', 'boss_relic', 'curse_relic']) {
      const ci = catInfo(cat, 2);
      assert.ok(ci && ci.name && ci.title && ci.lines.length >= 2, cat);
      const text = [ci.name, ci.title, ...ci.lines].join(' ');
      for (const n of names) assert.ok(!text.includes(n), `${cat} 카드가 「${n}」 을 말함`);
      assert.ok(!/\d/.test(ci.lines.join('').replace(/\d+장/g, '')), `${cat}: 하드코딩 숫자`);
      for (const l of ci.lines) assert.match(l, /(요|요\.)$/, `${cat}: 해요체 아님 — ${l}`);
    }
    assert.equal(catInfo('nope'), null);
  });

  test('선택지 안 범주 참조는 count 를 효과에서 가져온다', () => {
    const bad = events.find((e) => e.id === 'EV_bad_trip_memory');
    const r = resolveRefs(bad.choices[0], content).find((x) => x.cat === 'coin_rare');
    assert.equal(r.count, 2);
    assert.match(refCardRows(r, content)[1].text, /2장 중 하나/);
  });
});

describe('미리보기·결과 칩의 참조', () => {
  test('미리보기 칩에 ref 가 붙는다(고정 코인·범주·유물·소모품)', () => {
    const gift = events.find((e) => e.id === 'EV_ominous_gift');
    const pv = choicePreview(gift.choices[0], content);
    assert.deepEqual(pv.chance.win.map((c) => c.ref && (c.ref.id || c.ref.cat)), ['coin_rare', 'CUR_mimic_mold']);
    assert.equal(pv.chance.lose[0].ref.cat, 'curse_relic');
    assert.equal(pv.chance.lose[1].ref, undefined); // 칩 +90
    const shake = choicePreview(gift.choices[1], content);
    assert.deepEqual(shake.sure.map((c) => c.ref && (c.ref.id || c.ref.cat)), ['item_random', 'item_random', 'CUR_rust_lock']);
  });

  test('결과 칩: 유물·소모품도 ref', () => {
    const chips = summarizeEvents([{ t: 'relicGained', id: 'REL_moth_wings' }, { t: 'itemGained', id: 'ITM_trip_candy' }, { t: 'gold', delta: 5 }], content);
    assert.deepEqual(chips[0].ref, { kind: 'relic', id: 'REL_moth_wings' });
    assert.deepEqual(chips[1].ref, { kind: 'item', id: 'ITM_trip_candy' });
    assert.equal(chips[2].ref, undefined);
  });
});

describe('칩 줄 배치', () => {
  const measure = (t) => [...t].length * 8;
  const mk = (n) => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, name: `이름${i}` }));
  test('chipFold: 3개부터 앞 2개 + 더보기, 펼치면 전부', () => {
    assert.deepEqual(chipFold(mk(2)).hidden, 0);
    assert.equal(chipFold(mk(4)).shown.length, 2);
    assert.equal(chipFold(mk(4)).hidden, 2);
    assert.equal(chipFold(mk(4), true).shown.length, 4);
  });
  test('칩은 겹치지 않고 maxX 를 넘지 않는다', () => {
    for (const n of [1, 2, 3, 4, 6]) for (const expanded of [false, true]) {
      const row = chipRowLayout(mk(n), { x: 20, maxX: 300, measure, expanded });
      const rects = [...row.chips.map((c) => [c.x, c.w]), ...(row.more ? [[row.more.x, row.more.w]] : [])];
      rects.forEach(([x, w], i) => { assert.ok(x + w <= 300, `n${n}: 폭 초과`); if (i) assert.ok(x >= rects[i - 1][0] + rects[i - 1][1], `n${n}: 겹침`); });
      assert.equal(row.chips.length + (row.more ? row.more.n : 0), n, '보이는 칩 + 접힌 수 = 전체');
    }
    assert.equal(chipRowLayout(mk(4), { x: 0, maxX: 600, measure }).more.n, 2);
    assert.equal(chipRowLayout(mk(4), { x: 0, maxX: 600, measure, expanded: true }).more, null);
  });
  test('좁은 폭이면 뒤를 접고 「외 N」', () => {
    const row = chipRowLayout(mk(2), { x: 0, maxX: 90, measure });
    assert.equal(row.chips.length, 1);
    assert.equal(row.more.n, 1);
  });
  test('phraseRect: 구절 위치(한 줄 안), nth, 줄바꿈에 걸치면 null', () => {
    const lines = ['1. 열어 본다 (희귀 코인 1택 / 코인 1택)'];
    const o = { tx: 10, ty: 100, lh: 12, measure: (t) => [...t].length * 6 };
    const a = phraseRect(lines, '코인 1택', 0, o);
    const b = phraseRect(lines, '코인 1택', 1, o);
    assert.ok(b.x > a.x);
    assert.equal(a.y, 100);
    assert.equal(phraseRect(['1. 열어 본다 (희귀', '코인 1택)'], '희귀 코인', 0, o), null);
    assert.equal(phraseRect(['abc'], 'b', 0, { ...o, maxLines: 0 }), null);
  });
});

describe('선택지 배치에 칩 줄', () => {
  test('칩 줄이 있는 선택지는 더 높고, 모든 선택지가 캔버스 안에 들어온다', () => {
    for (const { ev } of choices.filter((x) => x.i === 0)) {
      const items = ev.choices.map((c) => ({ lines: c.label.length > 40 ? 2 : 1, reason: false, chips: (c.refs || []).length > 0 }));
      const lay = choiceLayout(items, { top: 240 });
      assert.equal(lay.overflow, false, ev.id);
      lay.rects.forEach((r, k) => {
        assert.ok(r.y + r.h <= 358, `${ev.id}#${k + 1}: 아래로 넘침`);
        if (items[k].chips) assert.ok(r.chipY >= r.y && r.chipY + CHIP_H <= r.y + r.h, `${ev.id}#${k + 1}: 칩 줄이 버튼 밖`);
        else assert.equal(r.chipY, null);
      });
    }
  });
  test('4지선다 + 이유 줄 + 칩 줄 최악의 경우에도 넘치지 않는다', () => {
    const items = [0, 1, 2, 3].map((i) => ({ lines: 2, reason: i === 1, linesInline: 2, chips: i > 0 }));
    const lay = choiceLayout(items, { top: 240 });
    assert.equal(lay.overflow, false);
    assert.ok(lay.rects[3].y + lay.rects[3].h <= 358);
  });
});

describe('터치 입력: 칩 탭은 선택지를 실행하지 않는다', () => {
  const ctxFake = (touch) => ({ touch, audio: { playSfx() {} }, cycle: { reduceFx: false, clock: { rainbow: 0 } } });
  const BTN = { x: 6, y: 240, w: 628, h: 38 };
  function setup(touch) {
    const ui = createUi(ctxFake(touch));
    const log = { run: 0, tap: [], more: 0 };
    ui.add({ ...BTN, idx: 0, activate: () => { log.run++; }, render() {} });
    const row = chipRowLayout([{ key: 'a', name: '저주 코인' }, { key: 'b', name: '유물' }], { x: 34, maxX: 560, measure: (t) => t.length * 8 });
    addChipWidgets({ ui, row, y: 262, btn: BTN, onTap: (ref) => log.tap.push(ref.key), onMore: () => { log.more++; }, render() {} });
    return { ui, log, row };
  }
  const tap = (ui, x, y, pt) => { ui.onInput({ type: 'pointermove', x, y, pointerType: pt }); ui.onInput({ type: 'pointerdown', x, y, button: 0, pointerType: pt }); ui.onInput({ type: 'pointerup', x, y, button: 0, pointerType: pt }); };

  for (const pt of ['touch', 'mouse']) {
    test(`${pt}: 칩 탭 = 카드 요청, 선택지 실행 0`, () => {
      const { ui, log, row } = setup(pt === 'touch');
      const c = row.chips[0];
      tap(ui, c.x + (c.w >> 1), 270, pt);
      assert.deepEqual(log.tap, ['a']);
      assert.equal(log.run, 0);
    });
    test(`${pt}: 칩 가장자리(판정 영역 안, 보이는 칩 밖)도 칩이 받는다`, () => {
      const { ui, log, row } = setup(pt === 'touch');
      const c = row.chips[1];
      tap(ui, c.x + c.w + 2, 261, pt); // 칩 오른쪽 2px, 칩 위 1px — 4px 여유 안
      assert.deepEqual(log.tap, ['b']);
      assert.equal(log.run, 0);
    });
    test(`${pt}: 버튼 본체(칩 밖)를 누르면 기존 동작(선택)`, () => {
      const { ui, log } = setup(pt === 'touch');
      tap(ui, 400, 250, pt);
      assert.equal(log.run, 1);
      assert.deepEqual(log.tap, []);
      tap(ui, 600, 270, pt); // 칩 줄이지만 칩이 없는 오른쪽
      assert.equal(log.run, 2);
    });
  }
  test('칩 판정 영역은 자기 버튼 밖으로 넓어지지 않는다(이웃 선택지 보호)', () => {
    const ui = createUi(ctxFake(true));
    const log = { next: 0, tap: 0 };
    ui.add({ ...BTN, activate() {}, render() {} });
    ui.add({ x: 6, y: 281, w: 628, h: 38, activate: () => { log.next++; }, render() {} });
    const row = chipRowLayout([{ key: 'a', name: '이름' }], { x: 34, maxX: 560, measure: (t) => t.length * 8 });
    const ws = addChipWidgets({ ui, row, y: 262, btn: BTN, onTap: () => { log.tap++; }, onMore() {}, render() {} });
    const h = ws[0].hit;
    assert.ok(h.y >= BTN.y && h.y + h.h <= BTN.y + BTN.h, `판정 영역 ${JSON.stringify(h)}`);
    tap(ui, row.chips[0].x + 4, 283, 'touch'); // 아래 버튼
    assert.equal(log.next, 1);
    assert.equal(log.tap, 0);
  });
});
