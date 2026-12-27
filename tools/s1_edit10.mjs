import fs from 'node:fs';
let s = fs.readFileSync('src/client/scenes/help.js', 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
// 1) HELP_CARDS ~ ART 전체 제거 → 1화면
const iHead = s.indexOf('export const HELP_CARDS');
const iSlide = s.indexOf('/** 슬라이드 한 장의 사각형');
s = s.slice(0, iHead) + `/** S1: 「규칙」은 1화면 「이것만 알면 돼요」 — 문구는 data/help.json 한 곳(Rules v2 에서 그 파일만 교체). */
export const HELP_FALLBACK = Object.freeze({ title: '이것만 알면 돼요', lines: [] });
export const helpOf = (raw) => (raw && raw.help && Array.isArray(raw.help.lines) ? raw.help : HELP_FALLBACK);

` + s.slice(iSlide);
const iArt = s.indexOf('  // 카드별 예시 그림');
const iGo = s.indexOf('  function go(d) {');
s = s.slice(0, iArt) + s.slice(iGo);
rep("export const slideTo = (page, delta, n = HELP_CARDS.length) =>", "export const slideTo = (page, delta, n = 1) =>");
rep("    const cur = mode === 'glossary' ? gpage : page;\n    const last = (mode === 'glossary' ? glossPages(gloss.length) : HELP_CARDS.length) - 1;\n    prevBtn.disabled = cur === 0; nextBtn.disabled = cur === last; nextBtn.variant = cur === last ? 'normal' : 'primary';",
  "    prevBtn.hidden = nextBtn.hidden = mode === 'rules'; // 규칙은 1화면 — 넘김 버튼 없음\n    const cur = gpage;\n    const last = glossPages(gloss.length) - 1;\n    prevBtn.disabled = cur === 0; nextBtn.disabled = cur === last; nextBtn.variant = cur === last ? 'normal' : 'primary';");
rep("    if (mode === 'keywords') { const e = kwTab.edges(); prevBtn.disabled", "    if (mode === 'keywords') { prevBtn.hidden = nextBtn.hidden = false; const e = kwTab.edges(); prevBtn.disabled");
rep("    const n = slideTo(page, d); if (n !== page) { page = n; ctx.audio.playSfx('sfx_ui_click'); } sync();", "    sync();");
rep("  let page = 0;\n", "  let helpData = HELP_FALLBACK;\n");
rep("  let views = null;\n  let wrapped = [];\n", "  let wrapped = [];\n");
rep(`  const coin = (g, view, cx, cy, frame, o = {}) => drawCoin(g, view, { x: cx - 16, y: cy - 16, frame, scale: 1, clock: ctx.cycle.clock, ...o });
`, "");
rep(`      const c = ctx.content;
      const heads = c.coinView({ id: 'BAS_jab' });
      views = { heads, tails: heads, edge: heads };
      wrapped = HELP_CARDS.map((card) => wrapText(card.text, SLIDE.w - 48, 'md'));
      page = 0;
`, `      helpData = helpOf(ctx.raw);
      wrapped = helpData.lines.map((l) => wrapText(l.text, SLIDE.w - 84, 'md'));
`);
rep("const texts = mode === 'rules' ? [HELP_CARDS[page].text] :", "const texts = mode === 'rules' ? helpData.lines.map((l) => l.text) :");
rep("ui.tipRegion({ x: SLIDE.x + 24, y: SLIDE.y + 162, w: SLIDE.w - 48, h: 64 }, (g, anchor) => {", "ui.tipRegion({ x: SLIDE.x + 24, y: SLIDE.y + 46, w: SLIDE.w - 48, h: 210 }, (g, anchor) => {");
// 렌더
const iR0 = s.indexOf("      drawText(g, `한 판의 핵심 규칙 여섯 가지");
const iR1 = s.indexOf('      ui.render(g);\n    },\n    onInput');
s = s.slice(0, iR0) + `      drawText(g, helpData.title, 100, 16, { font: 'sm', color: C.mauve_2, shadow: true });
      drawPanel(g, 'ui_frame_panel', SLIDE.x, SLIDE.y, SLIDE.w, SLIDE.h);
      drawText(g, helpData.title, SLIDE.x + 24, SLIDE.y + 12, { font: 'lg', color: C.yellow_3, shadow: true });
      let y = SLIDE.y + 44;
      helpData.lines.forEach((l, i) => {
        const bob = reduce() ? 0 : Math.round(Math.sin((t + i * 9) / 14));
        drawText(g, \`\${i + 1}\`, SLIDE.x + 22, y + 2, { font: 'lg', color: C.yellow_3, shadow: true });
        drawIcon(g, l.icon, SLIDE.x + 40, y + bob);
        drawKeywordText(g, l.text, SLIDE.x + 66, y, { font: 'md', color: C.white, shadow: true, lineHeight: 15, maxWidth: SLIDE.w - 84 });
        y += Math.max(30, wrapped[i].length * 15 + 12);
      });
` + s.slice(iR1);
s = s.replace("import { drawCoin } from '../gfx/coins.js';\n", '');
s = s.replace("import { drawPanel, drawIcon, drawBackground, drawNumber } from", "import { drawPanel, drawIcon, drawBackground } from");
// 사전: 전체 목록을 회색으로 먼저(DY-36)
rep("`지금까지 본 개념 ${seenN}/${gloss.length} · ", "`전체 ${gloss.length}개 중 만난 개념 ${seenN}개(밝은 것) · ");
rep("drawText(g, e.seen ? e.title : '???', SLIDE.x + 24, dy, { font: 'md', color: C.yellow_3, shadow: true });", "drawText(g, e.title, SLIDE.x + 24, dy, { font: 'md', color: e.seen ? C.yellow_3 : C.mauve_2, shadow: true });");
fs.writeFileSync('src/client/scenes/help.js', s);

let f = 'src/client/explain/index.js';
s = fs.readFileSync(f, 'utf8');
rep("return { id: c.id, group: c.group, seen, name: seen ? c.name : '???', title: seen ? titleOf(c) : '???', body:", "return { id: c.id, group: c.group, seen, name: c.name, title: seen ? titleOf(c) : `${c.name} — 아직 만나지 못했어요`, body:");
fs.writeFileSync(f, s);

f = 'src/client/main.js';
s = fs.readFileSync(f, 'utf8');
rep("'coin_glyphs', 'keywords'];", "'coin_glyphs', 'keywords', 'help'];");
rep("['achievements', 'flavor', 'lore', 'coin_glyphs', 'constants', 'keywords'].includes(n)", "['achievements', 'flavor', 'lore', 'coin_glyphs', 'constants', 'keywords', 'help'].includes(n)");
fs.writeFileSync(f, s);
