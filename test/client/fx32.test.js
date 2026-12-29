// FX32: ① 키워드 "소진"(consume) 매칭·풀어쓰기 ② 문구 속 코인 이름 참조 — 사전(긴 이름 우선·오탐 목록)·구조화 참조(addCoin)·패널 항목(coinTooltipModel 재사용).
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createKeywordIndex, segmentLine } from '../../src/shared/keywords.js';
import { createCoinRefs, bracketCoinSpans, PLAIN_WORD_NAMES, isCoinRefId } from '../../src/shared/coinrefs.js';
import { consumeSentence, faceSentence } from '../../src/client/gfx/facetone.js';
import { setKeywords, setCoinRefs, kwIndex } from '../../src/client/keywords/index.js';
import { coinRefEntry, CURSE_WHEN } from '../../src/client/keywords/coinref.js';
import { keywordsFor } from '../../src/client/keywords/draw.js';
import { keywordLines, panelModel } from '../../src/client/keywords/layout.js';
import { contentV2, useMeasure } from '../helpers/c1_v2.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
const kwRaw = json('v2/keywords.json');
const coins = json('v2/coins.json').coins;
const refs = createCoinRefs(coins);
const idx = createKeywordIndex(kwRaw, refs);
const ids = (t) => idx.spans(t).map((s) => s.id);

describe('FX32 소진 키워드', () => {
  test('사전: id consume · 이름 소진 · short ≤24자 · 일회용과 구분 한 줄', () => {
    const k = kwRaw.keywords.find((x) => x.id === 'consume');
    assert.equal(k.name, '소진');
    assert.equal(k.short, '쓴 만큼 0이 돼요');
    assert.ok([...k.short].length <= 24);
    assert.match(k.long, /그 수치가 0이 돼요/);
    assert.match(k.long, /일회용과는 달라요/);
    assert.match(kwRaw.keywords.find((x) => x.id === 'oneshot').long, /소진과는 달라요/);
    assert.equal(kwRaw.keywords.length, 39);
  });
  test('면 문구의 "(소진)" 이 키워드로 잡힌다(괄호·숫자 뒤·조사)', () => {
    assert.ok(ids('🔥1 피해 4+열기×3(소진)').includes('consume'));
    assert.ok(ids('🔥1 피해 1+방어(소진)').includes('consume'));
    assert.ok(ids('🔥1 피해 2+적 용해×2(소진)').includes('consume'));
    assert.ok(ids('소진은 0으로 만들어요').includes('consume'));
    assert.ok(!ids('소진돼서').includes('consume'));
  });
  test('(소진) 면 문구 14개 전부 풀어쓰기에 어떤 값이 0이 되는지 나온다', () => {
    let n = 0;
    for (const c of coins) for (const f of ['H', 'T']) for (const part of [c.faces[f], c.up && c.up[f]]) {
      const t = part && part.text;
      if (!t || !t.includes('(소진)')) continue;
      n += 1;
      const s = faceSentence(t, part);
      assert.match(s, /^피해를 계산하고 나면 /, t);
      assert.match(s, /열기가 0이 돼요\(소진\)|내 방어가 0이 돼요\(소진\)|(용해|취약|약화|힘|가시)[가이] 사라져요\(소진\)/, t);
    }
    assert.ok(n >= 14);
    assert.equal(consumeSentence('🔥1 피해 5'), '');
  });
  test('소진 설명이 엔진 동작과 같다: 계산 즉시 0(열기 7: 4+7×3 = 25 → 열기 0)', async () => {
    const { amountOf } = await import('../../src/shared/v2/dsl.js').then((m) => ({ amountOf: m.computeAmount }));
    const amt = amountOf({ op: 'damage', n: 4, scale: { by: 'heat', mul: 3, consume: true } }, (by) => (by === 'heat' ? 7 : 0));
    assert.equal(amt.n, 25);
    assert.deepEqual(amt.consume, ['heat']);
  });
});

