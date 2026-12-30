// FX77: 주머니 보기 하단 카드 — 앞·뒤·잭팟 확률 독립 줄 + ★ 잭팟 줄. 상점 하단 패널(FX75)의 shopCoinPanel 을 재사용한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../src/shared/v2/index.js';
import { loadRawV2 } from '../helpers/c1_v2.js';
import { shopCoinPanel } from '../../src/client/coininfo.js';
import { INFO_PANEL } from '../../src/client/scenes/pouchview.js';

const RAW = loadRawV2();
RAW.tuning = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(RAW);
const SRC = readFileSync(new URL('../../src/client/scenes/pouchview.js', import.meta.url), 'utf8');
const view = (id) => C.coinView({ id, up: { H: 0, T: 0 }, merged: false });

test('주머니 카드 확률 줄: 앞 N% · 뒤 N% · 잭팟 N%(0 = 잭팟 없음), 부제에는 확률이 없다', () => {
  const a = shopCoinPanel(view('BAS_jab'), { rarity: '일반' });
  assert.match(a.oddsText, /^앞 \d+% · 뒤 \d+% · 잭팟 (\d+%|없음)$/);
  assert.ok(!/앞면 \d+%/.test(a.sub));
  const none = shopCoinPanel(view('ZIZ_rhythm'), { rarity: '일반' });
  assert.match(none.oddsText, /잭팟 없음$/);
});

test('주머니 하단 카드가 shopCoinPanel 의 oddsText 와 ★ 잭팟 줄(jackpotRowText)을 그린다', () => {
  assert.match(SRC, /shopCoinPanel\(v,/);
  assert.match(SRC, /panel\.oddsText/);
  assert.match(SRC, /jackpotRowText\(v\)/);
  assert.ok(!/odds: true/.test(SRC), '예전 `앞면 N%` 부제 호출이 남음');
});

test('카드가 캔버스(360) 안에 있고 격자 테두리와 겹치지 않는다', () => {
  assert.ok(INFO_PANEL.y + INFO_PANEL.h <= 356, `바닥 ${INFO_PANEL.y + INFO_PANEL.h}`);
  const gridBottom = 94 - 4 + 188 + 8; // GRID.y - 4 + GRID.h + 8
  assert.ok(INFO_PANEL.y >= gridBottom, `카드 ${INFO_PANEL.y} < 격자 바닥 ${gridBottom}`);
});

test('잭팟이 앞+뒤 그대로가 아닌 코인은 ★ 잭팟 줄이 있다(그림자 나방), 그대로인 코인(검은 고양이·눌 징크스 복구)은 없다', () => {
  assert.ok(view('NUL_moth').jackpotText);
  assert.ok(!view('NUL_black_cat').jackpotText);
  assert.ok(!view('NUL_inverse_coin').jackpotText);
});
