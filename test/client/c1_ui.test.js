// C1 — 코인 표시 어댑터(gfx/coinfaces) · 두 버튼 · 레이아웃 충돌 · v2 해설 카드 · 클라이언트 규칙 선택 · 저장 설정 · 🔥 글리프.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isV2View, coinTypeOf, typeLabel, typeRingColor, handLines, faceSummary, summaryString, effectText, firstClause, coinSubline, costKey, tipParts, TYPE_RING,
} from '../../src/client/gfx/coinfaces.js';
import { coinTipModel } from '../../src/client/gfx/coins.js';
import { THROW_BTN, CASHOUT_BTN, THROW_HIT, CASHOUT_HIT, cashoutPulse, throwState } from '../../src/client/battle/v2/buttons.js';
import { HEAT_STRIP, heatStripRect, heatCellX, stageText } from '../../src/client/battle/v2/hud.js';
import { oddsBarModel, barWidth } from '../../src/client/battle/v2/oddsbar.js';
import { gaugeTipLines } from '../../src/client/battle/v2/tips.js';
import { handLayout, tableSlot, UI } from '../../src/client/layout.js';
import { TABLE_PANEL, HUD_H, DRAW_PILE } from '../../src/client/battle/geom.js';
import { CONCEPTS_V2, CONCEPT_BY_ID_V2, AUTO_IDS_V2 } from '../../src/client/explain/concepts_v2.js';
import { conceptsFromEventsV2 } from '../../src/client/explain/detect_v2.js';
import { sentencesOf, titleOf } from '../../src/client/explain/concepts.js';
import { createExplainQueue } from '../../src/client/explain/logic.js';
import { setRulesContent, pickRulesVersion, contentOf, isV2, hasV2, createRun as createRunC, dispatchRun as dispatchRunC, rulesVersionOf } from '../../src/client/rules.js';
import { measureText } from '../../src/client/text.js';
import { validateSave, setSettings, createSave } from '../../src/shared/save.js';
import { contentV2, battleRun, V2, useMeasure } from '../helpers/c1_v2.js';
import { loadRealRaw } from '../helpers/content_loader.js';
import { createContent as createContentV1 } from '../../src/shared/content.js';

