import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
const f = 'src/client/scenes/speciesselect.js';
s = fs.readFileSync(f, 'utf8');
rep("const CARD = { x: 10, y: 34, w: 100, h: 84, gap: 4 };", `const CARD = { x: 10, y: 34, w: 100, h: 84, gap: 4 };
/** S1: 패시브 한 줄 옆 아이콘(종족별). 긴 설명(desc)은 「자세히」로 펼친다. */
export const PASSIVE_ICON = Object.freeze({ SP_glim: 'icon_res_luck', SP_moog: 'icon_res_trip', SP_carapace: 'icon_status_spikes', SP_zizi: 'icon_status_hype', SP_null: 'icon_face_t', SP_echo: 'icon_res_pouch' });
/** S1: 도즈(난이도)는 첫 승리(doseMax 가 열린 뒤) 전에는 숨긴다. */
export const doseVisible = (unlocks) => !!unlocks && unlocks.doseMax > 0;
const MORE = { x: 556, y: 124, w: 68, h: 16 };`);
rep("  let doseMinus = null;", "  let detail = false; // S1: 긴 설명 펼침\n  let doseMinus = null;");
rep("    sel = i;\n    const s = list[i];", "    sel = i;\n    detail = false;\n    const s = list[i];");
rep(`    ui.tipRegion({ x: 184, y: 280, w: 90, h: 12 }, keywordPanelTip(['난이도(도즈)']), 'lbl_dose');`, `    if (doseVisible(save().unlocks)) ui.tipRegion({ x: 184, y: 280, w: 90, h: 12 }, keywordPanelTip(['난이도(도즈)']), 'lbl_dose');`);
rep("    if (d && hasKeywords([d.text]))", "    if (d && doseVisible(save().unlocks) && hasKeywords([d.text]))");
rep("    doseMinus.hit = {", "    doseMinus.hidden = dosePlus.hidden = !doseVisible(save().unlocks);\n    doseMinus.hit = {");
rep("      pickSpecies(0);\n      ctx.audio.playBgm", "      moreBtn = ui.button({ x: MORE.x, y: MORE.y, w: MORE.w, h: MORE.h, label: '자세히', font: 'sm', onClick: () => { detail = !detail; moreBtn.label = detail ? '접기' : '자세히'; } });\n      pickSpecies(0);\n      ctx.audio.playBgm");
rep("  let goBtn = null;", "  let goBtn = null;\n  let moreBtn = null;");
rep("    goBtn.disabled = !ok;", "    goBtn.disabled = !ok;\n    moreBtn.hidden = !ok || !s.pitch;\n    moreBtn.label = '자세히';");
rep(`        if (s.pitch) {
          drawText(g, s.pitch, 192, 126, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: 424 });
          drawKeywordText(g, s.desc, 192, 141, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 424 });
        } else`, `        if (s.pitch) {
          const ic = PASSIVE_ICON[s.id];
          if (ic) drawIcon(g, ic, 188, detail ? 124 : 132);
          drawText(g, s.pitch, ic ? 208 : 192, detail ? 126 : 134, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: ic ? 344 : 360 });
          if (detail) drawKeywordText(g, s.desc, 192, 143, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 424 });
        } else`);
rep(`      drawKeywordText(g, '난이도(도즈)', 184, 282, { font: 'sm', color: C.violet_3, shadow: true });
      drawText(g, String(dose), 231, 301, { font: 'lg', align: 'center', color: dose ? C.orange_3 : C.white, shadow: true });
      const d = dose ? ctx.content.getDose(dose) : null;
      const doseText = d ? \`\${d.name} — \${d.text}\` : '기본 난이도.';
      drawKeywordText(g, doseText, 290, 296, { font: 'sm', color: dose ? C.orange_3 : C.mauve_2, shadow: true, maxWidth: 170 });
      if (save().unlocks.doseMax === 0) drawText(g, '승리하면 다음 도즈가 열려요', 184, 326, { font: 'sm', color: C.mauve_2, shadow: true });`, `      if (doseVisible(save().unlocks)) {
        drawKeywordText(g, '난이도(도즈)', 184, 282, { font: 'sm', color: C.violet_3, shadow: true });
        drawText(g, String(dose), 231, 301, { font: 'lg', align: 'center', color: dose ? C.orange_3 : C.white, shadow: true });
        const d = dose ? ctx.content.getDose(dose) : null;
        const doseText = d ? \`\${d.name} — \${d.text}\` : '기본 난이도.';
        drawKeywordText(g, doseText, 290, 296, { font: 'sm', color: dose ? C.orange_3 : C.mauve_2, shadow: true, maxWidth: 170 });
      }`);
fs.writeFileSync(f, s);
