// 코인 이름 그리기(FX35): 합성 마크(◆ 픽셀 다이아몬드) + 이름 + 강화 접미(+/++, 강화 색). 접미는 폭이 모자라도 잘리지 않는다.
import { drawText, measureText, C } from '../text.js';
import { fitCoinName, coinDisplayName } from '../coinname.js';

export const MERGE_COLOR = C.violet_4;
const MARK = { sm: 5, md: 7, lg: 9 };

/** 합성 마크(다이아몬드, 모양으로 구분)를 (x,y)=좌상단에 그린다. 반환 폭. */
export function drawMergeMark(g, x, y, size = 5, color = MERGE_COLOR) {
  g.fillStyle = color;
  for (let i = 0; i < size; i++) { const h = Math.min(i, size - 1 - i); g.fillRect(x + (size >> 1) - h, y + i, 2 * h + 1, 1); }
  return size;
}

/** 표기 폭(마크+이름+접미). */
export function coinNameWidth(view, font = 'md') {
  const d = coinDisplayName(view);
  return (d.merged ? MARK[font] + 3 : 0) + measureText(d.base, font) + measureText(d.suffix, font);
}

/**
 * opts: font, color(이름색), align('left'|'center'|'right', x 기준), maxWidth, shadow, alpha, dim.
 * 반환 { w, x } (그린 전체 폭과 좌측 x).
 */
export function drawCoinName(g, view, x, y, opts = {}) {
  const { font = 'md', color = C.paper, align = 'left', maxWidth, shadow = true, alpha } = opts;
  const mk = MARK[font] || 5;
  const f = fitCoinName(view, maxWidth, (t) => measureText(t, font), mk + 3);
  const wBase = measureText(f.base, font);
  const wSuf = measureText(f.suffix, font);
  const w = (f.merged ? mk + 3 : 0) + wBase + wSuf;
  const left = align === 'center' ? x - (w >> 1) : align === 'right' ? x - w : x;
  const prev = g.globalAlpha;
  if (alpha !== undefined) g.globalAlpha = prev * alpha;
  let cx = left;
  if (f.merged) { drawMergeMark(g, cx, y + 3, mk, opts.dim ? C.mauve_2 : MERGE_COLOR); cx += mk + 3; }
  drawText(g, f.base, cx, y, { font, color, shadow });
  if (f.suffix) drawText(g, f.suffix, cx + wBase, y, { font, color: opts.dim ? C.mauve_1 : C.lime_3, shadow });
  g.globalAlpha = prev;
  return { w, x: left };
}

/** 코인 아이콘 모서리 표식(이름이 안 보이는 곳): 우상단 +/++ 십자 점, 합성이면 좌하단 ◆(좌상단은 희귀도 점 자리). (x,y,size) = 코인 사각형. */
export function drawCoinBadge(g, view, x, y, size, alpha = 1) {
  const d = coinDisplayName(view);
  if (!d.suffix && !d.merged) return;
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha;
  if (d.suffix) {
    const n = d.suffix.length;
    const bw = n * 6 + 1;
    const bx = x + size - bw - 1;
    g.fillStyle = C.ink;
    g.fillRect(bx, y, bw, 7);
    g.fillStyle = C.lime_3;
    for (let i = 0; i < n; i++) { const px = bx + 1 + i * 6; g.fillRect(px, y + 3, 5, 1); g.fillRect(px + 2, y + 1, 1, 5); }
  }
  if (d.merged) {
    const bx = x + 1;
    const by = y + size - 9;
    g.fillStyle = C.ink;
    g.fillRect(bx, by, 9, 9);
    drawMergeMark(g, bx + 1, by + 1, 7);
  }
  g.globalAlpha = prev;
}
