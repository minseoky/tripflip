// 전략 태그 칩·직업 표지·덱 방향 마커·태그 분포 막대 그리기(D4, docs/JOB_COINS_V2.md §6). 색은 trip32 인덱스(strat.js), 아이콘은 직접 찍는 비트맵이라
// 폰트·색에 기대지 않고 모양만으로 9종이 구분된다(색약). 최상위에서 DOM 접근 없음 — 레이아웃 함수는 순수(measure 주입), 그리기 함수만 g 를 받는다.
import { PAL, drawText, measureText } from '../text.js';
import { STRAT_META, stratChips, speciesStarColor, shareSegments } from '../strat.js';

// 9×9 태그 아이콘(1 = 칠한다)
export const TAG_ICON = Object.freeze({
  heat: ['000010000', '000110000', '000111000', '001111100', '001111110', '011111110', '011111110', '001111100', '000111000'],
  streak: ['000000000', '000111000', '111111111', '110110110', '111111111', '000111000', '000000000', '000000000', '000000000'],
  jackpot: ['000111000', '001000100', '001010100', '001010100', '001010100', '001010100', '001010100', '001000100', '000111000'],
  clone: ['011110000', '100001000', '100001000', '100111110', '100100010', '011100010', '000100010', '000011110', '000000000'],
  block: ['111111111', '111111111', '111111111', '111111111', '011111110', '011111110', '001111100', '000111000', '000010000'],
  status: ['000010000', '000111000', '001111100', '011111110', '011111110', '011111110', '001111100', '000000000', '101010100'],
  draw: ['100010001', '110010011', '011010110', '011010110', '001010100', '001111100', '000111000', '000111000', '000010000'],
  tails: ['001111100', '011100000', '111000000', '111000000', '111000000', '111000000', '111100000', '011111110', '001111100'],
  curse: ['001110100', '010000010', '100000001', '100010001', '100111001', '100010001', '100000001', '010000010', '001011100'],
});
const STAR = ['0001000', '0001000', '1111111', '0111110', '0011100', '0110110', '0100010'];
const SPARK = ['0001000', '0001000', '0011100', '1111111', '0011100', '0001000', '0001000'];

function paint(g, rows, x, y, color) {
  g.fillStyle = color;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    let c = 0;
    while (c < row.length) {
      if (row[c] !== '1') { c++; continue; }
      let e = c;
      while (e < row.length && row[e] === '1') e++;
      g.fillRect(x + c, y + r, e - c, 1);
      c = e;
    }
  }
}

/** 태그 아이콘(9×9). color 생략 시 태그 색. */
export function drawTagIcon(g, tag, x, y, { color = null, alpha = 1 } = {}) {
  const rows = TAG_ICON[tag];
  if (!rows) return;
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha;
  paint(g, rows, x, y, color ?? PAL[STRAT_META[tag].ci]);
  g.globalAlpha = prev;
}

export const CHIP_H = 11;
const ICON_ONLY_W = 13;

/** 칩 폭(순수). mode 'full' 아이콘+이름 · 'icon' 아이콘만. */
export function tagChipWidth(tag, mode = 'full', measure = measureText) {
  return mode === 'icon' ? ICON_ONLY_W : 15 + measure(STRAT_META[tag].name, 'sm');
}

/** 칩 하나. 주 태그는 색을 채우고 보조 태그는 윤곽선·70% 밝기. 반환 폭. */
export function drawTagChip(g, tag, x, y, { primary = true, mode = 'full', alpha = 1 } = {}) {
  const w = tagChipWidth(tag, mode);
  const color = PAL[STRAT_META[tag].ci];
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha;
  if (primary) {
    g.fillStyle = color;
    g.fillRect(x, y, w, CHIP_H);
    drawTagIcon(g, tag, x + 2, y + 1, { color: PAL[0] });
    if (mode === 'full') drawText(g, STRAT_META[tag].name, x + 13, y + 1, { font: 'sm', color: PAL[0] });
  } else {
    g.fillStyle = PAL[0];
    g.globalAlpha = prev * alpha * 0.7;
    g.fillRect(x, y, w, CHIP_H);
    g.globalAlpha = prev * alpha * 0.8;
    g.fillStyle = color;
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y + CHIP_H - 1, w, 1);
    g.fillRect(x, y, 1, CHIP_H);
    g.fillRect(x + w - 1, y, 1, CHIP_H);
    drawTagIcon(g, tag, x + 2, y + 1, { color });
    if (mode === 'full') drawText(g, STRAT_META[tag].name, x + 13, y + 1, { font: 'sm', color });
  }
  g.globalAlpha = prev;
  return w;
}

/** 직업 표지(7×7 별 + 1px 밝은 테두리 = 9×9 차지). 반환 폭 9. */
export function drawJobStar(g, speciesId, x, y, { alpha = 1 } = {}) {
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) paint(g, STAR, x + 1 + dx, y + 1 + dy, PAL[28]);
  paint(g, STAR, x + 1, y + 1, PAL[speciesStarColor(speciesId)]);
  g.globalAlpha = prev;
  return 9;
}

/** "내 덱 방향" 마커(4꼭지 반짝, 은은한 연두). tick 이 있으면 깜빡이고 reduceFx 면 정적. 반환 폭 7. */
export function drawMarkSpark(g, x, y, { tick = 0, reduceFx = false, alpha = 1 } = {}) {
  const bright = reduceFx || ((tick >> 3) & 1) === 0;
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha;
  paint(g, SPARK, x, y, PAL[bright ? 18 : 17]);
  g.globalAlpha = prev;
  return 7;
}

