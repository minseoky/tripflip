// FX33·FX61: 조건 면 "조건이면 참 혹은 거짓" — 세그먼트·슬래시 금지·구간 색·풀어쓰기·소멸/복제 범위.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { faceText, faceTextPlain, faceLines } from '../../src/shared/v2/migrate.js';
import { toneMap, parseFaceText, faceSentence, splitFace, breakFaceText, TONE, toneColor, contrast } from '../../src/client/gfx/facetone.js';
import { mainClause } from '../../src/client/gfx/coinfaces.js';
import { coinTooltipModel } from '../../src/client/coininfo.js';
import { PAL } from '../../src/client/text.js';
import { splitCondFace } from '../../src/shared/v2/facecond.js';

const raw = loadRawV2();
const COINS = raw.coins.coins;
const names = Object.fromEntries(COINS.map((c) => [c.id, c.name]));
const C = contentV2();

const walk = (list, fn) => { for (const e of list || []) { fn(e); if (e.op === 'if') { walk(e.then, fn); walk(e.else, fn); } if (e.op === 'repeat') walk(e.effects, fn); } };
const allFaces = [];
for (const c of COINS) for (const F of ['H', 'T']) {
  allFaces.push([`${c.id}.${F}`, c.faces[F], c]);
  if (c.up && c.up[F]) allFaces.push([`${c.id}.up.${F}`, { ...c.faces[F], ...c.up[F] }, c]);
}
// FX44: 잭팟 분기(if face==잭팟)는 면 문구가 아니라 잭팟 줄이 말한다 — 조건 면 표기의 대상이 아니다.
const topIf = (face) => [...(face.instant || []), ...(face.payout || [])].find((e) => e.op === 'if' && !(e.cond && e.cond.var === 'face' && e.cond.value === 3));

