// INT1: v7 ↔ 현재 데이터의 ID 증감(코인·유물·소모품·적·보스·이벤트·종족). 제거/개명된 ID 목록을 낸다.
import { readFileSync } from 'node:fs';

const OLD = 'out/int1_v7/data';
const rd = (p) => JSON.parse(readFileSync(p, 'utf8'));
const KEYS = { 'coins.json': 'coins', 'relics.json': 'relics', 'items.json': 'items', 'enemies.json': 'enemies', 'bosses.json': 'bosses', 'events.json': 'events', 'species.json': 'species' };
for (const dir of ['v2', '']) {
  for (const [f, k] of Object.entries(KEYS)) {
    const pa = `${OLD}/${dir ? dir + '/' : ''}${f}`;
    const pb = `data/${dir ? dir + '/' : ''}${f}`;
    let a, b;
    try { a = rd(pa); b = rd(pb); } catch { continue; }
    const A = new Map(a[k].map((x) => [x.id, x]));
    const B = new Map(b[k].map((x) => [x.id, x]));
    const removed = [...A.keys()].filter((i) => !B.has(i));
    const added = [...B.keys()].filter((i) => !A.has(i));
    console.log(`${dir || 'v1'}/${f}: old ${A.size} new ${B.size} removed ${removed.length} added ${added.length}`);
    if (removed.length) console.log('  removed:', removed.join(' '));
    if (process.argv.includes('-v') && added.length) console.log('  added:', added.join(' '));
  }
}
