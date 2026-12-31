// D4 · 직업 코인 분류·태그 기반 등장 보정(F6 docs/JOB_COINS_V2.md §5.4 계약 예시 E1~E6 + 불변식 ①~⑪).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { createRng } from '../../../src/shared/rng.js';
import { rollCoinChoices } from '../../../src/shared/events.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { STRAT_TAGS, JOB_BIAS, tagShare, coinBias, pickBiased } from '../../../src/shared/v2/jobbias.js';

const spec = JSON.parse(readFileSync(new URL('../../../data/v2/job_spec.json', import.meta.url), 'utf8'));
const RAW = loadRawV2();
const withBias = (over) => V.createContent({ ...structuredClone(RAW), tuning: { jobBias: over } });
const C = V.createContent(RAW);
const OFF = withBias({ enabled: false });
const run = (pouch, speciesId, act) => ({ speciesId, act, pouch: { cards: pouch.map((id, i) => ({ inst: `c${i}`, id })) } });
const ex = Object.fromEntries(spec.bias.examples.map((e) => [e.id, e]));
const E1POUCH = ex.E1.pouch;
const near = (a, b, eps = 0.0006) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

describe('D4 · 계약 예시 E1~E5 (점유율·지배·덜 쓰는 직업군·가중치)', () => {
  for (const id of ['E1', 'E2', 'E3', 'E4', 'E5']) {
    test(`${id} ${ex[id].title}`, () => {
      const e = ex[id];
      const r = run(e.pouch ?? E1POUCH, e.speciesId, e.act);
      const b = coinBias(C, r);
      assert.equal(b.k, e.k);
      if (e.share) {
        for (const t of STRAT_TAGS) near(b.share[t], e.share[t]);
        assert.equal(b.dominant, e.dominant);
        assert.equal(b.under, e.under);
      }
      for (const c of e.cands) {
        near(b.S(c.id), c.S);
        near(b.mult(c.id), c.m);
        assert.equal(b.weight(c.id), c.weight, `${c.id} 가중치`);
      }
    });
  }
  test('E1 등장 확률(후보 3장 중) 0.401 / 0.308 / 0.291', () => {
    const b = coinBias(C, run(E1POUCH, 'SP_moog', 2));
    const ws = ex.E1.cands.map((c) => b.weight(c.id));
    const sum = ws.reduce((a, x) => a + x, 0);
    ex.E1.cands.forEach((c, i) => near(ws[i] / sum, c.pShown, 0.001));
  });
  test('E4 자유 슬롯: 앞 슬롯이 전부 지배 태그면 비지배 후보에서만 고른다(난수 1개)', () => {
    const r = run(ex.E4.pouch, 'SP_carapace', 3);
    const b = coinBias(C, r);
    const pool = C.rewardCoinPool({ speciesId: 'SP_carapace' }).common;
    const dom = (id) => C.getCoin(id).strat[0] === 'block';
    assert.ok(pool.some(dom) && pool.some((id) => !dom(id)));
    const prev = pool.filter(dom).slice(0, 2);
    for (let s = 1; s <= 200; s++) {
      const g = createRng(s);
      const id = pickBiased(g, pool, b, { free: true, prev });
      assert.ok(!dom(id), id);
      const g2 = createRng(s);
      g2.next();
      assert.equal(g.getState(), g2.getState(), '난수 1개');
    }
    // 앞 슬롯에 비지배가 섞였으면 보정 없는 균등 = g.pick
    for (let s = 1; s <= 50; s++) {
      assert.equal(pickBiased(createRng(s), pool, b, { free: true, prev: [pool.find((i) => !dom(i))] }), createRng(s).pick(pool));
    }
  });
  test('E6 같은 시드·같은 덱 → 같은 보상, structuredClone 복원 뒤에도 같다', () => {
    const base = run(E1POUCH, 'SP_moog', 2);
    base.unlocks = { coins: [] };
    base.modifiers = { rarityDelta: {} };
    const roll = (r) => { const g = createRng(777); return rollCoinChoices(C, r, g, 3, C.constants.RARITY_WEIGHTS.normal, coinBias(C, r)); };
    const a = roll(base);
    assert.equal(a.length, 3);
    assert.deepEqual(roll(base), a);
    assert.deepEqual(roll(structuredClone(JSON.parse(JSON.stringify(base)))), a);
  });
});

