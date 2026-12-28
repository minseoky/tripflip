// FX27: 키워드 이름·별칭 충돌 — 같은 낱말이 두 뜻으로 걸리면(예: 코인 '강화' ↔ 적 의도 '강화') 이벤트·상점 문구에서 엉뚱한 설명이 뜬다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findKeywords, findKeywordSpans } from '../../../src/shared/keywords.js';

const load = (p) => JSON.parse(readFileSync(p, 'utf8')).keywords;
const V2 = load('data/v2/keywords.json');

// 한 낱말에 두 항목(핵심 '방어' = 내 방어, 의도 '방어' = 적이 이번 턴에 쌓는 방어)은 허용하되, 둘 중 하나 이상이 scan:false 여야 한다
// (문구의 '방어 5' 가 적 의도 설명으로 뜨면 안 된다 — FX27).
const SAME_MEANING = new Map([['방어', ['block', 'intent_defend']]]);
// 게임 행동 낱말(휴식·상점·이벤트의 동사) — 키워드 이름이 되면 이 뜻과 충돌한다.
const ACTION_WORDS = ['강화', '합성', '제거', '변환', '교환', '리포지'];

function names(list) {
  const m = new Map();
  for (const k of list) for (const n of [k.name, ...(k.aliases || [])]) { if (!m.has(n)) m.set(n, []); m.get(n).push(k.id); }
  return m;
}

describe('v2 키워드 낱말 충돌', () => {
  test('이름·별칭이 두 항목에 걸리면 허용 목록(같은 뜻)에 있어야 한다', () => {
    for (const [n, ids] of names(V2)) {
      if (ids.length > 1) assert.deepEqual(ids, SAME_MEANING.get(n), `'${n}' 가 ${ids.join('·')} 두 항목에 걸림`);
    }
  });

  test('허용 목록의 중복 낱말: 적 의도 쪽은 문구 스캔에서 빠진다(내 방어 문구에 적 설명이 뜨지 않게)', () => {
    for (const [n, ids] of SAME_MEANING) {
      const hits = findKeywords(`${n}을 쌓아요`, V2).map((h) => h.id);
      assert.ok(!hits.some((id) => id.startsWith('intent_')), `${n}: ${hits}`);
      assert.ok(hits.length <= 1 && (hits.length === 0 || hits[0] === ids[0]), n);
    }
  });

  test('행동 낱말(강화·합성·제거·변환·교환·리포지)은 키워드로 걸리지 않는다 — 이벤트·상점 문구의 코인 강화가 적 상태 설명으로 뜨지 않게', () => {
    for (const w of ACTION_WORDS) {
      for (const text of [`${w}해요`, `코인 한 면을 ${w}한다`, `면 ${w}`, `${w}`]) assert.deepEqual(findKeywordSpans(text, V2).filter((h) => text.slice(h.start, h.end).includes(w)).map((h) => h.id), [], `'${text}'`);
    }
  });

  test("적 의도 키워드는 '강화 예고' 로 구분되고 그 문구는 의도 항목으로 걸린다", () => {
    assert.deepEqual(findKeywords('강화 예고', V2).map((h) => h.id), ['intent_buff']);
  });

  test('이벤트·유물·소모품·코인 문구 어디서도 키워드 이름이 아닌 행동 낱말 때문에 의도 항목이 걸리지 않는다', () => {
    for (const f of ['events', 'relics', 'items', 'coins']) {
      let raw;
      try { raw = JSON.parse(readFileSync(`data/v2/${f}.json`, 'utf8')); } catch { continue; }
      const strings = [];
      (function walk(x) { if (typeof x === 'string') strings.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') Object.values(x).forEach(walk); })(raw);
      for (const s of strings) {
        const bad = findKeywords(s, V2).filter((h) => h.id.startsWith('intent_') && h.id !== 'intent_defend' && !/(공격|강화 예고|방해|소환)/.test(s));
        assert.deepEqual(bad.map((h) => h.id), [], `${f}: ${s}`);
      }
    }
  });
});
