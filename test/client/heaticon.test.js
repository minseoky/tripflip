// FX21 — 열기 배지(gfx/heaticon.js): 토큰 파서·폭 계산·줄바꿈·단계/색/캐시 키·일렁임·데이터 호환.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chars, badgeOf, badgeGrid, badgeCacheKey, heatStage, strandCount, STAGE_PAL, SIZES, badgeWidth, sizeForFont, drawHeatBadge, FLAME } from '../../src/client/gfx/heaticon.js';
import { measureText, wrapText, clampText, setCanvasFactory } from '../../src/client/text.js';
import { useMeasure } from '../helpers/c1_v2.js';
import { applyTuning } from '../../src/shared/v2/tuning.js';
import { displayHeatFor } from '../../src/shared/v2/heatdisplay.js';

const MEASURE = (ch) => (/[가-힯]/.test(ch) ? 10 : 5);

describe('열기 배지 토큰 파서', () => {
  test('🔥n 은 한 칸, 단독 🔥 은 숫자 없는 불꽃, 두 자리 10 도 한 칸', () => {
    assert.deepEqual(chars('🔥2 피해 6'), ['🔥2', ' ', '피', '해', ' ', '6']);
    assert.deepEqual(chars('🔥10'), ['🔥10']);
    assert.deepEqual(chars('🔥'), ['🔥']);
    assert.deepEqual(chars('a🔥b'), ['a', '🔥', 'b']);
    assert.deepEqual(badgeOf('🔥7'), { n: 7 });
    assert.deepEqual(badgeOf('🔥'), { n: null });
    assert.equal(badgeOf('7'), null);
  });
  test('🔥→3 는 [불꽃]→[배지 3] 으로 풀린다(원문은 그대로)', () => {
    assert.deepEqual(chars('🔥→3'), ['🔥', '→', '🔥3']);
    assert.deepEqual(chars('🔥→🔥3'), ['🔥', '→', '🔥3']); // 멱등(줄바꿈 뒤 다시 파싱해도 같다)
    assert.deepEqual(chars('🔥→10 (5%)').slice(0, 3), ['🔥', '→', '🔥10']);
  });
});

describe('폭 계산·줄바꿈', () => {
  useMeasure(MEASURE);
  test('배지 폭은 숫자 자릿수와 무관(sm 14 · lg 18), 글자 폭에 더해진다', () => {
    assert.equal(badgeWidth('sm'), SIZES.sm.w + 1);
    assert.equal(measureText('🔥1', 'sm'), measureText('🔥10', 'sm'));
    assert.equal(measureText('🔥2 피해', 'sm'), badgeWidth('sm') + 5 + 20);
    assert.equal(measureText('🔥→3', 'sm'), 2 * badgeWidth('sm') + 5);
    assert.equal(sizeForFont('lg'), 'md');
    assert.equal(measureText('🔥2', 'lg'), badgeWidth('md'));
  });
  test('줄바꿈은 배지 토큰을 쪼개지 않는다', () => {
    const lines = wrapText('피해 6 🔥10 열기 🔥3', 40, 'sm');
    for (const l of lines) assert.ok(measureText(l, 'sm') <= 40 || chars(l).length <= 2, l);
    assert.equal(lines.join('').replace(/ /g, ''), '피해6🔥10열기🔥3');
    for (const l of lines) assert.ok(!/🔥$/.test(l) || l.endsWith('🔥'), l);
    // 긴 단어 글자 단위 분할에서도 토큰은 유지
    const hard = wrapText('🔥2🔥3🔥4🔥5', 28, 'sm');
    assert.equal(hard.join(''), '🔥2🔥3🔥4🔥5');
    for (const l of hard) assert.ok(chars(l).every((c) => badgeOf(c)), l);
  });
  test('clampText 말줄임도 토큰을 쪼개지 않는다', () => {
    const t = clampText('열기 🔥10 열기 🔥10 열기 🔥10 열기 🔥10 열기 🔥10', 60, 'sm', 1);
    assert.ok(measureText(t, 'sm') <= 60);
    assert.ok(!/🔥1…$/.test(t));
  });
});

