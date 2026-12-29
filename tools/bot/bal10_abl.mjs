// BAL10: 덱의 코인 하나(모든 장)를 BAS_jab 으로 바꾼 변형 덱 파일 생성. 사용: node tools/bot/bal10_abl.mjs <덱 이름 부분문자열,…> <코인 id,…> <출력 디렉터리>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const [names, coins, out] = process.argv.slice(2);
const pool = JSON.parse(readFileSync('data/v2/coin_pool_spec.json', 'utf8'));
mkdirSync(out, { recursive: true });
const decks = names.split(',').map((n) => pool.decks.find((d) => d.name.includes(n)));
for (const c of coins.split(',')) {
  const v = decks.map((d) => ({ ...d, name: `${d.name} −${c}`, coins: d.coins.map((x) => (x === c ? 'BAS_jab' : x)) }));
  writeFileSync(`${out}/${c}.json`, JSON.stringify(v));
}
