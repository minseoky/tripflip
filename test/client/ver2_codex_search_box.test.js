import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEARCH_BOX, TAB_RIGHT_EDGE } from '../../src/client/scenes/codex_panel.js';

test('도감 이름 검색 상자는 「업적」 탭(오른쪽 끝 ≈375)과 겹치지 않고 화면·개수 글자(628 오른쪽 정렬) 안에 있다', () => {
  assert.ok(SEARCH_BOX.x >= TAB_RIGHT_EDGE + 2, `상자 x ${SEARCH_BOX.x}`);
  assert.ok(SEARCH_BOX.x + SEARCH_BOX.w <= 560, '개수 글자와 간격');
});
