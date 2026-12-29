// 이벤트 선택지의 참조 칩(FX56): 선택지 버튼 안, 문구 아래 한 줄에 "ⓘ 이름" 칩을 놓는다. 배치(순수)·구절 위치(순수)·칩 위젯.
// 칩을 누르면 정보 카드(코인·유물·소모품·범주), 버튼 본체를 누르면 기존 동작(선택/실행). 칩이 버튼 입력을 가로채지 않게 칩의 판정 영역은 자기 버튼 안으로만 넓힌다.
import { chipFold } from '../runscreens/eventrefs.js';

export const CHIP_H = 16;
const PAD = 5;
const ICON_W = 9;
const GAP = 4;

/** 칩 줄 배치. refs = resolveRefs 결과, measure = (text)=>폭(sm). 반환 { chips: [{ ref, x, w }], more: { x, w, n } | null }. 3개 이상이면 앞 2개 + 「외 N」(펼치면 전부), maxX 를 넘으면 뒤를 접는다. */
export function chipRowLayout(refs, { x, maxX, measure, expanded = false }) {
  const widthOf = (name) => PAD + ICON_W + 3 + measure(name) + PAD;
  const moreW = (k) => PAD * 2 + measure(`외 ${k}`);
  const { shown } = chipFold(refs, expanded);
  const chips = [];
  let cx = x;
  for (const r of shown) {
    const w = widthOf(r.name);
    if (cx + w > maxX && chips.length) break;
    chips.push({ ref: r, x: cx, w });
    cx += w + GAP;
  }
  let rest = refs.length - chips.length;
  while (rest > 0 && chips.length > 1 && cx + moreW(rest) > maxX) { const c = chips.pop(); cx = c.x; rest++; }
  return { chips, more: rest > 0 ? { x: cx, w: moreW(rest), n: rest } : null };
}

/**
 * 라벨 속 구절의 그려진 위치. lines = 줄바꿈된 줄들(번호 접두 "N. " 포함), (tx, ty) = 첫 줄 왼쪽 위, lh = 줄 높이.
 * 구절이 한 줄 안에 있을 때만 사각형을 낸다(줄바꿈에 걸치면 칩으로만 확인). 반환 { x, y, w, h, line } | null.
 */
export function phraseRect(lines, text, nth, { tx, ty, lh = 12, measure, maxLines = 99 }) {
  let seen = 0;
  for (let li = 0; li < lines.length && li < maxLines; li++) {
    let from = 0;
    for (;;) {
      const at = lines[li].indexOf(text, from);
      if (at < 0) break;
      if (seen === nth) return { x: tx + measure(lines[li].slice(0, at)), y: ty + li * lh, w: measure(text), h: lh, line: li };
      seen++;
      from = at + text.length;
    }
  }
  return null;
}

const GLYPH = [
  '..XXXXX..',
  '.X.....X.',
  'X...X...X',
  'X.......X',
  'X...X...X',
  'X...X...X',
  'X...X...X',
  '.X.....X.',
  '..XXXXX..',
];
/** 9×9 ⓘ 표식(글꼴에 ⓘ 가 없어서 직접 그린다). */
export function drawInfoGlyph(g, x, y, color) {
  g.fillStyle = color;
  GLYPH.forEach((row, j) => { for (let i = 0; i < 9; i++) if (row[i] === 'X') g.fillRect(x + i, y + j, 1, 1); });
}

/**
 * 칩 위젯들을 ui 에 더한다(선택지 버튼들을 add 한 뒤에 부를 것 — 뒤에 더한 위젯이 먼저 눌린다).
 * o = { ui, row: { chips, more }, y, btn: { y, h }, onTap(ref, rect), onMore(), render(g, chip, rect, st) }.
 * 판정 영역: 칩 좌우 4px · 위아래는 칩 줄이 속한 버튼 안에서만(이웃 선택지를 침범하지 않는다).
 */
export function addChipWidgets({ ui, row, y, btn, onTap, onMore, render }) {
  const top = Math.max(btn.y, y - 3);
  const bottom = Math.min(btn.y + btn.h, y + CHIP_H + 3);
  const widgets = [];
  const mk = (x, w, extra) => {
    const rect = { x, y, w, h: CHIP_H }; // 보이는 칩
    const hit = { x: x - 4, y: top, w: w + 8, h: bottom - top }; // 위젯 사각형 = 판정 영역(터치는 위젯 사각형을 그대로 쓴다 — 버튼보다 먼저 받으려면 같아야 한다)
    const w0 = ui.add({ type: 'refchip', ...hit, hit, focusable: false, silent: true, rect, ...extra });
    widgets.push(w0);
    return w0;
  };
  for (const c of row.chips) {
    const w0 = mk(c.x, c.w, { ref: c.ref, activate: () => onTap(c.ref, w0.rect) });
    w0.render = (g, st) => render(g, c, w0.rect, st);
  }
  if (row.more) {
    const w0 = mk(row.more.x, row.more.w, { more: row.more, activate: () => onMore() });
    w0.render = (g, st) => render(g, { more: row.more }, w0.rect, st);
  }
  return widgets;
}