describe('단계·색·캐시 키', () => {
  test('열기 → 단계/가닥 수: 0 꺼짐 · 1~3 한 가닥 · 4~6 두 가닥 · 7~10 세 가닥', () => {
    assert.deepEqual([0, 1, 3, 4, 6, 7, 10].map(heatStage), [0, 1, 1, 2, 2, 3, 3]);
    assert.deepEqual([0, 1, 3, 4, 6, 7, 10].map(strandCount), [1, 1, 1, 2, 2, 3, 3]);
    assert.equal(heatStage(99), 3);
    assert.equal(heatStage(-4), 0);
  });
  test('단계별 색이 서로 다르다(회색·노랑·주황·마젠타)', () => {
    const outers = STAGE_PAL.map((p) => p.outer);
    assert.equal(new Set(outers).size, 4);
    const fill = (n) => new Set(badgeGrid('md', n).flat().filter((v) => v > 0 && v !== 31)); // 외곽선(0)·숫자(31) 제외
    for (let st = 0; st < 4; st++) assert.ok(fill([0, 2, 5, 9][st]).has(STAGE_PAL[st].outer));
  });
  test('가닥 수는 격자의 윗부분 갈래 수로 구분된다(색 없이도)', () => {
    const runs = (row) => { let n = 0; let prev = false; for (const v of row) { const on = v >= 0; if (on && !prev) n++; prev = on; } return n; };
    const tips = (n) => Math.max(...badgeGrid('lg', n).slice(0, 8).map(runs));
    assert.ok(tips(2) <= tips(5) && tips(5) <= tips(9));
    assert.ok(tips(9) >= 3 && tips(5) >= 2);
  });
  test('격자 크기·숫자 흰색 + 외곽선, 0~10 전부, 크기별', () => {
    for (const sz of ['sm', 'md', 'lg']) {
      for (let n = 0; n <= 10; n++) {
        const g = badgeGrid(sz, n);
        assert.equal(g.length, SIZES[sz].h);
        assert.equal(g[0].length, SIZES[sz].w);
        assert.ok(g.flat().includes(31), `${sz} ${n} 숫자(흰색)`);
        assert.ok(g.flat().includes(0), `${sz} ${n} 외곽선`);
      }
      assert.ok(!badgeGrid(sz, null).flat().includes(31)); // 숫자 없는 불꽃
    }
    // 10 은 sm 에서도 두 글리프가 들어간다(흰 픽셀이 1자리보다 많다)
    const white = (n) => badgeGrid('sm', n).flat().filter((v) => v === 31).length;
    assert.ok(white(10) > white(1));
  });
  test('렌더 캐시 키 = size|n|frame, 일렁임은 7+ 만(효과 줄이기는 frame 0)', () => {
    assert.equal(badgeCacheKey('sm', 3, 1), 'sm|3|0');
    assert.equal(badgeCacheKey('sm', 8, 1), 'sm|8|1');
    assert.equal(badgeCacheKey('md', null), 'md|null|0');
    assert.notDeepEqual(badgeGrid('md', 8, 0), badgeGrid('md', 8, 1));
    assert.deepEqual(badgeGrid('md', 4, 0), badgeGrid('md', 4, 1));
  });
  test('drawHeatBadge: 같은 키는 캔버스를 재사용하고 reduce 면 틱이 달라도 같은 프레임', () => {
    const made = [];
    setCanvasFactory(() => { const c = { width: 0, height: 0, getContext: () => ({ fillRect() {}, set fillStyle(v) {}, get fillStyle() { return '#000'; } }) }; made.push(c); return c; });
    const calls = [];
    const g = { drawImage: (c, x, y) => calls.push([c, x, y]) };
    drawHeatBadge(g, 5, 6, 'sm', 9, { t: 0, reduce: true });
    drawHeatBadge(g, 5, 6, 'sm', 9, { t: 14, reduce: true });
    assert.equal(calls[0][0], calls[1][0]);
    drawHeatBadge(g, 5, 6, 'sm', 9, { t: 14 });
    assert.notEqual(calls[2][0], calls[0][0]);
    const r = drawHeatBadge(g, 40, 6, 'lg', 2, { align: 'center' });
    assert.deepEqual(r, { w: SIZES.lg.w, h: SIZES.lg.h });
    assert.equal(calls[3][1], 40 - (SIZES.lg.w >> 1));
    setCanvasFactory(() => { throw new Error('no canvas'); });
  });
});

describe('데이터 호환(형식 변경 없음)', () => {
  useMeasure(MEASURE);
  test('data/v2 면 문구 "🔥n …" 는 전부 첫 칸이 열기 n 배지이고 문구 안의 🔥 는 한 번뿐', () => {
    const rd = (n) => JSON.parse(readFileSync(new URL(`../../data/v2/${n}.json`, import.meta.url), 'utf8'));
    const coins = applyTuning(Object.fromEntries(['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'constants', 'tuning'].map((n) => [n, rd(n)]))).coins; // FX78: 열기는 튜닝 반영 유효 값
    const list = Array.isArray(coins) ? coins : coins.coins;
    let n = 0;
    for (const x of list) {
      for (const f of ['H', 'T']) {
        const t = x.faces[f].text;
        if (!t.startsWith(FLAME)) { assert.equal(displayHeatFor(x.faces[f]), 0, `${x.id}.${f}: ${t}`); continue; } // FX82: 조건 안 "혹은 🔥n" 은 접두가 아니다
        const first = badgeOf(chars(t)[0]);
        assert.ok(first && first.n === displayHeatFor(x.faces[f]), `${x.id}.${f}: ${t}`); // FX82: 면 열기 + 무조건 즉시 heat op 합
        assert.equal(chars(t).filter((c) => badgeOf(c)).length, 1, t);
        n++;
      }
    }
    assert.ok(n > 100);
  });
});
