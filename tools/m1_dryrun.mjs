// M1: data/v2/*.json 이 migrate_v2 재생성 결과와 어디서 다른지(수동 편집 여부) 확인하는 드라이런. 파일을 쓰지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMigration } from './migrate_v2.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'v2');
const r = runMigration();
const KEYS = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help'];
for (const k of KEYS) {
  const gen = r.content[k];
  const f = path.join(OUT, `${k}.json`);
  if (!fs.existsSync(f)) { console.log(k, 'FILE MISSING'); continue; }
  const cur = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (JSON.stringify(gen) === JSON.stringify(cur)) { console.log(k, 'same'); continue; }
  const list = (gen && gen[k]) || null;
  if (Array.isArray(list) && Array.isArray(cur[k])) {
    const diff = [];
    const byId = new Map(cur[k].map((x) => [x.id, x]));
    for (const g of list) {
      const c = byId.get(g.id);
      if (!c) diff.push(`${g.id}(missing in file)`);
      else if (JSON.stringify(g) !== JSON.stringify(c)) {
        const fields = Object.keys({ ...g, ...c }).filter((f2) => JSON.stringify(g[f2]) !== JSON.stringify(c[f2]));
        diff.push(`${g.id}[${fields.join(',')}]`);
      }
    }
    for (const c of cur[k]) if (!list.find((g) => g.id === c.id)) diff.push(`${c.id}(extra in file)`);
    const other = Object.keys({ ...gen, ...cur }).filter((f2) => f2 !== k && JSON.stringify(gen[f2]) !== JSON.stringify(cur[f2]));
    console.log(k, `DIFF ${diff.length} entries${other.length ? ` + fields ${other.join(',')}` : ''}:`, diff.join(' '));
  } else {
    const fields = Object.keys({ ...gen, ...cur }).filter((f2) => JSON.stringify(gen[f2]) !== JSON.stringify(cur[f2]));
    console.log(k, 'DIFF fields:', fields.join(','));
  }
}