describe('FX33 조건 면 표기', () => {
  const elseFaces = COINS.flatMap((c) => ['H', 'T'].map((F) => [`${c.id}.${F}`, c.faces[F]])).filter(([, f]) => { const e = topIf(f); return e && e.else && e.else.length; });

  test('else 가 있는 기본 면은 17개(잭팟 분기 제외) — 전부 "조건이면 참 혹은 거짓"', () => {
    assert.equal(elseFaces.length, 17);
    for (const [id, f] of elseFaces) {
      const segs = faceText(f, { names });
      const kinds = segs.map((s) => s.t);
      for (const k of ['cond', 'good', 'or', 'else']) assert.ok(kinds.includes(k), `${id} ${k}`);
      assert.ok(kinds.indexOf('cond') < kinds.indexOf('good') && kinds.indexOf('good') < kinds.indexOf('or'), id);
      assert.match(faceTextPlain(f, { names }), /(이면|하면|있으면|순서면) .+ 혹은 .+/, id);
    }
  });

  test('슬래시로 두 효과를 가르는 면 0 · 모든 면 텍스트 = faceTextPlain · 줄마다 24자', () => {
    for (const [id, f, c] of allFaces) {
      const t = faceTextPlain(f, { names, curse: c.curse ?? null });
      assert.equal(f.text.replace(/^🔥\d+ ?/, ''), t.replace(/^🔥\d+ ?/, ''), id); // FX78: 접두는 유효 열기(heat_text_consistency)
      assert.ok(!/ \/ /.test(t) && !/\d\/\d/.test(t), `${id} 슬래시: ${t}`);
      assert.ok(faceLines(t).every((l) => [...l].length <= 24), `${id}: ${t}`);
    }
  });

  test('세그먼트를 이어 붙이면 plain · else 의 종류(피해/방어/회복…)와 전체/단일이 글자로 남는다', () => {
    for (const [id, f] of elseFaces) {
      const e = topIf(f);
      const segs = faceText(f, { names });
      assert.equal(segs.map((s) => s.s).join(''), faceTextPlain(f, { names }), id);
      const els = segs.filter((s) => s.t === 'else').map((s) => s.s).join('');
      const good = segs.filter((s) => s.t === 'good').map((s) => s.s).join('');
      const want = { damage: '피해', block: '방어', heal: '회복', draw: '뽑기', cool: '식히기', heat: '🔥', apply: '취약' }[e.else[0].op];
      assert.ok(els.includes(want), `${id}: else "${els}" 에 ${want}`);
      if (e.else[0].op === 'damage' && e.then[0].target === 'allEnemies') { assert.ok(/모든 적|전체/.test(good), id); assert.ok(els.includes('적 하나'), `${id}: ${els}`); }
    }
  });

  test('먹통 북: 🔥3 뒷면 3연속이면 모든 적 피해 12 혹은 적 하나 피해 4 — 두 줄로 나뉜다', () => {
    const f = COINS.find((c) => c.id === 'NUL_void_drum').faces.T;
    assert.equal(f.text, '🔥3 뒷면 3연속이면 모든 적 피해 12 혹은 적 하나 피해 4');
    assert.deepEqual(faceLines(f.text), ['🔥3 뒷면 3연속이면', '모든 적 피해 12 혹은 적 하나 피해 4']);
    assert.equal(breakFaceText(f.text), '🔥3 뒷면 3연속이면\n모든 적 피해 12\n혹은 적 하나 피해 4'); // 참/거짓이 17자를 넘으면 혹은 을 새 줄로
    assert.equal(breakFaceText('열기 5 이상이면 회복 6 혹은 회복 2'), '열기 5 이상이면\n회복 6 혹은 회복 2');
    assert.equal(breakFaceText('연속 2 이상이면 피해 10'), '연속 2 이상이면 피해 10'); // 짧으면(16자 이하) 그대로
    assert.equal(breakFaceText('🔥3 열기 5 이상이면 모든 적 피해 15'), '🔥3 열기 5 이상이면\n모든 적 피해 15');
  });

  test('else 없는 조건 면은 혹은 을 쓰지 않는다', () => {
    for (const [id, f] of allFaces) { const t = faceTextPlain(f, { names }); if (splitCondFace(t) && !splitCondFace(t).els) assert.ok(!t.includes(' 혹은 ')); }
    assert.equal(COINS.find((c) => c.id === 'RAR_house_key').faces.H.text, '🔥3 열기 5 이상이면 모든 적 피해 15');
  });

  test('손패 요약은 성공 쪽 절을 쓴다', () => {
    assert.equal(mainClause('🔥3 뒷면 3연속이면 모든 적 피해 12 혹은 적 하나 피해 4'), '모든 적 피해 12');
    assert.equal(mainClause('열기 5 이상이면 회복 6 혹은 회복 2'), '회복 6');
  });
});

