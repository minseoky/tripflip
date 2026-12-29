import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('data/v2/events.json', 'utf8')).events;
console.log(d.length, 'events');
const keys = new Set();
for (const e of d) for (const k of Object.keys(e)) keys.add(k);
console.log([...keys].join(','));
for (const e of d) console.log(e.id, e.name, e.act ?? '', e.curse ?? '', e.hidden ?? '', e.choices.length, JSON.stringify(Object.keys(e).filter((k) => !['id','name','art','text','choices'].includes(k)).map((k) => [k, e[k]])));
