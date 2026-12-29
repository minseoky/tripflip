// FX51: 정산 방어도 피해처럼 열기 배수를 받는다(규칙 변경 — 주인님 결정 2026-12-29).
// 한 산식(blockGain mult) · 즉시 효과·적 행동은 배수 없음 · 미리보기 == 실제 정산(무작위 1,000) · 열기 0 은 기존과 동일 · 표 고정.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { startV2, makePouchV2, seededPicker, tossAs } from '../../helpers/v2.js';
import { buildBlockTable } from '../../../tools/fx51_block_table.mjs';
import { blockFormulaLine } from '../../../src/client/battle/v2/model.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const MULT = raw.tuning.constants.MULT_PCT;

const place = (x, ids, faces) => {
  x.table = ids.map((id, i) => {
    const c = x.hand.find((h) => h.id === id && !x.table.some((t) => t.inst === h.inst) && !x.__used?.has(h.inst));
    (x.__used ||= new Set()).add(c.inst);
    return { inst: c.inst, id, up: { H: 0, T: 0 }, merged: false, temp: false, face: faces[i], heatAdded: 0, bonus: 0, order: i + 1, target: 'e0' };
  });
  x.hand = x.hand.filter((h) => !x.__used.has(h.inst));
  delete x.__used;
  x.counters.order = ids.length;
};
const mk = (ids, faces, heat, weak = 0, multBonus = 0) => startV2(V, C, { pouch: makePouchV2(ids), enemies: ['EN_slime_slot'] }, (x) => {
  x.player.heat = heat;
  if (weak) x.player.statuses.weak = weak;
  x.modifiers.multBonus = multBonus;
  place(x, ids, faces);
});

describe('FX51 방어도 열기 배수', () => {
  test('blockGain: mult 는 피해와 같은 버림, 약화는 배수 뒤, mult 없으면 기존과 동일', () => {
    assert.equal(V.blockGain(6), 6);
    assert.equal(V.blockGain(6, { mult: 100 }), 6);
    assert.equal(V.blockGain(6, { mult: 140 }), 8);
    assert.equal(V.blockGain(6, { mult: 245 }), 14);
    assert.equal(V.blockGain(6, { mult: 140, weak: 1 }), 6);
    assert.equal(V.blockGain(6, { mult: 140, weak: 1 }), Math.floor((V.attackDamage(6, { mult: 140 }) * 3) / 4));
    assert.equal(V.blockGain(0, { mult: 330 }), 0);
  });

  test('정산 방어: 껍질 앞 6 — 열기 3 에서 8, 열기 10 에서 19(열기 0 은 6)', () => {
    for (const [h, want] of [[0, 6], [3, 8], [6, 14], [10, 19]]) {
      const s = mk(['BAS_shell'], ['H'], h);
      assert.equal(V.cashoutPreview(C, s).coins[0].block, want, `열기 ${h}`);
      assert.equal(V.cashoutPreview(C, s).coins[0].blockCalc.mult, MULT[h]);
    }
  });

  test('유물·종족 배수 보정(multBonus)도 방어에 곱해진다', () => {
    const s = mk(['BAS_shell'], ['H'], 3, 0, 30);
    assert.equal(V.cashoutPreview(C, s).coins[0].block, Math.floor((6 * (MULT[3] + 30)) / 100));
  });

  test('표시 산식 줄: 면 방어 × 배수 = 방어(피해와 같은 형식)', () => {
    const s = mk(['BAS_shell'], ['H'], 3);
    const pv = V.cashoutPreview(C, s).coins[0];
    assert.equal(blockFormulaLine(pv), '면 방어 6 × 배수 1.4 = 방어 8');
    assert.equal(blockFormulaLine({ ...pv, blockCalc: null }), '방어 8');
  });

  test('미리보기 == 실제 정산: 무작위 1,000 상태(배수 100~330% × 방어 코인 조합 × 약화)', async () => {
    const rows = await buildBlockTable();
    const r = seededPicker(51);
    for (let k = 0; k < 1000; k++) {
      const n = 1 + r.int(4);
      const picks = Array.from({ length: n }, () => r.pick(rows));
      const heat = r.int(11);
      const weak = r.int(3) === 0 ? 1 : 0;
      const multBonus = r.pick([0, 0, 20, -10, 50]);
      const ids = picks.map((p) => p.id);
      const rest = Array(Math.max(0, 5 - ids.length)).fill('BAS_jab');
      const s = mk([...ids, ...rest], [...picks.map((p) => p.face), ...rest.map(() => 'H')], heat, weak, multBonus);
      const pv = V.cashoutPreview(C, s);
      const res = V.dispatch(C, s, { type: 'cashout' });
      const actual = res.events.filter((e) => e.t === 'block' && e.target === 'player' && e.delta > 0).reduce((a, e) => a + e.delta, 0);
      assert.equal(pv.total.block, actual, `#${k} 열기 ${heat} 약화 ${weak} 보정 ${multBonus} ${ids.join(',')}`);
    }
  });

  test('즉시 효과(instant) 면에는 방어를 둘 수 없다(콘텐츠 검증) — 배수는 정산 방어에만', () => {
    const r2 = structuredClone(raw);
    const shell = r2.coins.coins.find((c) => c.id === 'BAS_shell');
    shell.faces.H.instant = shell.faces.H.payout;
    shell.faces.H.payout = [];
    assert.throws(() => V.createContent(r2), /OP_STAGE/);
    assert.equal(V.blockGain(5, { weak: 0, mult: null }), 5);
  });

  describe('표(out/fx51/block_mult.json 생성기) 고정', () => {
    test('열기 0 은 전 면에서 기준 방어와 같다 · 단조 증가 · 기준 3·6·12 의 열기 0·3·6·10 값', async () => {
      const rows = await buildBlockTable();
      assert.ok(rows.length >= 90, `방어 면 ${rows.length}`);
      for (const q of rows) {
        assert.equal(q.byHeat[0], q.base, `${q.id}.${q.face}`);
        for (let h = 1; h <= 10; h++) assert.ok(q.byHeat[h] >= q.byHeat[h - 1], `${q.id}.${q.face} 열기 ${h}`);
      }
      const at = (base) => rows.find((q) => q.base === base).byHeat;
      const pick = (a) => [a[0], a[3], a[6], a[10]];
      assert.deepEqual(pick(at(3)), [3, 4, 7, 9]);
      assert.deepEqual(pick(at(6)), [6, 8, 14, 19]);
      assert.deepEqual(pick(at(12)), [12, 16, 29, 39]);
    });
  });
});
