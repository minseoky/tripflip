// FX80b: 상점 서비스 패널 — 소진 문구(강화·제거)가 토스트 문구와 같고, 다른 칸은 그대로.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPanelFocus, serviceDetailLines } from '../../src/client/scenes/shop_panel.js';
import { REJECT_TEXT } from '../../src/client/runscreens/flow.js';

const src = fs.readFileSync(new URL('../../src/client/scenes/shop.js', import.meta.url), 'utf8');
const REMOVE = { id: 'remove', text: ['제거 설명 1', '제거 설명 2'] };
const UPGRADE = { id: 'upgrade', text: ['강화 설명 1', '강화 설명 2'] };
const fresh = { removeUsed: false, upgradeUsed: false };

describe('서비스 패널 문구(FX80b)', () => {
  test('사용 전: 기존 설명 그대로', () => {
    assert.deepEqual(serviceDetailLines(UPGRADE, fresh, REJECT_TEXT), UPGRADE.text);
    assert.deepEqual(serviceDetailLines(REMOVE, fresh, REJECT_TEXT), REMOVE.text);
  });
  test('면 강화 사용 후: 한 줄', () => {
    assert.deepEqual(serviceDetailLines(UPGRADE, { ...fresh, upgradeUsed: true }, REJECT_TEXT), ['이번 상점에서는 이미 강화했어요.']);
  });
  test('코인 제거 소진: 한 줄', () => {
    assert.deepEqual(serviceDetailLines(REMOVE, { ...fresh, removeUsed: true }, REJECT_TEXT), ['이번 상점에서는 이미 제거했어요.']);
  });
  test('서로 영향 없음: 강화만 썼으면 제거 설명은 그대로', () => {
    assert.deepEqual(serviceDetailLines(REMOVE, { ...fresh, upgradeUsed: true }, REJECT_TEXT), REMOVE.text);
    assert.deepEqual(serviceDetailLines(UPGRADE, { ...fresh, removeUsed: true }, REJECT_TEXT), UPGRADE.text);
  });
  test('토스트 문구와 같고 마침표·해요체', () => {
    for (const k of ['removeUsed', 'upgradeUsed']) assert.match(REJECT_TEXT[k], /^이번 상점에서는 이미 (제거|강화)했어요\.$/);
  });
  test('호버·탭·선택은 같은 경로(panelKey → detailFor)', () => {
    const f = createPanelFocus();
    f.update('svc:1', 1);
    assert.equal(f.key('coin:0'), 'svc:1'); // 호버
    assert.equal(createPanelFocus().key('svc:1'), 'svc:1'); // 탭·선택
    assert.match(src, /lines: serviceDetailLines\(svc, sh, REJECT_TEXT\)/);
    assert.match(src, /detailFor\(panelKey\(\)\)/);
  });
  test('shop.js 의 소진 문구는 REJECT_TEXT 한 곳에서만 온다', () => {
    assert.ok(!/이번 상점에서는 이미 (강화|제거)했어요/.test(src));
  });
});