describe('D4 · 불변식', () => {
  const decks = [
    [E1POUCH, 'SP_moog'], [ex.E4.pouch, 'SP_carapace'], [ex.E5.pouch, 'SP_null'], [ex.E3.pouch, 'SP_glim'],
    [[], 'SP_echo'], [['CUR_lead_slug', 'CUR_lead_slug', 'CUR_hot_coal'], 'SP_zizi'],
  ];
  const ids = C.listCoins().map((c) => c.id);
  test('① LOW ≤ m ≤ HIGH(저주 등급 제외) ③ 덜 쓰는 직업군 태그 m ≥ 1 ④ 저주 등급 m = 1', () => {
    for (const [p, sp] of decks) for (const act of [1, 2, 3]) {
      const b = coinBias(C, run(p, sp, act));
      for (const id of ids) {
        const c = C.getCoin(id);
        const m = b.mult(id);
        if (c.rarity === 'curse') { assert.equal(m, 1, id); continue; }
        assert.ok(m >= JOB_BIAS.LOW - 1e-9 && m <= JOB_BIAS.HIGH + 1e-9, `${id} ${m}`);
        if (b.under && c.strat[0] === b.under) assert.ok(m >= 1, `${id} under`);
        assert.equal(b.weight(id), Math.round(1000 * m));
      }
    }
  });
  test('② 같은 덱에서 막1 의 |m−1| 은 막2 의 절반(하한 clamp 전 구간)', () => {
    const b1 = coinBias(C, run(E1POUCH, 'SP_moog', 1));
    const b2 = coinBias(C, run(E1POUCH, 'SP_moog', 2));
    for (const id of ['UNC_rally_cry', 'COM_snowball']) near(Math.abs(b1.mult(id) - 1), Math.abs(b2.mult(id) - 1) / 2, 0.0021); // 열기 쪽은 막2 가 HIGH 에 닿아 제외
  });
  test('빈 주머니는 전부 1/9 → m = 1, 지배·마커 없음', () => {
    const b = coinBias(C, run([], 'SP_glim', 2));
    for (const t of STRAT_TAGS) near(b.share[t], 1 / 9, 1e-9);
    assert.equal(b.dominant, null);
    assert.equal(b.weight('COM_pocket_sun'), 1000);
    assert.equal(b.mark('COM_pocket_sun'), false);
  });
  test('tagShare 는 합이 1, 보조 태그는 0.5 무게', () => {
    const s = tagShare(C, ['BAS_jab', 'BAS_penny']); // heat / streak+draw
    near(s.heat, 0.4, 1e-9);
    near(s.streak, 0.4, 1e-9);
    near(s.draw, 0.2, 1e-9);
    near(Object.values(s).reduce((a, x) => a + x, 0), 1, 1e-9);
  });
  test('마커: m ≥ markThreshold(1.15) 인 비저주 코인에만', () => {
    const b = coinBias(C, run(E1POUCH, 'SP_moog', 2));
    assert.equal(b.mark('MOG_fireworks'), true);
    assert.equal(b.mark('COM_snowball'), false);
    assert.equal(b.mark('CUR_lead_slug'), false);
  });
  test('⑨ enabled:false → 보정 없음(전부 1000, 마커 없음)', () => {
    const b = coinBias(OFF, run(E1POUCH, 'SP_moog', 2));
    assert.equal(b, null);
  });
  test('⑤⑥ 희귀도 열·난수 소비는 ON/OFF 동일, ⑨ OFF 는 기존 g.pick 과 같은 결과', () => {
    const base = run(E1POUCH, 'SP_moog', 2);
    base.unlocks = { coins: [] };
    base.modifiers = { rarityDelta: {} };
    const W = C.constants.RARITY_WEIGHTS.normal;
    let diff = 0;
    for (let s = 1; s <= 400; s++) {
      const gOn = createRng(s);
      const gOff = createRng(s);
      const on = rollCoinChoices(C, base, gOn, 3, W, coinBias(C, base));
      const off = rollCoinChoices(OFF, base, gOff, 3, W, coinBias(OFF, base));
      const ref = rollCoinChoices(C, base, createRng(s), 3, W);
      assert.deepEqual(off, ref, '⑨ OFF = 현행');
      assert.deepEqual(on.map((i) => C.getCoin(i).rarity), off.map((i) => C.getCoin(i).rarity), '⑤');
      assert.equal(gOn.getState(), gOff.getState(), '⑥');
      if (on.join() !== off.join()) diff += 1;
    }
    assert.ok(diff > 20, '보정이 실제로 결과를 바꾼다');
  });
  test('⑦ 지배 태그가 있으면 묶음에 비지배 코인 ≥ 1 (5000 묶음)', () => {
    const base = run(ex.E4.pouch, 'SP_carapace', 3);
    base.unlocks = { coins: [] };
    base.modifiers = { rarityDelta: {} };
    const b = coinBias(C, base);
    assert.equal(b.dominant, 'block');
    for (let s = 1; s <= 5000; s++) {
      const out = rollCoinChoices(C, base, createRng(s), 3, C.constants.RARITY_WEIGHTS.normal, b);
      assert.ok(out.some((id) => C.getCoin(id).strat[0] !== 'block'), `seed ${s}: ${out}`);
    }
  });
  test('저주·기본 등급은 후보 풀에 없다', () => {
    const pool = C.rewardCoinPool({ speciesId: 'SP_null' });
    for (const k of Object.keys(pool)) assert.ok(pool[k].every((id) => !['curse', 'basic'].includes(C.getCoin(id).rarity)));
  });
  test('S8 퍼저: 주머니 0~40장 무작위·막 1~3·6종족 — 범위·합>0·예외 없음·슬롯당 난수 2', () => {
    const g = createRng(2024);
    const sps = C.listSpecies().map((s) => s.id);
    for (let n = 0; n < 600; n++) {
      const sp = sps[n % 6];
      const size = g.int(0, 40);
      const p = Array.from({ length: size }, () => ids[g.int(0, ids.length - 1)]);
      const r = run(p, sp, 1 + (n % 3));
      r.unlocks = { coins: [] };
      r.modifiers = { rarityDelta: {} };
      const b = coinBias(C, r);
      let total = 0;
      for (const id of ids) { const m = b.mult(id); assert.ok(m >= 0.85 - 1e-9 && m <= 1.35 + 1e-9 || C.getCoin(id).rarity === 'curse'); total += b.weight(id); }
      assert.ok(total > 0);
      const a = createRng(n + 1);
      const z = createRng(n + 1);
      rollCoinChoices(C, r, a, 3, C.constants.RARITY_WEIGHTS.normal, b);
      for (let i = 0; i < 6; i++) z.next();
      assert.equal(a.getState(), z.getState());
    }
  });
});

