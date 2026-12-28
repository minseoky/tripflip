// FX44 일회성: 카드 면 줄(drawFaceLines/faceLinesHeight)에 잭팟 줄 추가(멱등).
import fs from 'node:fs';
const p = 'src/client/runscreens/cards.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('FX44')) { console.log('이미'); process.exit(0); }
const rep = (a, b) => { if (!s.includes(a)) throw new Error(`앵커 없음: ${a.slice(0, 40)}`); s = s.replace(a, b); };
rep("import { drawCoin, RARITY_COLOR, RARITY_LABEL } from '../gfx/coins.js';", "import { drawCoin, RARITY_COLOR, RARITY_LABEL, jackpotRowText } from '../gfx/coins.js';");
rep(`  for (const f of faces) {
    const fv = view.faces[f];
    if (!fv) continue;
    const kl = layoutKeywordText(`, `  for (const f of faces) {
    const jt = f === 'E' ? jackpotRowText(view) : ''; // FX44: 잭팟 분기 코인만 ★ 잭팟 줄(금색)
    const fv = jt ? { text: jt } : view.faces[f];
    if (!fv) continue;
    const kl = layoutKeywordText(`);
rep('drawKeywordLayout(g, kl, x + 15, cy, { font, color: color || (fv.up ? C.lime_3 : C.white), shadow: true, lineHeight: lh, tone: true });', 'drawKeywordLayout(g, kl, x + 15, cy, { font, color: jt ? C.yellow_4 : color || (fv.up ? C.lime_3 : C.white), shadow: true, lineHeight: lh, tone: !jt });');
rep(`  for (const f of faces) {
    const fv = view.faces[f];
    if (!fv) continue;
    h += Math.max`, `  for (const f of faces) {
    const jt = f === 'E' ? jackpotRowText(view) : '';
    const fv = jt ? { text: jt } : view.faces[f];
    if (!fv) continue;
    h += Math.max`);
fs.writeFileSync(p, s);
console.log('적용');
