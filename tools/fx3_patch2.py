p = 'src/client/keywords/draw.js'
s = open(p).read()
old = """export function drawKeywordText(g, text, x, y, { maxWidth = 160, font = 'sm', ...o } = {}) {
  return drawKeywordLayout(g, layoutKeywordText(text, maxWidth, font), x, y, { font, ...o });
}"""
new = """export function drawKeywordText(g, text, x, y, { maxWidth = 160, font = 'sm', maxLines = 0, ...o } = {}) {
  const kl = layoutKeywordText(text, maxWidth, font);
  return drawKeywordLayout(g, maxLines ? clampKeywordLayout(kl, maxLines, maxWidth, font) : kl, x, y, { font, ...o });
}

/** 줄 수 제한(말줄임 …): maxLines 를 넘으면 뒤를 자르고 마지막 줄 끝에 …(폭 안에 들어오게 글자를 덜어 낸다). */
export function clampKeywordLayout(kl, maxLines, maxWidth, font = 'sm') {
  if (kl.segs.length <= maxLines) return kl;
  const segs = kl.segs.slice(0, maxLines).map((l) => l.map((x) => [...x]));
  const lines = kl.lines.slice(0, maxLines);
  const last = segs[maxLines - 1];
  const width = () => measureText(last.map((x) => x[0]).join(''), font) + measureText('…', font);
  while (last.length && width() > maxWidth) {
    const seg = last[last.length - 1];
    seg[0] = [...seg[0]].slice(0, -1).join('');
    if (!seg[0]) last.pop();
  }
  if (last.length) last[last.length - 1][0] += '…';
  else last.push(['…', false]);
  lines[maxLines - 1] = last.map((x) => x[0]).join('');
  return { ...kl, segs, lines };
}"""
assert old in s
s = s.replace(old, new)
open(p, 'w').write(s)

p = 'src/client/text.js'
s = open(p).read()
old = "const glyphCache = new Map();"
new = """/** wrapText 결과를 maxLines 줄로 자르고 넘치면 마지막 줄 끝을 …로 말줄임한다(카드·부제 클리핑 방지). */
export function clampText(text, maxWidth, font = 'md', maxLines = 2) {
  const lines = wrapText(text, maxWidth, font);
  if (lines.length <= maxLines) return lines.join('\\n');
  const out = lines.slice(0, maxLines);
  let last = [...out[maxLines - 1]];
  while (last.length && measureText(`${last.join('')}…`, font) > maxWidth) last.pop();
  out[maxLines - 1] = `${last.join('').trimEnd()}…`;
  return out.join('\\n');
}

const glyphCache = new Map();"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)

p = 'src/client/scenes/runmap.js'
s = open(p).read()
s = s.replace("import { drawText, drawTextScaled, wrapText, C, PAL } from '../text.js';", "import { drawText, drawTextScaled, wrapText, clampText, C, PAL } from '../text.js';")
old = "    drawText(g, a.subtitle, 18, 82, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 168 });"
new = "    drawText(g, clampText(a.subtitle, 168, 'sm', 2), 18, 82, { font: 'sm', color: C.mauve_2, shadow: true, lineHeight: 10 });"
assert old in s
s = s.replace(old, new)
old = """    drawText(g, `HP ${boss.hp}`, 92, 166, { font: 'sm', color: C.orange_3, shadow: true });
    drawKeywordText(g, boss.vibe ? boss.vibe.text : '', 92, 177, { font: 'sm', color: C.violet_4, shadow: true, maxWidth: 96 });"""
new = """    drawText(g, `HP ${boss.hp}`, 92, 150, { font: 'sm', color: C.orange_3, shadow: true });
    drawKeywordText(g, boss.vibe ? boss.vibe.text : '', 92, 162, { font: 'sm', color: C.violet_4, shadow: true, maxWidth: 96, maxLines: 5 });"""
assert old in s
s = s.replace(old, new)
open(p, 'w').write(s)
print('ok')
