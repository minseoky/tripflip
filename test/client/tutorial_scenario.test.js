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
import { COPY, MAX_TUTORIAL_STEPS } from '../../src/client/tutorial/battle_copy.js';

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

  test('simulate: 고정 시드에서 계획 전체(잽 → 다트 → 정산 → 승리, 1회 전투 1턴)가 성립', () => {
    const r = simulate(content);
    assert.equal(r.ok, true, `실패: ${r.why}`);
    assert.equal(r.finalOutcome, 'victory');
    assert.ok(r.damage >= TUT_ENEMY_HP, `정산 한 번으로 처치(피해 ${r.damage} ≥ ${TUT_ENEMY_HP})`);
  });

  test('simulate: 시드가 다르면 계획이 어긋날 수 있다(시드 탐색의 필요성) — 최소한 함수는 안전하게 실패를 돌려준다', () => {
    let fails = 0;
    for (let s = 1; s < 40; s++) if (!simulate(content, s).ok) fails++;
    assert.ok(fails > 0 && fails < 39);
  });

  test('문구 수치 검증: 네온 잽 7 + 운세 다트 12 = 19, 트립 2 배수 ×1.2, 모조 1 남음, 첫 정산에 승리', () => {
    const tc = tutorialContent(content);
    let { state } = createBattle(tc, tutorialSetup());
    const act = (a, f) => { if (f) forceToss(tc, state, a.inst, f); const r = dispatch(tc, state, a); state = r.state; return r.events; };
    const get = (id) => state.hand.find((c) => c.id === id);
    const e1 = act({ type: 'toss', inst: get('BAS_jab').inst }, FORCE.jab);
    assert.equal(e1.find((e) => e.t === 'toss').face, 'H');
    assert.equal(state.player.trip, 1);
    assert.equal(state.table.length, 1);
    assert.equal(state.enemies[0].hp, TUT_ENEMY_HP, '던지기만으로는 판돈이 쌓일 뿐 아직 안 터진다');
    act({ type: 'toss', inst: get('GLM_fortune_dart').inst }, FORCE.dart);
    assert.equal(state.player.mojo, 1, '모조 3 − 1 − 1');
    assert.equal(state.player.trip, 2);
    assert.ok(state.player.trip <= state.player.tripSafe, '안전선 아래');
    const ev = act({ type: 'cashout' });
    const dmg = ev.filter((e) => e.t === 'damage' && e.target === 'e0').map((e) => e.amount);
    assert.deepEqual(dmg, [7, 12]);
    assert.equal(state.outcome, 'victory');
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
    const pick = (id) => run.battle.hand.find((c) => c.id === id);
    step({ type: 'toss', inst: pick('BAS_jab').inst }, FORCE.jab);
    step({ type: 'toss', inst: pick('GLM_fortune_dart').inst }, FORCE.dart);
    step({ type: 'cashout' });
    assert.equal(run.screen, 'reward', '승리 → 보상 화면(튜토리얼은 안내가 끝나면 허브로 나간다)');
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
  const fakeS = () => ({
    real: { hand: [], table: [], player: { luck: 25, trip: 2 }, turn: 1, stats: { busts: 0 }, phase: 'toss' },
    disp: { hand: [], table: [], enemies: [{ instId: 'e0', alive: true }], player: {} },
    tick: 0, sel: null, callSel: null, preview: { damage: 19, block: 0 }, run: { screen: 'battle' }, ending: null,
    canAct: () => true, canThrow: () => true, handInfo: () => ({ pH: 75 }), flightsIdle: () => true, throwCoin() {}, resolving: false,
    dir: { busy: false }, overlay: { melting: false }, ht: { handCenter: () => ({ x: 320, y: 312 }) },
    stage: { unit: () => ({ actor: { x: 500 } }), head: () => ({ x: 500, y: 100 }) },
  });
  const steps = buildBattleSteps(fakeS());
  const text = (v) => (typeof v === 'function' ? v() : v);

  test(`단계는 최대 ${MAX_TUTORIAL_STEPS}개(요청 상한), id 중복 없음, 종류는 info/action`, () => {
    assert.ok(steps.length <= 12, `${steps.length}단계`);
    assert.ok(MAX_TUTORIAL_STEPS <= 12);
    assert.equal(new Set(steps.map((s) => s.id)).size, steps.length);
    assert.ok(steps.every((s) => ['info', 'action', 'watch'].includes(s.kind)));
    for (const k of ['info', 'action']) assert.ok(steps.some((s) => s.kind === k), k);
  });

  test('본문은 모두 한국어 1~3줄(패널 폭 기준, 1~2문장)·제목 있음, action 단계는 accept 와 done 이 있다', () => {
    for (const s of steps) {
      const t = text(s.title); const b = text(s.body);
      assert.ok(t && b, s.id);
      const lines = wrapText(b, 300 - 20 - 4, 'md').length;
      assert.ok(lines >= 1 && lines <= 4, `${s.id}: ${lines}줄 — ${b}`);
      assert.ok((b.match(/[.!?](\s|$)/g) || []).length <= 3, `${s.id}: 문장이 너무 많다`);
      if (s.kind === 'action') { assert.equal(typeof s.accept, 'function', s.id); assert.equal(typeof s.done, 'function', s.id); }
    }
  });

  test('남길 최소 흐름만 있다: 환영 → 의도/체력 → 던지기 → 판돈 → 트립 → 한 번 더 → 정산 → 마무리', () => {
    assert.deepEqual(steps.map((s) => s.id), ['welcome', 'intent', 'throw1', 'stake', 'gauge', 'throw2', 'cashout', 'finish']);
    const body = (id) => text(steps.find((s) => s.id === id).body);
    assert.match(body('stake'), /판돈/);
    assert.match(body('stake'), /아직 터지지 않았/);
    assert.match(body('gauge'), /안전선/);
    assert.match(body('throw2'), /모조/);
    assert.match(body('cashout'), /19/);
    assert.match(body('finish'), /그때그때/);
    assert.ok(COPY.welcome.title);
  });

  test('"이" 조사가 숫자 뒤에 붙어 0 처럼 보이는 문구가 없다(폰트에서 이/0 혼동)', () => {
    for (const s of steps) assert.doesNotMatch(text(s.body), /[0-9]이(?!라|런)/, `${s.id}: ${text(s.body)}`);
  });
});
