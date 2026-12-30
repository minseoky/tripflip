// Rules v2 — rulesVersion 디스패처(src/shared/rules.js): 1/2 디스패치, v1 런은 v2 도입 후에도 v1 엔진으로 끝까지,
// 스냅샷 복원(V23·V24), 세이브·일일 도전의 rulesVersion 규칙, v2 RunState 차이, v1 호환 통계 별칭.
// 근거: REDESIGN_V2 §9.1(단계 2: 새 런 v2, 진행 중 v1 런은 v1 로 끝까지)·§9.2(rulesVersion·롤백·일일)·§4.11(점수)·부록 B V23·V24.
// 계약: API_CONTRACT_V2 §12·§13, 결정 D13.
// v1 기존 테스트 파일(test/shared/*.test.js)이 무수정으로 통과하는지는 이 파일이 아니라 `npm test` 로 확인한다(TEST_PLAN_V2 체크리스트).
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureRaw, makeRunOptions, hashState, assertRejected } from '../../helpers/index.js';
import { loadV2, loadRules, v2Raw, seededPicker } from '../../helpers/v2.js';
import * as v1run from '../../../src/shared/run.js';
import { createSave, withRun, validateSave } from '../../../src/shared/save.js';
import { dailySetup as v1DailySetup } from '../../../src/shared/daily.js';
import { RUN_STATS as V1_RUN_STATS } from '../../../src/shared/constants.js';

