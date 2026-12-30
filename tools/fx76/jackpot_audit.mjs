// FX76: 잭팟 전수 점검 — 잭팟이 날 수 있는 코인(jackpot>0) 전부를 상황별·강화 조합별로 돌려 분류한다.
// 실행: node tools/fx76/jackpot_audit.mjs [--json out/fx76/audit.json] [--only ID,ID] [--strip]
// 결과 JSON 을 tools/fx76/audit_doc.mjs 가 docs/JACKPOT_AUDIT.md 표로 만든다.
import { writeFileSync, mkdirSync } from 'node:fs';
import { makeEnv, auditCoin, UP_COMBOS } from './jackpot_sim.mjs';
import { classifyCoin } from './classify.mjs';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const only = opt('--only')?.split(',') ?? null;
// --strip: jackpotEdit 를 지운 데이터로 잰다(조정 전 상태 = FX76 이전 규칙)
const env = makeEnv(args.includes('--strip') ? { rawEdit: (raw) => { for (const c of raw.coins.coins) delete c.jackpotEdit; } } : {});
const coins = env.raw.coins.coins.filter((c) => (c.jackpot ?? 2) > 0 && (!only || only.includes(c.id)));
const out = [];
for (const c of coins) {
  const fixed = c.rarity === 'curse' && c.curse?.mode === 'fixed';
  if (fixed) { out.push({ id: c.id, name: c.name, rarity: c.rarity, strat: c.strat ?? [], cls: 'na', flags: [], note: '고정형 저주(면을 던지지 않음)' }); continue; }
  const audits = (c.up ? UP_COMBOS : [UP_COMBOS[0]]).map((up) => ({ up, ...auditCoin(env, c.id, { up }) }));
  const cl = classifyCoin(env, c, audits);
  const worstOf = (a) => ({ up: a.up, key: a.worst.key, H: a.worst.H, T: a.worst.T, J: a.worst.J, gap: a.worst.gap });
  const worst = audits.map(worstOf).reduce((a, b) => (b.gap < a.gap ? b : a));
  const harms = [...new Set(audits.flatMap((a) => a.rows.flatMap((r) => r.harms)))];
  out.push({ id: c.id, name: c.name, rarity: c.rarity, strat: c.strat ?? [], edited: !!c.jackpotEdit, ...cl, worst, base: worstOf(audits[0]), harms });
}
mkdirSync('out/fx76', { recursive: true });
writeFileSync(opt('--json') ?? 'out/fx76/audit.json', JSON.stringify(out, null, 1));
const cnt = {};
for (const r of out) cnt[r.cls] = (cnt[r.cls] ?? 0) + 1;
console.log('coins', out.length, JSON.stringify(cnt), 'edited', out.filter((r) => r.edited).length);
for (const r of out.filter((x) => x.cls !== 'ok' && x.cls !== 'na')) {
  console.log(`${r.cls.padEnd(8)} ${r.id.padEnd(22)} gap ${r.worst.gap} @${r.worst.key} up${r.worst.up.H}${r.worst.up.T} H${r.worst.H} T${r.worst.T} J${r.worst.J} ${r.flags.join(',')}`);
}
