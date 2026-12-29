// 이벤트 오른쪽 패널(UIQ7): 선택지별 결과 미리보기 배치(순수 — measure 만 주입). 그리기는 event.js.
// 블록 = 선택지 하나, 줄 = { prefix: {text, role}|null, chips: [{text, tone}] }. 폭을 넘는 칩은 다음 줄로, 높이가 모자라면 선택지당 줄 수 상한을 낮춘다.

/** 미리보기(choicePreview 결과)를 줄 목록으로. 확률이 걸린 선택지는 앞면/뒷면 줄로 나눈다. */
export function previewLines(pv, showProb = true) {
  const lines = [];
  if (pv.sure.length) lines.push({ prefix: null, chips: pv.sure });
  if (pv.chance) {
    const none = [{ text: '변화 없음', tone: 'info' }];
    lines.push({ prefix: { text: showProb ? `앞 ${pv.chance.p}%` : '앞', role: 'H' }, chips: pv.chance.win.length ? pv.chance.win : none });
    lines.push({ prefix: { text: showProb ? `뒤 ${100 - pv.chance.p}%` : '뒤', role: 'T' }, chips: pv.chance.lose.length ? pv.chance.lose : none });
  }
  if (!lines.length) lines.push({ prefix: null, chips: [{ text: '변화 없음', tone: 'info' }] });
  return lines;
}

const SEP = ' · ';

/** 한 블록을 보이는 줄들로 만든다. 반환 [{ runs: [{ x, text, tone?, role? }] }]. cap = 이 블록의 최대 줄 수. */
function blockRows(lines, { width, measure, numW }, cap) {
  const rows = [];
  let cut = false;
  for (const ln of lines) {
    if (rows.length >= cap) { cut = true; break; }
    let row = { runs: [] };
    let x = numW;
    let indent = numW;
    if (ln.prefix) {
      row.runs.push({ x, text: ln.prefix.text, role: ln.prefix.role });
      x += measure(ln.prefix.text) + 4;
      indent = x;
      row.end = x;
    }
    rows.push(row);
    ln.chips.forEach((c, i) => {
      if (cut) return;
      const lead = i > 0 ? SEP : '';
      let w = measure(lead + c.text);
      if (x + w > width && x > indent) {
        if (rows.length >= cap) { cut = true; return; }
        row = { runs: [] };
        rows.push(row);
        x = indent;
      }
      if (i > 0 && x > indent) { row.runs.push({ x, text: SEP, tone: 'info', sep: true }); x += measure(SEP); w = measure(c.text); }
      row.runs.push({ x, text: c.text, tone: c.tone, ref: c.ref });
      x += w;
      row.end = x;
    });
    if (cut) break;
  }
  if (cut && rows.length) rows[rows.length - 1].runs.push({ x: Math.min(rows[rows.length - 1].end || numW, width - 8), text: '…', tone: 'info', ellipsis: true });
  return rows;
}

/**
 * blocks: [{ lines }]. 반환 { items: [{ block, x, y, text, tone?, role?, num? }], bars: [{ block, y, h }], height, cap }.
 * opts: { width, maxH, lineH, gap, measure, numW }
 */
export function layoutPreview(blocks, opts) {
  const { maxH, lineH, gap = 5 } = opts;
  let best = null;
  for (let cap = 8; cap >= 1; cap--) {
    const rowsOf = blocks.map((b) => blockRows(b.lines, opts, cap));
    const height = rowsOf.reduce((h, r) => h + r.length * lineH + gap, 0) - (blocks.length ? gap : 0);
    best = { rowsOf, height, cap };
    if (height <= maxH) break;
  }
  const items = [];
  const bars = [];
  let y = 0;
  best.rowsOf.forEach((rows, bi) => {
    items.push({ block: bi, x: 0, y, text: `${bi + 1}.`, num: true });
    rows.forEach((row, ri) => row.runs.forEach((r) => items.push({ block: bi, x: r.x, y: y + ri * lineH, text: r.text, tone: r.tone, role: r.role, sep: r.sep, ellipsis: r.ellipsis, ref: r.ref })));
    bars.push({ block: bi, y, h: rows.length * lineH });
    y += rows.length * lineH + gap;
  });
  return { items, bars, height: best.height, cap: best.cap };
}
