// FX35 일회성 편집기 2: 이벤트 결과 칩·휴식·상점 토스트·합성 요약 문구에 표기 규칙을 적용(멱등).
import fs from 'node:fs';

function edit(p, pairs, imp, after) {
  let s = fs.readFileSync(p, 'utf8');
  for (const [a, b] of pairs) {
    if (s.includes(b)) continue;
    if (!s.includes(a)) { console.log('MISSING', p, a.slice(0, 70)); continue; }
    s = s.replace(a, () => b);
  }
  if (imp && !s.includes(imp)) {
    if (!s.includes(after)) console.log('NO ANCHOR', p);
    else s = s.replace(after, () => `${after}\n${imp}`);
  }
  fs.writeFileSync(p, s);
}

edit('src/client/runscreens/model.js', [
  ["export function summarizeEvents(events, content) {\n  const out = [];\n  const nameOf = (get, id) => { try { return get(id).name; } catch { return id; } };",
   "export function summarizeEvents(events, content, pouch = null) {\n  const out = [];\n  const nameOf = (get, id) => { try { return get(id).name; } catch { return id; } };\n  // FX35: 주머니를 주면 코인 칩 이름에 강화(+/++)·합성(◆)을 붙인다(없으면 기본 이름).\n  const coinName = (id, inst) => { const card = pouch && inst ? pouch.cards.find((c) => c.inst === inst) : null; if (card) { try { return coinNameText(content.coinView(card)); } catch { /* 기본 이름 */ } } return nameOf((i) => content.getCoin(i), id); };"],
  ["코인 「${nameOf((i) => content.getCoin(i), e.id)}」`, tone: cur ? 'bad' : 'good'", "코인 「${coinName(e.id, e.inst)}」`, tone: cur ? 'bad' : 'good'"],
  ["text: `「${nameOf((i) => content.getCoin(i), e.id)}」 ${e.face === 'H' ? '앞면' : '뒷면'} 강화`", "text: `「${coinName(e.id, e.inst)}」 ${e.face === 'H' ? '앞면' : '뒷면'} 강화`"],
  ["text: `「${nameOf((i) => content.getCoin(i), e.id)}」 합성`", "text: `「${coinName(e.id, e.inst)}」 합성`"],
  ["→ 「${nameOf((i) => content.getCoin(i), e.to)}」`", "→ 「${coinName(e.to, e.inst)}」`"],
  ["return { name: after.name, odds:", "return { name: coinNameText(after), odds:"],
], "import { coinNameText } from '../coinname.js';", "import { STATUS_INFO } from '../battle/model.js';");

edit('src/client/scenes/event.js', [
  ["result.effects = summarizeEvents(acc, ctx.content);", "result.effects = summarizeEvents(acc, ctx.content, r.pouch);"],
]);

edit('src/client/scenes/rest.js', [
  ["rs.kind === 'merge' ? `「${rs.view.name}」 합성` : `「${rs.view.name}」 ${rs.face === 'H' ? '앞면' : '뒷면'} 강화`", "rs.kind === 'merge' ? `「${coinNameText(rs.view)}」 합성` : `「${coinNameText(rs.view)}」 ${rs.face === 'H' ? '앞면' : '뒷면'} 강화`"],
], "import { coinNameText } from '../coinname.js';", "import { drawCoinCard, dimRect } from '../runscreens/cards.js';");

edit('src/client/scenes/shop.js', [
  ["ctx.ui.toast(`「${view.name}」의 ${result.face", "ctx.ui.toast(`「${coinNameText(view)}」의 ${result.face"],
  ["ctx.ui.toast(`「${view.name}」 ${action === 'remove'", "ctx.ui.toast(`「${coinNameText(view)}」 ${action === 'remove'"],
], "import { coinNameText } from '../coinname.js';", "import { drawCoinName, coinNameWidth } from '../gfx/coinname.js';");