describe('D4 · 런 통합(보상·상점·이벤트)', () => {
  const newRun = (content, seed, sp = 'SP_moog') => V.createRun(content, { seed, speciesId: sp, dose: 0 }).run;
  test('보상은 coinMarks(boolean[]) 를 같은 길이로 저장하고 복원 뒤에도 같다', () => {
    const r = V.debugReward(C, newRun(C, 5), 'normal').run;
    assert.equal(r.reward.coinMarks.length, r.reward.coins.length);
    assert.ok(r.reward.coinMarks.every((x) => typeof x === 'boolean'));
    const back = V.restoreRun(C, V.serializeRun(r));
    assert.deepEqual(back.reward.coinMarks, r.reward.coinMarks);
    assert.deepEqual(back.reward.coins, r.reward.coins);
  });
  test('같은 시드 → 같은 보상', () => {
    const a = V.debugReward(C, newRun(C, 9), 'elite').run.reward;
    const b = V.debugReward(C, newRun(C, 9), 'elite').run.reward;
    assert.deepEqual(a, b);
  });
  test('OFF 는 마커 없음·ON 과 희귀도 열 동일·이후 난수(소모품) 동일', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const on = V.debugReward(C, newRun(C, seed), 'normal').run;
      const off = V.debugReward(OFF, newRun(OFF, seed), 'normal').run;
      assert.ok((off.reward.coinMarks ?? []).every((x) => !x));
      assert.deepEqual(on.reward.coins.map((i) => C.getCoin(i).rarity), off.reward.coins.map((i) => C.getCoin(i).rarity));
      assert.equal(on.rng.rewards, off.rng.rewards, '보상 스트림 소비 동일');
      assert.equal(on.reward.item, off.reward.item);
      assert.equal(on.reward.gold, off.reward.gold);
    }
  });
  test('상점 코인 칸은 mark(boolean) 을 갖고 일반 3 · 고급 1 · 희귀 1 구성은 그대로', () => {
    let r = newRun(C, 3);
    r = structuredClone(r);
    const node = r.map.nodes.find((n) => !n.visited && n.type !== 'boss');
    node.type = 'shop';
    r.map.start = [node.id];
    r.nodeId = null;
    const res = V.dispatchRun(C, r, { type: 'selectNode', node: node.id });
    const shop = res.run.shop;
    assert.equal(shop.coins.length, 5);
    assert.ok(shop.coins.every((c) => typeof c.mark === 'boolean'));
    assert.deepEqual(shop.coins.map((c) => C.getCoin(c.id).rarity), ['common', 'common', 'common', 'uncommon', 'rare']);
  });
});

