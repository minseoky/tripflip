// FX48-1: 코인 면에 적힌 🔥(coinView)·토스 전 미리보기(tossOdds)·실제 토스의 열기 증가량이 모든 코인·면·강화·종족에서 같다.
// 근거: 방어 4 이상 면은 tuning.faceHeatRule.blockMin 규칙으로 열기 +1 이 붙는다(예전 문구 "방어 코인은 열기를 안 올려요"는 틀렸다).
// 콘텐츠는 실제 클라이언트와 같이 data/v2/tuning.json 을 적용해 만든다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../../helpers/v2.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const SPECIES = [null, ...raw.species.species.map((x) => x.id)];

function setup(coinId, up, speciesId) {
  const u = { H: up, T: up };
  const ids = [coinId, 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'];
  const upMap = Object.fromEntries(ids.map((_, i) => [i, u]));
  let s = startV2(V, C, { speciesId, pouch: makePouchV2(ids, { up: upMap }), enemies: ['EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
  s = arrangeHand(s, [coinId]);
  s.player.heat = 0;
  return s;
}

describe('FX48 면 열기 표시 == 예측 == 실제', () => {
  test('전 코인 × 앞·뒤 × 강화 × 종족: coinView 🔥 == tossOdds.heatAdded == toss 이벤트 heatAdded', () => {
    const bad = [];
    let n = 0;
    let guardHot = 0;
    for (const sp of SPECIES) {
      for (const coin of raw.coins.coins) {
        if (coin.rarity === 'curse') continue; // 저주는 면 열기 + curseHeat 수정자(별도 규칙)
        for (const up of [0, 1]) {
          const base = setup(coin.id, up, sp);
          if (base.modifiers.noHeat) continue;
          const inst = base.hand.find((c) => c.id === coin.id).inst;
          const view = C.coinView({ id: coin.id, up: { H: up, T: up } });
          const od = V.tossOdds(C, base, { inst });
          for (const f of ['H', 'T']) {
            if (!od || !od.faces[f]) continue;
            const r = tossAs(V, C, base, inst, f);
            const ev = r.events.find((e) => e.t === 'toss');
            const shown = view.faces[f].heat;
            const predicted = od.faces[f].heatAdded;
            n++;
            if (shown !== ev.heatAdded || predicted !== ev.heatAdded) bad.push(`${sp} ${coin.id} up${up} ${f}: 표시 ${shown} 예측 ${predicted} 실제 ${ev.heatAdded}`);
            if (coin.tags.includes('guard') && ev.heatAdded > 0) guardHot++;
          }
        }
      }
    }
    assert.ok(n > 2000, `전수 ${n}건`);
    assert.ok(guardHot > 0, '방어 면 중 열기가 붙는 면이 실제로 있다(규칙 확인)');
    assert.deepEqual(bad, []);
  });

  test('BAS_shell: 앞(방어 6) 🔥1 · 뒤(방어 3) 🔥0, 강화 앞(9)·뒤(5) 🔥1 — 튜토리얼 throw4 가 던지는 면', () => {
    const v0 = C.coinView({ id: 'BAS_shell', up: { H: 0, T: 0 } });
    const v1 = C.coinView({ id: 'BAS_shell', up: { H: 1, T: 1 } });
    assert.deepEqual([v0.faces.H.heat, v0.faces.T.heat, v1.faces.H.heat, v1.faces.T.heat], [1, 0, 1, 1]);
    const base = setup('BAS_shell', 0, null);
    base.player.heat = 3;
    const inst = base.hand.find((c) => c.id === 'BAS_shell').inst;
    const r = tossAs(V, C, base, inst, 'H');
    assert.equal(r.state.player.heat, 4, '열기 3 → 4');
    const B = C.constants.BUST_PCT;
    assert.deepEqual([B[3], B[4]], [15, 24], '터짐 15% → 24%(tuning BUST_PCT, DIFF1 상향)');
    assert.deepEqual(r.events.filter((e) => e.t === 'bustCheck').map((e) => e.pBust), [B[4]]);
  });

  test('방어 4 이상 면의 열기 규칙이 문구와 같다: 방어 합 ≥ blockMin 이고 피해 0 이면 열기 정확히 1 (코인 원본 열기 0 기준)', () => {
    const bm = raw.tuning.faceHeatRule.blockMin;
    const bad = [];
    for (const coin of raw.coins.coins) {
      for (const f of ['H', 'T']) {
        const pay = coin.faces[f].payout || [];
        const hasDmg = pay.some((e) => e.op === 'damage');
        const blk = pay.filter((e) => e.op === 'block').reduce((a, e) => a + (e.n || 0), 0);
        if (coin.faces[f].heat === 0 && !hasDmg && blk >= bm) {
          const shown = C.coinView({ id: coin.id, up: { H: 0, T: 0 } }).faces[f].heat;
          if (shown !== 1) bad.push(`${coin.id} ${f}: 방어 ${blk} 🔥${shown}`);
        }
      }
    }
    assert.deepEqual(bad, []);
  });
});
