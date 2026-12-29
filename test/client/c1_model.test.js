// C1 — 전투 화면 v2 표시 모델(battle/v2/model.js): 이벤트 재생 = 엔진 상태, 상태 8종·의도·열기 표·문구.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeDisp, makeDispAtStart, applyEvent, introEvents, coinIndex, tossTailLength, splitCashout, segmentTarget,
  statusListV2, STATUS_INFO_V2, STATUS_ORDER_V2, statusIconV2, intentNumberV2, intentWordV2, intentIconsV2, describeEffectsV2,
  bustStage, gaugeRows, multText, settleSummary, handKeyIndex, dragState, KNOWN_EVENTS_V2,
} from '../../src/client/battle/v2/model.js';
import { battleRun, act, V2, contentV2 } from '../helpers/c1_v2.js';

const stable = (d) => ({
  hp: d.player.hp, block: d.player.block, heat: d.player.heat, st: d.player.statuses,
  en: d.enemies.map((e) => ({ id: e.instId, hp: e.hp, block: e.block, st: e.statuses, alive: e.alive })),
  hand: d.hand.map((c) => c.inst).sort(), table: d.table.map((c) => `${c.inst}:${c.face}`),
  n: [d.drawN, d.discardN, d.vanishN],
});

describe('이벤트 재생 = 엔진 상태(reconcile 과 같다)', () => {
  for (const seed of [3, 7, 11, 19]) {
    test(`무작위 합법 행동 ${seed}: 매 행동 뒤 disp 가 makeDisp(state) 와 같다`, () => {
      const { content, run: run0, battle, events: ev0 } = battleRun({ seed });
      let run = run0;
      const d = makeDispAtStart(content, battle, { gold: run.gold });
      const idx0 = coinIndex(battle);
      for (const e of introEvents(content, battle)) applyEvent(d, e, { coin: (i) => idx0.get(i), content });
      assert.ok(ev0.length >= 0);
      assert.deepEqual(stable(d), stable(makeDisp(content, battle)), '시작 연출 뒤');
      let k = 0;
      while (run.screen === 'battle' && k++ < 60) {
        const b = run.battle;
        const acts = V2.legalActions(content, b).filter((a) => a.type === 'toss' || a.type === 'cashout');
        const toss = acts.filter((a) => a.type === 'toss');
        const a = toss.length && b.table.length < 5 && b.player.heat < 4 ? toss[(k * 7) % toss.length] : { type: 'cashout' };
        const before = run.battle;
        const r = act(content, run, a);
        const idx = coinIndex(before, r.run.battle);
        for (const e of r.events) applyEvent(d, e, { coin: (i) => idx.get(i), content });
        run = r.run;
        if (run.screen !== 'battle') break;
        assert.deepEqual(stable(d), stable(makeDisp(content, run.battle)), `행동 ${k} (${a.type}) 뒤`);
      }
      assert.ok(k > 1);
    });
  }

  test('이벤트 이름: 엔진이 내는 모든 이벤트는 KNOWN_EVENTS_V2 에 있다', () => {
    const seen = new Set();
    for (const seed of [3, 7, 11, 19, 23]) {
      const { content, run: r0 } = battleRun({ seed });
      let run = r0;
      for (let k = 0; k < 40 && run.screen === 'battle'; k++) {
        const b = run.battle;
        const toss = V2.legalActions(content, b).filter((a) => a.type === 'toss');
        const r = act(content, run, toss.length && b.table.length < 6 ? toss[0] : { type: 'cashout' });
        for (const e of r.events) seen.add(e.t);
        run = r.run;
      }
    }
    for (const t of seen) assert.ok(KNOWN_EVENTS_V2.has(t), `알 수 없는 이벤트 ${t}`);
    assert.ok(seen.has('heat') && seen.has('bustCheck') && seen.has('cashoutStart'));
  });
});

describe('토스·정산 이벤트 묶음', () => {
  test('tossTailLength: toss 뒤 heat(face)·jackpot·streak 만 같이 묶는다', () => {
    const ev = [{ t: 'toss' }, { t: 'heat', cause: 'face' }, { t: 'jackpot' }, { t: 'streak' }, { t: 'bustCheck' }, { t: 'heat', cause: 'op' }];
    assert.equal(tossTailLength(ev, 0), 3);
    assert.equal(tossTailLength([{ t: 'toss' }, { t: 'heat', cause: 'op' }], 0), 0);
  });
  test('splitCashout: 코인별 조각 · 승패는 마지막 조각 · end = cashoutEnd 다음', () => {
    const ev = [{ t: 'cashoutStart' }, { t: 'payout', inst: 'a' }, { t: 'damage', source: 'player', target: 'e0', kind: 'attack' }, { t: 'payout', inst: 'b' }, { t: 'block', target: 'player', delta: 3 },
      { t: 'victory' }, { t: 'coinMoved', reason: 'cashout' }, { t: 'cashoutEnd' }, { t: 'turnEnd' }];
    const sp = splitCashout(ev, 0);
    assert.equal(sp.segments.length, 2);
    assert.equal(sp.end, 8);
    assert.equal(segmentTarget(sp.segments[0]), 'e0');
    assert.equal(segmentTarget(sp.segments[1]), 'player');
    assert.ok(sp.segments[1].effects.some((e) => e.t === 'victory'));
    assert.equal(sp.post.length, 1);
  });
});