let R;
let V;
let rc; // createRulesContent(fixtureRaw()) — v1 픽스처 + 메모리 이전 v2
let rcHand; // v1 픽스처 + 손으로 쓴 v2 콘텐츠
describe('Rules v2 · run_dispatch(rulesVersion)', () => {
  before(async () => {
    R = await loadRules();
    V = await loadV2();
    rc = R.createRulesContent(fixtureRaw());
    rcHand = { v1: rc.v1, v2: V.createContent(v2Raw()) };
  });

  const v2Opts = (o = {}) => ({ seed: 4242, speciesId: 'SP_glim', dose: 0, daily: null, unlocks: { coins: [], relics: [] }, rulesVersion: 2, ...o });

  describe('§13.1 상수·버전 판정', () => {
    test('RULES_VERSIONS [1,2], DEFAULT_RULES_VERSION ∈ {1,2}', () => {
      assert.deepEqual([...R.RULES_VERSIONS], [1, 2]);
      assert.ok([1, 2].includes(R.DEFAULT_RULES_VERSION));
    });
    test('rulesVersionOf: 키 없음 → 1, 1/2 그대로, 그 밖 → BAD_STATE', () => {
      assert.equal(R.rulesVersionOf({}), 1);
      assert.equal(R.rulesVersionOf({ rulesVersion: 1 }), 1);
      assert.equal(R.rulesVersionOf({ rulesVersion: 2 }), 2);
      assert.throws(() => R.rulesVersionOf({ rulesVersion: 3 }), { code: 'BAD_STATE' });
      assert.throws(() => R.rulesVersionOf({ rulesVersion: '2' }), { code: 'BAD_STATE' });
    });
    test('engineFor(1) 은 v1 run.js 의 같은 함수 객체, engineFor(2) 는 v2, 그 밖 BAD_ARG', () => {
      const e1 = R.engineFor(1);
      for (const k of ['createRun', 'dispatchRun', 'legalRunActions', 'summarizeRun', 'serializeRun', 'restoreRun', 'validateRunSnapshot']) {
        assert.equal(e1[k], v1run[k], `engineFor(1).${k}`);
      }
      const e2 = R.engineFor(2);
      assert.equal(e2.createRun, V.createRun);
      assert.equal(e2.dispatchRun, V.dispatchRun);
      assert.throws(() => R.engineFor(3), { code: 'BAD_ARG' });
    });
    test('createRulesContent: v1·v2 콘텐츠와 이전 보고', () => {
      assert.ok(rc.v1 && typeof rc.v1.getCoin === 'function');
      assert.ok(rc.v2 && typeof rc.v2.getCoin === 'function');
      assert.ok(Array.isArray(rc.migration.manual));
      assert.ok(Array.isArray(rc.migration.warnings));
      assert.equal(rc.v2.getCoin('BAS_jab').faces.H.heat, 2);
    });
  });

  describe('§13.1 createRun 디스패치', () => {
    test('rulesVersion 1 → v1 createRun 결과 그대로(rulesVersion 키 추가 없음)', () => {
      const a = R.createRun(rc, { ...makeRunOptions(), rulesVersion: 1 });
      const b = v1run.createRun(rc.v1, makeRunOptions());
      assert.deepEqual(a, b);
      assert.ok(!('rulesVersion' in a.run));
      assert.equal(R.rulesVersionOf(a.run), 1);
    });
    test('rulesVersion 생략 → DEFAULT_RULES_VERSION', () => {
      const { run } = R.createRun(rc, makeRunOptions());
      assert.equal(R.rulesVersionOf(run), R.DEFAULT_RULES_VERSION);
    });
    test('rulesVersion 2 → v2 런(rulesVersion 2, v 1, v2 수정자·통계·nextCombat)', () => {
      const { run } = R.createRun(rcHand, v2Opts());
      assert.equal(run.rulesVersion, 2);
      assert.equal(run.v, 1);
      assert.equal(run.screen, 'map');
      assert.deepEqual(run.nextCombat, { playerStatus: {} });
      assert.deepEqual(Object.keys(run.stats).sort(), [...V.RUN_STATS].sort());
      for (const k of ['jackpots', 'maxHeat', 'bustChecks']) assert.ok(k in run.stats, k);
      for (const k of ['edges', 'maxTrip', 'calls', 'callHits', 'maxLuck', 'minLuck']) assert.ok(!(k in run.stats), `v1 통계 ${k}`);
      assert.deepEqual(Object.keys(run.modifiers).sort(), [...V.MODIFIER_KEYS].sort());
      assert.equal(run.modifiers.headsBonus, 10, '글림 headsBonus');
      assert.ok(!('luckBase' in run.modifiers));
    });
    test('v2 런에 v2 콘텐츠가 없으면 BAD_ARG', () => {
      assert.throws(() => R.createRun({ v1: rc.v1, v2: null }, v2Opts()), { code: 'BAD_ARG' });
    });
  });

  describe('V24 · §9.1 v1 런은 v2 도입 후에도 v1 엔진으로 끝까지', () => {
    test('무작위 합법 행동으로 v1 런을 끝까지: 매 걸음 rules.dispatchRun == v1 dispatchRun', () => {
      for (const seed of [1, 2, 3]) {
        let a = R.createRun(rc, { ...makeRunOptions({ seed }), rulesVersion: 1 }).run;
        let b = v1run.createRun(rc.v1, makeRunOptions({ seed })).run;
        const pick = seededPicker(seed);
        let steps = 0;
        while (b.screen !== 'over' && steps < 3000) {
          const legalA = R.legalRunActions(rc, a);
          const legalB = v1run.legalRunActions(rc.v1, b);
          assert.deepEqual(legalA, legalB);
          const action = pick.pick(legalB);
          const ra = R.dispatchRun(rc, a, action);
          const rb = v1run.dispatchRun(rc.v1, b, action);
          assert.deepEqual(ra, rb, `seed ${seed} step ${steps}`);
          a = ra.run;
          b = rb.run;
          assert.ok(!('rulesVersion' in a));
          steps++;
        }
        assert.equal(a.screen, 'over', `seed ${seed}: ${steps} 걸음 안에 끝나야 한다`);
        assert.deepEqual(R.summarizeRun(rc, a), v1run.summarizeRun(rc.v1, b));
      }
    });

    test('V24: rulesVersion 1(키 없음) 스냅샷 복원 → v1 엔진으로 진행, 결과 v1 과 동일', () => {
      let run = R.createRun(rc, { ...makeRunOptions(), rulesVersion: 1 }).run;
      run = R.dispatchRun(rc, run, { type: 'selectNode', node: run.map.start[0] }).run;
      const snap = R.serializeRun(run);
      assert.equal(snap, v1run.serializeRun(run));
      const restored = R.restoreRun(rc, snap);
      assert.deepEqual(restored, v1run.restoreRun(rc.v1, snap));
      assert.deepEqual(R.validateRunSnapshot(rc, snap), v1run.validateRunSnapshot(rc.v1, snap));
      const action = v1run.legalRunActions(rc.v1, restored)[0];
      assert.deepEqual(R.dispatchRun(rc, restored, action), v1run.dispatchRun(rc.v1, restored, action));
      assert.ok('mojo' in restored.battle.player, 'v1 전투 상태');
    });
  });

  describe('v2 런 — 디스패치·스냅샷(V23)', () => {
    test('v2 런의 전투는 v2 엔진(heat 있음, mojo 없음)', () => {
      let { run } = R.createRun(rcHand, v2Opts());
      run = R.dispatchRun(rcHand, run, { type: 'selectNode', node: run.map.start[0] }).run;
      assert.equal(run.screen, 'battle');
      assert.equal(run.battle.rulesVersion, 2);
      assert.ok('heat' in run.battle.player);
      assert.ok(!('mojo' in run.battle.player));
      const legal = R.legalRunActions(rcHand, run);
      assert.ok(legal.every((a) => a.type !== 'battle' || !('call' in a.action)));
      assert.ok(legal.some((a) => a.type === 'battle' && a.action.type === 'cashout'));
    });

    test('V23: v2 스냅샷 저장 → 복원 → 같은 입력 → 상태 해시 동일', () => {
      let { run } = R.createRun(rcHand, v2Opts());
      run = R.dispatchRun(rcHand, run, { type: 'selectNode', node: run.map.start[0] }).run;
      const snap = R.serializeRun(run);
      const restored = R.restoreRun(rcHand, snap);
      assert.equal(restored.rulesVersion, 2);
      assert.deepEqual(R.validateRunSnapshot(rcHand, snap).ok, true);
      const play = (r0) => {
        let r = r0;
        const pick = seededPicker(31);
        for (let i = 0; i < 25 && r.screen !== 'over'; i++) r = R.dispatchRun(rcHand, r, pick.pick(R.legalRunActions(rcHand, r))).run;
        return r;
      };
      assert.equal(hashState(play(run)), hashState(play(restored)));
    });

    test('v2 에서 삭제된 런 행동(restMerge·buyMerge·buyReforge) → unknownAction', () => {
      const { run } = R.createRun(rcHand, v2Opts());
      for (const type of ['restMerge', 'buyMerge', 'buyReforge']) {
        assertRejected(R.dispatchRun(rcHand, run, { type, a: 'k1', b: 'k2', inst: 'k1', face: 'H' }), run, 'unknownAction');
      }
    });

    test('summarizeRun(v2): v1 RUN_STATS 키 전부 존재(호환 별칭 edges = jackpots, maxTrip = maxHeat), 점수 jackpots×25 · maxHeat×10', () => {
      const { run } = R.createRun(rcHand, v2Opts());
      const x = structuredClone(run);
      x.stats.jackpots = 3;
      x.stats.maxHeat = 7;
      const sum = R.summarizeRun(rcHand, x);
      for (const k of V1_RUN_STATS) assert.ok(k in sum.stats, `stats.${k}`);
      assert.equal(sum.stats.edges, 3);
      assert.equal(sum.stats.maxTrip, 7);
      assert.equal(sum.stats.calls, 0);
      assert.equal(sum.score.parts.jackpots, 75);
      assert.equal(sum.score.parts.heat, 70);
    });

    test('computeScore(v2): parts 와 total', () => {
      const s = V.computeScore({ kills: 10, hp: 50, gold: 100, jackpots: 2, maxHeat: 6, victory: true, timeSec: 1800, dose: 2 });
      assert.deepEqual(
        [s.parts.kills, s.parts.hp, s.parts.gold, s.parts.jackpots, s.parts.heat, s.parts.time],
        [100, 100, 50, 50, 60, 90],
      );
      assert.equal(s.base, 450);
      assert.equal(s.total, 540);
    });
  });

  describe('§13.2 세이브 · §13.3 일일 도전', () => {
    test('v1 validateSave 는 rulesVersion 2 런 스냅샷을 허용한다(블롭 version 은 SAVE1 부터 2)', () => {
      const { run } = R.createRun(rcHand, v2Opts());
      const save = withRun(createSave({ nick: '시험', now: 1 }), run, 2);
      const v = validateSave(save);
      assert.equal(v.ok, true, JSON.stringify(v.errors));
      assert.equal(save.version, 2);
      assert.equal(save.run.rulesVersion, 2);
    });

    test('dailyRulesVersion: v2From 이전 1, 당일·이후 2, null 이면 항상 1', () => {
      assert.equal(R.dailyRulesVersion('2027-01-09', { v2From: '2027-01-10' }), 1);
      assert.equal(R.dailyRulesVersion('2027-01-10', { v2From: '2027-01-10' }), 2);
      assert.equal(R.dailyRulesVersion('2027-03-01', { v2From: '2027-01-10' }), 2);
      assert.equal(R.dailyRulesVersion('2099-12-31', { v2From: null }), 1);
      assert.ok(R.DAILY_V2_FROM === null || /^\d{4}-\d{2}-\d{2}$/.test(R.DAILY_V2_FROM));
    });

    test('dailySetup: v1 dailySetup + rulesVersion, 같은 날 같은 결과', () => {
      const a = R.dailySetup(rc, '2027-02-01', { v2From: '2027-01-10' });
      const b = R.dailySetup(rc, '2027-02-01', { v2From: '2027-01-10' });
      assert.deepEqual(a, b);
      assert.deepEqual({ ...a, rulesVersion: undefined }, { ...v1DailySetup(rc.v1, '2027-02-01'), rulesVersion: undefined });
      assert.equal(a.rulesVersion, 2);
      assert.equal(R.dailySetup(rc, '2027-01-01', { v2From: '2027-01-10' }).rulesVersion, 1);
    });
  });
});
