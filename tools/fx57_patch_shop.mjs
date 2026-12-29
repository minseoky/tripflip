import fs from 'node:fs';
const p = new URL('../src/client/scenes/shop.js', import.meta.url);
let s = fs.readFileSync(p, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
rep("import { drawCoinTip } from '../gfx/coins.js';", "import { createPanelFocus } from './shop_panel.js';\nimport { coinTooltipModel } from '../coininfo.js';\nimport { tipState } from '../tipstate.js';");
rep("  let hoverKey = null;\n", "  let hoverKey = null;\n  const focus = createPanelFocus();\n  let detailKey = null; // 터치 길게 누르기로 상세를 펼친 코인 칸\n");
rep("  const panelKey = () => (hoverKey && !isCoinKey(hoverKey) ? hoverKey : sel);", "  const panelKey = () => focus.key(sel);");
rep("/** 아래 상세 패널이 보여 줄 칸: 코인은 가리키는 것만으로는 안 바뀌고(툴팁이 맡는다) 고른 칸만, 나머지는 가리키는 칸. */", "/** 아래 상세 패널이 보여 줄 칸(FX57): 가리키는 칸(코인 포함, 선택은 안 바꿈)이 있으면 그 칸, 없으면 고른 칸. */");
rep("'물건을 누르면 설명이 떠요. 사려면 「구매」 버튼을 눌러요.'", "'올리거나 누르면 설명이 떠요. 사려면 「구매」 버튼을 눌러요.'");
rep("    if (sel && (!hoverKey || hoverKey === sel) && d.kind !== 'service') {", "    if (sel && panelKey() === sel && d.kind !== 'service') {");
rep("      if (d.mark) drawText(g, MARK_TIP,", "      if (tipState.shift || detailKey === panelKey()) drawCoinDetail(g, v, 176, 286 + fh + (extra ? 11 : 0) + (syn ? 11 : 0));\n      if (d.mark) drawText(g, MARK_TIP,");
rep("  function drawDetail(g) {", `  /** FX57: Shift/길게 누르기 상세 — 태그·직업 줄을 패널 안(바닥 338)에서만 이어 그린다. */
  function drawCoinDetail(g, v, x, y0) {
    const m = coinTooltipModel(v, { level: 'detail' });
    const rows = [m.tagLine, ...m.chips.filter((c) => c.kind !== 'curse').map((c) => c.text)].filter(Boolean);
    let y = y0;
    for (const r of rows) {
      const h = wrapText(r, 344, 'sm').length * 10 + 1;
      if (y + h > 338) break;
      drawText(g, r, x, y, { font: 'sm', color: C.cyan_3, shadow: true, maxWidth: 344 });
      y += h;
    }
  }

  function drawDetail(g) {`);
rep("      hoverKey = hw && (hw.skey || hw.key2) ? (hw.skey || hw.key2) : null;", "      hoverKey = hw && (hw.skey || hw.key2) ? (hw.skey || hw.key2) : null;\n      focus.update(hoverKey, t);\n      if (detailKey && detailKey !== panelKey()) detailKey = null;");
rep("      if (ev.type === 'pointerdown' && !ui.widgetAt(ev.x, ev.y)) sel = null;", "      if (ev.type === 'pointerdown') detailKey = null;\n      if (ev.type === 'longpress' && ev.pointerType !== 'mouse') { const w = ui.widgetAt(ev.x, ev.y); if (w && w.kindOf === 'coin') { detailKey = w.skey; sel = w.skey; } }\n      if (ev.type === 'pointerdown' && !ui.widgetAt(ev.x, ev.y)) sel = null;");
const m = /    shop\(\)\.coins\.forEach\(\(c, i\) => \{\n      u\.tipRegion\(slotRect[^\n]*\n    \}\);\n/.exec(s);
if (!m) throw new Error('coin tipRegion missing');
s = s.replace(m[0], '');
rep("    // FX41: 코인 칸 툴팁 — 가리키면 기본, Shift 면 상세(터치: 탭=기본 고정·길게 누르기=상세). 아래 상세 패널은 고른 칸(sel)만 보여 준다.\n", "    // FX57: 상점 칸(코인·유물·소모품)의 떠다니는 툴팁은 없다 — 하단 설명창이 호버·선택을 보여 준다(Shift/길게 누르기 = 패널 안 상세).\n");
fs.writeFileSync(p, s);
