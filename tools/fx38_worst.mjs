import fs from 'fs';
const j = JSON.parse(fs.readFileSync('data/v2/relics.json', 'utf8'));
const arr = Array.isArray(j) ? j : j.relics || Object.values(j);
console.log(arr.length, Object.keys(arr[0]).join(','));
const rows = arr.map((r) => ({ id: r.id, n: r.name.length, t: r.text.length, kw: (r.text.match(/\[|\{/g) || []).length, manual: !!r.manual, rar: r.rarity, cost: /[−-]\d|잃|가격/.test(r.text) }));
rows.sort((a, b) => b.t - a.t);
console.log(rows.slice(0, 8).map((r) => `${r.id} ${r.t} ${r.manual} ${r.rar} ${r.cost}`).join('\n'));
console.log(arr.filter(r=>r.id===rows[0].id)[0].text);