describe('FX33 구간 색(toneMap)', () => {
  test('조건·참·혹은·거짓이 구간별로 갈린다', () => {
    const segs = parseFaceText('🔥3 뒷면 3연속이면 모든 적 피해 12 혹은 적 하나 피해 4');
    assert.deepEqual(segs.map((s) => s.t), ['heat', 'cond', 'good', 'or', 'else']);
    assert.equal(segs.map((s) => s.s).join(''), '🔥3 뒷면 3연속이면 모든 적 피해 12 혹은 적 하나 피해 4');
  });
  test('줄바꿈이 끼어도(조건이면 / 참 / 혹은 거짓) 같은 구간', () => {
    const full = '🔥3 뒷면 3연속이면\n모든 적 피해 12\n혹은 적 하나 피해 4';
    const t = toneMap(full);
    assert.equal(t[full.indexOf('뒷면')], 'cond');
    assert.equal(t[full.indexOf('모든')], 'good');
    assert.equal(t[full.indexOf('혹은')], 'or');
    assert.equal(t[full.indexOf('적 하나')], 'else');
  });
  test('앞에 무조건 효과가 있으면 그것은 조건이 아니다("뽑기 1 · 잭팟이면 …")', () => {
    const segs = parseFaceText('뽑기 1 · 잭팟이면 모든 적 피해 12');
    assert.deepEqual(segs.map((s) => s.t), ['text', 'cond', 'good']);
  });
  test('수치 구간: 기본값 / 가산항 / 소진 (+ 열기 +2 는 가산항이 아니다)', () => {
    assert.deepEqual(parseFaceText('피해 4+열기×3(소진)').map((s) => s.t), ['text', 'add', 'consume']);
    assert.deepEqual(parseFaceText('🔥1 이 코인 복제 · 피해 2+연속×2').map((s) => s.t), ['heat', 'text', 'add']);
    assert.ok(!parseFaceText('열기 6 이상이면 식히기 3 혹은 열기 +2').some((s) => s.t === 'add'));
  });
  test('엔진 세그먼트도 가산항·소진을 가른다', () => {
    const f = { heat: 0, payout: [{ op: 'damage', n: 4, scale: { by: 'heat', mul: 3, consume: true } }] };
    assert.deepEqual(faceText(f).map((s) => s.t), ['base', 'add', 'consume']);
    assert.equal(faceTextPlain(f), '피해 4+열기×3(소진)');
  });
  test('색 대비 ≥ 4.5:1 (어두운 패널 위)', () => {
    for (const bg of [PAL[1], PAL[2], PAL[3]]) for (const k of Object.keys(TONE)) assert.ok(contrast(toneColor(k), bg) >= 4.5, `${k} ${toneColor(k)} on ${bg}: ${contrast(toneColor(k), bg).toFixed(2)}`);
  });
  test('색만으로 구분하지 않는다: 참과 거짓 사이에 혹은 글자가 있다', () => {
    for (const [id, f] of allFaces) { const t = faceTextPlain(f, { names }); const sp = splitCondFace(t); if (sp && sp.els !== null) assert.ok(t.indexOf(' 혹은 ') > t.indexOf(sp.cond), id); }
  });
  test('toneColor: 조건·참은 같은 하늘색, 혹은·거짓·가산항·소진은 서로 다른 색(FX61)', () => {
    assert.equal(toneColor('cond'), toneColor('good'));
    const cols = Object.keys(TONE).filter((k) => k !== 'good').map(toneColor);
    assert.equal(new Set(cols).size, cols.length);
  });
});

