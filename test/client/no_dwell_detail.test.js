// FX42: 툴팁·패널 모듈에 "머문 시간으로 상세 승격" 패턴이 다시 생기면 실패한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createTipPolicy } from '../../src/client/battle/v2/tipmode.js';
import * as layout from '../../src/client/keywords/layout.js';
import * as draw from '../../src/client/keywords/draw.js';

const ROOT = path.resolve(import.meta.dirname, '../../src/client');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const BAD = /DETAIL_MS|dwellMs|heldMs|BUTTON_HOLD_MS/;

test('클라이언트 코드에 머무름 승격 패턴이 없다', () => {
  for (const f of walk(ROOT)) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      const code = l.replace(/\/\/.*$/, '');
      assert.ok(!BAD.test(code), `${path.relative(ROOT, f)}:${i + 1} ${l.trim()}`);
    });
  }
  assert.equal('DETAIL_MS' in layout, false);
  assert.equal('dwellMs' in draw, false);
});

test('버튼 툴팁: 시간이 아니라 Shift·롱프레스로만 다시 본다', () => {
  const p = createTipPolicy({ free: 0 });
  assert.equal(p.heldMs, undefined);
  assert.equal(p.buttonAllowed('throw'), false);
  assert.equal(p.buttonAllowed('throw', { shift: true }), true);
});
