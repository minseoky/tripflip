// INT1: v7 세이브 호환 — 폐기 코인 9종·새 수정자 키·새 전투 통계가 없는 옛 스냅샷이 현재 엔진으로 복원되어 이어진다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';

const C = contentV2();
const OLD_KEYS = ['heatCap', 'curseHeat', 'curseShopSlot', 'curseRewardOffer', 'curseEvents', 'curseRelicOffer'];

// 현재 런을 v7 모양으로 되돌린다: 새 수정자 키 제거, 주머니 앞쪽 코인을 폐기 ID 로 바꿈
function asV7(run) {
  const s = JSON.parse(JSON.stringify(run));
  for (const k of OLD_KEYS) delete s.modifiers[k];
  const ids = Object.keys(V.RETIRED_COIN_MAP);
  s.pouch.cards.slice(0, ids.length).forEach((c, i) => { c.id = ids[i]; });
  if (s.battle) {
    for (const k of OLD_KEYS) delete s.battle.modifiers[k];
    delete s.battle.stats.cursesFired;
    delete s.battle.stats.cursesHeld;
    delete s.battle.turnStats.curseAuto;
    delete s.battle.turnStats.curseCapped;
    const all = [...s.battle.hand, ...s.battle.drawPile, ...s.battle.discardPile];
    all.slice(0, ids.length).forEach((c, i) => { c.id = ids[i]; });
  }
  return s;
}

describe('v7 세이브 마이그레이션', () => {
  test('치환표의 대체 코인이 전부 현재 데이터에 있다', () => {
    for (const [from, to] of Object.entries(V.RETIRED_COIN_MAP)) {
      assert.throws(() => C.getCoin(from), /UNKNOWN_ID|알 수 없는/, `${from} 은 폐기 상태여야 한다`);
      assert.ok(C.getCoin(to), to);
    }
  });

  test('주머니·전투 중 스냅샷: 폐기 ID 치환·수정자 키 채움·전투 이어 하기', () => {
    for (const sp of ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']) {
      const { run } = V.createRun(C, { seed: 21, speciesId: sp, dose: 1 });
      const node = run.map.nodes.find((n) => n.type === 'combat');
      run.map.start.push(node.id);
      const inBattle = V.dispatchRun(C, run, { type: 'selectNode', node: node.id }).run;
      for (const snap of [run, inBattle]) {
        const old = asV7(snap);
        const report = {};
        const mig = V.migrateRunSnapshot(C, old, { report });
        assert.ok((report.renamed ?? 0) >= 1, `${sp}: 치환 없음`);
        let r = V.restoreRun(C, JSON.stringify(old));
        assert.ok(r.pouch.cards.every((c) => C.getCoin(c.id)), `${sp}: 주머니에 알 수 없는 ID`);
        for (const k of OLD_KEYS) assert.ok(k in r.modifiers, `${sp}: modifiers.${k}`);
        if (r.battle) assert.ok(Number.isFinite(r.battle.stats.cursesFired), 'cursesFired');
        assert.deepEqual(V.validateRunSnapshot(C, JSON.stringify(old)), { ok: true, errors: [] });
        assert.equal(JSON.stringify(old).includes('COM_neon_dart'), true, '입력은 바뀌지 않는다');
        assert.equal(mig.pouch.cards[0].id, 'BAS_jab');
        for (let i = 0; i < 60 && r.outcome === null; i++) {
          const legal = V.legalRunActions(C, r).filter((a) => a.type !== 'abandon');
          const x = V.dispatchRun(C, r, legal[i % legal.length]);
          assert.notEqual(x.events[0]?.t, 'rejected', `${sp}: 거부 ${JSON.stringify(legal[i % legal.length])}`);
          r = x.run;
        }
      }
    }
  });

  test('멱등: 현재 형식 스냅샷은 그대로(내용 동일)', () => {
    const { run } = V.createRun(C, { seed: 5, speciesId: 'SP_glim', dose: 0 });
    const mig = V.migrateRunSnapshot(C, JSON.parse(JSON.stringify(run)), { modifiersFor: null });
    assert.deepEqual(mig, run);
    assert.deepEqual(V.restoreRun(C, JSON.stringify(run)), run);
  });

  test('알 수 없는 코인 ID 는 안전한 기본 코인으로 대체된다', () => {
    const { run } = V.createRun(C, { seed: 5, speciesId: 'SP_glim', dose: 0 });
    const s = JSON.parse(JSON.stringify(run));
    s.pouch.cards[0].id = 'COM_totally_gone';
    const report = {};
    const mig = V.migrateRunSnapshot(C, s, { report });
    assert.deepEqual(report.unknown, ['COM_totally_gone']);
    assert.ok(C.getCoin(mig.pouch.cards[0].id));
    assert.ok(V.restoreRun(C, JSON.stringify(s)));
  });

  test('해금 목록의 폐기 ID 는 건드리지 않는다(서버 UNLOCK_REMOVED 와 충돌 금지)', () => {
    const { run } = V.createRun(C, { seed: 5, speciesId: 'SP_glim', dose: 0 });
    const s = JSON.parse(JSON.stringify(run));
    s.unlocks.coins = ['COM_neon_dart'];
    assert.deepEqual(V.migrateRunSnapshot(C, s).unlocks.coins, ['COM_neon_dart']);
    assert.ok(V.restoreRun(C, JSON.stringify(s)));
  });
});
