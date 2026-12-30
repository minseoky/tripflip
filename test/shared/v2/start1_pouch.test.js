// START1: 시작 주머니 = 일반 공격 4 + 일반 방어 3 + 종족 특화 1(총 8). 빠진 종족 코인은 런 중 보상·상점 풀에서 나온다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2, contentV2 } from '../../helpers/c1_v2.js';

const raw = loadRawV2();
const SPECIES = raw.species.species;
const SPEC_COIN = { SP_glim: 'GLM_star_chart', SP_moog: 'MOG_ember_cap', SP_carapace: 'CAR_shell_slam', SP_zizi: 'ZIZ_spark_chain', SP_null: 'NUL_shade_blade', SP_echo: 'ECH_twin_coin' };
const PREFIX = { SP_glim: 'GLM_', SP_moog: 'MOG_', SP_carapace: 'CAR_', SP_zizi: 'ZIZ_', SP_null: 'NUL_', SP_echo: 'ECH_' };
const content = contentV2();

describe('START1 시작 주머니', () => {
  test('6종족 모두 jab4 + shell3 + 특화 1 = 8', () => {
    assert.equal(SPECIES.length, 6);
    for (const s of SPECIES) {
      assert.deepEqual(s.pouch, [{ id: 'BAS_jab', count: 4 }, { id: 'BAS_shell', count: 3 }, { id: SPEC_COIN[s.id], count: 1 }], s.id);
      const { run } = V.createRun(content, { seed: 3, speciesId: s.id, dose: 0 });
      const ids = run.pouch.cards.map((c) => c.id).sort();
      assert.equal(ids.length, 8, s.id);
      assert.deepEqual(ids, [...Array(4).fill('BAS_jab'), ...Array(3).fill('BAS_shell'), SPEC_COIN[s.id]].sort(), s.id);
    }
  });

  test('콘텐츠 검증기가 8개 주머니를 받아들인다', () => {
    assert.doesNotThrow(() => V.createContent(loadRawV2()));
  });
});

describe('START1 빠진 종족 코인은 런 중 풀에 나온다', () => {
  test('보상 풀: 자기 종족 코인 12개 전부 후보, 타 종족 0', () => {
    for (const s of SPECIES) {
      const pool = content.rewardCoinPool({ speciesId: s.id });
      const all = [...pool.common, ...pool.uncommon, ...pool.rare];
      const own = raw.coins.coins.filter((c) => c.species === s.id && ['common', 'uncommon', 'rare'].includes(c.rarity)).map((c) => c.id);
      assert.ok(own.length >= 6);
      for (const id of own) assert.ok(all.includes(id), `${s.id} ${id}`);
      for (const id of all) {
        const c = content.getCoin(id);
        assert.ok(c.species === null || c.species === s.id, `${s.id} 에 타 종족 ${id}`);
      }
    }
  });

  test('상점 시드 스윕 1000회: 빠진 30개가 모두 한 번 이상, 타 종족 코인은 0', () => {
    for (const s of SPECIES) {
      const missing = raw.coins.coins.filter((c) => c.species === s.id && c.id !== SPEC_COIN[s.id] && ['common', 'uncommon', 'rare'].includes(c.rarity)).map((c) => c.id);
      const seen = new Set();
      for (let seed = 1; seed <= 1000; seed++) {
        const { run } = V.createRun(content, { seed, speciesId: s.id, dose: 0 });
        const node = run.map.nodes.find((n) => n.type === 'shop');
        if (!node) continue;
        run.map.start.push(node.id);
        const r = V.dispatchRun(content, run, { type: 'selectNode', node: node.id });
        for (const c of r.run.shop?.coins ?? []) {
          seen.add(c.id);
          const co = content.getCoin(c.id);
          assert.ok(co.species === null || co.species === s.id, `${s.id} 상점에 타 종족 ${c.id}`);
        }
      }
      for (const id of missing) assert.ok(seen.has(id), `${s.id}: ${id} 상점에 한 번도 안 나옴`);
    }
  });
});

describe('START1 진행 중 세이브', () => {
  test('옛 10코인 주머니 런은 그대로 복원되고 이어서 진행된다(새 런부터 8코인)', () => {
    const { run } = V.createRun(content, { seed: 11, speciesId: 'SP_glim', dose: 0 });
    const old = JSON.parse(JSON.stringify(run));
    ['GLM_star_chart', 'BAS_jab'].forEach((id, i) => old.pouch.cards.push({ ...old.pouch.cards[0], id, inst: `old${i}` }));
    const back = V.restoreRun(content, JSON.stringify(old));
    assert.equal(back.pouch.cards.length, 10);
    assert.equal(back.rulesVersion, run.rulesVersion);
    assert.ok(V.legalRunActions(content, back).length > 0);
    assert.equal(V.createRun(content, { seed: 11, speciesId: 'SP_glim', dose: 0 }).run.pouch.cards.length, 8);
  });
});
