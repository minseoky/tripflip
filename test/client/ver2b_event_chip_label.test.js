// VER2b: 이벤트 선택지 라벨의 재화 수치는 「칩 +N」 으로 적는다(맨 「+N」·「+ +90」 금지 — 불길한 선물 상자 캡처에서 발견).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const BARE = /(?:^|[(,/→+]\s*)\+\d/;

function labels(file) {
  const out = [];
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) (k === 'label' && typeof v === 'string' ? out.push(v) : walk(v));
  };
  walk(JSON.parse(readFileSync(file, 'utf8')));
  return out;
}

for (const f of ['data/v2/events.json', 'data/v2/curse_spec.json']) {
  test(`${f}: 선택지 라벨에 맨 +N 재화 표기 없음`, () => {
    const bad = labels(f).filter((l) => BARE.test(l.replace(/^[^(]*/, '')));
    assert.deepEqual(bad, []);
  });
}

test('불길한 선물 상자 라벨은 칩 +90', () => {
  const l = labels('data/v2/events.json').find((x) => x.startsWith('열어 본다 (50%: 희귀 코인'));
  assert.ok(l && l.includes('칩 +90') && !l.includes('+ +'), l);
});