const MEASURE = (ch) => (/[가-힯]/.test(ch) ? 10 : ch === '🔥' ? 8 : 5);
const inCanvas = (r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= 640 && r.y + r.h <= 360;
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

describe('코인 표시 어댑터(gfx/coinfaces)', () => {
  useMeasure(MEASURE);
  const c = contentV2();
  const v1 = createContentV1(loadRealRaw(), { validate: false });
  const jab = c.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } });
  const shell = c.coinView({ id: 'BAS_shell', up: { H: 0, T: 0 } });
  const penny = c.coinView({ id: 'BAS_penny', up: { H: 0, T: 0 } });

  test('v1/v2 구분', () => {
    assert.equal(isV2View(jab), true);
    assert.equal(isV2View(v1.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } })), false);
    assert.equal(isV2View(null), false);
  });
  test('유형 3가지: 안전(시안)·도박(마젠타)·준비(노랑) 링 색', () => {
    assert.equal(coinTypeOf(jab), 'gamble');
    assert.equal(coinTypeOf(shell), 'safe');
    assert.equal(coinTypeOf(penny), 'safe');
    assert.deepEqual([typeLabel(jab), typeLabel(shell)], ['도박형', '안전형']);
    assert.deepEqual(TYPE_RING, { safe: 13, gamble: 9, prep: 27 });
    assert.ok(typeRingColor(jab));
    assert.equal(typeRingColor(v1.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } })), null);
    const kinds = new Set(c.listCoins().map((x) => coinTypeOf(c.coinView({ id: x.id, up: { H: 0, T: 0 } }))));
    assert.deepEqual([...kinds].sort(), ['gamble', 'prep', 'safe']);
  });
  test('손 두 줄 요약: "🔥2 6" / "🔥1 3" · 방어 코인은 🔥 없이 수치', () => {
    const l = handLines(jab);
    assert.deepEqual(l.map(summaryString), ['🔥2 6', '🔥1 3']);
    assert.deepEqual(l.map((x) => x.kind), ['damage', 'damage']);
    assert.deepEqual(l.map((x) => x.face), ['H', 'T']);
    assert.deepEqual(handLines(shell).map(summaryString), ['6', '3']);
    assert.equal(handLines(shell)[0].kind, 'block');
  });
  test('모든 v2 코인의 요약이 짧고(≤ 6자) 비어 있지 않다', () => {
    for (const x of c.listCoins()) {
      const v = c.coinView({ id: x.id, up: { H: 0, T: 0 } });
      for (const s of handLines(v)) {
        const str = summaryString(s);
        assert.ok(s.value.length >= 1 || s.heat > 0, `${x.id} ${s.face}: 값 없음`); // FX82: 열기만 올리는 면은 "🔥n" 뿐
        assert.ok([...s.value].length <= 5, `${x.id} ${s.face}: "${s.value}"`);
        assert.ok(measureText(str, 'sm') <= 48, `${x.id} ${s.face}: 폭 ${measureText(str, 'sm')} "${str}"`);
      }
    }
  });
  test('문구 도우미: 열기 접두 제거·첫 절', () => {
    assert.equal(effectText('🔥2 피해 6'), '피해 6');
    assert.equal(firstClause('🔥1 피해 4 · 적 약화 1'), '피해 4');
    assert.equal(firstClause('앞 코인 뒤집기'), '앞 코인 뒤집기');
    assert.equal(faceSummary(jab, 'H').heat, 2);
  });
  test('coinSubline: v1 은 모조, v2 는 유형', () => {
    assert.equal(coinSubline(v1.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } }), { rarity: '기본', odds: true }), '기본 · 모조 1 · 앞면 49%'.replace('모조 1', `모조 ${v1.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } }).cost}`));
    assert.equal(coinSubline(jab, { rarity: '기본' }), '기본 · 도박형');
    assert.equal(coinSubline(jab, { rarity: '기본', odds: true, tags: '#타격' }), '기본 · 도박형 · 앞면 49% · #타격');
    assert.ok(!coinSubline(jab, { rarity: '기본', odds: true }).includes('모조'));
  });
  test('costKey: v2 는 두 면 열기 합(정렬 「열기」)', () => {
    assert.equal(costKey(jab), 3);
    assert.equal(costKey(shell), 0);
    assert.equal(costKey(v1.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } })), v1.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } }).cost);
  });
  test('툴팁 모델 v2: 제목·부제(유형)·확률(앞/뒤/잭팟)·앞/뒤·잭팟 한 줄·태그, 모조·트립 없음', () => {
    const m0 = coinTipModel(jab);
    // D4: 전략 태그 행(strat)이 부제 아래에 끼므로 기존 행 번호 검사는 그 행을 뺀 모델로 한다
    assert.deepEqual(m0.rows.map((r) => r.kind).slice(0, 3), ['title', 'sub', 'strat']);
    const m = { ...m0, rows: m0.rows.filter((r) => r.kind !== 'strat') };
    // FX43: 앞·뒤 면을 풀어쓴 노란 줄("앞면(해): 열기 +2, …")은 삭제 — 불꽃 설명은 키워드 패널이 맡는다.
    assert.deepEqual(m.rows.map((r) => r.kind), ['title', 'sub', 'odds', 'face', 'face', 'face', 'tags']);
    assert.equal(m.rows[0].cost, null);
    assert.ok(m.rows[1].flags.startsWith('도박형'));
    assert.deepEqual(m.rows[2].pct, { H: 49, T: 49, E: 2 });
    assert.equal(m.rows[3].lines[0].startsWith('🔥2'), true);
    assert.equal(m.rows[5].dim, true);
    const all = m.rows.map((r) => `${r.text || ''}${(r.lines || []).join('')}`).join('');
    assert.ok(!/모조|트립/.test(all), '폐기어 없음');
    const live = coinTipModel(jab, { odds: { pH: 70, pJ: 2 } }).rows.find((r) => r.kind === 'odds');
    assert.equal(live.live, true);
    assert.deepEqual(live.pct, { H: 69, T: 29, E: 2 });
    assert.equal(tipParts(jab).subFlags.split(' · ')[0], '도박형');
  });
  test('툴팁 모델 v1 은 그대로(회귀)', () => {
    const m = coinTipModel(v1.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } }));
    assert.deepEqual(m.rows.map((r) => r.kind), ['title', 'sub', 'odds', 'face', 'face', 'face', 'tags']);
    assert.notEqual(m.rows[0].cost, null);
  });
});

