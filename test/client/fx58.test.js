// FX58: 열기 불꽃 표기 일관성 — 면 문구의 🔥N 은 어디서나 "불꽃 안에 숫자" 배지 한 토큰으로 그려져야 한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { diffParts } from '../../src/client/coininfo.js';
import { upgradePreview } from '../../src/client/runscreens/model.js';
import { chars, badgeOf } from '../../src/client/gfx/heaticon.js';

const C = contentV2();
const coinIds = loadRawV2().coins.coins.map((c) => c.id);

describe('열기 배지 토큰(FX58)', () => {
  test('chars: 🔥N 은 한 토큰, 🔥→N 은 [불꽃]→[배지]', () => {
    assert.deepEqual(chars('🔥3 피해 6'), ['🔥3', ' ', '피', '해', ' ', '6']);
    assert.deepEqual(chars('🔥→3'), ['🔥', '→', '🔥3']);
    assert.equal(badgeOf('🔥3').n, 3);
  });

  test('diffParts: 코인 전수 × 면 강화 — 어떤 토막도 숫자 없는 🔥 로 끝나지 않고, 이어 붙이면 강화 후 문구와 같다', () => {
    let n = 0;
    for (const id of coinIds) {
      for (const face of ['H', 'T']) {
        const card = { id, up: { H: 0, T: 0 }, merged: false };
        if (!C.coinView(card).faces[face]) continue;
        const pv = upgradePreview(C, card, face);
        const parts = diffParts(pv.from, pv.to);
        if (!parts.length) continue;
        assert.equal(parts.map((p) => p.text).join(''), pv.to, `${id}/${face}`);
        for (const p of parts) {
          const cs = chars(p.text);
          const hadBare = (s) => chars(s).some((c) => c === '🔥');
          if (!hadBare(pv.to)) assert.ok(!cs.includes('🔥'), `${id}/${face}: 불꽃만 떨어진 토막 "${p.text}"`);
          if (/^\d+$/.test(p.text)) assert.ok(!/🔥$/u.test(parts[parts.indexOf(p) - 1]?.text || ''), `${id}/${face}: 불꽃 바로 뒤에 숫자 토막`);
        }
        n++;
      }
    }
    assert.ok(n > 50, `비교 대상 ${n}`);
  });
});

describe('정적 가드(FX58)', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
  const files = walk('src/client');
  test('면 문구를 숫자 경계로 쪼개 그리는 코드는 coininfo.diffParts 하나뿐', () => {
    const bad = files.filter((f) => /\.split\(\/\(\\d\+?\)\/\)/.test(fs.readFileSync(f, 'utf8')));
    assert.deepEqual(bad, []);
  });
  test('🔥 리터럴 뒤에 숫자를 따로 그리는 패턴(`🔥` + 공백 + 숫자 변수 drawText)이 없다', () => {
    const bad = [];
    for (const f of files) {
      fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
        if (/drawText\([^)]*['"`]🔥['"`]/.test(l)) bad.push(`${f}:${i + 1}`);
      });
    }
    assert.deepEqual(bad, []);
  });
});
