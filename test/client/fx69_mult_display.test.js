// FX69 — 화면에 보이는 정산 배수는 모두 엔진 multPct(열기, multBonus) 와 같다. 글림 첫 전투 열기 0 은 ×1.3(종족 패시브 +30, tuning.patch).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V2 from '../../src/shared/v2/index.js';
import { gaugeRows, multText, multExact, multSourceLine, multBonusSource } from '../../src/client/battle/v2/model.js';
import { gaugeTipLines } from '../../src/client/battle/v2/tips.js';

const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'tuning'];
const raw = {};
for (const n of FILES) raw[n] = JSON.parse(readFileSync(new URL(`../../data/v2/${n}.json`, import.meta.url), 'utf8'));
const content = V2.createContent(raw); // 클라이언트(main.js V2_FILES)처럼 tuning 포함
const K = content.constants;

function firstBattle(species) {
  const { run } = V2.createRun(content, { seed: 7, speciesId: species, dose: 0 });
  const node = run.map.nodes.find((n) => n.type === 'combat');
  run.map.start.push(node.id);
  return V2.dispatchRun(content, run, { type: 'selectNode', node: node.id }).run.battle;
}

describe('배수 표시 = multPct(열기, multBonus) 전수', () => {
  const battle = firstBattle('SP_glim');
  for (const bonus of [0, 10, 30, -10]) {
    for (let heat = 0; heat <= 10; heat++) {
      test(`열기 ${heat} · 보너스 ${bonus}`, () => {
        const s = structuredClone(battle);
        s.modifiers.multBonus = bonus;
        s.player.heat = heat;
        const want = V2.multPct(heat, bonus, K);
        const hv = V2.heatView(content, s);
        assert.equal(hv.mult, want, 'heatView.mult');
        assert.equal(hv.table[heat].mult, want, 'heatView.table');
        assert.equal(V2.cashoutPreview(content, s).mult, want, 'cashoutPreview.mult');
        const row = gaugeRows(hv.table)[heat];
        assert.ok(row.label.endsWith(multText(want)), '게이지 라벨');
        const src = multSourceLine(want, K.MULT_PCT[heat]);
        assert.equal(src === '', bonus === 0, '보너스 있을 때만 출처 줄');
        if (bonus) assert.ok(src.includes(multExact(Math.abs(bonus))), src);
      });
    }
  }
});

describe('글림 새 런 첫 전투(열기 0)', () => {
  test('엔진·표·정산 예고가 모두 ×1.3, 출처 한 줄이 설명한다', () => {
    const s = firstBattle('SP_glim');
    assert.equal(s.player.heat, 0);
    assert.equal(s.modifiers.multBonus, 30);
    const hv = V2.heatView(content, s);
    assert.equal(multText(hv.mult), '×1.3');
    assert.equal(multText(V2.cashoutPreview(content, s).mult), '×1.3');
    assert.equal(multSourceLine(hv.mult, K.MULT_PCT[0]), '기본 ×1.0 + 보너스 0.3');
  });
  test('FX70: 배수 보너스의 출처는 시작 유물 이름으로 적힌다', () => {
    const s = firstBattle('SP_glim');
    assert.equal(multBonusSource(content, s.relics), '행운 안테나');
    const hv = V2.heatView(content, s);
    assert.equal(multSourceLine(hv.mult, K.MULT_PCT[0], multBonusSource(content, s.relics)), '기본 ×1.0 + 「행운 안테나」 0.3');
    assert.equal(multBonusSource(content, firstBattle('SP_moog').relics), '');
  });
  test('보너스 없는 종족은 열기 0 이 ×1.0 이고 출처 줄이 없다', () => {
    const s = firstBattle('SP_moog');
    assert.equal(s.modifiers.multBonus, 0);
    assert.equal(multText(V2.heatView(content, s).mult), '×1.0');
  });
  test('열기 띠 툴팁(자세히)이 배수 옆에 출처를 적는다', () => {
    const s = firstBattle('SP_glim');
    const hv = V2.heatView(content, s);
    const lines = gaugeTipLines({ heat: 0, row: hv.table[0], carryNext: 0, multSrc: multSourceLine(hv.table[0].mult, K.MULT_PCT[0]) });
    assert.ok(lines.some((l) => l.text.includes('배수 ×1.3 (기본 ×1.0 + 보너스 0.3)')));
  });
});
