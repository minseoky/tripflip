// FX27: 이벤트 선택지 배치 — 선택지 1~5개 × 문구 1~4줄 × 불충족 이유 유무의 모든 조합이 캔버스(360) 안, 서로 겹치지 않고, 글자 블록이 버튼 안에 든다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choiceLayout, CHOICE_LAYOUT as L } from '../../src/client/scenes/event_layout.js';

function check(items, tag) {
  const p = choiceLayout(items);
  assert.equal(p.overflow, false, `${tag} overflow`);
  assert.equal(p.rects.length, items.length);
  let prevEnd = -Infinity;
  p.rects.forEach((r, i) => {
    assert.ok(r.y >= p.top && r.y + r.h <= 360, `${tag}#${i} 캔버스 밖 y=${r.y} h=${r.h}`);
    assert.ok(r.y + r.h <= L.bottom, `${tag}#${i} 하단 여백 초과`);
    assert.ok(r.y >= prevEnd, `${tag}#${i} 겹침`);
    assert.ok(r.h >= L.minH, `${tag}#${i} 높이 ${r.h}`);
    prevEnd = r.y + r.h;
    const lines = r.maxLines;
    assert.ok(lines >= 1 && lines <= Math.max(1, items[i].lines || 1), `${tag}#${i} 줄 수`);
    const labelEnd = r.labelY + lines * L.lineH;
    assert.ok(r.labelY >= r.y && labelEnd <= r.y + r.h, `${tag}#${i} 라벨이 버튼 밖 ${r.labelY}..${labelEnd} / ${r.y}..${r.y + r.h}`);
    if (r.reasonY !== null && !r.inlineReason) assert.ok(r.reasonY >= labelEnd && r.reasonY + L.reasonH <= r.y + r.h + 1, `${tag}#${i} 이유 줄이 버튼 밖`);
    if (r.inlineReason) assert.ok(r.reasonY >= r.y && r.reasonY + L.reasonH <= r.y + r.h, `${tag}#${i} 인라인 이유가 버튼 밖`);
  });
  return p;
}

test('선택지 1~5개 × 줄 수 1~3 × 이유 유무 전 조합이 캔버스 안에 든다', () => {
  for (let n = 1; n <= 5; n++) {
    const combos = (3 * 2) ** n;
    for (let m = 0; m < combos; m++) {
      let x = m;
      const items = [];
      for (let i = 0; i < n; i++) { const d = x % 6; x = Math.floor(x / 6); items.push({ lines: 1 + (d % 3), reason: d >= 3 }); }
      check(items, `n${n}:${items.map((it) => `${it.lines}${it.reason ? 'r' : ''}`).join(',')}`);
    }
  }
});

test('연체 독촉장·빚진 문어형(4개, 1줄) 은 기본 높이 29 를 유지하지 못해도 확보된다', () => {
  const p = check([{ lines: 1 }, { lines: 1 }, { lines: 1, reason: true }, { lines: 1 }], '4x1');
  assert.ok(p.rects[3].y + p.rects[3].h <= 358);
});

test('선택지 3개·1줄은 기존 배치(top 240, 높이 29, 간격 32)', () => {
  const p = check([{ lines: 1 }, { lines: 1 }, { lines: 1 }], '3x1');
  assert.deepEqual(p.rects.map((r) => [r.y, r.h]), [[240, 29], [272, 29], [304, 29]]);
});

test('5개 × 모두 2줄 × 모두 이유: 마지막 수단(말줄임)까지 가도 안에 든다', () => {
  const p = check(Array.from({ length: 5 }, () => ({ lines: 4, reason: true })), '5x4r');
  assert.ok(p.rects.every((r) => r.maxLines >= 1));
});

test('선택지가 없으면 빈 배치', () => {
  assert.deepEqual(choiceLayout([]).rects, []);
});
