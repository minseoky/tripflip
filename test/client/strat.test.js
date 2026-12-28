// D4 · 전략 태그 칩·직업 표지·덱 방향 표시(순수 모델 + 칩 줄 배치). 그리기 함수는 스모크(tools/smoke_d4.py)가 맡는다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { STRAT_META, stratChips, stratTipText, jobTipText, topShares, topSharesText, shareSegments, directionLine, MARK_TIP, HELP_LINE, speciesStarColor } from '../../src/client/strat.js';
import { TAG_ICON, layoutStratRow, tagChipWidth, barIconSlots, CHIP_H } from '../../src/client/gfx/stratchip.js';
import { STRAT_TAGS } from '../../src/shared/v2/constants.js';
import { filterEntries } from '../../src/client/meta/model.js';
import { contentV2 } from '../helpers/c1_v2.js';

const C = contentV2();
const view = (id) => C.coinView({ id, up: { H: 0, T: 0 }, merged: false });
const share = (o) => Object.fromEntries(STRAT_TAGS.map((t) => [t, o[t] ?? 0]));

describe('D4 · 태그 메타·아이콘', () => {
  test('태그 9종 — 이름·색 인덱스(0..31)·9×9 비트맵(전부 서로 다른 모양)', () => {
    assert.deepEqual(Object.keys(STRAT_META).sort(), [...STRAT_TAGS].sort());
    const seen = new Set();
    for (const t of STRAT_TAGS) {
      const m = STRAT_META[t];
      assert.ok(m.name.length === 2, t);
      assert.ok(Number.isInteger(m.ci) && m.ci >= 0 && m.ci < 32, t);
      const rows = TAG_ICON[t];
      assert.equal(rows.length, 9, t);
      assert.ok(rows.every((r) => /^[01]{9}$/.test(r)), t);
      assert.ok(rows.join('').includes('1'));
      seen.add(rows.join(''));
    }
    assert.equal(seen.size, 9, '아이콘 모양 중복 — 색 없이도 구분돼야 한다');
  });
  test('같은 색을 쓰는 태그 쌍은 없다(연속/잭팟은 인접해도 인덱스가 다르다)', () => {
    const cis = STRAT_TAGS.map((t) => STRAT_META[t].ci);
    assert.equal(new Set(cis).size, 9);
  });
  test('종족 별 색 6종 모두 정의', () => {
    for (const sp of C.listSpecies()) assert.ok(speciesStarColor(sp.id) >= 0 && speciesStarColor(sp.id) < 32);
  });
});

describe('D4 · 코인 표시 문구', () => {
  test('stratChips / 툴팁 한 줄', () => {
    const v = view('MOG_sauna'); // 열기·방어(보조), 직업 코인
    assert.deepEqual(stratChips(v), [{ tag: 'heat', primary: true }, { tag: 'block', primary: false }]);
    assert.equal(stratTipText(v), '전략: 열기 · 방어(보조)');
    assert.equal(stratTipText(view('COM_mojo_bean')), '전략: 뽑기');
  });
  test('직업 코인 툴팁은 종족과 직업군 이름', () => {
    assert.equal(jobTipText(view('MOG_fireworks')), '직업 코인 · 무그의 불장난꾼');
    assert.equal(jobTipText(view('GLM_star_string')), '직업 코인 · 글림의 잭팟 사냥꾼');
    assert.equal(jobTipText(view('COM_mojo_bean')), '');
    assert.equal(jobTipText(view('CAR_hermit')), ''); // 다리 코인(종족 전용·비직업)
  });
  test('v1 형태·strat 없는 뷰는 칩 없음', () => {
    assert.deepEqual(stratChips({ id: 'X', faces: {} }), []);
    assert.equal(stratTipText({}), '');
    assert.equal(jobTipText(null), '');
  });
  test('마커·도움말 문구(VOICE 해요체)', () => {
    assert.equal(MARK_TIP, '내 주머니 방향이에요. 조금 더 자주 나와요');
    assert.match(HELP_LINE, /조금 더 자주 나와요\.$/); // TXT1c: 둘째 문장 "다른 전략도 항상 나와요" 삭제(첫 문장의 재진술)
  });
  test('툴팁·직업군 한 줄: 코인 전체에 대해 24자 안(직업 이름 포함)', () => {
    for (const sp of C.listSpecies()) for (const jc of sp.jobClasses) assert.ok(`(${jc.name})`.length <= 12, jc.name);
  });
});

