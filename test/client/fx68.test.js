// FX68 — 「배드 바이브」 = 하우스가 고용한 직원(적을 부르는 이름). "나쁜 상태를 거는 행동" 은 키워드 방해(intent_hinder)가 전담한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createKeywordIndex } from '../../src/shared/keywords.js';
import { HINT_BITS, validateSchedule } from '../../src/client/explain/schedule.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
const kwRaw = json('v2/keywords.json');
const idx = createKeywordIndex(kwRaw);
const ids = (t) => idx.spans(t).map((s) => s.id);
const HUB_TIP = '배드 바이브는 하우스가 고용한 직원이다.';

describe('FX68 용어 일원화', () => {
  test('허브 팁 문장은 새 키워드 bad_vibe 에 걸리고 방해(intent_hinder)에는 걸리지 않는다', () => {
    assert.ok(ids(HUB_TIP).includes('bad_vibe'));
    assert.ok(!ids(HUB_TIP).includes('intent_hinder'));
  });
  test('방해의 별칭에 배드 바이브가 없다 · 방해라는 말은 그대로 방해에 걸린다', () => {
    const k = kwRaw.keywords.find((x) => x.id === 'intent_hinder');
    assert.ok(!k.aliases.includes('배드 바이브'));
    assert.ok(ids('적이 방해를 걸어요').includes('intent_hinder'));
  });
  test('bad_vibe 사전 항목: 이름·직원 뜻·해요체·short ≤24자·스캔 대상', () => {
    const k = kwRaw.keywords.find((x) => x.id === 'bad_vibe');
    assert.equal(k.name, '배드 바이브');
    assert.equal(k.category, 'term');
    assert.match(k.short, /직원/);
    assert.ok([...k.short].length <= 24);
    assert.match(k.long, /적/);
    assert.ok(!/나쁜 상태/.test(k.long));
    assert.notEqual(k.scan, false);
  });
  test('배드 바이브를 쓰는 v2 사용자 노출 문구는 "나쁜 상태를 거는 행동" 뜻이 없다(허용 목록 상수)', () => {
    const ALLOW = new Set(['data/v2/keywords.json']); // bad_vibe 정의 자체
    const ACTION = /(나쁜 상태|약화|취약|징크스|걸어|건다|거는|방해)/;
    const hits = [];
    const walk = (f, v) => {
      if (typeof v === 'string') {
        for (const s of v.split(/(?<=[.!?。])\s+/)) if (s.includes('배드 바이브') && ACTION.test(s) && !ALLOW.has(f)) hits.push(`${f}: ${s}`);
      } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(f, x);
    };
    for (const f of readdirSync(new URL('../../data/v2/', import.meta.url))) if (f.endsWith('.json')) walk(`data/v2/${f}`, json(`v2/${f}`));
    walk('data/flavor.json', json('flavor.json'));
    assert.deepEqual(hits, []);
  });
  test('허브 팁(loreTips)에 근무표가 없고 배드 바이브 팁은 첫 문장만 남는다', () => {
    const tips = json('flavor.json').loreTips;
    assert.ok(!tips.some((t) => t.includes('근무표')));
    assert.ok(tips.includes(HUB_TIP));
  });
  test('키워드 개수·점진 공개 스케줄·HINT_BITS 일관', () => {
    const doc = json('v2/concepts_schedule.json');
    assert.equal(kwRaw.keywords.length, 39);
    assert.deepEqual(validateSchedule(doc, kwRaw.keywords.map((k) => k.id)), []);
    assert.ok(HINT_BITS.includes('bad_vibe'));
    assert.ok(HINT_BITS.length <= 48, '비트마스크 키 hn + 16진 12자리 한도');
    for (const c of doc.concepts) assert.ok(HINT_BITS.includes(c.id), c.id);
  });
});
