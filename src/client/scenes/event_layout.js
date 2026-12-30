// 이벤트 선택지 배치(순수): 선택지 N개(최대 5)가 문구 줄 수·불충족 이유와 무관하게 [top, bottom] 안에 들어오게 y·높이를 정한다.
// 단계: ① 기본 높이(여유) → ② 필요한 높이만 → ③ 위로 당김(minTop) → ④ 이유 줄을 우측 한 줄로 → ⑤ 문구 줄 수 제한(…). 스크롤은 쓰지 않는다.
export const CHOICE_LAYOUT = Object.freeze({ top: 240, bottom: 358, minTop: 226, gap: 3, baseH: 29, lineH: 12, reasonH: 11, padY: 4, minH: 20, chipH: 16 });

/**
 * items: [{ lines, reason, linesInline?, chips? }] (chips = FX56 참조 칩 줄을 문구 아래에 하나 더 그리나, lines = 문구 줄 수, reason = 불충족 이유 줄을 따로 그리나, linesInline = 이유를 우측에 붙일 때(폭이 줄어듦)의 줄 수).
 * 반환 { top, rects: [{ y, h, labelY, reasonY|null, maxLines }], overflow }  (y·labelY·reasonY 는 캔버스 논리 좌표)
 */
/** 결과 칩 줄(VER2b): 폭 = 실제 문구 폭 + 여백 14(+ 코인 그림 18), 오른쪽 끝 460 을 넘으면 다음 줄, 최대 9개. measure(text) → px. */
export function resultChipLayout(fx, measure, { x0 = 16, y0 = 0, right = 460 } = {}) {
  const out = [];
  let x = x0;
  let y = y0;
  fx.slice(0, 9).forEach((e, i) => {
    const w = Math.ceil(measure(e.text)) + 14 + (e.coin ? 18 : 0);
    if (x + w > right && x > x0) { x = x0; y += 18; }
    out.push({ e, i, x, y, w, h: 16 });
    x += w + 6;
  });
  return out;
}

export function choiceLayout(items, o = {}) {
  const L = { ...CHOICE_LAYOUT, ...o };
  const n = items.length;
  const chipsH = (it) => (it.chips ? L.chipH + 1 : 0);
  const padOf = (it, compress) => (compress && it.chips ? 2 : L.padY); // 칩 줄이 있는 선택지는 줄여 쓸 때 위아래 여백을 2px 로
  const need = (it, lines, inlineReason, compress = false) => padOf(it, compress) * 2 + lines * L.lineH + (it.reason && !inlineReason ? L.reasonH + 1 : 0) + chipsH(it);
  const make = (top, hs, gap, lines, inlineReason) => {
    let y = top;
    const rects = items.map((it, i) => {
      const h = hs[i];
      const block = lines[i] * L.lineH + (it.reason && !inlineReason ? L.reasonH + 1 : 0) + chipsH(it);
      const labelY = y + Math.floor((h - block) / 2);
      const r = { y, h, labelY, reasonY: it.reason ? (inlineReason ? labelY + Math.floor((L.lineH - L.reasonH) / 2) : labelY + lines[i] * L.lineH + 1) : null, maxLines: lines[i], inlineReason: !!(it.reason && inlineReason), chipY: it.chips ? labelY + lines[i] * L.lineH + (it.reason && !inlineReason ? L.reasonH + 1 : 0) + 1 : null };
      y += h + gap;
      return r;
    });
    return { top, rects, end: n ? y - gap : top };
  };
  const lines0 = items.map((it) => Math.max(1, it.lines || 1));
  const linesIn = items.map((it, i) => (it.reason ? Math.max(lines0[i], it.linesInline || 1) : lines0[i]));
  const fits = (p) => p.end <= L.bottom;
  const tryStep = (top, gap, lines, inline, compress) => make(top, items.map((it, i) => (compress ? Math.max(L.minH, need(it, lines[i], inline, true)) : Math.max(L.baseH, need(it, lines[i], inline)))), gap, lines, inline);
  const steps = [
    () => tryStep(L.top, L.gap, lines0, false, false),
    () => tryStep(L.top, L.gap, lines0, false, true),
    () => tryStep(L.minTop, L.gap, lines0, false, true),
    () => tryStep(L.minTop, L.gap, linesIn, true, true),
    () => tryStep(L.minTop, 1, linesIn, true, true),
  ];
  for (const s of steps) { const p = s(); if (fits(p)) return { top: p.top, rects: p.rects, overflow: false }; }
  // 마지막 수단: 가장 긴 문구부터 줄 수를 한 줄씩 줄인다(말줄임)
  const lines = linesIn.slice();
  for (let guard = 0; guard < 64; guard++) {
    const p = tryStep(L.minTop, 1, lines, true, true);
    if (fits(p)) return { top: p.top, rects: p.rects, overflow: false };
    let k = -1;
    for (let i = 0; i < n; i++) if (lines[i] > 1 && (k < 0 || lines[i] > lines[k])) k = i;
    if (k < 0) return { top: p.top, rects: p.rects, overflow: true };
    lines[k]--;
  }
  const p = tryStep(L.minTop, 1, lines, true, true);
  return { top: p.top, rects: p.rects, overflow: !fits(p) };
}