describe('두 버튼', () => {
  test('정산 맥동은 1Hz(60틱)·첫 토스 전·효과 줄이기에서는 null', () => {
    assert.equal(cashoutPulse(0, { tossed: false, reduceFx: false }), null);
    assert.equal(cashoutPulse(10, { tossed: true, reduceFx: true }), null);
    const v = Array.from({ length: 121 }, (_, t) => cashoutPulse(t, { tossed: true, reduceFx: false }));
    assert.ok(Math.abs(v[0] - v[60]) < 1e-9 && Math.abs(v[0] - v[120]) < 1e-9);
    assert.ok(Math.min(...v) >= 0 && Math.max(...v) <= 1);
    assert.ok(v[15] > 0.99 && v[45] < 0.01, '60틱에 한 번 밝아졌다 어두워짐');
    assert.ok(v.slice(1, 15).every((x, i, a) => i === 0 || x >= a[i - 1]), '단조 증가 후');
  });
  test('던지기 상태: 코인을 골라야 켜진다 · 선택 대기 중에는 꺼짐', () => {
    assert.equal(throwState({ sel: null, canThrow: true, locked: false, pending: false }).enabled, false);
    assert.equal(throwState({ sel: null, canThrow: true, locked: false, pending: false }).sub, '코인을 골라요');
    assert.equal(throwState({ sel: 'k1', canThrow: true, locked: false, pending: false }).enabled, true);
    assert.equal(throwState({ sel: 'k1', canThrow: false, locked: false, pending: false }).enabled, false);
    assert.equal(throwState({ sel: 'k1', canThrow: true, locked: true, pending: false }).enabled, false);
    assert.equal(throwState({ sel: 'k1', canThrow: true, locked: false, pending: true }).enabled, false);
  });
});

