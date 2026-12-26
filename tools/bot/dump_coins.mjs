// 임시 덤프: 종족·기본 코인 요약 출력. node tools/bot/dump_coins.mjs [prefix,...]
import { readFileSync } from 'node:fs';
const coins = JSON.parse(readFileSync(new URL('../../data/coins.json', import.meta.url), 'utf8')).coins;
const prefixes = (process.argv[2] ?? 'BAS_,GLM_,MOG_,CAR_,ZIZ_,NUL_,ECH_').split(',');
for (const c of coins) {
  if (!prefixes.some((p) => c.id.startsWith(p))) continue;
  const f = (x) => JSON.stringify((x.instant ?? []).concat(x.payout ?? []));
  console.log(`${c.id} ${c.name} cost${c.cost} h${c.heads} e${c.edge} t${c.trip} ${c.rarity} ${c.retain ? 'retain' : ''}${c.vanish ? 'vanish' : ''}`);
  console.log(`  H: ${c.faces.H.text} ${f(c.faces.H)}`);
  console.log(`  T: ${c.faces.T.text} ${f(c.faces.T)}`);
  if (c.faces.E) console.log(`  E: ${c.faces.E.text} ${f(c.faces.E)}`);
  if (c.up) console.log(`  up: H=${c.up.H?.text ?? '-'} | T=${c.up.T?.text ?? '-'}`);
}