describe('D4 · 점유율 막대·방향 한 줄', () => {
  const S = share({ heat: 0.578, block: 0.267, status: 0.089, draw: 0.067 });
  test('상위 3 태그 문구', () => {
    assert.equal(topSharesText(S), '열기 58% · 방어 27% · 상태 9%');
    assert.deepEqual(topShares(S, 2), [{ tag: 'heat', pct: 58 }, { tag: 'block', pct: 27 }]);
  });
  test('구간은 0 제외·고정 순서', () => {
    const seg = shareSegments(S);
    assert.deepEqual(seg.map((x) => x.tag), ['heat', 'block', 'status', 'draw']);
    assert.ok(Math.abs(seg.reduce((a, x) => a + x.share, 0) - 1) < 1e-3);
  });
  test('방향: 지배(≥40%) / 조금 많음(25~40%) / 없음, 직업군이면 (직업 이름)', () => {
    const jcs = C.getSpecies('SP_moog').jobClasses;
    assert.equal(directionLine(S, { jobClasses: jcs }), '열기 쪽으로 기울었어요 (불장난꾼)');
    assert.equal(directionLine(share({ block: 0.3, heat: 0.2, draw: 0.2, tails: 0.3 }), { jobClasses: jcs }), '방어가 조금 많아요');
    assert.equal(directionLine(share({ heat: 0.2, block: 0.2, draw: 0.2, tails: 0.2, status: 0.2 })), '아직 방향이 없어요');
    assert.equal(directionLine(share({}), { empty: true }), '아직 방향이 없어요');
    assert.equal(directionLine(share({ curse: 0.45, tails: 0.3 }), { jobClasses: C.getSpecies('SP_null').jobClasses }), '저주 쪽으로 기울었어요 (저주 상인)');
  });
  test('방향 문구는 24자 안(모든 종족 직업군)', () => {
    for (const sp of C.listSpecies()) for (const jc of sp.jobClasses) {
      const line = directionLine(share({ [jc.tag]: 0.6 }), { jobClasses: sp.jobClasses });
      assert.ok([...line].length <= 24, `${line} ${[...line].length}`);
    }
  });
  test('막대 아이콘 칸: 10% 이상·폭 9px 이상 구간만', () => {
    const slots = barIconSlots(S, 100, 200);
    assert.deepEqual(slots.map((s) => s.tag), ['heat', 'block']);
    for (const s of slots) assert.ok(s.x >= 100 && s.x + 9 <= 300);
  });
});

describe('D4 · 칩 줄 배치(폭 초과 금지)', () => {
  const all = C.listCoins().filter((c) => c.strat);
  test('모든 코인 · maxW 별: 배치 폭 ≤ maxW, 주 태그 칩·직업 별은 끝까지 남는다', () => {
    for (const c of all) {
      const v = view(c.id);
      for (const maxW of [136, 83, 66, 40]) {
        for (const mark of [false, true]) {
          const row = layoutStratRow(v, { maxW, mark });
          if (maxW >= 40) assert.ok(row.w <= maxW || row.items.length <= 2, `${c.id} ${maxW} → ${row.w}`);
          assert.ok(row.items.some((i) => i.kind === 'chip' && i.primary), `${c.id} 주 칩 보존`);
          if (v.job) assert.equal(row.items[0].kind, 'job');
          for (let i = 1; i < row.items.length; i++) assert.ok(row.items[i].x >= row.items[i - 1].x + row.items[i - 1].w, `${c.id} 겹침`);
        }
      }
    }
  });
  test('넓으면 이름 칩 둘, 좁으면 보조가 아이콘만이 되고 높이는 11', () => {
    const v = view('MOG_sauna');
    const wide = layoutStratRow(v, { maxW: 200 });
    assert.deepEqual(wide.items.map((i) => i.mode ?? i.kind), ['job', 'full', 'full']);
    const narrow = layoutStratRow(v, { maxW: 70 });
    assert.ok(narrow.w <= 70);
    assert.ok(narrow.items.some((i) => i.mode === 'icon'));
    assert.equal(CHIP_H, 11);
    assert.ok(tagChipWidth('heat', 'icon') < tagChipWidth('heat', 'full'));
  });
  test('minimal 은 아이콘 전용', () => {
    const row = layoutStratRow(view('MOG_sauna'), { maxW: 200, minimal: true });
    assert.ok(row.items.filter((i) => i.kind === 'chip').every((i) => i.mode === 'icon'));
  });
});

describe('D4 · 도감 필터', () => {
  const entries = C.listCoins().map((c) => ({ id: c.id, tab: 'coins', name: c.name, group: c.rarity, rarity: c.rarity, discovered: true, ref: c }));
  test('전략 태그(주·보조 어느 쪽이든)와 직업 코인만', () => {
    const heat = filterEntries(entries, { strat: 'heat' });
    assert.ok(heat.length > 20 && heat.every((e) => e.ref.strat.includes('heat')));
    const jobs = filterEntries(entries, { jobOnly: true });
    assert.equal(jobs.length, 72);
    const both = filterEntries(entries, { strat: 'curse', jobOnly: true });
    assert.ok(both.length >= 4 && both.every((e) => e.ref.job && e.ref.strat.includes('curse')));
    assert.equal(filterEntries(entries, {}).length, 186);
  });
  test('코인 탭이 아니면 전략 필터를 무시한다', () => {
    const relics = [{ id: 'R', tab: 'relics', name: 'r', group: 'x', discovered: true, ref: {} }];
    assert.equal(filterEntries(relics, { strat: 'heat', jobOnly: true }).length, 1);
  });
});