describe('레이아웃 충돌(640×360)', () => {
  useMeasure(MEASURE);
  test('버튼·터치 영역이 화면 안, 서로 겹치지 않고, 터치 높이 ≥ 40', () => {
    for (const r of [THROW_BTN, CASHOUT_BTN, THROW_HIT, CASHOUT_HIT]) assert.ok(inCanvas(r), JSON.stringify(r));
    assert.equal(overlap(THROW_BTN, CASHOUT_BTN), 0);
    assert.equal(overlap(THROW_HIT, CASHOUT_HIT), 0);
    assert.ok(THROW_HIT.h >= 40 && CASHOUT_HIT.h >= 40);
    for (const [btn, hit] of [[THROW_BTN, THROW_HIT], [CASHOUT_BTN, CASHOUT_HIT]]) {
      assert.ok(hit.x <= btn.x && hit.y <= btn.y && hit.x + hit.w >= btn.x + btn.w && hit.y + hit.h >= btn.y + btn.h, '터치 영역이 버튼을 포함');
    }
  });
  test('손(최대 10장)이 버튼·주머니·판과 겹치지 않는다', () => {
    for (let n = 1; n <= 10; n++) {
      for (const s of handLayout(n)) {
        assert.ok(inCanvas(s.hit), `n=${n}`);
        assert.equal(overlap(s.hit, THROW_HIT), 0, `n=${n} 던지기`);
        assert.equal(overlap(s.hit, CASHOUT_HIT), 0, `n=${n} 정산`);
        assert.equal(overlap(s.hit, DRAW_PILE), 0, `n=${n} 주머니`);
        assert.equal(overlap(s.hit, TABLE_PANEL), 0, `n=${n} 판`);
      }
    }
  });
  test('열기 띠(UIQ1): 판 패널 바로 위·상단 바 아래·적 영역(x≥352) 왼쪽에 있고, 10칸과 큰 숫자 2개가 띠 안에 들어간다', () => {
    const r = heatStripRect();
    assert.ok(inCanvas(r));
    assert.ok(r.y >= HUD_H + 2, '상단 바 아래');
    assert.ok(r.y + r.h <= TABLE_PANEL.y, '판 패널 위에서 끝난다');
    assert.equal(overlap(r, TABLE_PANEL), 0);
    assert.ok(r.x + r.w <= 352 && r.x >= 156, '플레이어(x<156)·적(x>352) 영역 밖');
    assert.ok(heatCellX(1) >= r.x && heatCellX(10) + HEAT_STRIP.cellW <= r.x + r.w, '10칸이 띠 폭 안');
    assert.ok(HEAT_STRIP.cellY + HEAT_STRIP.cellH <= r.y + r.h);
    const rows = V2.heatView(contentV2(), battleRun().battle).table;
    for (const row of rows) { // 큰 숫자(lg×2) 두 개 + 배지가 한 줄에 겹치지 않는다
      const mult = measureText(`×${(row.mult / 100).toFixed(1)}`, 'lg') * 2;
      const pct = measureText(`${row.bust}%`, 'lg') * 2;
      assert.ok(33 + mult + 6 + pct + 5 <= r.w, `열기 ${row.heat}: 배수 ${mult} + 터짐 ${pct}`);
    }
  });
  test('"지금 정산하면" 알약(판 아래 왼쪽)·막대 영역이 버튼·판 패널과 겹치지 않는다', () => {
    const settle = { x: 156, y: 236, w: 196, h: 18 };
    assert.equal(overlap(settle, TABLE_PANEL), 0);
    assert.equal(overlap(settle, THROW_HIT), 0);
    const bar = { x: 124, y: 255, w: 418, h: 15 };
    assert.equal(overlap(bar, THROW_HIT), 0);
    assert.equal(overlap(bar, settle), 0);
    assert.ok(inCanvas(bar));
    const handTop = Math.min(...handLayout(5).map((s) => s.hit.y));
    assert.ok(bar.y + bar.h + 15 <= handTop, '막대(+한 줄 안내)가 손 코인 위에서 끝난다');
  });
  test('판 슬롯 10칸이 판 패널 안', () => {
    for (let i = 0; i < 10; i++) { const s = tableSlot(i); assert.ok(s.x >= TABLE_PANEL.x && s.x + s.w <= TABLE_PANEL.x + TABLE_PANEL.w && s.y >= TABLE_PANEL.y && s.y + s.h <= TABLE_PANEL.y + TABLE_PANEL.h, `slot ${i}`); }
    assert.equal(UI.cashout.x, 556);
  });
  test('열기 게이지 툴팁 줄: 열기·터질 확률·배수·잔열·터짐 설명(변수 n 없음)', () => {
    const hv = V2.heatView(contentV2(), battleRun().battle);
    const lines = gaugeTipLines({ heat: 5, row: hv.table[5], carryNext: 2, safeHeat: 1, ember: 1, roll: null, runLine: null }).map((l) => l.text);
    assert.equal(lines[0], '열기 🔥5 · 이 열기에서 터지는 확률 25%');
    assert.ok(lines.some((t) => t.includes('×1.8')));
    assert.ok(lines.some((t) => t.includes('다음 턴 열기 3')), '열기 5 − 3 = 2 + 불씨 1 (RULE1)');
    assert.ok(lines.some((t) => t.includes('3 줄어요')));
    assert.ok(lines.some((t) => t.includes('열기 1까지는 터지지 않아요')));
    assert.ok(lines.every((t) => !/\bn\b/.test(t)));
    assert.ok(stageText(0) && stageText(3));
  });
});

