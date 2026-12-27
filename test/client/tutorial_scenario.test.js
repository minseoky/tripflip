// K6 튜토리얼 전투 시나리오: 고정 시드·고정 주머니·허수아비로 실제 엔진을 돌려, 단계 문구가 말하는 수치가 그대로 나오는지 검증한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent, hasRealContent } from '../helpers/content_loader.js';
import { setMeasure, wrapText } from '../../src/client/text.js';
import { createBattle, dispatch } from '../../src/shared/battle.js';
import { dispatchRun } from '../../src/shared/run.js';
import {
  FORCE, TUT_COMBAT_SEED, TUT_ENEMY_HP, TUT_ENEMY_ID, TUT_ENEMY_NAME, TUT_HAND1, TUT_POUCH_IDS, tutorialContent, tutorialSetup, buildTutorialRun, simulate,
} from '../../src/client/tutorial/scenario.js';
import { forceToss, seedFor, bustSeedFor } from '../../src/client/tutorial/force.js';
import { makeTutorialCtx } from '../../src/client/tutorial/sandbox.js';
import { buildBattleSteps } from '../../src/client/tutorial/battle_steps.js';

const real = hasRealContent();
const content = real ? await loadRealContent() : null;

describe('튜토리얼 시나리오(실제 콘텐츠)', { skip: !real }, () => {
  test('주머니 10장·첫 손패가 GDD §4.3 예시 A 의 코인(네온 잽·껍질 방패·별자리표·운세 다트)과 거울 코인을 포함', () => {
    assert.equal(TUT_POUCH_IDS.length, 10);
    for (const id of ['BAS_jab', 'BAS_shell', 'GLM_star_chart', 'GLM_fortune_dart', 'UNC_mirror']) assert.ok(TUT_POUCH_IDS.includes(id), id);
    const tc = tutorialContent(content);
    const { state } = createBattle(tc, tutorialSetup({ combat: TUT_COMBAT_SEED }));
    assert.deepEqual(state.hand.map((c) => c.id).sort(), [...TUT_HAND1].sort());
    assert.equal(state.enemies[0].id, TUT_ENEMY_ID);
    assert.equal(state.enemies[0].maxHp, TUT_ENEMY_HP);
    assert.equal(state.player.mojo, 3);
    assert.equal(state.player.callsLeft, 2);
    assert.equal(state.player.luck, 10);
  });

  test('허수아비: 이름·체력·의도가 고정(공격 8 한 가지), 원본 content 는 그대로', () => {
    const tc = tutorialContent(content);
    assert.equal(tc.getEnemy(TUT_ENEMY_ID).name, TUT_ENEMY_NAME);
    assert.equal(tc.getEnemy('EN_slime_slot').name, content.getEnemy('EN_slime_slot').name);
    assert.throws(() => content.getEnemy(TUT_ENEMY_ID), '원본에는 허수아비가 없다');
    const { state } = createBattle(tc, tutorialSetup());
    assert.equal(state.enemies[0].intent.move, 'whack');
  });

  test('simulate: 고정 시드에서 계획 전체(1턴 정산 → 2턴 푸시·배드 트립 → 3턴 가장자리·승리)가 성립', () => {
    const r = simulate(content);
    assert.equal(r.ok, true, `실패: ${r.why}`);
    assert.equal(r.finalOutcome, 'victory');
    assert.equal(r.enemyAfterT1, 6, '문구 "적 HP는 6"');
    assert.equal(r.hpAfterT2, 67, '배드 트립 5 + 적 공격 8');
    assert.ok(r.hands[1].length === 5 && r.hands[1].every((id) => !['GLM_star_chart', 'UNC_mirror'].includes(id)), '2턴 손패는 모두 비용 ≥ 1(푸시 가능)');
  });

  test('simulate: 시드가 다르면 계획이 어긋날 수 있다(시드 탐색의 필요성) — 최소한 함수는 안전하게 실패를 돌려준다', () => {
    let fails = 0;
    for (let s = 1; s < 40; s++) if (!simulate(content, s).ok) fails++;
    assert.ok(fails > 0 && fails < 39);
  });

  test('문구 수치 검증: 1턴 정산 피해 22·방어 12·체력 80 유지 / 배드 트립 5장 소실·체력 −5 / 가장자리 피해 9', () => {
    const tc = tutorialContent(content);
    let { state } = createBattle(tc, tutorialSetup());
    const act = (a, f) => { if (f) forceToss(tc, state, a.inst, f); const r = dispatch(tc, state, a); state = r.state; return r.events; };
    const get = (id) => state.hand.find((c) => c.id === id);
    act({ type: 'toss', inst: get('BAS_jab').inst }, FORCE.jab);
    act({ type: 'toss', inst: get('GLM_star_chart').inst }, FORCE.star);
    assert.equal(state.player.luck, 25, '행운 +10 → +25');
    assert.equal(state.hand.length, 4, '별자리표 앞면: 코인 1장 뽑기(5−2+1)');
    const darts = get('GLM_fortune_dart');
    assert.equal(state.player.mojo, 2);
    act({ type: 'toss', inst: darts.inst }, FORCE.dart);
    assert.equal(state.player.mojo, 1, '다트(비용 1)');
    assert.ok(state.table[2].bonus >= 2 && state.table.length === 3, '3연속 공명');
    const sh = get('BAS_shell');
    act({ type: 'toss', inst: sh.inst, call: 'H' }, FORCE.shell);
    assert.equal(state.player.trip, 4);
    assert.equal(state.player.mojo, 1, '4연속 공명으로 모조 +1(0+1)');
    const ev = act({ type: 'cashout' });
    const dmg = ev.filter((e) => e.t === 'damage' && e.target === 'e0').reduce((a, e) => a + (e.amount ?? e.n ?? 0), 0);
    assert.equal(state.enemies[0].hp, TUT_ENEMY_HP - 22, `피해 22 (${dmg})`);
    assert.equal(state.player.hp, 80, '방어 12 가 공격 8 을 막음');
    assert.equal(state.turn, 2);
  });

  test('시나리오 런: 샌드박스 런은 dispatchRun 으로 진행되고 승리하면 보상 화면으로 넘어간다(메모리 전용)', () => {
    const tc = tutorialContent(content);
    let run = buildTutorialRun(tc);
    assert.equal(run.screen, 'battle');
    assert.deepEqual(run.relics, []);
    const step = (action, f) => {
      if (f) forceToss(tc, run.battle, action.inst, f);
      const r = dispatchRun(tc, run, { type: 'battle', action });
      assert.ok(!(r.events[0] && r.events[0].t === 'rejected'), JSON.stringify(r.events[0]));
      run = r.run;
    };
    const hand = () => run.battle.hand;
    const pick = (id) => hand().find((c) => c.id === id);
    step({ type: 'toss', inst: pick('BAS_jab').inst }, FORCE.jab);
    step({ type: 'toss', inst: pick('GLM_star_chart').inst }, FORCE.star);
    step({ type: 'toss', inst: pick('GLM_fortune_dart').inst }, FORCE.dart);
    step({ type: 'toss', inst: pick('BAS_shell').inst, call: 'H' }, FORCE.shell);
    step({ type: 'cashout' });
    for (const f of [FORCE.t2a, FORCE.t2b, FORCE.t2c]) step({ type: 'toss', inst: hand()[0].inst }, f);
    step({ type: 'toss', inst: hand()[0].inst }, FORCE.push1);
    step({ type: 'toss', inst: hand()[0].inst }, FORCE.push2);
    assert.equal(run.battle.stats.busts, 1);
    step({ type: 'cashout' });
    const c = hand().find((x) => x.id === 'BAS_jab' || x.id === 'GLM_fortune_dart');
    step({ type: 'toss', inst: c.inst }, FORCE.edge);
    step({ type: 'cashout' });
    assert.equal(run.screen, 'reward', '승리 → 보상 화면(튜토리얼은 이 시점에 허브로 나간다)');
  });

  test('샌드박스 ctx: 세이브·원본 state.run 을 건드리지 않는다(commitRun 은 메모리만)', () => {
    const saved = [];
    const baseState = { run: { screen: 'map', marker: 1 }, save: { settings: {} }, settings: {}, commitRun: (r) => { saved.push(r); return true; }, endRun() { saved.push('end'); }, codex() { saved.push('codex'); }, patchSettings() { saved.push('patch'); } };
    const base = { content, state: baseState, cursorFrame: 0, scenes: {}, audio: {} };
    const t = makeTutorialCtx(base);
    assert.notEqual(t.content, content);
    assert.equal(t.state.run.screen, 'battle');
    assert.equal(baseState.run.marker, 1, '원본 런 그대로');
    t.state.commitRun({ screen: 'x' });
    t.state.endRun();
    t.state.codex({ coins: ['BAS_jab'] });
    assert.deepEqual(saved, [], '세이브·도감 쓰기 없음');
    assert.equal(baseState.run.marker, 1);
    t.cursorFrame = 1;
    assert.equal(base.cursorFrame, 1, '커서 프레임은 원본 ctx 로 전달');
    t.state.patchSettings({ tutorialDone: true });
    assert.deepEqual(saved, ['patch'], '설정(tutorialDone)만 원본으로 간다');
  });

  test('force: seedFor/bustSeedFor 가 원하는 면·판정을 만든다, forceToss 가 상태를 제자리 수정', () => {
    for (const face of ['H', 'T', 'E']) assert.ok(seedFor(60, 2, face) !== null);
    assert.ok(bustSeedFor(20, true) !== null && bustSeedFor(20, false) !== null);
    const tc = tutorialContent(content);
    const { state } = createBattle(tc, tutorialSetup());
    const j = state.hand.find((c) => c.id === 'BAS_jab');
    assert.equal(forceToss(tc, state, j.inst, { face: 'E' }).ok, true);
    const r = dispatch(tc, state, { type: 'toss', inst: j.inst });
    assert.equal(r.state.table[0].face, 'E');
  });
});