/**
 * 칩 줄 배치(순수). 항목: job(별) · chip(주·보조) · mark(반짝). 폭이 모자라면 보조 이름 → 보조 칩 → 주 이름 순으로 줄인다.
 * 반환 { items:[{kind, tag?, primary?, mode?, x, w}], w }.
 */
export function layoutStratRow(view, { maxW = 9999, mark = false, minimal = false, measure = measureText } = {}) {
  const chips = stratChips(view);
  const build = (modes) => {
    const items = [];
    let x = 0;
    const add = (it, w) => { if (items.length) x += 3; items.push({ ...it, x, w }); x += w; };
    if (view.job) add({ kind: 'job', species: view.species }, 9);
    chips.forEach((c, i) => add({ kind: 'chip', tag: c.tag, primary: c.primary, mode: modes[i] }, tagChipWidth(c.tag, modes[i], measure)));
    if (mark) add({ kind: 'mark' }, 7);
    return { items, w: x };
  };
  const tries = minimal ? [['icon', 'icon'], ['icon']] : [['full', 'full'], ['full', 'icon'], ['icon', 'icon'], ['full'], ['icon']];
  for (const modes of tries) {
    if (modes.length > chips.length && chips.length) continue;
    const r = build(modes.slice(0, chips.length));
    if (r.w <= maxW) return r;
  }
  // 마지막 수단: 보조 칩을 뺀다
  const only = chips.slice(0, 1);
  const items = [];
  let x = 0;
  if (view.job) { items.push({ kind: 'job', species: view.species, x, w: 9 }); x += 12; }
  if (only.length) { items.push({ kind: 'chip', tag: only[0].tag, primary: true, mode: 'icon', x, w: ICON_ONLY_W }); x += ICON_ONLY_W; }
  return { items, w: x };
}

/** 칩 줄 그리기: row 의 가운데를 cx 에, 위쪽을 y 에. 반환 { x, y, w, h }. */
export function drawStratRow(g, view, cx, y, { maxW = 9999, mark = false, minimal = false, align = 'center', tick = 0, reduceFx = false, alpha = 1 } = {}) {
  const row = layoutStratRow(view, { maxW, mark, minimal });
  if (!row.items.length) return null;
  const x0 = align === 'left' ? cx : cx - (row.w >> 1);
  for (const it of row.items) {
    const ix = x0 + it.x;
    if (it.kind === 'job') drawJobStar(g, it.species, ix, y + 1, { alpha });
    else if (it.kind === 'chip') drawTagChip(g, it.tag, ix, y, { primary: it.primary, mode: it.mode, alpha });
    else drawMarkSpark(g, ix, y + 2, { tick, reduceFx, alpha });
  }
  return { x: x0, y, w: row.w, h: CHIP_H };
}

/** 상자 없는 아이콘 줄(작은 카드용): 직업 별 · 주 태그 · 보조 태그(70%) · 마커. 가운데 cx, 위 y. 반환 폭. */
export function drawStratIcons(g, view, cx, y, { mark = false, tick = 0, reduceFx = false, alpha = 1 } = {}) {
  const chips = stratChips(view);
  const items = [];
  if (view.job) items.push({ k: 'job', w: 9 });
  chips.forEach((c) => items.push({ k: 'tag', tag: c.tag, primary: c.primary, w: 9 }));
  if (mark) items.push({ k: 'mark', w: 7 });
  const total = items.reduce((a, it) => a + it.w, 0) + 2 * Math.max(0, items.length - 1);
  let x = cx - (total >> 1);
  for (const it of items) {
    if (it.k === 'job') drawJobStar(g, view.species, x, y, { alpha });
    else if (it.k === 'tag') drawTagIcon(g, it.tag, x, y, { alpha: alpha * (it.primary ? 1 : 0.7) });
    else drawMarkSpark(g, x, y + 1, { tick, reduceFx, alpha });
    x += it.w + 2;
  }
  return total;
}

/** 주머니 태그 분포 막대: 가로 누적(구간 = 점유율). 10% 이상 구간엔 아이콘. 반환 { x, y, w, h }. */
export function drawShareBar(g, share, x, y, w, h = 6, { alpha = 1 } = {}) {
  const segs = shareSegments(share);
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha;
  g.fillStyle = PAL[0];
  g.fillRect(x - 1, y - 1, w + 2, h + 2);
  let acc = 0;
  segs.forEach((s, i) => {
    const x0 = x + Math.round(acc * w);
    acc += s.share;
    const x1 = i === segs.length - 1 ? x + w : x + Math.round(acc * w);
    g.fillStyle = PAL[STRAT_META[s.tag].ci];
    g.fillRect(x0, y, Math.max(1, x1 - x0 - (i < segs.length - 1 ? 1 : 0)), h);
  });
  g.globalAlpha = prev;
  return { x, y, w, h };
}

/** 막대 위에 아이콘을 얹을 구간(10% 이상) 목록(순수): [{tag, x, w}] — 아이콘은 구간 가운데, 막대 아래줄에 그린다. */
export function barIconSlots(share, x, w) {
  const out = [];
  let acc = 0;
  for (const s of shareSegments(share)) {
    const x0 = x + Math.round(acc * w);
    acc += s.share;
    const x1 = x + Math.round(acc * w);
    if (s.share >= 0.1 && x1 - x0 >= 9) out.push({ tag: s.tag, x: x0 + ((x1 - x0 - 9) >> 1), w: x1 - x0 });
  }
  return out;
}
