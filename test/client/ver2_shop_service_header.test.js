import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOP_SVC } from '../../src/client/scenes/shop_name_model.js';

test('상점 「서비스」 머리글 — 글자 아래 끝과 서비스 버튼 위 테두리 사이 ≥1px, 버튼은 패널 안', () => {
  assert.ok(SHOP_SVC.btnY >= SHOP_SVC.headerY + SHOP_SVC.headerH + 1, `머리글 ${SHOP_SVC.headerY + SHOP_SVC.headerH} / 버튼 ${SHOP_SVC.btnY}`);
  assert.ok(SHOP_SVC.btnY + SHOP_SVC.btnH <= SHOP_SVC.panelY + SHOP_SVC.panelH - 4);
});
