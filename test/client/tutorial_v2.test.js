// T1: Rules v2 튜토리얼(5장) — 시나리오 완주·강제 난수 결정성·문구 길이/금지어·도움말/팁 v2·키워드 만남 기록.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V2 from '../../src/shared/v2/index.js';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { simulate, buildTutorialBattle, tutorialContentV2, TUT_HAND1, TUT_POUCH_IDS, TUT_ENEMY_ID, FORCE } from '../../src/client/tutorial/v2/scenario.js';
import { forceTossV2, seedFor, bustSeedFor } from '../../src/client/tutorial/v2/force.js';
import { buildStepsV2, intentRect2, gaugeRect2, settleLineRect } from '../../src/client/tutorial/v2/steps.js';
import { COPY_V2, MAX_STEPS_V2, MAX_SENTENCE, MAX_BODY } from '../../src/client/tutorial/v2/copy.js';
import { chapterDots } from '../../src/client/tutorial/spotlight.js';
import { buildHubTourSteps, HUB_TOUR_V2 } from '../../src/client/tutorial/hub_tour.js';
import { hubTipSource } from '../../src/client/scenes/hub.js';
import { kwSeenKey, isKwSeen, kwSeenPatch } from '../../src/client/keywords/seen.js';
import { glossaryRows, FILTERS_V2, GROUP_LABEL_V2 } from '../../src/client/keywords/glossary_tab.js';

const BANNED = /트립|모조|콜|안전선|행운|예지|가장자리|공명|푸시|배드/;
const json = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
const bodyTexts = () => {
  const out = [];
  for (const [k, v] of Object.entries(COPY_V2)) {
    if (typeof v === 'string') out.push([k, v]);
    else { out.push([`${k}.title`, v.title]); if (typeof v.body === 'string') out.push([k, v.body]); else if (typeof v.body === 'function') out.push([`${k}(3,140)`, v.body(3, 140)], [`${k}(10,300)`, v.body(10, 300)]); }
  }
  return out;
};

