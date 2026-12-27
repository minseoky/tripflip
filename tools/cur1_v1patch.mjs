import fs from 'node:fs';
const p = 'src/shared/battle.js';
let t = fs.readFileSync(p, 'utf8');
const rep = (a, b) => { if (!t.includes(a)) throw new Error('missing: ' + a); t = t.replace(a, () => b); };
rep('function actToss(env, action) {', 'function actToss(env, action, auto = false) {');
rep("  const mode = tossMode(v.cost, p.mojo, costs);\n  const pushed = mode === 'push';\n  const call = action.call ?? null;",
  "  const mode = auto ? 'auto' : tossMode(v.cost, p.mojo, costs);\n  const pushed = mode === 'push';\n  const call = auto ? null : action.call ?? null;");
rep('streakAt: rw.streakAt, bonus: entry.bonus, foresight: foresightBefore, bustRisk,\n  });', 'streakAt: rw.streakAt, bonus: entry.bonus, foresight: foresightBefore, bustRisk, auto,\n  });');
rep('function runTossRest(env, fr) {', `// 저주 코인 강제 토스(CUR1): 손에 든 저주 코인을 손 순서대로 비용·콜 없이 일반 토스 절차(트립 가산·배드 트립 판정 동일)로 판에 올린다.
// 판이 가득이면 손에 남고 다음 기회(자리가 생길 때·다음 턴 시작)에 다시 시도된다. 선택 대기가 끼면 멈춘다.
function flushCurses(env) {
  const { s, content } = env;
  while (!env.over && s.pending === null && s.phase === 'toss') {
    const c = s.hand.find((h) => content.getCoin(h.id).rarity === 'curse');
    if (!c || s.table.length >= content.constants.TABLE_MAX + s.modifiers.tableMax) return;
    actToss(env, { inst: c.inst }, true);
    drain(env);
    checkOutcome(env);
  }
}

function runTossRest(env, fr) {`);
rep("  if (dazed > 0) addStatus(env, 'player', 'dazed', 0 - dazed);\n  drain(env);\n  if (env.over) return;", "  if (dazed > 0) addStatus(env, 'player', 'dazed', 0 - dazed);\n  drain(env);\n  if (env.over) return;\n  flushCurses(env);\n  if (env.over) return;");
rep("  if (!env.over && s.pending === null) drain(env);\n  checkOutcome(env);\n  if (env.over) {", "  if (!env.over && s.pending === null) drain(env);\n  checkOutcome(env);\n  flushCurses(env);\n  if (env.over) {");
fs.writeFileSync(p, t);
