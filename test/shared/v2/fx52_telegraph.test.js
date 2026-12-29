// FX52: 지도 예고(node.encounter) == 실제 전투 적(순서 포함) — 모든 막 × 모든 전투·정예·보스 노드 × (그대로·복원·막 전환 직후 복원)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { reachPreview, nodeLines } from '../../../src/client/runscreens/model.js';

const C = contentV2();
const roundTrip = (run) => V.restoreRun(C, V.serializeRun(run));
const nextAct = (run) => V.dispatchRun(C, V.debugReward(C, run, 'boss').run, { type: 'proceed' });

/** 노드 id 로 들어가기 직전 상태(선행 노드에 서 있거나 출발 전)를 만든다. */
function before(run, node) {
  const pred = run.map.nodes.find((n) => n.next.includes(node.id));
  return { ...run, nodeId: pred ? pred.id : null };
}

function walkActs(seed, species, visit) {
  let run = V.createRun(C, { seed, speciesId: species, dose: 0 }).run;
  for (let act = 1; act <= 4; act++) {
    if (act > 1) {
      const t = nextAct(run);
      assert.ok(t.events.some((e) => e.t === 'actStarted' && e.act === act));
      run = t.run;
      visit(act, run, 'afterActRestore', roundTrip(run)); // 막 전환 직후 이어하기
    }
    visit(act, run, 'live', run);
    visit(act, run, 'restore', roundTrip(run));
  }
}

describe('FX52 예고 = 실제', () => {
  test('모든 막·모든 전투/정예/보스 노드: 예고 적 목록 == battleStarted == battle.enemies(순서 포함)', () => {
    let checks = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const sp of C.listSpecies().slice(0, 3).map((s) => s.id)) {
        walkActs(seed, sp, (act, _orig, mode, run) => {
          for (const n of run.map.nodes) {
            if (!n.encounter) continue;
            const promised = [...n.encounter];
            const res = V.dispatchRun(C, before(run, n), { type: 'selectNode', node: n.id });
            const ev = res.events.find((e) => e.t === 'battleStarted');
            assert.ok(ev, `${seed}/${sp}/${act}/${mode}/${n.id}: 전투가 시작돼야 한다`);
            assert.deepEqual(ev.encounter, promised, `${seed}/${act}/${mode}/${n.id} battleStarted`);
            // 파티 적(합창단 보스 등)은 예고에 파티 이름 하나로 나오고, 전투엔 구성원이 순서대로 들어온다
            const members = promised.flatMap((id) => C.getEnemy(id).party ?? [id]);
            assert.deepEqual(res.run.battle.enemies.map((e) => e.id), members, `${seed}/${act}/${mode}/${n.id} enemies`);
            checks++;
          }
        });
      }
    }
    assert.ok(checks > 200, `검사 수 ${checks}`);
  });

  test('보스 노드의 예고 = map.bossId', () => {
    walkActs(9, 'SP_glim', (act, _o, _m, run) => {
      const boss = run.map.nodes.find((n) => n.type === 'boss');
      assert.deepEqual(boss.encounter, [run.map.bossId]);
    });
  });

  test('이벤트 노드는 상대 이름을 비추지 않는다(FX29b)', () => {
    const run = V.createRun(C, { seed: 3, speciesId: 'SP_glim', dose: 0 }).run;
    for (const n of run.map.nodes.filter((x) => x.type === 'event')) assert.ok(!nodeLines(C, n).some((l) => l.startsWith('상대')));
  });
});

describe('FX52 길 요약(가리키는 노드가 없을 때의 오른쪽 패널)', () => {
  test('선택 가능한 길마다 한 항목, 순서 그대로, 상대는 그 노드의 예고와 같다', () => {
    for (const seed of [1, 2, 3, 4]) {
      const run = V.createRun(C, { seed, speciesId: 'SP_glim', dose: 0 }).run;
      const nodes = run.map.start.map((id) => run.map.nodes.find((n) => n.id === id));
      const prev = reachPreview(C, nodes);
      assert.equal(prev.length, nodes.length);
      prev.forEach((q, i) => {
        assert.equal(q.id, nodes[i].id);
        const names = (nodes[i].encounter || []).map((id) => C.getEnemy(id).name);
        assert.equal(q.opponent, names.length ? names.join(', ') : null);
      });
    }
  });
});