describe('FX32 코인 이름 사전', () => {
  test('코인 186종 이름이 전부 사전에 있다(긴 이름 우선: 접힌 시계 코인)', () => {
    assert.equal(refs.list.length, coins.length);
    for (const c of coins) assert.ok(refs.names.has(c.name), c.name);
    const s = refs.spans('접힌 시계 코인 1');
    assert.equal(s.length, 1);
    assert.equal(s[0].coinId, 'UNC_time_warp');
  });
  test('저주 코인 이름은 어디서든, 추가·N장 문맥도 잡힌다', () => {
    assert.deepEqual(refs.spans('납 조각 추가 · 뽑기 3 · 방어 4').map((s) => s.coinId), ['CUR_lead_slug']);
    assert.deepEqual(refs.spans('뽑을 더미에 납 조각 1장.').map((s) => s.coinId), ['CUR_lead_slug']);
    assert.deepEqual(refs.spans('납 조각이 손바닥에 떨어진다').map((s) => s.coinId), ['CUR_lead_slug']);
    assert.deepEqual(refs.spans('나쁜 기운과 연체 고지서').map((s) => s.coinId), ['CUR_bad_vibe', 'CUR_late_fee']);
    assert.deepEqual(refs.spans("저주 코인 '납 조각' 1장").map((s) => s.coinId), ['CUR_lead_slug']);
  });
  test('오탐 목록: 일반 낱말과 겹치는 이름은 따옴표·"코인"·괄호 목록이 있을 때만', () => {
    for (const n of ['집게', '탈피', '후광', '쉿', '합창', '정전기']) {
      assert.ok(PLAIN_WORD_NAMES.includes(n) || [...n].length <= 3, n);
      assert.deepEqual(refs.spans(`${n}은 무그의 것이다`), [], n);
      assert.deepEqual(refs.spans(`보스가 ${n} 후 2 가 온다`), [], n);
    }
    assert.equal(refs.spans('「집게」').length, 1);
    assert.equal(refs.spans('집게 코인을 얻는다').length, 1);
    assert.equal(refs.spans('약화(집게)를 건다').length, 1);
    assert.equal(refs.spans('다단 공격(더블 딥·삼연타)마다').length, 2);
    assert.deepEqual(refs.spans('발광 벌레들이 느리게 춤춘다'), []);
    assert.equal(refs.spans('50%: 발광 벌레 코인 / 50%').length, 1);
  });
  test('단어 경계: 앞뒤 글자가 붙으면 잡지 않는다', () => {
    assert.deepEqual(refs.spans('재납 조각 추가'), []);
    assert.deepEqual(refs.spans('납 조각난 추가'), []);
  });
  test('키워드와 겹치면 코인 이름이 이긴다 / 키워드는 그대로', () => {
    const sp = idx.spans('「납 조각」을 받으면 열기 +1 징크스 2');
    assert.deepEqual(sp.map((s) => s.id), ['coin:CUR_lead_slug', 'heat', 'jinx']);
  });
  test('구조화 참조: addCoin 면 19곳은 전부 면 문구에서 그 코인 ID 를 되찾는다(문자열 검색과 데이터 ID 가 같다)', () => {
    let n = 0;
    for (const c of coins) for (const f of ['H', 'T']) for (const part of [c.faces[f], c.up && c.up[f]]) {
      if (!part) continue;
      const adds = [];
      const walk = (l) => { for (const e of l || []) { if (e.op === 'addCoin') adds.push(e.coin); walk(e.then); walk(e.else); walk(e.effects); } };
      walk(part.instant); walk(part.payout);
      if (!adds.length) continue;
      n += 1;
      const found = refs.spans(part.text).map((s) => s.coinId);
      for (const a of adds) assert.ok(found.includes(a), `${c.id}.${f} ${part.text}: ${a} ↔ ${found}`);
    }
    assert.equal(n, 19);
  });
  test('data/v2 전체 문구 전수: 코인 면 20 · 그 밖 29곳이 코인 참조, 참조는 전부 실제 코인 ID(미해결 0)', () => {
    const SKIP = ['coin_pool_spec.json', 'job_spec.json', 'glossary.json', 'curse_spec.json', 'status_spec.json'];
    const files = readdirSync(new URL('../../data/v2/', import.meta.url)).filter((f) => f.endsWith('.json') && !SKIP.includes(f));
    const byFile = {};
    for (const f of files) {
      const walk = (v, p) => {
        if (typeof v === 'string') {
          if (/\.(name|id|art|icon|species|unlock)$/.test(p) || /\.refs\[\d+\]\.text$/.test(p)) return; // FX56: 이벤트 refs[].text 는 라벨 속 구절(라벨에서 이미 센다)
          for (const h of refs.spans(v)) { assert.ok(refs.has(h.coinId), h.coinId); byFile[f] = (byFile[f] || 0) + 1; }
        } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
        else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${p}.${k}`);
      };
      walk(json(`v2/${f}`), '');
    }
    const total = Object.values(byFile).reduce((a, b) => a + b, 0);
    assert.equal(byFile['coins.json'], 20);
    assert.equal(total - byFile['coins.json'], 29, JSON.stringify(byFile));
  });
});

describe('FX32 표시용 「」·구간', () => {
  test('bracketCoinSpans: 코인 이름만 감싼다(이미 따옴표면 그대로)', () => {
    const t = '납 조각 추가 · 뽑기 3';
    const b = bracketCoinSpans(t, idx.spans(t));
    assert.equal(b.text, '「납 조각」 추가 · 뽑기 3');
    assert.equal(b.text.slice(b.spans[0].start, b.spans[0].end), '「납 조각」');
    const q = "저주 코인 '납 조각' 1장";
    assert.equal(bracketCoinSpans(q, idx.spans(q)).text, q);
    const k = '열기 +1';
    assert.equal(bracketCoinSpans(k, idx.spans(k)).text, k);
  });
  test('segmentLine: 코인 이름은 "coin", 키워드는 true', () => {
    const t = '납 조각 추가 · 열기 +1';
    const b = bracketCoinSpans(t, idx.spans(t));
    const segs = segmentLine([b.text], b.text, b.spans)[0];
    assert.ok(segs.some(([s, on]) => on === 'coin' && s === '「납 조각」'));
    assert.ok(segs.some(([s, on]) => on === true && s === '열기'));
  });
});

describe('FX32 패널 항목(coinTooltipModel 재사용)', () => {
  useMeasure((ch) => (/[가-힣]/.test(ch) ? 8 : 5));
  let content;
  before(() => {
    content = contentV2();
    setKeywords(kwRaw);
    setCoinRefs(content.listCoins(), (id) => content.coinView({ id, up: { H: 0, T: 0 }, merged: false }));
  });

  test('납 조각 카드: 이름·저주 코인·타이밍 칩·"손에 들어오면 첫 토스 직후 자동으로 던져져요"·앞/뒤 효과·확률', () => {
    const e = coinRefEntry('coin:CUR_lead_slug');
    assert.equal(e.category, 'coinref');
    assert.equal(e.name, '납 조각');
    assert.equal(e.rarity, 'curse');
    assert.equal(e.chip.timing, 'firstToss');
    assert.match(e.long, /^저주 코인\n/);
    assert.ok(e.long.includes(CURSE_WHEN.firstToss));
    assert.match(e.long, /앞면 🔥1 없음/);
    assert.match(e.long, /뒷면 🔥2 징크스 2/);
    assert.match(e.long, /앞 \d+% · 뒤 \d+% · 잭팟 \d+%/);
    assert.match(e.short, /^저주 · 첫 토스 직후 자동\n앞 🔥1 없음 \/ 뒷 🔥2 징크스 2$/);
  });
  test('모든 코인 카드가 필수 필드(이름·등급·앞/뒤 효과·확률)를 가진다 — 누락 0', () => {
    for (const c of coins) {
      const e = coinRefEntry(`coin:${c.id}`);
      assert.ok(e, c.id);
      assert.equal(e.name, c.name);
      assert.ok(e.model.faces.H.text && e.model.faces.T.text, c.id);
      assert.ok(e.model.oddsText, c.id);
      assert.ok(e.long.includes('앞면') && e.long.includes('뒷면') && e.short, c.id);
      if (c.rarity === 'curse') assert.ok(e.chip && CURSE_WHEN[e.chip.timing], c.id);
    }
  });
  test('keywordsFor: 저주 인형 앞면 → 나쁜 기운 카드가 패널 맨 위, 키워드가 뒤따른다(최대 5)', () => {
    const doll = coins.find((c) => c.id === 'UNC_hex_doll');
    const list = keywordsFor([doll.faces.H.text, doll.faces.T.text]);
    assert.equal(list[0].id, 'coin:CUR_bad_vibe');
    assert.ok(list.length <= 5);
    assert.ok(list.slice(1).every((k) => k.category !== 'coinref'));
  });
  test('코인 카드는 한 패널에 최대 2장, 점진 공개 게이트를 타지 않는다', () => {
    const list = keywordsFor(['「납 조각」 「나쁜 기운」 「연체 고지서」 추가']);
    assert.equal(list.filter((k) => k.category === 'coinref').length, 2);
  });
  test('panelModel: 코인 카드 행은 미니 코인이 들어갈 높이(≥20)', () => {
    const e = coinRefEntry('coin:CUR_lead_slug');
    for (const detail of [true, false]) {
      const m = panelModel([e], { detail });
      assert.ok(m.rows[0].h >= 20);
      assert.ok(m.h > 0);
    }
  });
  test('keywordLines: 코인 이름은 「」 로 감싸 줄바꿈되고 구간이 맞는다', () => {
    const spansOf = (t) => kwIndex().spans(t);
    const kl = keywordLines('납 조각 추가 · 뽑기 3 · 방어 4', 300, 'sm', spansOf);
    assert.equal(kl.lines.join(''), '「납 조각」 추가 · 뽑기 3 · 방어 4');
    assert.ok(kl.segs[0].some(([s, on]) => on === 'coin' && s === '「납 조각」'));
  });
  test('코인 이름 참조 끄기(v1): 같은 문구가 코인으로 안 잡힌다', () => {
    setCoinRefs(null);
    assert.ok(!kwIndex().spans('납 조각 추가').some((s) => isCoinRefId(s.id)));
    setCoinRefs(content.listCoins(), (id) => content.coinView({ id, up: { H: 0, T: 0 }, merged: false }));
  });
});
