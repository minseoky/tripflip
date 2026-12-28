// ART1: RD 로 만들 예정이던 이벤트 7·적 2 를 코드로 그렸으므로 매니페스트 source 를 code 로 바꾼다(요약 증분 반영). 멱등.
import fs from 'node:fs';
const P = 'data/assets_manifest.json';
const m = JSON.parse(fs.readFileSync(P, 'utf8'));
const ids = new Set(['event_backalley_dealer', 'event_overdue_notice', 'event_curse_shrine', 'event_ominous_gift', 'event_curse_market', 'event_debt_octopus', 'event_hex_tattoo', 'alien_hex_slug', 'alien_jinx_peddler']);
let n = 0;
for (const a of m.assets) if (ids.has(a.id) && a.source === 'rd') { a.source = 'code'; n++; }
if (n && m.summary && m.summary.by_source) {
  m.summary.by_source.rd -= n;
  m.summary.by_source.code += n;
}
console.log('changed', n);
if (n) fs.writeFileSync(P, JSON.stringify(m, null, 2) + '\n');
