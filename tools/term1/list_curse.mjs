// TERM1 보조: 저주 코인(rarity curse) 전부의 이름·면 텍스트·heldText·flavor 를 한 줄씩 찍는다(검토용).
import fs from 'node:fs';
const coins = JSON.parse(fs.readFileSync(new URL('../../data/v2/coins.json', import.meta.url), 'utf8')).coins;
const curse = coins.filter((c) => c.rarity === 'curse');
console.log(`저주 코인 ${curse.length}장`);
for (const c of curse) {
  console.log(`\n${c.id} 「${c.name}」 ${c.curse ? `${c.curse.timing}/${c.curse.mode}` : ''}`);
  for (const f of ['H', 'T']) console.log(`  ${f}: ${c.faces[f].text}`);
  if (c.curse?.heldText) console.log(`  held: ${c.curse.heldText}`);
  if (c.flavor) console.log(`  flavor: ${c.flavor}`);
}
