// TXT1a: 플레이어 대면 문구 전수 추출 → out/txt1a/<name>.md + all.jsonl (읽기 전용 도구)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'out', 'txt1a');
fs.mkdirSync(OUT, { recursive: true });
const HANGUL = /[가-힣]/;
const FILES = [
  'data/flavor.json', 'data/lore.json', 'data/events.json', 'data/v2/events.json', 'data/relics.json', 'data/v2/relics.json',
  'data/v2/coins.json', 'data/coins.json', 'data/species.json', 'data/v2/species.json', 'data/enemies.json', 'data/v2/enemies.json',
  'data/bosses.json', 'data/v2/bosses.json', 'data/items.json', 'data/v2/items.json', 'data/keywords.json', 'data/v2/keywords.json',
  'data/v2/help.json', 'data/v2/tips.json', 'data/help.json', 'data/achievements.json', 'data/v2/achievements.json', 'data/acts.json', 'data/v2/acts.json',
  'data/v2/curse_spec.json', 'data/constants.json', 'data/v2/constants.json',
];
const rows = [];
function walk(node, p, file) {
  if (typeof node === 'string') { if (HANGUL.test(node)) rows.push({ file, key: p, text: node }); return; }
  if (Array.isArray(node)) { node.forEach((v, i) => walk(v, `${p}[${i}]`, file)); return; }
  if (node && typeof node === 'object') {
    const id = typeof node.id === 'string' ? node.id : null;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'id') continue;
      let np = p ? `${p}.${k}` : k;
      if (id && p.endsWith(']')) np = `${p.replace(/\[\d+\]$/, '')}<${id}>.${k}`;
      walk(v, np, file);
    }
  }
}
for (const f of FILES) {
  const abs = path.join(ROOT, f);
  if (!fs.existsSync(abs)) { console.error('missing', f); continue; }
  walk(JSON.parse(fs.readFileSync(abs, 'utf8')), '', f);
}
// 코드 하드코딩
const STR = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
function listJs(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const q = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listJs(q));
    else if (/\.(js|html)$/.test(e.name)) out.push(q);
  }
  return out;
}
for (const abs of [...listJs(path.join(ROOT, 'src/client')), ...listJs(path.join(ROOT, 'src/shared'))].sort()) {
  const rel = path.relative(ROOT, abs);
  if (/bgm|sfx_defs/.test(rel)) continue;
  const lines = fs.readFileSync(abs, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const s = line.trim();
    if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*')) return;
    const code = line.replace(/\/\/.*$/, '');
    for (const m of code.matchAll(STR)) {
      const t = m[1] ?? m[2] ?? m[3];
      if (HANGUL.test(t)) rows.push({ file: rel, key: `L${i + 1}`, text: t });
    }
  });
}
const by = {};
for (const r of rows) (by[r.file] ||= []).push(r);
for (const [file, rs] of Object.entries(by)) {
  const name = file.replace(/[\/]/g, '__');
  const md = [`# ${file} (${rs.length})`, ''];
  for (const r of rs) md.push(`${r.key}\t${r.text.replace(/\n/g, ' ⏎ ')}`);
  fs.writeFileSync(path.join(OUT, name + '.txt'), md.join('\n') + '\n');
}
fs.writeFileSync(path.join(OUT, 'all.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const summary = Object.entries(by).map(([f, rs]) => `${rs.length}\t${f}`).sort((a, b) => parseInt(b) - parseInt(a));
fs.writeFileSync(path.join(OUT, 'SUMMARY.txt'), summary.join('\n') + '\n');
console.log(summary.join('\n'));
console.log('total', rows.length);
