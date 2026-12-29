// CUR1: 재화 표시 이름 "별빛 조각" → "칩"(첫 설명은 "하우스 칩"). 표시 문자열만 — 식별자·세이브 키는 건드리지 않는다. 멱등.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SKIP = /(text_diet|text_resolved|slop_|assets_manifest|\/txt1[abc]|\/FIXES|playtest\/|PLAN_REVIEW|TEXT_DIET|SLOP_|DECISIONS|term_apply|fx4_|pt\/edits|txt1c_docs|cur1_apply|cur1_)/;
const RULES = [
  [/별빛 칩 탑/g, '칩 탑'],
  [/별빛 조각/g, '칩'],
];

function walk(dir, exts, out = []) {
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, n.name);
    if (n.isDirectory()) { if (!['node_modules', 'out', '.git', 'txt1a', 'txt1b'].includes(n.name)) walk(p, exts, out); }
    else if (exts.some((e) => n.name.endsWith(e))) out.push(p);
  }
  return out;
}

const files = [
  ...walk(path.join(ROOT, 'src'), ['.js']),
  ...walk(path.join(ROOT, 'test'), ['.js']),
  ...walk(path.join(ROOT, 'tools'), ['.mjs', '.py', '.js']),
  ...fs.readdirSync(path.join(ROOT, 'data/v2')).filter((n) => n.endsWith('.json')).map((n) => path.join(ROOT, 'data/v2', n)),
  ...['GDD', 'RULES_V2', 'TERMS', 'VOICE', 'REDESIGN_V2', 'CURSE_V2', 'UI_QUALITY_SPEC', 'API_CONTRACT_V2', 'CLIENT_API', 'ART_BIBLE'].map((n) => path.join(ROOT, `docs/${n}.md`)),
  path.join(ROOT, 'README.md'),
].filter((f) => fs.existsSync(f) && !SKIP.test(f.slice(ROOT.length)));

let total = 0;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  let out = src, n = 0;
  for (const [re, to] of RULES) out = out.replace(re, () => { n++; return to; });
  if (n) { fs.writeFileSync(f, out); total += n; console.log(String(n).padStart(3), path.relative(ROOT, f)); }
}
console.log('total', total);
