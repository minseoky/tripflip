// FX76: 코인별 상세(면 문구 + 최악 상황 내역). node tools/fx76/detail.mjs ID [ID…] [--up]
import { makeEnv, auditCoin } from './jackpot_sim.mjs';
const args = process.argv.slice(2);
const up = args.includes('--up') ? { H: 1, T: 1 } : { H: 0, T: 0 };
const env = makeEnv();
for (const id of args.filter((a) => !a.startsWith('--'))) {
  const c = env.raw.coins.coins.find((x) => x.id === id);
  const a = auditCoin(env, id, { up });
  const H = up.H && c.up?.H ? { ...c.faces.H, ...c.up.H } : c.faces.H;
  const T = up.T && c.up?.T ? { ...c.faces.T, ...c.up.T } : c.faces.T;
  console.log(`== ${id} ${c.name} [${(c.strat ?? []).join(',')}] jp ${c.jackpot ?? 2} | H: ${H.text} | T: ${T.text}`);
  const bad = a.rows.filter((r) => r.gap < 0);
  for (const r of (bad.length ? bad : [a.worst]).slice(0, 4)) console.log(`  ${r.key} H${r.H} T${r.T} J${r.J} gap ${r.gap}  J=${JSON.stringify(r.parts.J)} H=${JSON.stringify(r.parts.H)} T=${JSON.stringify(r.parts.T)}`);
}
