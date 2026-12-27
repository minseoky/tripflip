import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
let f = 'src/client/battle/hud.js';
s = fs.readFileSync(f, 'utf8');
rep("CALL, DRAW_PILE, DISCARD_PILE, VANISH_PILE, gaugeCellY", "CALL, DRAW_PILE, gaugeCellY");
fs.writeFileSync(f, s);
f = 'src/client/battle/tips.js';
s = fs.readFileSync(f, 'utf8');
rep("{ text: { draw: '뽑기 더미', discard: '버림 더미', vanish: '소멸 더미' }[h.pile], color: C.yellow_3, font: 'md' }, { text: '눌러서 안에 든 코인을 봐요.', color: C.white }", "{ text: '주머니', color: C.yellow_3, font: 'md' }, { text: '눌러서 뽑기·버림 더미에 든 코인을 봐요.', color: C.white }");
fs.writeFileSync(f, s);
f = 'src/client/battle/model.js';
s = fs.readFileSync(f, 'utf8');
rep("/** 의도 숫자 문자열", `/** S1: 의도 한 단어(공격/방어/강화/방해/소환). 숨은 의도는 ''(물음표 아이콘만). */
export function intentWord(view) {
  if (!view || view.hidden || view.icon === 'unknown') return '';
  if (view.icon === 'stun') return '기절';
  if (view.icon === 'attack') return '공격';
  if (view.icon === 'defend') return '방어';
  if (view.icon === 'buff') return '강화';
  if (view.icon === 'summon') return '소환';
  if (view.icon === 'debuff' || view.icon === 'vibe') return '방해';
  return view.damage != null ? '공격' : '';
}

/** 의도 숫자 문자열`);
fs.writeFileSync(f, s);
f = 'src/client/battle/stage.js';
s = fs.readFileSync(f, 'utf8');
rep("import { statusList, intentIcons, intentNumber } from './model.js';", "import { statusList, intentIcons, intentNumber, intentWord } from './model.js';");
rep(`      const num = intentNumber(view);
      const bob`, `      const num = intentNumber(view);
      const word = intentWord(view); // S1: 아이콘 + 한 단어 + 숫자 — 호버 없이 상시
      const bob`);
rep(`      const nw = num ? measureText(num, 'md') : 0;
      const tw = 16 + (num ? 3 + nw : 0);`, `      const nw = num ? measureText(num, 'md') : 0;
      const ww = word ? measureText(word, 'sm') : 0;
      const tw = 16 + (word ? 3 + ww : 0) + (num ? 3 + nw : 0);`);
rep(`        if (num) {
          const heavy = view.icon === 'attack' && view.total >= 15;
          drawText(g, num, ix + 19, iy + 2, `, `        let nx = ix + 19;
        if (word) { drawText(g, word, nx, iy + 5, { font: 'sm', color: C.white, outline: PAL[0] }); nx += ww + 3; }
        if (num) {
          const heavy = view.icon === 'attack' && view.total >= 15;
          drawText(g, num, nx, iy + 2, `);
fs.writeFileSync(f, s);