describe('해설 카드 v2(열기·터짐·정산·의도)', () => {
  // TXT1c(결정 ①): v2 카드는 해요체로 통일(한 화면 한 화자 — 툴팁·안내문과 같은 말투). 접두 "방금 발생한 건 …" 없음, 제목은 개념 이름만.
  test('4장, 전부 해요체 2~3문장, 대상·위치·우선순위가 있고 id 는 v1 과 겹치지 않는다', () => {
    assert.equal(CONCEPTS_V2.length, 4);
    assert.deepEqual([...AUTO_IDS_V2].sort(), CONCEPTS_V2.map((c) => c.id).sort());
    for (const c of CONCEPTS_V2) {
      const s = sentencesOf(c);
      assert.ok(s.length >= 2 && s.length <= 3, `${c.id}: ${s.length}문장`);
      assert.ok(s.every((x) => /(요|이에요|예요)\.$/.test(x)), `${c.id}: 해요체`);
      assert.equal(titleOf(c), c.name);
      assert.ok(!s.join(' ').includes('방금 발생한 건'), `${c.id}: 접두 삭제`);
      assert.ok(/^[A-Za-z][A-Za-z0-9]{0,23}$/.test(c.id));
      assert.ok(c.target.length && c.prefer && c.prio >= 1);
      assert.ok(titleOf(c).includes(c.name));
      assert.ok(!/모조|트립|배드 바이브|콜|공명/.test(s.join(' ')), `${c.id}: 폐기어`);
    }
  });
  test('감지: 터짐·열기(2 이상)·정산·의도(숨김 제외)', () => {
    const evs = [
      { t: 'intent', instId: 'e0', view: { icon: 'attack', hidden: false } }, { t: 'intent', instId: 'e1', view: { icon: 'unknown', hidden: true } },
      { t: 'heat', cause: 'face', delta: 2, value: 3 }, { t: 'bustCheck', pBust: 15, bust: true }, { t: 'bust' }, { t: 'cashoutStart', mult: 120 },
    ];
    const got = conceptsFromEventsV2(evs);
    assert.deepEqual(got.map((g) => g.id).sort(), ['bust2', 'cashout2', 'heat2', 'intent2']);
    assert.equal(got.find((g) => g.id === 'bust2').info.pct, 15);
    assert.equal(got.find((g) => g.id === 'intent2').instId, 'e0');
    assert.deepEqual(conceptsFromEventsV2([{ t: 'heat', cause: 'face', delta: 1, value: 1 }]), []);
  });
  test('큐: v2 사전·자동 4장 한도 — 터짐이 열기보다 먼저, 전투당 1장', () => {
    let settings = { tutorialHints: true, tutorialSeen: {} };
    const q = createExplainQueue({ getSettings: () => settings, autoOnly: true, byId: CONCEPT_BY_ID_V2, autoIds: AUTO_IDS_V2 });
    q.startBattle();
    q.offer([{ id: 'heat2' }, { id: 'cashout2' }, { id: 'bust2' }, { id: 'bust' }, { id: 'stJinx' }]);
    assert.deepEqual(q.pending, ['bust2', 'heat2', 'cashout2']);
    assert.equal(q.next().id, 'bust2');
    assert.equal(q.next(), null, '한 전투 1장');
    settings = { tutorialHints: true, tutorialSeen: { heat2: true } };
    q.startBattle();
    q.offer([{ id: 'heat2' }, { id: 'intent2' }]);
    assert.deepEqual(q.pending, ['intent2'], '본 개념은 제외');
  });
});

