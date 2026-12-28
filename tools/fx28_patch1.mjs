// FX28 일회성 패치: intentViewOf 를 투영 산식으로 교체(멱등: 이미 적용돼 있으면 아무것도 안 한다).
import { readFileSync, writeFileSync } from 'node:fs';

const f = new URL('../src/shared/v2/battle.js', import.meta.url);
let t = readFileSync(f, 'utf8');
if (t.includes('function projectIntent(')) { console.log('already'); process.exit(0); }
const a = t.indexOf('function intentViewOf(content, s, e) {');
const b = t.indexOf('/**\n * 의도의 모든 구성요소');
if (a < 0 || b < 0) throw new Error('anchor');
const neu = `// 적이 행동하기 전에 일어나는 변화를 예고에 미리 넣는다(FX28): 정산 때 플레이어 약화·취약 1 감소 · 앞선 적의 취약 부여·아군 힘 ·
// 같은 행동 안에서 앞 효과(취약 부여 → 피해)의 영향. 실행 경로(opDamage/opBlock)와 같은 산식(attackDamage·blockGain)만 쓴다.
function projectIntent(env, s, e, opts) {
  const proj = { vuln: stat(s.player, 'vulnerable'), str: stat(e, 'strength'), weak: stat(e, 'weak') };
  if (opts.decay === false) return proj;
  if (proj.vuln > 0) proj.vuln -= 1;
  const idx = s.enemies.indexOf(e);
  for (const p of s.enemies.slice(0, Math.max(0, idx))) {
    if (!p.alive || !p.intent || p.spawnedTurn === s.turn) continue;
    const pm = env.content.getEnemy(p.id).moves[p.intent.move];
    if (!pm || pm.hidden) continue;
    const pctx = enemyCtx(p, { kind: 'enemy', id: p.id, inst: null });
    for (const ef of flatEffects(env, pm.effects ?? [], pctx)) {
      if (ef.op !== 'apply') continue;
      const n = computeAmount(ef, getVarOf(env, pctx)).n;
      const tg = ef.target ?? 'player';
      if (tg === 'player' && ef.status === 'vulnerable' && n > 0) proj.vuln += n;
      if (tg === 'allAllies' && ef.status === 'strength') proj.str += n;
    }
  }
  return proj;
}

function intentViewOf(content, s, e, opts = {}) {
  const def = content.getEnemy(e.id);
  const mv = e.intent ? def.moves[e.intent.move] : null;
  if (!mv) return UNKNOWN_VIEW();
  const env = { s, content, K: content.constants };
  const ctx = enemyCtx(e, { kind: 'enemy', id: e.id, inst: null });
  const flat = flatEffects(env, mv.effects ?? [], ctx);
  const cls = classifyEffects(flat);
  if (mv.hidden) {
    const real = cls.icon === 'hinder' || cls.secondary === 'hinder';
    return { icon: 'unknown', secondary: s.modifiers.hinderReveal && real ? 'hinder' : null, damage: null, times: null, total: null, hidden: true, label: '?', parts: [] };
  }
  const proj = projectIntent(env, s, e, opts);
  const final = new Map();
  let first = null;
  let firstTimes = null;
  let total = 0;
  for (const ef of flat) {
    const amt = computeAmount(ef, getVarOf(env, ctx));
    if (ef.op === 'apply') {
      const toSelf = ['self', 'allAllies', 'owner'].includes(ef.target ?? 'player');
      if (toSelf && ef.status === 'strength') proj.str += amt.n;
      if (toSelf && ef.status === 'weak') proj.weak += amt.n;
      if (!toSelf && ef.status === 'vulnerable' && amt.n > 0) proj.vuln += amt.n;
    } else if (ef.op === 'block') {
      final.set(ef, blockGain(amt.n, { weak: proj.weak }));
    } else if (ef.op === 'damage' && (ef.target ?? 'player') === 'player') {
      const base = scaleEnemyDamage(env, def, amt.n);
      const d = ef.nonAttack ? base : attackDamage(base, {
        strength: proj.str, weak: proj.weak, vulnerable: proj.vuln, flat: s.modifiers.damageTakenFlat, toPlayer: true,
      });
      final.set(ef, d);
      if (first === null) { first = d; firstTimes = amt.times; }
      total += d * amt.times;
    }
  }
  return {
    icon: cls.icon, secondary: cls.secondary, damage: first, times: firstTimes, total: first === null ? null : total, hidden: false,
    label: clip(intentLabel(cls.icon, flat, first, firstTimes, final)),
    parts: intentParts(flat, (ef) => (final.has(ef) ? final.get(ef) : computeAmount(ef, getVarOf(env, ctx)).n), first, firstTimes, total),
  };
}

`;
t = t.slice(0, a) + neu + t.slice(b);
t = t.replace('function intentLabel(icon, flat, first, times) {', 'function intentLabel(icon, flat, first, times, final = new Map()) {');
t = t.replace("return b ? `방어 ${b.n ?? 0}` : '방어';", "return b ? `방어 ${final.has(b) ? final.get(b) : (b.n ?? 0)}` : '방어';");
writeFileSync(f, t);
console.log('patched');
