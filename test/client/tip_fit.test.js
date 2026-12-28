// FX36: 툴팁 글자 크기(보통/크게)에서도 가장 긴 툴팁이 화면(640×360)을 넘지 않는다 + 크기 체계(TIP_FONTS) 계약.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { coinTipModel, coinTipModelBasic } from '../../src/client/gfx/coins.js';
import { measureLines } from '../../src/client/battle/tips.js';
import { panelModel } from '../../src/client/keywords/layout.js';
import { readFileSync } from 'node:fs';
import { createKeywordIndex } from '../../src/shared/keywords.js';
import { TIP_FONTS, setTipSize, tipFonts, tipW, kwW, MAX_H_RATIO } from '../../src/client/gfx/tipfont.js';
import { FONTS } from '../../src/client/text.js';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { createSave, validateSave, setSettings } from '../../src/shared/save.js';

const C = contentV2();
const raw = loadRawV2();
const coinList = Array.isArray(raw.coins) ? raw.coins : raw.coins.coins || Object.values(raw.coins);
const ids = coinList.map((c) => c.id);
const SCREEN = { w: 640, h: 360 };
const LEVELS = ['normal', 'large'];

after(() => setTipSize('normal'));

describe('TIP_FONTS 계약', () => {
  test('모든 키가 설계 크기 폰트(sm/md/lg)이고, 보통은 본문 md · 크게는 본문 lg', () => {
    for (const lv of LEVELS) for (const k of ['title', 'body', 'sub', 'num']) assert.ok(FONTS[TIP_FONTS[lv][k]], `${lv}.${k}`);
    assert.equal(TIP_FONTS.normal.body, 'md');
    assert.equal(TIP_FONTS.large.body, 'lg');
    assert.equal(TIP_FONTS.normal.sub, 'sm');
    for (const lv of LEVELS) assert.ok(FONTS[TIP_FONTS[lv].title].size >= FONTS[TIP_FONTS[lv].body].size, '제목은 본문 이상');
  });
  test('폭: 글자가 커지면 폭도 같거나 넓다', () => {
    assert.ok(tipW('large') >= tipW('normal') && kwW('large') >= kwW('normal'));
    assert.ok(tipW('large') + kwW('large') < SCREEN.w, '코인 툴팁 + 키워드 패널이 가로로 나란히 들어간다');
  });
});

describe('가장 긴 툴팁이 화면 안', () => {
  for (const lv of LEVELS) {
    test(`[${lv}] 모든 코인: 상세(압축 아님)·기본 툴팁의 크기가 화면 안(높이는 70% 이하로 접힘)`, () => {
      setTipSize(lv);
      let worst = 0;
      for (const id of ids) {
        const view = C.coinView({ id, up: { H: 0, T: 0 }, merged: false });
        const bust = { kind: 'risk', lines: ['이번 토스 터짐 12%', '앞면이면 15% · 뒷면이면 9%'] };
        for (const m of [coinTipModel(view, { odds: { pH: 69, pJ: 2 }, bust }), coinTipModelBasic(view, { bust: { text: '이번 토스 터짐 4%', kind: 'risk' }, extra: '지금 정산하면 피해 6 · 방어 3' })]) {
          assert.ok(m.w <= tipW() + 1, `${id} 폭 ${m.w}`);
          assert.ok(m.h <= SCREEN.h - 8, `${id} 높이 ${m.h} 가 화면을 넘는다`);
          worst = Math.max(worst, m.h);
        }
      }
      assert.ok(worst > 0);
    });

    test(`[${lv}] 키워드 패널: 모든 키워드를 상세로 3개씩 모아도 화면 안, 높이 합 ${MAX_H_RATIO * 100}% 규칙으로 접힌다`, () => {
      setTipSize(lv);
      const list = createKeywordIndex(JSON.parse(readFileSync(new URL('../../data/keywords.json', import.meta.url), 'utf8'))).list;
      assert.ok(list.length > 20);
      for (let i = 0; i < list.length; i += 3) {
        const m = panelModel(list.slice(i, i + 3), { detail: true });
        assert.ok(m.rows.length >= 1);
        assert.ok(m.h <= SCREEN.h - 8, `패널 높이 ${m.h}`);
        if (m.rows.length > 1) assert.ok(m.h <= MAX_H_RATIO * SCREEN.h + 3, `다항목 패널 ${m.h}`);
      }
    });

    test(`[${lv}] 줄 목록 툴팁(적 예고·축복·상태 설명)이 화면 안`, () => {
      setTipSize(lv);
      const long = '앞면이 나올 때마다 이번 전투 동안 방어 2를 얻고, 뒷면이면 다음 턴 시작에 열기 1을 잃어요. 이 효과는 전투가 끝나면 사라져요. 겹쳐서 쌓이지 않아요.';
      const m = measureLines([{ text: '축복 설명', font: 'md' }, { text: long }, { text: long }, { text: '보조 줄 — 출처', color: '#999' }]);
      assert.ok(m.w <= tipW() && m.h <= SCREEN.h - 8, `${m.w}x${m.h}`);
    });
  }
  test('크게: 패널이 70% 를 넘는 코인 툴팁은 보통 크기로 접혀 그려진다(m.f.body !== lg)', () => {
    setTipSize('large');
    const folded = ids.map((id) => coinTipModel(C.coinView({ id, up: { H: 0, T: 0 }, merged: false }), { odds: { pH: 50, pJ: 2 } })).filter((m) => m.f.body === 'md');
    assert.ok(folded.length > 0, '긴 툴팁이 하나도 안 접혔다');
    for (const m of folded) assert.ok(m.h <= SCREEN.h - 8);
    for (const id of ids) {
      const m = coinTipModel(C.coinView({ id, up: { H: 0, T: 0 }, merged: false }), { odds: { pH: 50, pJ: 2 } });
      if (m.f.body === 'lg') assert.ok(m.h <= MAX_H_RATIO * SCREEN.h, `${id} ${m.h}`);
    }
    assert.equal(tipFonts().body, 'lg');
  });
});

describe('설정 tipSize 저장', () => {
  test('normal|large 만 받는다(없어도 유효)', () => {
    const save = createSave({ nick: 'tester', now: 1, ageConfirmed: true });
    assert.ok(validateSave(save).ok);
    for (const v of ['normal', 'large']) assert.ok(validateSave(setSettings(save, { tipSize: v }, 2)).ok);
    assert.throws(() => setSettings(save, { tipSize: 'huge' }, 2), /tipSize/);
    const bad = setSettings(save, { tipSize: 'large' }, 2);
    bad.settings.tipSize = 'huge';
    assert.ok(!validateSave(bad).ok);
  });
});
