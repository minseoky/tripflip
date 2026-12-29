// FX53: summarizeRun.actFloor(막 내 층)는 맵 HUD 의 층과 같고, 누적 floors 와 섞이지 않는다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { runFloor } from '../../../src/client/gfx/relictray.js';
import { placeLabel } from '../../../src/client/meta/model.js';

const C = contentV2();
const fresh = () => V.createRun(C, { seed: 5, speciesId: C.listSpecies()[0].id }).run;

describe('FX53 actFloor', () => {
  test('모든 노드·모든 막 번호에서 HUD 층과 같다(누적 floors 와 무관)', () => {
    for (const act of [1, 2, 3, 4]) {
      const run = fresh();
      run.act = act;
      run.stats.floors = 10 + act;
      for (const n of run.map.nodes) {
        run.nodeId = n.id;
        const s = V.summarizeRun(C, run);
        assert.equal(s.actFloor, n.row);
        assert.equal(s.actFloor, runFloor(run));
        assert.equal(s.floors, 10 + act);
      }
    }
  });
  test('막 전환 직후(노드 선택 전)는 0, 패배·승리·포기에도 같은 정의', () => {
    const run = fresh();
    run.nodeId = null;
    assert.equal(V.summarizeRun(C, run).actFloor, 0);
    const n = run.map.nodes.find((q) => q.row === 2);
    run.nodeId = n.id;
    for (const outcome of ['defeat', 'victory']) {
      run.outcome = outcome;
      assert.equal(V.summarizeRun(C, run).actFloor, 2);
    }
    run.outcome = 'defeat';
    run.x = { ...(run.x || {}), abandoned: true };
    assert.equal(V.summarizeRun(C, run).actFloor, 2);
  });
  test('소제목 문자열: 누적이 막 내 층으로 오표기되지 않는다', () => {
    const s = { act: 2, actFloor: 2, floors: 12 };
    assert.equal(placeLabel(s, { withTotal: true }), '2막 2층 (누적 12층)');
    assert.equal(placeLabel(s), '2막 2층');
    assert.equal(placeLabel({ act: 1, actFloor: 3, floors: 3 }, { withTotal: true }), '1막 3층');
    assert.equal(placeLabel({ act: 2, actFloor: 0, floors: 9 }, { withTotal: true }), '2막 시작');
    assert.equal(placeLabel({ act: 2, floors: 12 }, { withTotal: true }), '2막'); // 옛 summary
    assert.equal(placeLabel({ act: 4, actFloor: 3, floors: 30 }), '최종 3층');
  });
});
