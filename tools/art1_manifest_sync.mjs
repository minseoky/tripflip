// ART1: (1) v2 유물이 참조하는데 매니페스트에 없는 art ID 를 항목으로 추가, (2) 파일이 생긴 pending 항목의 pending 을 해제.
// 멱등. 편집 직전에 매니페스트를 다시 읽는다(병렬 에이전트 보호). 사용: node tools/art1_manifest_sync.mjs [--dry]
import fs from 'node:fs';

const dry = process.argv.includes('--dry');
const P = 'data/assets_manifest.json';
const m = JSON.parse(fs.readFileSync(P, 'utf8'));
const ids = new Set(m.assets.map((a) => a.id));
const relics = JSON.parse(fs.readFileSync('data/v2/relics.json', 'utf8')).relics;
const added = [];
const cleared = [];
for (const r of relics) {
  if (!r.art || ids.has(r.art)) continue;
  m.assets.push({ id: r.art, kind: 'relic', group: 'relic', size: '24x24', w: 24, h: 24, frames: 1, source: 'code', desc: `${r.name}(\`${r.id}\`)`, file: `assets/relics/${r.art}.png`, status: 'todo', pending: true });
  ids.add(r.art);
  added.push(r.art);
}
for (const a of m.assets) {
  if (a.pending && a.file && fs.existsSync(a.file)) {
    delete a.pending;
    a.status = 'generated';
    cleared.push(a.id);
  }
}
if (m.summary && added.length) { // 요약은 증분만 고친다(기존 순서·값 유지)
  m.summary.total += added.length;
  m.summary.by_kind.relic = (m.summary.by_kind.relic || 0) + added.length;
  m.summary.by_group.relic = (m.summary.by_group.relic || 0) + added.length;
  if (m.summary.by_source) m.summary.by_source.code = (m.summary.by_source.code || 0) + added.length;
}
console.log(JSON.stringify({ added: added.length, cleared: cleared.length, pendingLeft: m.assets.filter((a) => a.pending).length }));
if (!dry) fs.writeFileSync(P, JSON.stringify(m, null, 2) + '\n');
