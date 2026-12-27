import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
let f = 'src/client/battle/bust_text.js';
s = fs.readFileSync(f, 'utf8');
rep("/** 배드 트립 배너 아래 한 줄", `/** S1: 판정 결과 한 단어. 굴린 숫자(31/20)는 화면에 올리지 않는다. */
export const rollVerdict = (bust) => (bust ? '배드 트립!' : '안전!');
/** S1: 방금 판정 호버 한 줄(원시 수치는 여기에만). roll = { r, pBust, bust } */
export function rollDetailLine(roll) {
  if (!roll) return null;
  return \`방금 판정: \${roll.bust ? '배드 트립' : '안전'} (굴림 \${roll.r}, 위험 \${roll.pBust}% 미만이면 걸려요)\`;
}

/** 배드 트립 배너 아래 한 줄`);
fs.writeFileSync(f, s);

f = 'src/client/battle/overlay.js';
s = fs.readFileSync(f, 'utf8');
rep("    bustRoll(pBust, r, bust, ticks = 18) { roll = { pBust, r, bust, t: 0, ticks }; },", "    bustRoll(pBust, r, bust, ticks = 18) { roll = { pBust, r, bust, t: 0, ticks }; last = { pBust, r, bust }; },\n    get lastRoll() { return last; },");
rep("  let roll = null;", "  let roll = null;\n  let last = null; // S1: 방금 판정(호버 한 줄용)");
rep("clear() { texts.length = 0; banner = null; flash = 0; roll = null;", "clear() { texts.length = 0; banner = null; flash = 0; roll = null; last = null;");
rep(`      // 배드 트립 숫자 롤: 위험 임계 대비 굴린 값
      if (roll) {
        const x = 256;
        const y = 90;
        const settled = roll.t >= roll.ticks || reduceFx();
        const shown = settled ? roll.r : Math.floor(((tick * 37 + roll.t * 11) % 100));
        drawPanel(g, 'ui_frame_dark', x - 52, y, 104, 22);
        drawText(g, '배드 트립', x - 46, y + 5, { font: 'sm', color: C.orange_3 });
        const col = settled ? (roll.bust ? C.magenta_3 : C.cyan_3) : C.white;
        drawText(g, \`\${String(shown).padStart(2, '0')}\`, x + 14, y + 4, { font: 'md', color: col, outline: PAL[0] });
        drawText(g, \`/\${roll.pBust}\`, x + 28, y + 6, { font: 'sm', color: C.violet_4 });
      }`, `      // 배드 트립 판정(S1): 굴리는 동안 점멸 점, 결과는 한 단어(안전! / 배드 트립!). 숫자는 게이지 호버에만
      if (roll) {
        const x = 256;
        const y = 90;
        const settled = roll.t >= roll.ticks || reduceFx();
        drawPanel(g, 'ui_frame_dark', x - 52, y, 104, 22);
        const col = settled ? (roll.bust ? C.magenta_3 : C.cyan_3) : C.white;
        const word = settled ? rollVerdict(roll.bust) : '판정' + '.'.repeat(1 + (Math.floor(tick / 4) % 3));
        drawText(g, word, x, y + 5, { font: 'md', align: 'center', color: col, outline: PAL[0] });
      }`);
fs.writeFileSync(f, s);
