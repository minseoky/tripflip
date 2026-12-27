import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
let f = 'src/client/battle/hud.js';
s = fs.readFileSync(f, 'utf8');
rep(`  const pile = (r, icon, n, key) => {
    const hov = v.hover && v.hover.kind === 'pile' && v.hover.pile === key;
    drawPanel(g, 'ui_badge_pill', r.x, r.y, r.w, r.h, { frame: hov ? 1 : 0, slice: 5 });
    drawIcon(g, icon, r.x + 3, r.y + 2);
    drawText(g, \`\${n}\`, r.x + r.w - 5, r.y + 3, { font: 'sm', align: 'right', color: C.white });
    drawText(g, { draw: '뽑기', discard: '버림', vanish: '소멸' }[key] || '', r.x + (r.w >> 1), r.y - 10, { font: 'sm', align: 'center', color: C.mauve_2, outline: PAL[0] }); // HW-03: 더미 이름을 상시 표기
    hot.push({ ...touchRect(r, 36), kind: 'pile', pile: key });
  };
  pile(DRAW_PILE, 'icon_res_pouch', v.disp.drawN, 'draw');
  pile(DISCARD_PILE, 'icon_res_discard', v.disp.discardN, 'discard');
  if (v.disp.vanishN > 0) pile(VANISH_PILE, 'icon_res_exhaust', v.disp.vanishN, 'vanish');`,
`  // S1: 더미(뽑기·버림·소멸) 숫자는 전투 HUD 에서 숨긴다 — 주머니 버튼 하나만 두고, 장수는 주머니 화면에서 본다
  const r = DRAW_PILE;
  const hov = v.hover && v.hover.kind === 'pile';
  drawPanel(g, 'ui_badge_pill', r.x, r.y, r.w, r.h, { frame: hov ? 1 : 0, slice: 5 });
  drawIcon(g, 'icon_res_pouch', r.x + 3, r.y + 2);
  drawText(g, '주머니', r.x + r.w - 5, r.y + 3, { font: 'sm', align: 'right', color: C.white });
  hot.push({ ...touchRect(r, 36), kind: 'pile', pile: 'draw' });`);
fs.writeFileSync(f, s);
