// FX37 · 보상 유물 "받지 않기"(skipRelic): 자동 유물은 보류 후 받기/거절, 선택형·해제형 거절, 골드·통계·복원·RNG 흐름.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2, loadRawV2 } from '../../helpers/c1_v2.js';
import { gainRelic } from '../../../src/shared/v2/run.js';

const C = contentV2();
const K = C.constants;

function newRun(seed = 8, { relics = [] } = {}) {
  let { run } = V.createRun(C, { seed, speciesId: 'SP_glim', dose: 0 });
  for (const id of relics) run = gainRelic(C, run, id).run;
  return structuredClone(run);
}
const step = (run, action) => {
  const res = V.dispatchRun(C, run, action);
  assert.ok(!res.events.some((e) => e.t === 'rejected'), `거부됨: ${JSON.stringify(res.events)}`);
  return res;
};
const rejected = (run, action) => V.dispatchRun(C, run, action).events.find((e) => e.t === 'rejected')?.reason;
const has = (run, type) => V.legalRunActions(C, run).some((a) => a.type === type);

describe('FX37 · 상수·등록', () => {
  test('RELIC_SKIP_GOLD 기본은 코인 건너뛰기(SKIP_GOLD)와 같다', () => {
    assert.equal(K.RELIC_SKIP_GOLD, K.SKIP_GOLD);
  });
  test('skipRelic 은 reward 화면에서만 허용', () => {
    const run = newRun();
    assert.equal(rejected(run, { type: 'skipRelic' }), 'wrongScreen');
  });
});

describe('FX37 · 자동 유물(정예)', () => {
  test('보상이 열려도 유물은 보류: run.relics 에 없고, takeRelic/skipRelic 이 합법', () => {
    const rw = V.debugReward(C, newRun(8), 'elite').run;
    assert.equal(rw.reward.relicAuto, true);
    assert.equal(rw.reward.taken.relic, false);
    assert.ok(!rw.relics.includes(rw.reward.relics[0]));
    assert.ok(has(rw, 'takeRelic') && has(rw, 'skipRelic'));
  });
  test('takeRelic: 유물 획득, 이후 skipRelic·takeRelic 은 alreadyTaken', () => {
    const rw = V.debugReward(C, newRun(8), 'elite').run;
    const id = rw.reward.relics[0];
    const res = step(rw, { type: 'takeRelic', index: 0 });
    assert.ok(res.run.relics.includes(id));
    assert.ok(res.events.some((e) => e.t === 'relicGained' && e.id === id));
    assert.equal(rejected(res.run, { type: 'skipRelic' }), 'alreadyTaken');
    assert.equal(rejected(res.run, { type: 'takeRelic', index: 0 }), 'alreadyTaken');
    assert.ok(!has(res.run, 'skipRelic'));
  });
  test('skipRelic: 유물 미획득·별빛 조각 +RELIC_SKIP_GOLD·relicSkipped 이벤트, 이후 takeRelic 거부', () => {
    const rw = V.debugReward(C, newRun(8), 'elite').run;
    const id = rw.reward.relics[0];
    const res = step(rw, { type: 'skipRelic' });
    assert.ok(!res.run.relics.includes(id));
    assert.equal(res.run.gold, rw.gold + K.RELIC_SKIP_GOLD);
    assert.ok(res.run.reward.taken.relic);
    const ev = res.events.find((e) => e.t === 'relicSkipped');
    assert.deepEqual({ from: ev.from, auto: ev.auto, ids: ev.ids }, { from: 'reward', auto: true, ids: [id] });
    assert.ok(!res.events.some((e) => e.t === 'relicGained'));
    assert.equal(rejected(res.run, { type: 'takeRelic', index: 0 }), 'alreadyTaken');
    assert.equal(rejected(res.run, { type: 'skipRelic' }), 'alreadyTaken');
  });
  test('RELIC_SKIP_GOLD 0 이면 별빛 조각 없이 닫힌다', () => {
    const raw = loadRawV2();
    raw.constants = { ...raw.constants, RELIC_SKIP_GOLD: 0 };
    const c0 = V.createContent(raw);
    assert.equal(c0.constants.RELIC_SKIP_GOLD, 0);
    const rw = V.debugReward(c0, newRun(8), 'elite').run;
    const res = V.dispatchRun(c0, rw, { type: 'skipRelic' });
    assert.equal(res.run.gold, rw.gold);
    assert.ok(res.run.reward.taken.relic);
    assert.ok(!res.events.some((e) => e.t === 'gold'));
  });
  test('이어하기: 보류 상태 보상을 직렬화→복원해도 같은 합법 행동, 같은 결과', () => {
    const rw = V.debugReward(C, newRun(8), 'elite').run;
    const back = V.restoreRun(C, JSON.parse(JSON.stringify(V.serializeRun(rw))));
    const run = back.run ?? back;
    assert.deepEqual(V.legalRunActions(C, run), V.legalRunActions(C, rw));
    assert.deepEqual(step(run, { type: 'skipRelic' }).run, step(rw, { type: 'skipRelic' }).run);
    assert.deepEqual(step(run, { type: 'takeRelic', index: 0 }).run, step(rw, { type: 'takeRelic', index: 0 }).run);
  });
});

