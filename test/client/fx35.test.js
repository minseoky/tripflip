import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coinDisplayName, coinNameText, fitCoinName } from '../../src/client/coinname.js';

const mk = (up, merged = false, extra = {}) => ({ id: 'X', name: '이름', merged, faces: { H: { up: !!up.H }, T: { up: !!up.T } }, ...extra });
describe('FX35 coinDisplayName', () => {
  it('강화 0/H/T/양면', () => {
    assert.equal(coinDisplayName(mk({})).suffix, '');
    assert.equal(coinDisplayName(mk({ H: 1 })).suffix, '+');
    assert.equal(coinDisplayName(mk({ T: 1 })).suffix, '+');
    assert.equal(coinDisplayName(mk({ H: 1, T: 1 })).suffix, '++');
    assert.equal(coinDisplayName(mk({ H: 1 })).state, '강화 앞면');
    assert.equal(coinDisplayName(mk({ T: 1 })).state, '강화 뒷면');
    assert.equal(coinDisplayName(mk({ H: 1, T: 1 })).state, '양면 강화');
  });
  it('합성은 접미와 별개', () => {
    assert.equal(coinNameText(mk({ H: 1, T: 1 }, true)), '◆ 이름++');
    assert.equal(coinNameText(mk({}, true)), '◆ 이름');
    assert.equal(coinNameText(mk({})), '이름');
    assert.equal(coinDisplayName(mk({ H: 1, T: 1 }, true)).state, '합성');
  });
  it('저주·직업 코인도 같은 규칙, 이름 문자열은 불변', () => {
    const v = mk({ H: 1 }, false, { rarity: 'curse', job: true });
    assert.equal(coinNameText(v), '이름+');
    assert.equal(v.name, '이름');
  });
  it('폭이 모자라면 이름만 줄이고 접미·마크는 보존', () => {
    const m = (t) => Array.from(t).length * 6;
    const v = mk({ H: 1, T: 1 }, true, { name: '아주아주긴코인이름' });
    const f = fitCoinName(v, 60, m, 8);
    assert.equal(f.suffix, '++');
    assert.ok(f.merged && f.truncated && f.base.endsWith('…'));
    assert.ok(m(f.base) + m(f.suffix) + 8 <= 60);
  });
});

describe('FX35 표시 지점 전수(정적)', () => {
  const SITES = ['gfx/coins.js', 'runscreens/cards.js', 'runscreens/picker.js', 'scenes/pouchview.js', 'scenes/shop.js', 'scenes/coindetail.js', 'scenes/rest.js', 'runscreens/model.js', 'gfx/coinfaces.js', 'coininfo.js'];
  for (const f of SITES) {
    it(`${f} 는 coinname 모듈을 쓴다`, () => {
      const src = readFileSync(new URL(`../../src/client/${f}`, import.meta.url), 'utf8');
      assert.match(src, /coinname\.js/);
    });
  }
  it('엔진: 합성은 양면 강화를 같이 건다(항상 ◆ 이름++)', () => {
    const src = readFileSync(new URL('../../src/shared/pouch.js', import.meta.url), 'utf8');
    assert.match(src, /merged = true;\s*\n\s*p\.cards\[keep\]\.up = \{ H: 1, T: 1 \}/);
  });
});
