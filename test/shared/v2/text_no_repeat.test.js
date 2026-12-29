// 가드: 플레이어 대면 설명 문구에 같은 낱말이 3번 이상 연달아 반복되면 실패한다.
// (사고 사례: 밑 빠진 컵 "뽑을 뽑을 뽑을 … 더미를 다시 섞을 때마다 뽑기 1." — 비멱등 치환 도구가 앞말을 7번 덧붙였다.)
// 의성어 대사(적 quote·flavor 의 "똑. 똑. 똑." 같은 것)는 의도된 반복이라 설명 문구 필드만 검사한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (f) => JSON.parse(readFileSync(new URL(`../../../data/v2/${f}.json`, import.meta.url), 'utf8'));
const REPEAT = /(\S{1,6})(\s+\1){2,}/;
const DESC_KEYS = new Set(['text', 'desc', 'mechanic', 'label', 'resultText', 'elseText', 'short', 'long']);

function collect(o, path, out) {
  if (Array.isArray(o)) o.forEach((v, i) => collect(v, `${path}/${i}`, out));
  else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string' && DESC_KEYS.has(k)) out.push([`${path}/${k}`, v]);
      else collect(v, `${path}/${k}`, out);
    }
  }
}

for (const f of ['coins', 'relics', 'items', 'events', 'enemies', 'keywords', 'species', 'tips', 'help']) {
  test(`설명 문구에 같은 낱말 3연속 반복 없음 — data/v2/${f}.json`, () => {
    const out = [];
    collect(load(f), f, out);
    const bad = out.filter(([, s]) => REPEAT.test(s)).map(([p, s]) => `${p}: ${s}`);
    assert.deepEqual(bad, []);
  });
}
