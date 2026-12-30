// FX75: 상점 하단 패널 — 앞·뒤·잭팟 확률이 코인 전수에서 독립 줄로 항상 나오고, 폭 제한에서도 숫자를 자르지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { shopCoinPanel, oddsLine } from '../../src/client/coininfo.js';
import { measureText } from '../../src/client/text.js';

const C = contentV2();
const raw = loadRawV2();
const ids = raw.coins.coins.map((c) => c.id);
const viewOf = (id, up = { H: 0, T: 0 }, merged = false) => C.coinView({ id, up, merged });
const PANEL_W = 344;

test('상점 패널 모델: 코인 전수 — oddsText 는 앞·뒤·잭팟(또는 잭팟 없음)을 모두 담는다', () => {
  for (const id of ids) {
    const m = shopCoinPanel(viewOf(id), { rarity: '일반' });
    assert.match(m.oddsText, /^앞 \d+% · 뒤 \d+% · 잭팟 (\d+%|없음)$/, id);
    assert.ok(!/앞면 \d+%/.test(m.sub), `${id}: 부제에 확률 중복 없음`);
  }
});

test('잭팟 0 코인은 잭팟 없음, 있는 코인은 % 숫자', () => {
  assert.match(shopCoinPanel(viewOf('ZIZ_rhythm'), { rarity: '희귀' }).oddsText, /잭팟 없음$/);
  assert.match(shopCoinPanel(viewOf('BAS_jab'), { rarity: '기본' }).oddsText, /잭팟 \d+%$/);
});

test('강화·합성된 코인도 확률 줄이 있다', () => {
  for (const id of ids.slice(0, 40)) {
    const m = shopCoinPanel(viewOf(id, { H: 1, T: 1 }, true), { rarity: '희귀' });
    assert.match(m.oddsText, /잭팟 (\d+%|없음)$/, id);
  }
});

test('확률 줄은 패널 폭 안(말줄임 없이)', () => {
  for (const id of ids) {
    const m = shopCoinPanel(viewOf(id), { rarity: '희귀' });
    assert.ok(!m.oddsText.includes('…'), id);
    assert.ok(measureText(m.oddsText, 'sm') <= PANEL_W, `${id}: ${measureText(m.oddsText, 'sm')}px`);
  }
  assert.ok(oddsLine({ H: 100, T: 100, E: 100 }).length < 40);
});

test('shop.js 는 확률 줄을 따로 그린다(부제 오른쪽 맨 끝 한 줄에 몰지 않음)', () => {
  const src = fs.readFileSync(new URL('../../src/client/scenes/shop.js', import.meta.url), 'utf8');
  assert.match(src, /shopCoinPanel\(/);
  assert.match(src, /panel\.oddsText/);
  assert.ok(!/coinSubline\(v, \{ rarity: rarityLabel\(v\.rarity\), odds: true/.test(src));
});
