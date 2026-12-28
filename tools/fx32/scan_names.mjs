// FX32: 코인 이름이 자연어 문구(유물·이벤트·소모품·키워드·종족·도움말·업적…)에 나오는 곳을 전수 목록화한다.
// 사용: node tools/fx32/scan_names.mjs [--json]  — 이름별 등장 수·문맥. 오탐 후보는 일반 낱말과 겹치는 짧은 이름.
import fs from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const rd = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));
const coins = rd('data/v2/coins.json').coins;
const names = coins.map((c) => ({ id: c.id, name: c.name })).sort((a, b) => b.name.length - a.name.length);

const FILES = ['relics', 'events', 'items', 'species', 'keywords', 'help', 'achievements', 'enemies', 'bosses', 'text_resolved', 'manual_resolved', 'tips', 'acts'];
const strings = [];
const walk = (v, path, file) => {
  if (typeof v === 'string') strings.push({ file, path, s: v });
  else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, file));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${path}.${k}`, file);
};
for (const f of FILES) { try { walk(rd(`data/v2/${f}.json`), '', f); } catch { /* 없는 파일 */ } }

const isLetter = (ch) => !!ch && /[가-힣A-Za-z0-9]/.test(ch);
const out = {};
for (const { file, path, s } of strings) {
  // 이름 필드 자체(.name)는 건너뛴다 — 표지 이름이지 문구가 아니다
  if (/\.(name|id|art|icon)$/.test(path)) continue;
  for (const n of names) {
    let i = s.indexOf(n.name);
    while (i >= 0) {
      if (!isLetter(s[i - 1])) (out[n.id] ||= { name: n.name, hits: [] }).hits.push({ file, path, ctx: s.slice(Math.max(0, i - 8), i + n.name.length + 8) });
      i = s.indexOf(n.name, i + 1);
    }
  }
}
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
else for (const [id, v] of Object.entries(out)) { console.log(`${id} 「${v.name}」 ${v.hits.length}`); for (const h of v.hits.slice(0, 4)) console.log(`   ${h.file}${h.path}  …${h.ctx}…`); }
console.log(`strings ${strings.length} names ${names.length} matched ${Object.keys(out).length}`);
