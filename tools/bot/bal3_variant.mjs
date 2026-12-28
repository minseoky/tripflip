// BAL3: spec.decks[번호-1] 의 변형 덱 JSON 을 stdout 으로 낸다(--deck '<JSON>' 에 넣어 쓴다).
// 사용: node tools/bot/bal3_variant.mjs <덱 번호> [norelic|swap:<기존코인>=<새코인>,...|relic:<유물,..>]
import fs from 'node:fs';
const spec = JSON.parse(fs.readFileSync(new URL('../../data/v2/coin_pool_spec.json', import.meta.url), 'utf8'));
const d = structuredClone(spec.decks[Number(process.argv[2]) - 1]);
const v = process.argv[3] ?? '';
if (v === 'norelic') d.relics = [];
else if (v.startsWith('relic:')) d.relics = v.slice(6).split(',');
else if (v.startsWith('swap:')) {
  for (const pair of v.slice(5).split(',')) {
    const [a, b] = pair.split('=');
    const i = d.coins.indexOf(a);
    if (i < 0) throw new Error(`${a} 없음`);
    d.coins[i] = b;
  }
}
d.name = `${d.name}~${v}`;
process.stdout.write(JSON.stringify(d));
