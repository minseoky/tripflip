import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
let f = 'src/client/battle/session.js';
s = fs.readFileSync(f, 'utf8');
rep("    const msg = { noPush: '모조가 모자라고 푸시 조건도 아니에요', tableFull: '테이블이 가득 찼어요', pendingChoice: '먼저 선택을 끝내 주세요', noCalls: '콜을 다 썼어요', notInHand: '손에 없는 코인이에요' }[reason];\n    if (msg)", "    const msg = ['noPush', 'tableFull', 'pendingChoice', 'noCalls', 'notInHand'].includes(reason) ? cantTossLine(reason, { noTrip: !!(S.real && S.real.modifiers.noTrip) }) : null;\n    if (msg)");
rep("import ", "import { cantTossLine } from './cant_toss.js';\nimport ");
fs.writeFileSync(f, s);

f = 'src/client/battle/tips.js';
s = fs.readFileSync(f, 'utf8');
rep(`function reasonText(r) {
  switch (r) {
    case 'noPush': return '모조가 모자라고 푸시 조건도 아니에요(0비용 코인이 손에 있어요).';
    case 'tableFull': return '테이블이 가득 찼어요.';
    case 'pendingChoice': return '먼저 선택을 끝내 주세요.';
    default: return r ? '지금은 던질 수 없어요.' : null;
  }
}`, `const reasonText = (r, noTrip = false) => (r ? \`던질 수 없음 — \${cantTossLine(r, { noTrip })}\` : null);`);
rep("reasonText(info.reason) };", "reasonText(info.reason, !!(v.real && v.real.modifiers.noTrip)) };");
rep("import ", "import { cantTossLine } from './cant_toss.js';\nimport ");
fs.writeFileSync(f, s);

f = 'src/client/scenes/battle.js';
s = fs.readFileSync(f, 'utf8');
rep("({ tableFull: '던질 수 없음: 테이블 가득', noPush: S.real.modifiers.noTrip ? '던질 수 없음: 모조가 없고 푸시도 막혀 있어요' : `던질 수 없음: 모조 부족(필요 ${info.cost}, 보유 ${S.real.player.mojo})` }[info.reason] || '던질 수 없음')", "cantTossLine(info.reason, { noTrip: !!S.real.modifiers.noTrip })");
rep("import ", "import { cantTossLine } from '../battle/cant_toss.js';\nimport ");
fs.writeFileSync(f, s);

f = 'src/client/battle/handtable.js';
s = fs.readFileSync(f, 'utf8');
rep("      // 비용 배지\n      if (!dragging) {", `      // S1: 던질 수 없는(회색) 코인에는 막힘 아이콘 — 모조 구슬에 사선
      if (disabled && !dragging && !v.pendingHand && !v.locked) {
        const ix = cx - 15;
        const iy = cy - 17 - lift;
        drawIcon(g, 'icon_res_mojo', ix, iy, { alpha: 0.9 });
        g.fillStyle = PAL[0]; for (let k = 0; k < 12; k++) g.fillRect(ix + k + 1, iy + 12 - k, 2, 2);
        g.fillStyle = PAL[28]; for (let k = 0; k < 12; k++) g.fillRect(ix + k, iy + 12 - k, 2, 2);
      }
      // 비용 배지
      if (!dragging) {`);
fs.writeFileSync(f, s);
