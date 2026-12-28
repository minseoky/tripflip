// 자명한 낱말(코인·면·던지기·뒤집기·뽑기·체력·피해·방어·보스·공격/방어 예고)은 키워드 강조·툴팁을 띄우지 않는다.
// (사전·도감에는 남긴다: scan:false). 다른 작업이 keywords.json 을 통째로 덮어써도 여기서 잡힌다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createKeywordIndex } from '../../../src/shared/keywords.js';

const raw = JSON.parse(readFileSync(new URL('../../../data/v2/keywords.json', import.meta.url), 'utf8'));
const QUIET = ['coin', 'face', 'toss', 'hp', 'block', 'damage', 'flip', 'boss', 'intent_attack', 'intent_defend', 'draw'];

test('자명한 키워드는 scan:false 이고 사전에는 남아 있다', () => {
  for (const id of QUIET) {
    const k = raw.keywords.find((x) => x.id === id);
    assert.ok(k, `${id} 가 사전에서 사라졌다`);
    assert.equal(k.scan, false, `${id} 는 본문 강조 금지(scan:false)`);
  }
});

test('본문 스캔에서 코인·면·던지기·뒤집기는 잡히지 않고, 규칙 용어는 잡힌다', () => {
  const idx = createKeywordIndex(raw);
  const ids = (t) => idx.hits(t).map((h) => h.id ?? h.kw?.id ?? h);
  const flat = (t) => JSON.stringify(idx.spans(t));
  for (const w of ['코인을 던지기', '앞면을 뒤집기', '뒷면 피해 6', '보스의 체력', '코인 2장 뽑기']) {
    assert.equal(idx.spans(w).length, 0, `${w} → ${flat(w)}`);
  }
  assert.ok(idx.spans('열기 3 · 취약 2 · 터짐').length >= 3);
});