describe('v2 튜토리얼 시나리오(실제 data/v2)', () => {
  const content = contentV2();

  test('주머니 10장·고정 손(잽 앞·잽 뒤·다트 터짐·잽·방패), 허수아비는 원본 콘텐츠에 없다', () => {
    assert.equal(TUT_POUCH_IDS.length, 10);
    const tc = tutorialContentV2(content);
    const st = buildTutorialBattle(tc);
    assert.deepEqual(st.hand.map((c) => c.id), [...TUT_HAND1]);
    assert.equal(st.drawPile.length, 5);
    assert.equal(st.enemies[0].id, TUT_ENEMY_ID);
    assert.equal(st.modifiers.bustDamagePct, 0, '연습판: 터져도 체력 손실 없음');
    assert.throws(() => content.getEnemy(TUT_ENEMY_ID));
  });

  test('5단계 완주: 앞 → 뒤 → 터짐(체력 그대로·판 비움·열기 0) → 앞 → 방어 → 정산 → 2턴째', () => {
    const r = simulate(content);
    assert.equal(r.ok, true, r.why);
    assert.deepEqual(r.log.heats, [2, 3, 0, 2, 2]);
    assert.equal(r.log.busts, 1);
    assert.equal(r.log.hpAfterBust, 0);
    assert.equal(r.log.tableAfterBust, 0);
    assert.equal(r.log.damage, 7, '잽 앞 6 × 열기 2 의 ×1.2 = 7');
    assert.equal(r.state.turn, 2);
    assert.equal(r.state.player.hp, 39, '적 공격 8 중 방어 6×1.2=7 이 막아 1 만 맞는다(FX51)');
    assert.equal(r.state.enemies[0].hp, r.state.enemies[0].maxHp - 7);
    const cash = r.log.events.find((e) => e.t === 'cashoutStart');
    assert.equal(cash.mult, 120);
  });

  test('튜닝(data/v2/tuning.json)을 얹은 실제 게임 수치에서도 완주하고 체력은 엔진 값에서 읽는다(UIQ7)', () => {
    const raw = loadRawV2();
    raw.tuning = json('data/v2/tuning.json');
    const tuned = V2.createContent(raw);
    const r = simulate(tuned);
    assert.equal(r.ok, true, r.why);
    const hit = r.log.events.filter((e) => e.t === 'damage' && e.target === 'player').at(-1);
    const blocked = r.log.events.filter((e) => e.t === 'block' && e.target === 'player').reduce((a, e) => a + e.delta, 0);
    const pct = raw.tuning.constants?.ENEMY_DMG_PCT ?? 100;
    assert.equal(hit.amount, Math.max(1, Math.floor((8 * pct) / 100)), '허수아비 공격 = 기본 8 × ENEMY_DMG_PCT');
    assert.equal(r.state.player.hp, 40 - Math.max(0, hit.amount - blocked), '체력 = 40 − (공격 − 방어)');
    assert.ok(r.state.player.hp >= 37 && r.state.player.hp <= 40, `체력 ${r.state.player.hp}`);
  });

  test('결정성: 같은 입력이면 같은 이벤트(두 번 돌려 동일)', () => {
    const a = simulate(content); const b = simulate(content);
    assert.deepEqual(a.log.events, b.log.events);
    assert.deepEqual(a.state, b.state);
  });

  test('forceTossV2: 어떤 난수 상태에서도 원하는 면·터짐 결과가 그대로 나온다(상태 40가지)', () => {
    const tc = tutorialContentV2(content);
    for (let k = 0; k < 40; k++) {
      let st = buildTutorialBattle(tc);
      st.rng.toss = (k * 7919 + 13) >>> 0; st.rng.bust = (k * 104729 + 5) >>> 0;
      const jab = st.hand.find((c) => c.id === 'BAS_jab');
      const f = forceTossV2(tc, st, jab.inst, { face: 'T', bust: false });
      assert.equal(f.ok, true);
      const r = V2.dispatch(tc, st, { type: 'toss', inst: jab.inst });
      assert.equal(r.state.table[0].face, 'T');
      assert.equal(r.state.stats.busts, 0);
      st = r.state;
    }
    // 열기 5 에서 터짐 강제: 판정 25%
    const st = buildTutorialBattle(tc);
    st.player.heat = 3;
    const dart = st.hand.find((c) => c.id === 'GLM_fortune_dart');
    const f = forceTossV2(tc, st, dart.inst, FORCE.burst);
    assert.equal(f.ok, true); assert.equal(f.pBust, 25);
    const r = V2.dispatch(tc, st, { type: 'toss', inst: dart.inst });
    assert.equal(r.state.stats.busts, 1);
  });

  test('forceTossV2: 판정 확률이 0 인 던지기(열기 0, 방어 코인)에 터짐을 요구하면 ok:false', () => {
    const tc = tutorialContentV2(content);
    const st = buildTutorialBattle(tc);
    const shell = st.hand.find((c) => c.id === 'BAS_shell');
    assert.equal(forceTossV2(tc, st, shell.inst, { face: 'H', bust: true }).ok, false);
    assert.equal(forceTossV2(tc, st, 'nope', { face: 'H' }).ok, false);
  });

  test('seedFor·bustSeedFor 는 요청한 결과를 내는 상태를 찾는다', () => {
    const { peekFaces } = V2;
    for (const face of ['H', 'T']) assert.equal(peekFaces(seedFor(60, 2, face), 60, 2, 1)[0].face, face);
    assert.notEqual(bustSeedFor(25, true), null);
    assert.notEqual(bustSeedFor(5, false), null);
  });
});

