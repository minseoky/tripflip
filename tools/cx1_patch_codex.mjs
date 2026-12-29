import fs from 'node:fs';
const f = 'src/client/scenes/codex.js';
let s = fs.readFileSync(f, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a); s = s.replace(a, () => b); };
rep("CODEX_TABS, KIND_LABEL, buildCodex, completion, filterEntries, chunkRows, groupChoices, achProgress, rewardText,\n", "CODEX_TABS, KIND_LABEL, buildCodex, completion, filterEntries, chunkRows, groupChoices, achProgress, rewardText, eventRecap,\n");
rep("species: { cell: 68, cols: 5 }, achievements: { cell: 38, cols: 1 },", "species: { cell: 68, cols: 5 }, achievements: { cell: 38, cols: 1 }, events: { cell: 44, cols: 1 },");
// 갱신
rep("    listW.w = tab === 'achievements' ? 616 : GRID.w;", "    listW.w = tab === 'achievements' ? 616 : GRID.w;\n    if (seenW) seenW.hidden = tab === 'events'; // CX1: 이벤트 탭은 발견한 것만 있으므로 '미발견' 필터가 없다");
rep("    const c = Math.floor((x - listW.x) / (g.cell + 2));", "    const c = tab === 'events' ? 0 : Math.floor((x - listW.x) / (g.cell + 2));");
rep("      if (tab === 'achievements') { renderAch(g, e, x, y, w, h, st.hover); return; }", "      if (tab === 'achievements') { renderAch(g, e, x, y, w, h, st.hover); return; }\n      if (tab === 'events') { renderEvent(g, e, x, y, w, h); return; }");
rep("  let achHover = null;", `  function renderEvent(g, e, x, y, w, h) {
    const on = e === sel;
    drawPanel(g, on ? 'ui_frame_neon' : 'ui_frame_dark', x, y, w, h - 2, { slice: 5 });
    drawAsset(g, e.art, x + 4, y + 4, { w: 34, h: 34 });
    drawText(g, e.name, x + 46, y + 6, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: w - 54 });
    const rc = eventRecap(e.ref, e.pick);
    drawText(g, rc.pickLabel ? \`고른 것: \${rc.pickLabel}\` : rc.situation, x + 46, y + 22, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: w - 54 });
    if (on) { g.fillStyle = PAL[rainbowAt(ctx, 0, 20)]; g.fillRect(x, y - 1, w, 1); g.fillRect(x, y + h - 2, w, 1); }
  }

  let achHover = null;`);
rep("    if (!e) { drawText(g, '표시할 항목이 없어요',", "    if (!e && tab === 'events') { lines(g, '이벤트를 만나면 여기에 기록돼요.', x, DET.y + 100, w, C.mauve_2); return; }\n    if (!e) { drawText(g, '표시할 항목이 없어요',");
rep("    const r = e.ref;\n    if (tab === 'coins') {", `    const r = e.ref;
    if (tab === 'events') {
      const rc = eventRecap(r, e.pick);
      drawPanel(g, 'ui_frame_dark', DET.x + 8, DET.y + 8, 70, 70, { slice: 5 });
      drawAsset(g, e.art, DET.x + 11, DET.y + 11, { w: 64, h: 64 });
      drawText(g, r.name, DET.x + 86, DET.y + 14, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: w - 78 });
      const acts = r.acts ? r.acts.map((a) => \`\${a}막\`).join('·') : '전 막';
      drawText(g, acts, DET.x + 86, DET.y + 32, { font: 'sm', color: C.mauve_2, shadow: true });
      let y = lines(g, rc.situation, x, DET.y + 88, w, C.white);
      if (rc.pickLabel) {
        drawText(g, '내가 고른 것', x, y + 10, { font: 'sm', color: C.mauve_2, shadow: true });
        y = lines(g, rc.pickLabel, x, y + 22, w, C.cyan_3);
        if (rc.result) {
          drawText(g, '결과', x, y + 10, { font: 'sm', color: C.mauve_2, shadow: true });
          lines(g, rc.result, x, y + 22, w, C.white);
        }
      } else lines(g, '고른 기록이 없어요.', x, y + 10, w, C.mauve_2);
      return;
    }
    if (tab === 'coins') {`);
// 개수·완성률 표시
rep("      drawText(g, `${CODEX_TABS.find((c) => c.id === tab).label} ${cc.found}/${cc.total}`, 372, 8, { font: 'sm', color: C.white, shadow: true });\n      drawBar(g, 372, 20, 110, 8, cc.pct / 100, 'ui_bar_hp');\n      drawText(g, `${cc.pct}%`, 488, 19, { font: 'sm', color: C.yellow_3, shadow: true });",
"      if (tab === 'events') drawText(g, '이벤트', 372, 8, { font: 'sm', color: C.white, shadow: true }); // CX1: 총량·완성률을 보이지 않는다\n      else {\n        drawText(g, `${CODEX_TABS.find((c) => c.id === tab).label} ${cc.found}/${cc.total}`, 372, 8, { font: 'sm', color: C.white, shadow: true });\n        drawBar(g, 372, 20, 110, 8, cc.pct / 100, 'ui_bar_hp');\n        drawText(g, `${cc.pct}%`, 488, 19, { font: 'sm', color: C.yellow_3, shadow: true });\n      }");
rep("      for (const c of CODEX_TABS) { const cc", "      for (const c of CODEX_TABS) { if (c.id === 'events') continue; const cc");
// 아트 로드
rep("      ctx.audio.playSfx('sfx_ui_click');\n    },\n    update()", "      const evArt = new Set(buildCodex((ctx.viewContent || ctx.content), save(), 'events').map((e) => e.art));\n      if (evArt.size && ctx.assets && ctx.assets.load) ctx.assets.load((a) => evArt.has(a.id), { priority: 5 });\n      ctx.audio.playSfx('sfx_ui_click');\n    },\n    update()");
fs.writeFileSync(f, s);