describe('클라이언트 규칙 선택(rules.js)', () => {
  const fakeV1 = { tag: 'v1' };
  test('pickRulesVersion: opts > ?rules=1|2 > settings > 기본(2), v2 콘텐츠가 없으면 1', () => {
    setRulesContent({ v1: fakeV1, v2: null });
    assert.equal(hasV2(), false);
    assert.equal(pickRulesVersion({ rulesFlag: 2 }), 1);
    setRulesContent({ v1: fakeV1, v2: contentV2() });
    assert.equal(hasV2(), true);
    assert.equal(pickRulesVersion(null), 2, '기본값은 2(2026-12-28 전환)');
    assert.equal(pickRulesVersion({ rulesFlag: 0, state: { settings: {} } }), 2);
    assert.equal(pickRulesVersion({ rulesFlag: 1, state: { settings: {} } }), 1, '?rules=1 은 예전 규칙');
    assert.equal(pickRulesVersion({ rulesFlag: 0, state: { settings: { rulesVersion: 1 } } }), 1);
    assert.equal(pickRulesVersion({ rulesFlag: 2, state: { settings: { rulesVersion: 1 } } }), 2);
    assert.equal(pickRulesVersion({ rulesFlag: 0, state: { settings: { rulesVersion: 2 } } }), 2);
    assert.equal(pickRulesVersion({ rulesFlag: 2 }, { rulesVersion: 1 }), 1, '일일 도전 등 명시 값이 우선');
    assert.equal(pickRulesVersion({ rulesFlag: 0, state: { settings: { rulesVersion: 1 } } }, { rulesVersion: 2 }), 2);
  });
  test('createRun/dispatchRun: v2 런은 v2 엔진·콘텐츠, v1 런은 넘긴 콘텐츠', () => {
    setRulesContent({ v1: createContentV1(loadRealRaw(), { validate: false }), v2: contentV2() });
    const ctx = { rulesFlag: 2 };
    const { run } = createRunC(null, { seed: 5, speciesId: 'SP_glim', dose: 0 }, ctx);
    assert.equal(run.rulesVersion, 2);
    assert.equal(isV2(run), true);
    assert.equal(contentOf(run), contentV2());
    const node = run.map.nodes.find((n) => n.type === 'combat');
    run.map.start.push(node.id);
    const r = dispatchRunC(null, run, { type: 'selectNode', node: node.id });
    assert.equal(r.run.screen, 'battle');
    assert.equal(r.run.rulesVersion, 2);
    const v1run = createRunC(contentOf({}), { seed: 5, speciesId: 'SP_glim', dose: 0 }, { rulesFlag: 1 }).run;
    assert.equal(v1run.rulesVersion, undefined);
    assert.equal(rulesVersionOf(v1run), 1);
    assert.equal(isV2(v1run), false);
  });
});

describe('저장 설정 rulesVersion', () => {
  test('1·2 만 허용 · 없어도 유효 · 잘못된 값은 거부', () => {
    const save = createSave(1000, '테스터', true);
    assert.equal(validateSave(save).ok, true);
    const ok = setSettings(save, { rulesVersion: 2 }, 2000);
    assert.equal(ok.settings.rulesVersion, 2);
    assert.equal(validateSave(ok).ok, true);
    assert.throws(() => setSettings(save, { rulesVersion: 3 }, 2000), { code: 'BAD_ARG' });
    const bad = JSON.parse(JSON.stringify(ok));
    bad.settings.rulesVersion = 'x';
    assert.equal(validateSave(bad).ok, false);
  });
});

describe('🔥 글리프', () => {
  useMeasure(MEASURE);
  test('열기 배지: 숫자는 불꽃 안에 들어가 폭이 같다(sm 14 · lg 18)', () => {
    assert.equal(measureText('🔥', 'sm'), 14);
    assert.equal(measureText('🔥2', 'sm'), 14);
    assert.equal(measureText('🔥10', 'sm'), 14);
    assert.equal(measureText('🔥2', 'lg'), 18);
    assert.equal(measureText('🔥→3 (10%)', 'sm') > measureText('→3 (10%)', 'sm'), true);
  });
  test('data/v2 면 문구의 🔥 는 접두 한 번뿐(24자 이하)', () => {
    const coins = JSON.parse(readFileSync(new URL('../../data/v2/coins.json', import.meta.url), 'utf8'));
    const list = Array.isArray(coins) ? coins : coins.coins;
    let n = 0;
    for (const x of list) for (const f of ['H', 'T']) {
      const t = x.faces[f].text.replace(/혹은 🔥\d+/u, '혹은 열기'); // FX82: 조건 안의 상승은 그 자리에서 🔥n
      n++;
      assert.ok((t.match(/🔥/g) || []).length <= 1, `${x.id}.${f}: ${t}`);
      if (t.includes('🔥')) assert.ok(t.startsWith('🔥'), `${x.id}.${f}: ${t}`);
    }
    assert.ok(n >= 180);
  });
});
