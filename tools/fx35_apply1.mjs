// FX35 일회성 편집기: 코인 이름 그리는 지점을 drawCoinName 으로 교체(멱등: 이미 바뀐 곳은 건너뜀).
import fs from 'node:fs';

function edit(p, pairs, imp, after) {
  let s = fs.readFileSync(p, 'utf8');
  for (const [a, b] of pairs) {
    if (s.includes(b)) continue;
    if (!s.includes(a)) { console.log('MISSING', p, a.slice(0, 60)); continue; }
    s = s.replace(a, () => b);
  }
  if (imp && !s.includes(imp)) {
    if (!s.includes(after)) console.log('NO ANCHOR', p);
    else s = s.replace(after, () => `${after}\n${imp}`);
  }
  fs.writeFileSync(p, s);
}
const IMP = (d) => `import { drawCoinName, coinNameWidth } from '${d}/gfx/coinname.js';`;

edit('src/client/runscreens/picker.js', [
  ["drawText(g, v.name, c.x + (c.w >> 1), ty, { font: 'sm', align: 'center', color: rarityColor(v.rarity), shadow: true });", "drawCoinName(g, v, c.x + (c.w >> 1), ty, { font: 'sm', align: 'center', color: rarityColor(v.rarity), maxWidth: c.w });"],
], IMP('..'), "import { drawInflowChip, drawCoinCard, drawFaceLines, faceLinesHeight, rarityColor, rarityLabel, CARD_W, CARD_H } from './cards.js';");

edit('src/client/scenes/pouchview.js', [
  ["drawText(g, v.name, 34, 307, { font: 'md', color: rarityColor(v.rarity), shadow: true });", "drawCoinName(g, v, 34, 307, { font: 'md', color: rarityColor(v.rarity) });"],
  ["let chx = 34 + measureText(v.name, 'md') + 6;", "let chx = 34 + coinNameWidth(v, 'md') + 6;"],
  ["drawText(g, e.view.name, 380, py + 6, { font: 'sm', color: rarityColor(e.view.rarity), shadow: true, maxWidth: 228 });", "drawCoinName(g, e.view, 380, py + 6, { font: 'sm', color: rarityColor(e.view.rarity), maxWidth: 228 });"],
], IMP('..'), "import { createUi } from '../gfx/widgets.js';");

edit('src/client/scenes/shop.js', [
  ["    const name = view.name;\n    drawText(g, name, rect.x + 24, rect.y + 67, { font: 'sm', align: 'center', color: c.sold || poor ? C.mauve_1 : rarityColor(view.rarity), shadow: true });", "    drawCoinName(g, view, rect.x + 24, rect.y + 67, { font: 'sm', align: 'center', color: c.sold || poor ? C.mauve_1 : rarityColor(view.rarity), dim: c.sold || poor, maxWidth: 52 });"],
  ["drawText(g, view.name, rect.x + 24, rect.y + 67, { font: 'sm', align: 'center', color: d.taken ? C.mauve_1 : rarityColor(view.rarity), shadow: true });", "drawCoinName(g, view, rect.x + 24, rect.y + 67, { font: 'sm', align: 'center', color: d.taken ? C.mauve_1 : rarityColor(view.rarity), dim: d.taken, maxWidth: 52 });"],
  ["drawText(g, v.name, 176, 268, { font: 'md', color: rarityColor(v.rarity), shadow: true });", "drawCoinName(g, v, 176, 268, { font: 'md', color: rarityColor(v.rarity) });"],
  ["let chipX = 176 + measureText(v.name, 'md') + 6;", "let chipX = 176 + coinNameWidth(v, 'md') + 6;"],
], IMP('..'), "import { drawCoinCard, drawGold, drawSlotIcon, drawFaceLines, rarityColor, rarityLabel, dimRect, drawInflowChip } from '../runscreens/cards.js';");

edit('src/client/scenes/coindetail.js', [
  ["drawText(g, view.name, X, 28, { font: 'lg', color: rarityColor(view.rarity), shadow: true });", "drawCoinName(g, view, X, 28, { font: 'lg', color: rarityColor(view.rarity) });"],
  ["X + measureText(view.name, 'lg') + 8, 31", "X + coinNameWidth(view, 'lg') + 8, 31"],
], IMP('..'), "import { curseChipOf, drawCurseChip, synergyLine, curseCounts } from '../gfx/cursechip.js';");
