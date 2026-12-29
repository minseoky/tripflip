// UIQ7: 이벤트 오른쪽 패널 — 선택지별 결과 미리보기(모델 + 배치). 모든 실제 이벤트가 패널 안에 들어와야 한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { choicePreview, previewEffects } from '../../src/client/runscreens/model.js';
import { previewLines, layoutPreview } from '../../src/client/scenes/event_preview.js';

const measure = (t) => [...t].length * 6; // sm 글자 폭 근사(한글 한 글자 ≈ 6~10px 중 가장 좁은 쪽 — 넓게 잡아도 아래 단언은 높이만 본다)
const wide = (t) => [...t].length * 9;
const OPTS = { width: 194, maxH: 162, lineH: 11, gap: 6, numW: 14 };

describe('이벤트 결과 미리보기(UIQ7)', () => {
  const content = contentV2();
  const events = loadRawV2().events.events ?? loadRawV2().events;

  test('별빛 조각·체력·확률 선택지가 결과 칩과 같은 말로 나온다', () => {
    const well = events.find((e) => e.id === 'EV_coin_well');
    const a = choicePreview(well.choices[0], content);
    assert.deepEqual(a.sure.map((c) => c.text), ['코인 제거 1', '별빛 조각 +40']);
    const b = choicePreview(well.choices[1], content);
    assert.equal(b.chance.p, 50);
    assert.deepEqual(b.sure.map((c) => c.text), ['별빛 조각 -20']);
    assert.deepEqual(b.chance.lose.map((c) => c.text), ['체력 -8']);
    assert.deepEqual(choicePreview(well.choices[2], content).sure, []);
  });

  test('모르는 op 는 건너뛰고 빈 입력도 안전', () => {
    assert.deepEqual(previewEffects([{ op: 'nope' }], content), []);
    assert.deepEqual(previewEffects(undefined, content), []);
  });

  test('모든 이벤트의 선택지 전부가 높이 한도 안에 배치되고, 칩이 버려져도 말줄임으로 표시된다', () => {
    for (const m of [measure, wide]) {
      for (const ev of events) {
        const blocks = ev.choices.map((c) => ({ lines: previewLines(choicePreview(c, content), true) }));
        const lay = layoutPreview(blocks, { ...OPTS, measure: m });
        assert.ok(lay.height <= OPTS.maxH, `${ev.id}: 높이 ${lay.height} > ${OPTS.maxH} (cap ${lay.cap})`);
        assert.equal(lay.bars.length, ev.choices.length);
        for (const it of lay.items) assert.ok(it.x >= 0 && it.y >= 0, `${ev.id} 좌표`);
      }
    }
  });

  test('확률 표시를 끄면 앞/뒤 줄에 % 가 없다', () => {
    const well = events.find((e) => e.id === 'EV_coin_well');
    const lines = previewLines(choicePreview(well.choices[1], content), false);
    assert.ok(lines.every((l) => !l.prefix || !/%/.test(l.prefix.text)));
  });
});
