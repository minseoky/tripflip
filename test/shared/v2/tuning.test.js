// Rules v2 튜닝(BAL2): data/v2/tuning.json 이 createContent 에 적용되는 방식. 비어 있으면 현재 동작 그대로여야 한다.
import { describe, test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const DIR = fileURLToPath(new URL('../../../data/v2/', import.meta.url));

describe('Rules v2 · 튜닝(tuning.json)', () => {
  let V;
  let raw;
  const build = (tuning) => V.createContent({ ...raw, tuning }, { rules: 2 });
  before(async () => {
    V = await import('../../../src/shared/v2/index.js');
    raw = {};
    for (const f of readdirSync(DIR)) if (f.endsWith('.json')) raw[f.slice(0, -5)] = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
  });

  test('빈 튜닝은 콘텐츠를 바꾸지 않는다', () => {
    const base = build({});
    assert.deepEqual(base.constants.BUST_PCT, V.DEFAULT_CONSTANTS_V2.BUST_PCT.map((x, i) => raw.constants.BUST_PCT?.[i] ?? x));
    assert.equal(base.getEnemy('EN_spore_puff').hp, raw.enemies.enemies.find((e) => e.id === 'EN_spore_puff').hp);
  });

  test('constants·actHpPct·patch', () => {
    const c = build({ constants: { ENEMY_DMG_PCT: 150 }, actHpPct: { 1: 200 }, patch: [{ file: 'species', id: 'SP_zizi', set: { maxHp: 55 } }] });
    assert.equal(c.constants.ENEMY_DMG_PCT, 150);
    assert.equal(c.getEnemy('EN_spore_puff').hp, raw.enemies.enemies.find((e) => e.id === 'EN_spore_puff').hp * 2);
    assert.equal(c.getSpecies('SP_zizi').maxHp, 55);
    assert.throws(() => build({ patch: [{ file: 'species', id: 'SP_nope', set: {} }] }));
  });

  test('faceHeatRule 은 경계를 낮추면 열기가 늘고 상한 3 을 넘지 않는다', () => {
    const base = build({});
    const hot = build({ faceHeatRule: { dmg: [1, 3, 5], blockMin: 3 } });
    let more = 0;
    for (const c of hot.listCoins()) {
      for (const f of ['H', 'T']) {
        const h = c.faces[f].heat;
        assert.ok(h >= 0 && h <= 3);
        if (h > base.getCoin(c.id).faces[f].heat) more += 1;
      }
    }
    assert.ok(more > 0);
  });

  test('heatPunish 는 유효한 콘텐츠를 만들고 플레이어 열기 규칙을 앞에 얹는다', () => {
    const c = build({ heatPunish: { when: 4, mulPct: 130 } });
    const e = c.getEnemy('EN_spore_puff');
    assert.equal(e.ai.type, 'reactive');
    assert.deepEqual(e.ai.rules[0].when, { var: 'playerHeat', op: '>=', value: 4 });
    assert.ok(e.moves.punish);
  });

  test('채택된 data/v2/tuning.json 이 유효하다', () => {
    const c = V.createContent(raw, { rules: 2 });
    assert.equal(c.rulesVersion, 2);
  });
});
