// FX56: 이벤트 데이터의 코인·유물·소모품 참조 전수 목록(op 별 필드 포함). 사용: node tools/fx56_scan.mjs
import fs from 'node:fs';
const evs = JSON.parse(fs.readFileSync(new URL('../data/v2/events.json', import.meta.url), 'utf8')).events;
const ops = new Map();
const walk = (list, where) => {
  for (const e of list || []) {
    const k = e.op;
    const keys = Object.keys(e).filter((x) => x !== 'op').join(',');
    ops.set(`${k}(${keys})`, (ops.get(`${k}(${keys})`) || 0) + 1);
    if (/coin|relic|item/i.test(k) || e.coin || e.id) console.log(where, JSON.stringify(e));
  }
};
for (const ev of evs) {
  ev.choices.forEach((c, i) => {
    console.log(`\n${ev.id}#${i + 1} ${c.label}`);
    walk(c.effects, '  fx');
    if (c.chance) { walk(c.chance.effects, '  win'); walk(c.chance.else, '  else'); }
  });
}
console.log('\n--- ops'); for (const [k, v] of ops) console.log(k, v);
