// TERM1 — 용어집(data/v2/glossary.json)·키워드 사전(data/v2/keywords.json)·용어 상수(src/shared/v2/terms.js)의 정합.
//  ① 키워드 이름·별칭 충돌 0: 서로 다른 키워드가 같은 이름/별칭을 갖지 않고, 어떤 키워드의 이름도 다른 키워드의 별칭이 아니다
//     (허용 예외는 keyword_collision.test.js 의 SAME_MEANING '방어' 하나 — 둘 중 하나는 scan:false).
//  ② 용어집의 정식 이름이 실제 UI 키워드(name)와 같다. ③ 상수(terms.js)가 용어집 forms 에 있다. ④ 금지 패턴은 전부 컴파일되고 정식 형태를 잡지 않는다.
//  ⑤ 징크스 별칭에 '저주', 일회용 별칭에 '소멸'·'보유' 가 없다(저주 코인·소멸 효과와 충돌 — docs/TERMS.md).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TERM, SOURCE_TERM } from '../../../src/shared/v2/terms.js';
import { faceTextPlain } from '../../../src/shared/v2/migrate.js';
import { findKeywords } from '../../../src/shared/keywords.js';
import { glossaryLexicon } from '../../../tools/slop_lint.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const G = J('data/v2/glossary.json');
const KW = J('data/v2/keywords.json').keywords;
const SAME_MEANING = new Map([['방어', ['block', 'intent_defend']]]);

describe('TERM1 · 키워드 이름·별칭 충돌 0', () => {
  test('같은 낱말이 두 키워드에 걸리지 않는다(허용: 방어 = block·intent_defend, 하나는 scan:false)', () => {
    const owners = new Map();
    for (const k of KW) for (const n of [k.name, ...(k.aliases || [])]) { if (!owners.has(n)) owners.set(n, []); owners.get(n).push(k.id); }
    for (const [n, ids] of owners) {
      if (ids.length === 1) continue;
      assert.deepEqual(ids, SAME_MEANING.get(n), `'${n}' 가 ${ids.join('·')} 에 걸림`);
      assert.ok(KW.filter((k) => ids.includes(k.id)).some((k) => k.scan === false), `'${n}': 둘 중 하나는 scan:false 여야 한다`);
    }
  });
  test('어떤 키워드의 이름도 다른 키워드의 별칭이 아니다', () => {
    for (const k of KW) for (const o of KW) if (o !== k) assert.ok(!(o.aliases || []).includes(k.name), `'${k.name}'(${k.id}) 가 ${o.id} 의 별칭`);
  });
  test('징크스 별칭에 저주 없음(저주 코인 등급과 충돌), 일회용 별칭에 소멸·보유 없음(소멸 효과와 충돌)', () => {
    assert.ok(!KW.find((k) => k.id === 'jinx').aliases.includes('저주'));
    const one = KW.find((k) => k.id === 'oneshot').aliases;
    assert.ok(!one.includes('소멸') && !one.includes('보유'), String(one));
    // '소멸' 에 일회용 설명이, '저주 코인' 에 징크스 설명이 뜨지 않는다(코인 자체는 scan:false 라 아무것도 안 걸린다)
    assert.deepEqual(findKeywords('손에서 코인 1장 소멸', KW).map((h) => h.id).filter((id) => ['oneshot', 'jinx'].includes(id)), []);
    assert.deepEqual(findKeywords('저주 코인 1장 · 저주 2장 보유', KW).map((h) => h.id).filter((id) => ['oneshot', 'jinx'].includes(id)), []);
    assert.deepEqual(findKeywords('징크스 2', KW).map((h) => h.id), ['jinx']);
  });
  test('src/shared/v2/keywords.js 의 내장 복사본이 data/v2/keywords.json 과 같은 별칭을 가진다', async () => {
    const { buildKeywordsJson } = await import('../../../src/shared/v2/keywords.js');
    const emb = buildKeywordsJson().keywords;
    for (const k of KW) assert.deepEqual(emb.find((e) => e.id === k.id)?.aliases, k.aliases, k.id);
  });
});

