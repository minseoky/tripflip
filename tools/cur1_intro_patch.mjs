import fs from 'node:fs';
const rep = (t, a, b) => { if (!t.includes(a)) throw new Error('missing: ' + a); return t.replace(a, () => b); };

// ── v2 model ──
let p = 'src/client/battle/v2/model.js';
let t = fs.readFileSync(p, 'utf8');
t = rep(t, "  if (p.heat > 0) out.push({ t: 'heat', value: p.heat, delta: p.heat, cause: 'carry' });\n  for (const c of st.hand) out.push({ t: 'draw', inst: c.inst, id: c.id });\n  return out;",
`  // 저주 코인 강제 토스(CUR1): 첫 턴 시작에 이미 판에 올라간 저주를 draw → 자동 toss 쌍으로 재현한다(열기는 토스마다 오른다).
  const autos = [...st.table].sort((a, b) => a.order - b.order);
  const carry = p.heat - autos.reduce((n, c) => n + (c.heatAdded || 0), 0);
  if (carry > 0) out.push({ t: 'heat', value: carry, delta: carry, cause: 'carry' });
  for (const c of st.hand) out.push({ t: 'draw', inst: c.inst, id: c.id });
  let heat = Math.max(0, carry);
  autos.forEach((c, k) => {
    out.push({ t: 'draw', inst: c.inst, id: c.id });
    out.push({ t: 'toss', inst: c.inst, id: c.id, handIndex: 0, tableIndex: k, order: c.order, target: c.target ?? null, face: c.face, heatAdded: c.heatAdded || 0, bonus: c.bonus || 0, streakAt: c.streakAt || 1, auto: true });
    if (c.heatAdded) { heat += c.heatAdded; out.push({ t: 'heat', value: heat, delta: c.heatAdded, cause: 'face' }); }
  });
  return out;`);
fs.writeFileSync(p, t);

// ── v1 model ──
p = 'src/client/battle/model.js';
t = fs.readFileSync(p, 'utf8');
t = rep(t, "  for (const c of st.hand) out.push({ t: 'draw', inst: c.inst, id: c.id });\n  return out;",
`  for (const c of st.hand) out.push({ t: 'draw', inst: c.inst, id: c.id });
  // 저주 코인 강제 토스(CUR1): 첫 턴 시작에 이미 판에 올라간 저주를 draw → 자동 toss 쌍으로 재현한다.
  [...st.table].sort((a, b) => a.order - b.order).forEach((c, k) => {
    out.push({ t: 'draw', inst: c.inst, id: c.id });
    out.push({ t: 'toss', inst: c.inst, id: c.id, handIndex: 0, tableIndex: k, order: c.order, mode: 'auto', called: null, target: c.target ?? null, face: c.face, bonus: c.bonus || 0, streakAt: c.streakAt || 1, auto: true });
  });
  if (p.trip > 0) out.push({ t: 'trip', value: p.trip, delta: p.trip });
  return out;`);
// 새 전투 판정 도우미(두 세션 공용)
t = t + `
/** 새 전투의 첫 화면인가(CUR1): 첫 턴이고, 지금까지의 토스가 전부 저주 코인의 자동 토스(= 판에 있는 저주뿐)일 때. */
export function isFreshBattle(content, b) {
  if (!b || b.turn !== 1 || b.stats.busts > 0) return false;
  if (b.stats.tosses !== b.table.length) return false;
  return b.table.every((c) => { try { return content.getCoin(c.id).rarity === 'curse'; } catch { return false; } });
}
`;
fs.writeFileSync(p, t);

for (const f of ['src/client/battle/session.js', 'src/client/battle/v2/session.js']) {
  let s = fs.readFileSync(f, 'utf8');
  s = rep(s, "const fresh = !params.resume && run0.battle.turn === 1 && run0.battle.stats.tosses === 0 && run0.battle.table.length === 0;", "const fresh = !params.resume && isFreshBattle(content, run0.battle);");
  s = rep(s, "import { makeDisp, makeDispAtStart, coinIndex, countStep, flickAmount, introEvents", "import { isFreshBattle } from '" + (f.includes('/v2/') ? '../model.js' : './model.js') + "';\nimport { makeDisp, makeDispAtStart, coinIndex, countStep, flickAmount, introEvents");
  fs.writeFileSync(f, s);
}
