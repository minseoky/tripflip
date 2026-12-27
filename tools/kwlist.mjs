import fs from 'node:fs';
const k = JSON.parse(fs.readFileSync('data/keywords.json','utf8'));
for (const x of k.keywords.filter(x=>x.category!=='status'&&x.category!=='intent')) console.log(x.id, '|', x.name, '|', x.aliases||'', '|', x.short, '|', x.long);