describe('FX33 풀어쓰기', () => {
  test('먹통 북: "뒷면이 3번 연속이면 모든 적에게 피해 12, 아니면 적 하나에게 피해 4"', () => {
    const s = faceSentence('🔥3 뒷면 3연속이면 모든 적 피해 12 혹은 적 하나 피해 4');
    assert.match(s, /뒷면이 3번 연속이면 모든 적에게 피해 12, 아니면 적 하나에게 피해 4/);
  });
  test('조건 면 17개 전부 풀어쓰기에 "이면"·"아니면"', () => {
    for (const c of COINS) for (const F of ['H', 'T']) {
      const f = c.faces[F];
      const e = topIf(f);
      if (!(e && e.else && e.else.length)) continue;
      const s = faceSentence(f.text);
      assert.ok(/이면|있으면/.test(s) && /아니면|없으면/.test(s), `${c.id}.${F}: ${s}`);
    }
  });
  test('소멸 면(재 빗자루·저주 절구·희생양 인형): 손·1장·이번 전투가 풀어쓰기에, 엔진 연산과 일치', () => {
    for (const id of ['COM_ash_broom', 'UNC_hex_mortar', 'UNC_scapegoat']) {
      const c = COINS.find((x) => x.id === id);
      const F = ['H', 'T'].find((k) => topIf(c.faces[k]));
      const f = c.faces[F];
      const e = topIf(f);
      assert.deepEqual({ op: e.then[0].op, from: e.then[0].from, tag: e.then[0].tag, n: e.then[0].n ?? 1 }, { op: 'vanishCoin', from: 'hand', tag: 'curse', n: 1 }, id);
      const s = faceSentence(f.text);
      for (const w of ['손', '1장', '이번 전투']) assert.ok(s.includes(w), `${id}: ${s}`);
      assert.match(f.text, /^손의 저주 코인 1장 소멸하면 .+ 혹은 .+$/, id);
    }
    assert.match(faceSentence('손의 저주 코인 1장 소멸하면 뽑기 2 혹은 뽑기 1'), /손에 저주 코인이 있으면 그중 무작위 1장을 이번 전투 동안 없애고 코인 2장을 뽑아요\. 없으면 코인 1장만 뽑아요\./);
  });
  test('복제 면 전부: 풀어쓰기에 "이번 전투"·"사라져요" — 엔진은 temp 코인', () => {
    const src = fs.readFileSync(new URL('../../src/shared/v2/battle.js', import.meta.url), 'utf8');
    assert.match(src, /function opClone[\s\S]*temp: true[\s\S]*heatAdded: 0/);
    let n = 0;
    for (const [id, f] of allFaces) {
      let has = false;
      walk([...(f.instant || []), ...(f.payout || [])], (e) => { if (e.op === 'clone') has = true; });
      if (!has) continue;
      n++;
      const s = faceSentence(faceTextPlain(f, { names }));
      assert.ok(s.includes('이번 전투') && s.includes('사라져요') && s.includes('열기는 오르지 않'), `${id}: ${s}`);
      assert.ok(!faceTextPlain(f, { names }).includes('자신 복제'), id);
    }
    assert.ok(n >= 20, `복제 면 ${n}`);
  });
  test('clone 키워드: 이번 전투에서만(영구 아님)', () => {
    const kw = JSON.parse(fs.readFileSync(new URL('../../data/v2/keywords.json', import.meta.url), 'utf8')).keywords.find((k) => k.id === 'clone');
    assert.ok(kw.short.includes('이번 전투') && kw.long.includes('이번 전투') && kw.long.includes('사라져요'));
    assert.ok([...kw.short].length <= 24);
  });
  test('splitFace 는 열기·앞 효과·조건·성공·실패를 나눈다', () => {
    assert.deepEqual(splitFace('🔥2 뽑기 1 · 잭팟이면 모든 적 피해 12'), { heat: 2, pre: '뽑기 1', cond: '잭팟이면', good: '모든 적 피해 12', els: null });
  });
  test('추가 코인: 자리·기한을 정의에서 — 납 조각(손·이번 전투 동안만), 번지는 곰팡이(버린 더미)', () => {
    const v = (id) => C.coinView({ id, up: { H: 0, T: 0 }, merged: false });
    const m1 = coinTooltipModel(v('COM_tinderbox'), { level: 'detail' });
    assert.match(m1.faces.H.sentence, /이번 전투 동안만 손에 들어와요\. 다음 전투에는 없어요/);
    const m2 = coinTooltipModel(v('CUR_mold_spread'), { level: 'detail' });
    assert.match(m2.faces.T.sentence, /이번 전투 동안만 버린 더미에/);
    const m3 = coinTooltipModel(v('NUL_void_drum'), { level: 'detail' });
    assert.match(m3.faces.T.sentence, /뒷면이 3번 연속이면 모든 적에게 피해 12, 아니면 적 하나에게 피해 4/);
    assert.equal(coinTooltipModel(v('NUL_void_drum'), { level: 'basic' }).faces.T.sentence, undefined); // 기본 툴팁엔 풀어쓰기 없음(FX41)
  });
  test('소멸: 이 코인 소멸·손에서 코인 1장 소멸 풀이에 "이번 전투 동안만"·"돌아와 있어요"', () => {
    assert.match(faceSentence('뽑기 2 · 이 코인 소멸'), /이번 전투 동안만 사라져요\. 다음 전투에는 주머니에 돌아와 있어요/);
    assert.match(faceSentence('🔥2 손에서 코인 1장 소멸'), /손에서 무작위 코인 1장이 이번 전투 동안만 사라져요/);
  });
  test('코인 뷰가 같은 문구를 낸다(콘텐츠 로드)', () => {
    const v = C.coinView({ id: 'NUL_void_drum', up: { H: 0, T: 0 }, merged: false });
    assert.match(v.faces.T.text, /이면 .+ 혹은 /);
  });
});