describe('TERM1 · 용어집 ↔ 키워드 ↔ 상수', () => {
  test('용어집의 정식 이름은 실제 UI 키워드 name 과 같다(keyword 필드가 있는 항목)', () => {
    for (const t of G.terms) {
      if (!t.keyword) continue;
      const k = KW.find((x) => x.id === t.keyword);
      assert.ok(k, `${t.id}: 키워드 ${t.keyword} 없음`);
      assert.equal(k.name, t.name, `${t.id}: 용어집 '${t.name}' ≠ 키워드 '${k.name}'`);
    }
  });
  test('키워드 사전의 모든 항목이 용어집에 있다(의도 5종은 "적 의도" 한 항목, 상태 8종 중 힘·약화·취약·용해·가시는 "상태" 항목)', () => {
    const covered = new Set(G.terms.map((t) => t.keyword).filter(Boolean));
    const grouped = new Set(['intent_attack', 'intent_defend', 'intent_buff', 'intent_hinder', 'intent_summon', 'strength', 'weak', 'vulnerable', 'melt', 'spikes']);
    for (const k of KW) assert.ok(covered.has(k.id) || grouped.has(k.id), `${k.id} 가 용어집에 없다`);
  });
  test('상수(terms.js)는 용어집 const 항목의 정식 이름·허용 형태와 맞는다', () => {
    const byConst = Object.fromEntries(G.terms.filter((t) => t.const).map((t) => [t.const, t]));
    assert.equal(byConst.table.name, TERM.table);
    assert.ok(byConst.table.forms.some((f) => f.startsWith(TERM.onTable)), `'${TERM.onTable}' 가 판의 허용 형태에 없다`);
    assert.equal(byConst.hand.name, TERM.hand);
    assert.ok(byConst.hand.forms.some((f) => f.startsWith(TERM.inHand)));
    assert.ok(byConst.prevCoin.forms.some((f) => f.startsWith(TERM.prevCoin)));
    assert.ok(byConst.thisCoin.forms.some((f) => f.startsWith(TERM.thisCoin)));
    assert.ok(byConst.drawPile.forms.includes(TERM.drawPile) && byConst.drawPile.forms.includes(TERM.discardPile) && byConst.drawPile.forms.includes(TERM.vanishPile));
    assert.equal(byConst.pouch.name, TERM.pouch);
    assert.equal(byConst.mult.name, TERM.mult);
    assert.equal(byConst.run.name, TERM.run);
    assert.equal(byConst.combat.name, TERM.combat);
    assert.ok(byConst.table.forms.some((f) => f.startsWith(SOURCE_TERM.tableCount)));
    assert.ok(byConst.hand.forms.some((f) => f.startsWith(SOURCE_TERM.handSize)));
  });
  test('faceTextPlain 가 상수를 쓴다: 판 위 코인 수 · 손의 코인 수 · 직전 코인 · 손에서 코인 n장 소멸', () => {
    const T = (face) => faceTextPlain(face, { names: {} });
    assert.equal(T({ heat: 1, payout: [{ op: 'damage', n: 2, scale: { by: 'tableCount', mul: 2 } }] }), `🔥1 피해 2+${SOURCE_TERM.tableCount}×2`);
    assert.equal(T({ heat: 0, payout: [{ op: 'block', n: 1, scale: { by: 'handSize' } }] }), `방어 1+${SOURCE_TERM.handSize}`);
    assert.equal(T({ heat: 0, instant: [{ op: 'flip', target: 'prev' }] }), `${TERM.prevCoin} 뒤집기`);
    assert.equal(T({ heat: 0, instant: [{ op: 'clone', target: 'prev' }] }), `${TERM.prevCoin} 복제`);
    assert.equal(T({ heat: 2, instant: [{ op: 'vanishCoin', from: 'hand', select: 'random', n: 1 }] }), `🔥2 ${TERM.hand}에서 코인 1장 소멸`);
    assert.equal(T({ heat: 0, instant: [{ op: 'flip', target: 'all' }] }), `${TERM.onTable} 전부 뒤집기`);
  });
});

describe('TERM1 · 금지 패턴', () => {
  const lex = glossaryLexicon(G);
  test('모든 forbidden 항목은 lint(S25·S39·S40·S41)·scope·use 를 가지고 정규식이 컴파일된다', () => {
    for (const t of G.terms) for (const f of t.forbidden || []) {
      assert.ok(['S25', 'S39', 'S40', 'S41'].includes(f.lint), `${t.id}: lint ${f.lint}`);
      assert.ok(['all', 'system', 'system-only'].includes(f.scope), `${t.id}: scope ${f.scope}`);
      assert.ok(f.use && f.pattern, `${t.id}: use·pattern`);
      assert.doesNotThrow(() => new RegExp(f.pattern, 'u'), `${t.id}: ${f.pattern}`);
    }
    assert.ok(lex.S39.length >= 10 && lex.S40.length >= 3 && lex.S41.length >= 1);
  });
  test('금지 패턴은 허용 형태(forms)와 정식 이름을 잡지 않는다', () => {
    const all = [...lex.S39, ...lex.S40, ...lex.S41];
    for (const t of G.terms) {
      for (const form of [t.name, ...(t.forms || [])]) {
        const text = form.replace(/\(.*?\)/gu, '').trim();
        for (const p of all) assert.ok(!new RegExp(p.pattern, 'u').test(text), `${t.id} 허용 형태 '${text}' 가 ${p.id} 패턴 '${p.pattern}' 에 걸림`);
      }
    }
  });
  test('대표 나쁜 예는 잡히고(판 코인·이번 판·앞 코인·열기 배수·덱), 별개 낱말(판돈·판정·판매)은 안 잡힌다', () => {
    const hit = (text, id) => lex[id].some((p) => new RegExp(p.pattern, 'u').test(text));
    assert.ok(hit('방어 5+판 코인 수', 'S40'));
    assert.ok(hit('손 코인 1장 소멸', 'S40'));
    assert.ok(hit('이번 판 해금', 'S41') && hit('한 판 더', 'S41') && hit('판을 이기면', 'S41'));
    assert.ok(hit('앞 코인 뒤집기', 'S39') && hit('열기 배수', 'S39') && hit('내 덱 방향', 'S39') && hit('저주 1장', 'S39'));
    for (const ok of ['판돈 회수 20', '터짐 판정', '판매가 끝났다', '판 위 코인 수', '판에 저주', '빈 판', '저주 코인 1장', '정산 배수 +0.3', '손 상한 −2']) {
      assert.ok(!hit(ok, 'S39') && !hit(ok, 'S40') && !hit(ok, 'S41'), `'${ok}' 가 잡힘`);
    }
  });
});
