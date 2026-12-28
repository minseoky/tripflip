// FX24-4: 지도·도감의 적 체력 표시 == 전투 생성 시 maxHp (일반/정예/보스 × 도즈 전수). 표시 전용 공식 복제 금지.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { makeV2Setup } from '../../helpers/v2.js';
import { enemyDisplayHp, hasDoseHpAdjust } from '../../../src/client/enemyhp.js';

const C = contentV2();
const DOSES = C.listDoses().map((d) => d.n);
const MAX_DOSE = Math.max(0, ...DOSES);

describe('적 체력 표시 단일화(FX24-4)', () => {
  test('모든 적·보스 × 모든 도즈: 표시값 == createBattle 의 maxHp', () => {
    const bad = [];
    let n = 0;
    for (const def of C.listEnemies()) {
      for (let dose = 0; dose <= MAX_DOSE; dose++) {
        const de = V.doseEffects(C, dose);
        const scale = { hpPct: de.enemyHpPct, bossHpPct: de.bossHpPct, bossDmgPct: de.bossDmgPct, strength: de.enemyStrength, houseHp: de.houseHp, sealRelic: de.sealRelic };
        const { state } = V.createBattle(C, makeV2Setup({ kind: def.kind === 'boss' ? 'boss' : def.kind === 'elite' ? 'elite' : 'normal', enemies: [def.id], enemyScale: scale }));
        const real = state.enemies.reduce((n, e) => n + e.maxHp, 0); // party 보스는 구성원 합계
        n++;
        if (enemyDisplayHp(C, def.id, dose) !== real) bad.push(`${def.id} dose${dose}: 표시 ${enemyDisplayHp(C, def.id, dose)} ≠ 전투 ${real}`);
        if (V.runEnemyMaxHp(C, dose, def.id) !== real) bad.push(`${def.id} dose${dose}: runEnemyMaxHp ${V.runEnemyMaxHp(C, dose, def.id)} ≠ ${real}`);
      }
    }
    assert.ok(n >= 56 * (MAX_DOSE + 1), `전수 ${n}건`);
    assert.deepEqual(bad, []);
  });

  test('보스: 지도에 쓰던 정의 체력(110)이 아니라 배율 적용값(93)을 보여 준다', () => {
    const boss = C.listEnemies({ kind: 'boss' }).find((b) => b.hp * C.constants.BOSS_HP_PCT / 100 !== b.hp);
    assert.ok(boss);
    assert.equal(enemyDisplayHp(C, boss.id, 0), Math.floor((boss.hp * C.constants.BOSS_HP_PCT) / 100));
    assert.notEqual(enemyDisplayHp(C, boss.id, 0), boss.hp);
  });

  test('실제 런 경로: 지도의 보스(map.bossId)를 만나면 maxHp == 지도 표시값(종족·도즈별)', () => {
    for (const species of ['SP_glim']) {
      for (let dose = 0; dose <= MAX_DOSE; dose++) {
        const { run } = V.createRun(C, { seed: 11, speciesId: species, dose });
        const shown = enemyDisplayHp(C, run.map.bossId, run.dose);
        const r = structuredClone(run);
        const node = r.map.nodes.find((x) => x.type === 'boss');
        r.map.start.push(node.id);
        // 보스 노드는 마지막 층 — 직접 전투를 만들기 위해 selectNode 가 거부되면 인카운터 id 로 대신 생성한다
        const sel = V.dispatchRun(C, r, { type: 'selectNode', node: node.id });
        const real = sel.run && sel.run.battle ? sel.run.battle : null;
        if (real) assert.equal(sel.run.battle.enemies.reduce((n, e) => n + e.maxHp, 0), shown, `dose ${dose}`);
        else assert.equal(V.runEnemyMaxHp(C, dose, run.map.bossId), shown);
      }
    }
  });

  test('hasDoseHpAdjust: 도즈 0 은 보정 없음, 체력이 바뀌는 도즈는 true', () => {
    const boss = C.listEnemies({ kind: 'boss' })[0];
    assert.equal(hasDoseHpAdjust(C, boss.id, 0), false);
    const any = C.listEnemies().some((e) => hasDoseHpAdjust(C, e.id, MAX_DOSE));
    assert.equal(any, true);
  });
});