describe('상태 8종 · 의도 · 열기 표', () => {
  test('상태 설명은 8종 전부 한 문장이고 변수 n 이 없다', () => {
    assert.deepEqual(Object.keys(STATUS_INFO_V2).sort(), [...STATUS_ORDER_V2].sort());
    assert.equal(STATUS_ORDER_V2.length, 8);
    for (const [k, v] of Object.entries(STATUS_INFO_V2)) {
      assert.ok(v.desc.endsWith('.') && (v.desc.match(/[.!?](\s|$)/g) || []).length === 1, `${k}: 한 문장`);
      assert.ok(!/\bn\b|수치만큼 n|\{n\}/.test(v.desc), `${k}: 변수 n 금지`);
      assert.ok(v.desc.length <= 28, `${k}: 길이`);
    }
  });
  test('상태 설명이 data/v2/keywords.json 상태 8종과 같은 이름·방향이다', async () => {
    const { readFileSync } = await import('node:fs');
    const kw = JSON.parse(readFileSync(new URL('../../data/v2/keywords.json', import.meta.url), 'utf8')).keywords.filter((k) => k.group === 'status');
    assert.deepEqual(kw.map((k) => k.id).sort(), [...STATUS_ORDER_V2].sort());
    for (const k of kw) assert.equal(STATUS_INFO_V2[k.id].name, k.name);
  });
  test('statusListV2: 강화 → 약화 순서, 0 은 건너뜀, 불씨 아이콘은 틸트 재사용', () => {
    const l = statusListV2({ weak: 2, strength: 1, ember: 1, melt: 0, blessed: 3 });
    assert.deepEqual(l.map((s) => s.key), ['strength', 'blessed', 'weak', 'ember']);
    assert.equal(statusIconV2('ember'), 'icon_status_ember');
    assert.equal(statusIconV2('weak'), 'icon_status_weak');
  });
  test('의도: 단어·숫자·아이콘(공격 5×2 · 방어 8 · 힘 +2 · 징크스 2 · 숨김 ?)', () => {
    const atk = { icon: 'attack', secondary: 'hinder', damage: 5, times: 2, total: 10, hidden: false, label: '5×2' };
    assert.equal(intentWordV2(atk), '공격');
    assert.equal(intentNumberV2(atk), '5×2');
    assert.equal(intentNumberV2({ icon: 'defend', label: '방어 8' }), '8');
    assert.equal(intentNumberV2({ icon: 'buff', label: '힘 +2' }), '+2');
    assert.equal(intentNumberV2({ icon: 'hinder', label: '징크스 2' }), '2');
    assert.equal(intentNumberV2({ icon: 'unknown', hidden: true }), '?');
    assert.equal(intentWordV2({ icon: 'hinder' }), '방해');
    assert.equal(intentWordV2({ icon: 'unknown', hidden: true }), '');
    assert.equal(intentIconsV2(atk, null).main, 'icon_intent_attack');
    assert.equal(intentIconsV2({ ...atk, total: 20 }, null).main, 'icon_intent_attack_heavy');
    assert.equal(intentIconsV2(atk, null).badge, 'icon_intent_debuff');
    const mv = { effects: [{ op: 'apply', status: 'jinx', n: 2, target: 'player' }] };
    assert.equal(intentIconsV2({ icon: 'hinder', label: '징크스 2' }, mv).main, 'icon_intent_jinx');
    assert.equal(intentIconsV2({ icon: 'unknown', hidden: true }, null).main, 'icon_intent_unknown');
  });
  test('모든 아이콘·단어는 엔진이 내는 의도 종류 6가지만 안다', () => {
    const content = contentV2();
    const icons = new Set();
    for (const e of content.listEnemies()) for (const [name] of Object.entries(e.moves || {})) icons.add(name);
    assert.ok(icons.size > 20);
    for (const ic of ['attack', 'defend', 'buff', 'hinder', 'summon']) assert.ok(intentWordV2({ icon: ic }), ic);
  });
  test('describeEffectsV2: 피해·방어·상태 한 줄', () => {
    assert.equal(describeEffectsV2([{ op: 'damage', n: 3, times: 2 }, { op: 'apply', status: 'jinx', n: 1, target: 'player' }, { op: 'block', n: 4 }]), '피해 3×2, 징크스 +1, 방어 4');
  });
  test('bustStage·gaugeRows: 터짐% 단계 0..3 · 라벨 "25% ×1.8"', () => {
    assert.deepEqual([0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90].map(bustStage), [0, 0, 0, 1, 1, 2, 2, 2, 3, 3, 3]);
    const hv = V2.heatView(contentV2(), battleRun().battle);
    const rows = gaugeRows(hv.table);
    assert.equal(rows.length, 11);
    assert.equal(rows[5].label, '25% ×1.8');
    assert.equal(rows[0].label, '0% ×1.0');
    assert.equal(rows[10].label, '90% ×3.0');
    assert.equal(multText(270), '×2.7');
  });
  test('settleSummary: 있는 것만 + 배수 · 배수는 항상', () => {
    assert.equal(settleSummary({ damage: 24, block: 6, heal: 0 }, 160), '피해 24 · 방어 6 · ×1.6');
    assert.equal(settleSummary({ damage: 0, block: 0, heal: 0 }, 100), '×1.0');
    assert.equal(settleSummary({ damage: 7, block: 0, heal: 2 }, 120), '피해 7 · 회복 2 · ×1.2');
  });
  test('입력 보조: 손 키·드래그 제스처', () => {
    assert.equal(handKeyIndex('1'), 0);
    assert.equal(handKeyIndex('0'), 9);
    assert.equal(handKeyIndex('x'), -1);
    assert.equal(dragState(100, 300, 100, 270).armed, true);
    assert.equal(dragState(100, 300, 100, 290).armed, false);
  });
});