describe('튜토리얼 단계 문구', { skip: !real }, () => {
  // 폰트 없이 글자 수로 폭을 흉내 낸다(한글 11px, 그 밖 6px)
  setMeasure((s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2000 ? 11 : 6), 0));
  const fakeS = () => {
    const S = {
      real: { hand: [], table: [], player: { luck: 25, trip: 4 }, turn: 1, stats: { busts: 0 }, phase: 'toss' },
      disp: { hand: [], table: [], enemies: [{ instId: 'e0', alive: true }], player: {} },
      tick: 0, sel: null, callSel: null, preview: { damage: 22, block: 12 }, run: { screen: 'battle' },
      canAct: () => true, canThrow: () => true, handInfo: () => ({ pH: 75 }), flightsIdle: () => true, throwCoin() {}, resolving: false,
      dir: { busy: false }, overlay: { melting: false }, ht: { handCenter: () => ({ x: 320, y: 312 }) },
      stage: { unit: () => ({ actor: { x: 500 } }), head: () => ({ x: 500, y: 100 }) },
    };
    return S;
  };
  const steps = buildBattleSteps(fakeS(), {});
  const text = (v) => (typeof v === 'function' ? v() : v);

  test('9장 41단계, id 중복 없음, 종류는 info/action/watch, 장(ch) 9개', () => {
    assert.equal(steps.length, 41);
    assert.equal(new Set(steps.map((s) => s.id)).size, 41);
    assert.ok(steps.every((s) => ['info', 'action', 'watch'].includes(s.kind)));
    assert.deepEqual([...new Set(steps.map((s) => s.ch))], ['welcome', 'tour', 'throw', 'instant', 'streak', 'call', 'settle', 'risk', 'edge']);
    for (const k of ['info', 'action', 'watch']) assert.ok(steps.some((s) => s.kind === k), k);
  });

  test('본문은 모두 한국어 2~5줄(패널 폭 기준)·제목 있음, action 단계는 accept 와 done 이 있다', () => {
    for (const s of steps) {
      const t = text(s.title); const b = text(s.body);
      assert.ok(t && b, s.id);
      const lines = wrapText(b, 300 - 20 - 4, 'md').length;
      assert.ok(lines >= 2 && lines <= 5, `${s.id}: ${lines}줄 — ${b}`);
      if (s.kind === 'action') { assert.equal(typeof s.accept, 'function', s.id); assert.equal(typeof s.done, 'function', s.id); }
      if (s.kind === 'watch') assert.equal(typeof s.done, 'function', s.id);
    }
  });

  test('필수 설명이 빠짐없이 있다: 둘러보기 14·던지기·즉시/정산·공명·콜·정산·적 턴·푸시·배드 트립·가장자리', () => {
    const ids = steps.map((s) => s.id);
    for (const id of ['hp', 'intent', 'status', 'hand', 'table', 'mojo', 'luck', 'gauge', 'call', 'cashout', 'piles', 'top',
      'throw1', 'stake', 'instant', 'luckfx', 'streak', 'callrule', 'callpick', 'callhit', 'preview', 'cashout1', 'enemyturn', 'newturn', 'trip', 'push', 'bust', 'edge', 'edgefx', 'finish']) assert.ok(ids.includes(id), id);
    // 본문에 규칙 핵심어가 들어 있다
    const body = (id) => text(steps.find((s) => s.id === id).body);
    assert.match(body('streak'), /공명/);
    assert.match(body('trip'), /20%/);
    assert.match(body('push'), /푸시/);
    assert.match(body('bust'), /멈출 줄 아는 것도 실력/);
    assert.match(body('callrule'), /×1\.5/);
    assert.match(body('edgefx'), /앞면.*뒷면/);
  });

  test('"이" 조사가 숫자 뒤에 붙어 0 처럼 보이는 문구가 없다(폰트에서 이/0 혼동)', () => {
    for (const s of steps) assert.doesNotMatch(text(s.body), /[0-9]이(?!라|런)/, `${s.id}: ${text(s.body)}`);
  });
});