describe('v2 튜토리얼 단계·문구', () => {
  const steps = buildStepsV2({ real: null, disp: null });

  test('단계 수 ≤ 12, 장(ch) 5개, 모든 단계가 장 번호 표기(chLabel)', () => {
    assert.ok(steps.length <= MAX_STEPS_V2, `${steps.length}단계`);
    assert.deepEqual([...new Set(steps.map((s) => s.ch))], ['throw', 'stack', 'heat', 'settle', 'intent']);
    assert.ok(steps.every((s) => s.chLabel));
    for (let i = 0; i < steps.length; i++) assert.match(chapterDots(steps, i).label, /^[1-5]\/5$/);
  });

  test('직접 해 보는 단계(action)가 설명(info)보다 많고, action 은 accept·done·allow·hint 를 갖는다', () => {
    const act = steps.filter((s) => s.kind === 'action');
    const inf = steps.filter((s) => s.kind === 'info');
    assert.ok(act.length > inf.length, `action ${act.length} > info ${inf.length}`);
    for (const s of act) for (const k of ['accept', 'done', 'allow', 'hint', 'targets', 'onEnter']) assert.equal(typeof s[k], 'function', `${s.id}.${k}`);
    assert.deepEqual(act.filter((s) => s.force).map((s) => s.force), ['a', 'b', 'burst', 'safe', 'safe']);
    for (const s of act) if (s.force) assert.ok(FORCE[s.force], s.force);
  });

  test('accept: 토스 단계는 지정 코인의 토스만, 정산 단계는 정산만 허용', () => {
    const S = { real: { hand: [{ id: 'BAS_jab', inst: 'a' }, { id: 'BAS_jab', inst: 'b' }] }, disp: { hand: [] } };
    const st = buildStepsV2(S);
    const throw1 = st.find((s) => s.id === 'throw1'); throw1.onEnter();
    assert.equal(throw1.accept({ type: 'toss', inst: 'a' }), true);
    assert.equal(throw1.accept({ type: 'toss', inst: 'b' }), false);
    assert.equal(throw1.accept({ type: 'cashout' }), false);
    const cash = st.find((s) => s.id === 'cashout');
    assert.equal(cash.accept({ type: 'cashout' }), true);
    assert.equal(cash.accept({ type: 'toss', inst: 'a' }), false);
  });

  test('문구: 한 문장 ≤ 24자, 한 카드 본문 ≤ 50자, 제목 ≤ 12자, 금지어 없음, 해요체(느낌표 카드당 1 이하)', () => {
    for (const [k, t] of bodyTexts()) {
      assert.doesNotMatch(t, BANNED, `${k}: ${t}`);
      if (k.endsWith('.title')) { assert.ok([...t].length <= 12, `${k}: ${t}`); continue; }
      assert.ok([...t].length <= (k === 'denied' || k === 'deniedCoin' || k === 'missDrag' ? 14 : MAX_BODY), `${k} 본문 ${[...t].length}자: ${t}`);
      for (const s of sentences(t)) assert.ok([...s].length <= MAX_SENTENCE, `${k} 문장 ${[...s].length}자: ${s}`);
      assert.ok((t.match(/!/g) || []).length <= 1, k);
      assert.doesNotMatch(t, /(합니다|이다\.$|했다\.$)/, k);
    }
  });

  test('의도·게이지·정산 줄 사각형은 640×360 안', () => {
    for (const r of [intentRect2(500, 100), intentRect2(500, 30), gaugeRect2(), settleLineRect()]) {
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 640 && r.y + r.h <= 360, JSON.stringify(r));
    }
  });
});

