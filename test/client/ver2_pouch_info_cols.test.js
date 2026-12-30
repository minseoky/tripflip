import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INFO_PANEL, INFO_FACE_COLS } from '../../src/client/scenes/pouchview.js';

test('주머니·강화 하단 정보창 — 앞/뒤 면 글이 테두리(안쪽 4px)와 다음 열 라벨을 넘지 않는다', () => {
  const right = INFO_PANEL.x + INFO_PANEL.w - 4;
  const { H, T } = INFO_FACE_COLS;
  assert.ok(T.textX + T.w <= right, `뒤 열 끝 ${T.textX + T.w} > ${right}`);
  assert.ok(H.textX + H.w <= T.labelX, `앞 열 끝 ${H.textX + H.w} > 뒤 라벨 ${T.labelX}`);
});
