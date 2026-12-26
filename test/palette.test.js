// ART_BIBLE §13 — 팔레트 정본 파일(palette/trip32.hex, trip32_ramps.json)과 문서 §2.1 표의 일치 검사.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const hex = readFileSync(join(root, 'palette/trip32.hex'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
const ramps = JSON.parse(readFileSync(join(root, 'palette/trip32_ramps.json'), 'utf8'));
const bible = readFileSync(join(root, 'docs/ART_BIBLE.md'), 'utf8');

test('trip32.hex: 32색, rrggbb, 중복 없음, 순흑/순백 없음', () => {
  assert.equal(hex.length, 32);
  for (const h of hex) assert.match(h, /^[0-9a-f]{6}$/);
  assert.equal(new Set(hex).size, 32);
  assert.ok(!hex.includes('000000') && !hex.includes('ffffff'));
});

test('trip32_ramps.json: 램프는 어두움→밝음, 인덱스 유효, primary 는 32개 전부', () => {
  const lum = (h) => {
    const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  for (const [name, idx] of Object.entries(ramps.ramps)) {
    assert.ok(idx.length >= 4, name);
    for (let i = 0; i < idx.length; i++) {
      assert.ok(Number.isInteger(idx[i]) && idx[i] >= 0 && idx[i] < 32, `${name}[${i}]`);
      if (i) assert.ok(lum(hex[idx[i]]) > lum(hex[idx[i - 1]]), `${name} 단계 ${i} 가 더 밝지 않음`);
    }
  }
  for (let i = 0; i < 32; i++) assert.ok(ramps.ramps[ramps.primary[String(i)]], `primary ${i}`);
  assert.equal(ramps.neon.length, 6);
  assert.equal(ramps.names.length, 32);
  for (const g of Object.values(ramps.cycle)) for (const i of g) assert.ok(i >= 0 && i < 32);
  for (const i of Object.values(ramps.outline)) assert.ok(i >= 0 && i < 32);
});

test('ART_BIBLE §2.1 표의 HEX 가 trip32.hex 와 순서대로 일치', () => {
  const rows = [...bible.matchAll(/\|\s*T(\d\d)\s*\|\s*`#([0-9a-f]{6})`\s*\|\s*([a-z_0-9]+)\s*\|/g)];
  assert.equal(rows.length, 32);
  rows.forEach((m, i) => {
    assert.equal(Number(m[1]), i);
    assert.equal(m[2], hex[i], `T${m[1]}`);
    assert.equal(m[3], ramps.names[i], `T${m[1]} 이름`);
  });
});

test('ART_BIBLE §12.4 ID 표: 열 7개, ID 는 백틱 안, 크기 W×H', () => {
  const sec = bible.slice(bible.indexOf('#### 12.4.1'), bible.indexOf('## 13.'));
  const lines = sec.split('\n').filter((l) => l.startsWith('|') && !/^\|[-| ]+\|$/.test(l) && !l.startsWith('| ID |'));
  assert.ok(lines.length >= 20);
  for (const l of lines) {
    const cells = l.slice(1, -1).split('|').map((c) => c.trim());
    assert.equal(cells.length, 7, l);
    assert.match(cells[0], /^`[^`]+`(\s+`[^`]+`)*$/, l);
    assert.match(cells[3], /^\d+[×x]\d+$/, l);
    assert.match(cells[4], /^\d+$/, l);
    assert.match(cells[5], /^(rd|code|reuse:[a-z_0-9]+)$/, l);
  }
});
