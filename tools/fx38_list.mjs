import fs from 'fs';
const j = JSON.parse(fs.readFileSync('data/v2/relics.json', 'utf8'));
const arr = Array.isArray(j) ? j : j.relics;
console.log(arr.filter((r) => r.manual).map((r) => `${r.id} ${r.rarity} ${r.name} (${r.text.length})`).join('\n'));
console.log(arr.filter((r) => r.rarity === 'curse').map((r) => `${r.id} ${r.name} (${r.text.length})`).join('\n'));
console.log(arr.filter((r) => r.name.length >= 8).map((r) => `${r.id} ${r.name}`).join('\n'));