describe('FX37 · 선택형(보스)·해제형', () => {
  test('보스 3택: skipRelic 으로 아무것도 받지 않고 닫는다', () => {
    const rw = V.debugReward(C, newRun(8), 'boss').run;
    assert.equal(rw.reward.relicAuto, false);
    assert.ok(rw.reward.relics.length > 0);
    const res = step(rw, { type: 'skipRelic' });
    assert.deepEqual(res.run.relics, rw.relics);
    assert.equal(res.run.gold, rw.gold + K.RELIC_SKIP_GOLD);
    const ev = res.events.find((e) => e.t === 'relicSkipped');
    assert.equal(ev.auto, false);
    assert.deepEqual(ev.ids, rw.reward.relics);
    assert.equal(rejected(res.run, { type: 'takeRelic', index: 0 }), 'alreadyTaken');
  });
  test('보스 해제형(저주 유물 보유): 해제 없이 닫기도 가능, 저주 유물은 그대로', () => {
    const rw = V.debugReward(C, newRun(8, { relics: ['REL_lead_boots'] }), 'boss').run;
    assert.ok(rw.reward.release.length);
    const res = step(rw, { type: 'skipRelic' });
    assert.ok(res.run.relics.includes('REL_lead_boots'));
    assert.equal(rejected(res.run, { type: 'releaseRelic', relicId: 'REL_lead_boots' }), 'alreadyTaken');
  });
  test('일반 전투 보상(유물 없음)에서는 skipRelic 이 합법 목록에도 없고 거부', () => {
    const rw = V.debugReward(C, newRun(8), 'normal').run;
    assert.ok(!has(rw, 'skipRelic'));
    assert.equal(rejected(rw, { type: 'skipRelic' }), 'alreadyTaken');
  });
  test('선택형을 받은 뒤에는 skipRelic 거부', () => {
    const rw = V.debugReward(C, newRun(8), 'boss').run;
    const res = step(rw, { type: 'takeRelic', index: 0 });
    assert.equal(rejected(res.run, { type: 'skipRelic' }), 'alreadyTaken');
  });
});

describe('FX37 · 결정성', () => {
  test('받은 경우와 거절한 경우의 RNG 스트림이 같다(픽업 효과가 RNG 를 쓰는 유물 제외)', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rw = V.debugReward(C, newRun(seed), 'elite').run;
      const took = step(rw, { type: 'takeRelic', index: 0 }).run;
      const skipped = step(rw, { type: 'skipRelic' }).run;
      if (JSON.stringify(took.rng) !== JSON.stringify(skipped.rng)) {
        const relic = C.getRelic(rw.reward.relics[0]);
        assert.ok((relic.triggers ?? []).some((t) => t.on === 'pickup'), `seed ${seed}: 픽업 없는 유물인데 RNG 가 갈라짐`);
      }
    }
  });
});

describe('FX37 · 퍼저', () => {
  test('무작위 합법 행동: skipRelic 이 섞여도 거부·예외 0', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let run = newRun(seed);
      let x = seed * 7919;
      const rnd = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
      for (let i = 0; i < 400 && !['result', 'ended'].includes(run.screen); i++) {
        if (run.screen === 'map' && i % 5 === 0) {
          const kind = i % 10 === 0 ? 'boss' : 'elite';
          const forced = V.debugReward(C, run, kind).run;
          if (forced.screen === 'reward') run = forced;
        }
        const acts = V.legalRunActions(C, run);
        if (!acts.length) break;
        const skips = acts.filter((a) => a.type === 'skipRelic');
        const a = skips.length && rnd(2) ? skips[0] : acts[rnd(acts.length)];
        const res = V.dispatchRun(C, run, a);
        assert.ok(!res.events.some((e) => e.t === 'rejected'), `seed ${seed}: ${JSON.stringify(a)} 거부 ${JSON.stringify(res.events)}`);
        run = res.run;
      }
    }
  });
});