describe('도움말·팁·허브 가이드·키워드 사전(v2)', () => {
  test('data/v2/help.json: 5문장, 아이콘, ≤ 120자, 금지어 없음, 핵심 용어(열기·터짐·정산·판) 포함', () => {
    const help = json('data/v2/help.json');
    assert.equal(help.lines.length, 5);
    for (const l of help.lines) { assert.ok(l.icon && l.text.length > 10 && l.text.length <= 120, l.text); assert.doesNotMatch(l.text, BANNED); assert.doesNotMatch(l.text, /(합니다|이다\.$)/); }
    const all = help.lines.map((l) => l.text).join(' ');
    for (const w of ['열기', '터', '정산', '판']) assert.ok(all.includes(w), w);
  });

  test('data/v2/tips.json: 해요체 짧은 팁, 금지어 없음, hubTipSource 가 v2 일 때만 쓴다', () => {
    const tips = json('data/v2/tips.json');
    assert.ok(tips.tips.length >= 10);
    for (const t of tips.tips) { assert.ok([...t].length <= 48, t); assert.doesNotMatch(t, BANNED, t); assert.match(t, /(요|요\.)$/); }
    const flavor = json('data/flavor.json');
    assert.equal(hubTipSource(flavor, tips, false), flavor);
    const v2 = hubTipSource(flavor, tips, true);
    assert.deepEqual(v2.tips, tips.tips);
    assert.ok(v2.loreTips.length > 0);
    for (const t of v2.loreTips) assert.doesNotMatch(t, /가장자리|트립|칩|모조|콜|행운/);
    assert.equal(hubTipSource(flavor, null, true), flavor);
  });

  test('허브 가이드 v2: 카드 2장(새 런·다시 보기), 짧은 문장, v1 은 그대로 3장', () => {
    const R = { newRun: { x: 1, y: 1, w: 5, h: 5 }, tutorial: { x: 1, y: 1, w: 5, h: 5 }, help: { x: 1, y: 1, w: 5, h: 5 } };
    const v2 = buildHubTourSteps(R, { v2: true });
    assert.deepEqual(v2.map((s) => s.id), ['tour_new', 'tour_again']);
    for (const c of Object.values(HUB_TOUR_V2)) { assert.doesNotMatch(c.body, BANNED); for (const s of sentences(c.body)) assert.ok([...s].length <= MAX_SENTENCE + 4, s); }
    assert.equal(buildHubTourSteps(R).length, 3);
  });

  test('키워드 만남 기록: 키는 tutorialSeen 규칙(영문+영숫자 ≤ 24)에 맞고, 이미 본 것은 patch 에서 빠진다', () => {
    const ids = json('data/v2/keywords.json').keywords.map((k) => k.id);
    const keys = ids.map(kwSeenKey);
    assert.equal(new Set(keys).size, ids.length, '키 충돌 없음');
    for (const k of keys) assert.match(k, /^[A-Za-z][A-Za-z0-9]{0,23}$/);
    const none = { tutorialSeen: {} };
    const p = kwSeenPatch(none, ['heat', 'bust']);
    assert.deepEqual(Object.keys(p.tutorialSeen).sort(), ['kwbust', 'kwheat']);
    assert.equal(isKwSeen({ tutorialSeen: p.tutorialSeen }, 'heat'), true);
    assert.equal(isKwSeen({ tutorialSeen: p.tutorialSeen }, 'jinx'), false);
    assert.equal(kwSeenPatch({ tutorialSeen: p.tutorialSeen }, ['heat']), null);
    assert.equal(kwSeenPatch(null, ['coin']).tutorialSeen.kwcoin, true);
    // 개념 키(최대 64)와 합쳐도 넘치지 않는다: v1 개념 ~16 + v2 해설 4 + 키워드 37
    assert.ok(16 + 4 + ids.length <= 64);
  });

  test('용어 사전 v2: 그룹 필터 5개 + 전체, 39개가 그룹으로 빠짐없이 나뉜다', () => {
    const list = json('data/v2/keywords.json').keywords;
    assert.equal(list.length, 39); // FX68: bad_vibe 추가
    assert.deepEqual(FILTERS_V2.map((f) => f.id), ['all', ...Object.keys(GROUP_LABEL_V2)]);
    const total = Object.keys(GROUP_LABEL_V2).reduce((n, g) => n + glossaryRows(list, g, true).length, 0);
    assert.equal(total, 39);
    assert.equal(glossaryRows(list, 'all', true).length, 39);
  });
});
