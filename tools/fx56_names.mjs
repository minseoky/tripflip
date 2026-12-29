// FX56: 이벤트가 가리키는 코인·유물·소모품의 이름과 combat 보상 + 문구(본문·결과문·라벨)에 나오는 이름 전수.
import fs from 'node:fs';
const J = (n) => JSON.parse(fs.readFileSync(new URL(`../data/v2/${n}.json`, import.meta.url), 'utf8'));
const evs = J('events').events;
const coins = J('coins'); const relics = J('relics'); const items = J('items');
const arr = (x) => (Array.isArray(x) ? x : Object.values(x).find(Array.isArray) || []);
const C = arr(coins); const R = arr(relics); const I = arr(items);
const names = [...C.map((c) => ['coin', c.id, c.name]), ...R.map((c) => ['relic', c.id, c.name]), ...I.map((c) => ['item', c.id, c.name])];
console.log('coins', C.length, 'relics', R.length, 'items', I.length);
for (const ev of evs) {
  const strs = [...ev.text.map((t) => ['text', t])];
  ev.choices.forEach((c, i) => {
    strs.push([`label${i + 1}`, c.label], [`res${i + 1}`, c.resultText || '']);
    if (c.chance) strs.push([`win${i + 1}`, c.chance.resultText || ''], [`else${i + 1}`, c.chance.elseText || '']);
    const walk = (fx) => (fx || []).forEach((e) => { if (e.op === 'combat') console.log(ev.id, i + 1, 'combat', JSON.stringify(e)); });
    walk(c.effects); if (c.chance) { walk(c.chance.effects); walk(c.chance.else); }
  });
  for (const [where, s] of strs) for (const [k, id, nm] of names) if (nm.length >= 2 && s.includes(nm)) console.log(ev.id, where, k, id, nm);
}
