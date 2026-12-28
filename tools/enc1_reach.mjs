// ENC1: 적 도달 가능성 점검 — encounters/events/보스 어디에도 안 나오는 적 목록.
import { readFileSync } from 'node:fs';
const E = JSON.parse(readFileSync(new URL('../data/v2/enemies.json', import.meta.url), 'utf8'));
const ev = JSON.parse(readFileSync(new URL('../data/v2/events.json', import.meta.url), 'utf8'));
const used = new Set();
for (const t of Object.values(E.encounters)) {
  for (const k of ['weak', 'strong', 'elite']) for (const ids of t[k] ?? []) ids.forEach((i) => used.add(i));
  for (const b of t.boss ?? []) used.add(b);
}
const scan = (o) => {
  if (Array.isArray(o)) o.forEach(scan);
  else if (o && typeof o === 'object') {
    if (o.op === 'combat' && Array.isArray(o.encounter)) o.encounter.forEach((i) => used.add(i));
    Object.values(o).forEach(scan);
  }
};
scan(ev);
const all = E.enemies.map((e) => e.id);
const un = all.filter((id) => !used.has(id));
console.log(`적 ${all.length}종, 도달 ${all.length - un.length}, 미도달 ${un.length}:`, un.join(' '));