const hasAttack = (list) => (list ?? []).some((e) => (e.op === 'damage' && (e.target ?? 'enemy') !== 'player')
  || (e.op === 'if' && (hasAttack(e.then) || hasAttack(e.else))) || (e.op === 'repeat' && hasAttack(e.effects)));

describe('D4 · 데이터 스키마(strat·job·jobClass·직업군)', () => {
  const coins = C.listCoins();
  const NAMES = Object.fromEntries(coins.map((c) => [c.id, c.name]));
  test('전 코인에 strat 1~2개(STRAT_TAGS 안, 중복 없음) — 186장', () => {
    assert.equal(coins.length, 186);
    for (const c of coins) {
      assert.ok(Array.isArray(c.strat) && c.strat.length >= 1 && c.strat.length <= 2, c.id);
      assert.ok(c.strat.every((t) => STRAT_TAGS.includes(t)) && new Set(c.strat).size === c.strat.length, c.id);
    }
  });
  test('spec 과 같다: strat·job·jobClass 전부', () => {
    for (const c of coins) {
      const s = spec.coins[c.id];
      assert.deepEqual(c.strat, s.strat.filter(Boolean), c.id);
      assert.equal(Boolean(c.job), s.job, c.id);
      assert.equal(c.jobClass ?? null, s.jobClass, c.id);
    }
  });
  test('종족마다 직업군 2개(태그 서로 다름, 이름·한 줄·느낌) · 태그 9 전부 어느 종족의 직업', () => {
    const seen = new Set();
    for (const sp of C.listSpecies()) {
      assert.equal(sp.jobClasses.length, 2, sp.id);
      assert.notEqual(sp.jobClasses[0].tag, sp.jobClasses[1].tag);
      for (const jc of sp.jobClasses) {
        assert.ok(STRAT_TAGS.includes(jc.tag));
        assert.ok(jc.name && jc.line, sp.id); // TXT1c: feel(느낌 한 줄)은 선택 필드 — 정보가 없는 느낌 문구는 삭제
        seen.add(jc.tag);
      }
    }
    assert.equal(seen.size, 9);
  });
  test('직업 코인 = 종족 전용 ∧ 주 태그 ∈ 직업군 태그 · jobClass 형식', () => {
    for (const c of coins) {
      const sp = c.species ? C.getSpecies(c.species) : null;
      const should = Boolean(sp) && sp.jobClasses.some((j) => j.tag === c.strat[0]);
      assert.equal(Boolean(c.job), should, c.id);
      if (c.job) assert.equal(c.jobClass, `${c.species}:${c.strat[0]}`);
      else assert.equal(c.jobClass ?? null, null);
    }
  });
  test('직업 코인 72 / 183(기본 제외·저주 포함) = 39.3% (40 ± 2) · 종족별 12 (격차 ≤ 1)', () => {
    const job = coins.filter((c) => c.job);
    const denom = coins.filter((c) => c.rarity !== 'basic').length;
    assert.equal(denom, 183);
    assert.equal(job.length, 72);
    const pct = (job.length / denom) * 100;
    assert.ok(pct >= 38 && pct <= 42, String(pct));
    const per = C.listSpecies().map((s) => job.filter((c) => c.species === s.id).length);
    assert.ok(Math.max(...per) - Math.min(...per) <= 1, String(per));
  });
  test('시작 주머니는 spec pouches 와 같고(8장, START1) 특화 코인이 직업군 중 하나를 보이며 공격 코인 ≥ 4', () => {
    for (const sp of C.listSpecies()) {
      assert.deepEqual(sp.pouch, spec.pouches[sp.id], sp.id);
      const cards = sp.pouch.flatMap((e) => Array(e.count).fill(e.id));
      assert.equal(cards.length, 8);
      assert.ok(sp.jobClasses.some((jc) => cards.some((id) => C.getCoin(id).job && C.getCoin(id).strat[0] === jc.tag)), `${sp.id} 직업군 노출 없음`);
      assert.ok(cards.filter((id) => ['H', 'T'].some((f) => hasAttack(C.getCoin(id).faces[f].instant) || hasAttack(C.getCoin(id).faces[f].payout))).length >= 4, sp.id);
    }
  });
  test('신규 직업 코인 9종: 전부 직업·면 문구 24자 이하', () => {
    for (const n of spec.newCoins) {
      const c = C.getCoin(n.id);
      assert.equal(c.job, true);
      for (const f of ['H', 'T']) {
        assert.ok(V.faceLines(c.faces[f].text).every((l) => [...l].length <= 24), `${n.id}.${f}`); // FX33: 24자는 줄마다(조건이면 / 참 혹은 거짓)
        assert.equal(c.faces[f].text.replace(/^🔥\d+ /, ''), V.faceTextPlain(c.faces[f], { names: NAMES, curse: c.curse ?? null }).replace(/^🔥\d+ /, '')); // FX78: 접두는 유효 열기
      }
    }
  });
  test('JOB_BIAS 기본값 = spec bias.constants', () => {
    for (const [k, v] of Object.entries(spec.bias.constants)) assert.deepEqual(JOB_BIAS[k], v, k);
    assert.equal(JOB_BIAS.markThreshold, 1.15);
    assert.equal(JOB_BIAS.secondaryWeight, 0.5);
  });
});

describe('D4 · v1 불변', () => {
  test('rulesVersion 이 2 가 아닌 콘텐츠는 보정 null(= 현행 g.pick 경로)', () => {
    const v1like = { rulesVersion: 1, getCoin: C.getCoin, jobBias: C.jobBias };
    assert.equal(coinBias(v1like, run(E1POUCH, 'SP_moog', 2)), null);
    assert.equal(coinBias({ getCoin: C.getCoin }, run(E1POUCH, 'SP_moog', 2)), null);
  });
});
