// SLOP3: 검수관 판정(out/slop2/verdicts.json)의 ✎/✂ 를 데이터 원천·복제 파일 전수에 적용한다.
// 멱등: old 문자열이 이미 없으면 건너뛴다. 사용: node tools/slop3/apply.mjs [--dry-run]
import fs from 'node:fs';
import path from 'node:path';

const DRY = process.argv.includes('--dry-run');
const ROOT = process.cwd();
const spec = JSON.parse(fs.readFileSync('tools/slop3/edits.json', 'utf8'));
const oldByUid = new Map(Object.entries(spec.edits).map(([uid, e]) => [uid, e.old]));

// v1 동결 파일(data/coins.json 등)은 대상이 아니다.
const JSON_TARGETS = [
  ...fs.readdirSync('data/v2').filter((f) => f.endsWith('.json')).map((f) => `data/v2/${f}`),
  'data/flavor.json', 'data/lore.json', 'data/text_diet.json',
  ...fs.readdirSync('data').filter((f) => /^text_diet_new_.*\.json$/.test(f)).map((f) => `data/${f}`),
].filter((f) => fs.existsSync(f));
const CODE_TARGETS = [
  'tools/gen_enemies_c3.mjs', 'tools/story0_subtitle_patch.mjs', 'tools/txt1b3/entries.mjs',
  ...fs.readdirSync('tools/txt1a').filter((f) => f.endsWith('.mjs')).map((f) => `tools/txt1a/${f}`),
].filter((f) => fs.existsSync(f));

const report = [];
const log = (uid, file, what) => report.push(`${uid}\t${file}\t${what}`);

function walk(node, fn, trail = []) {
  if (Array.isArray(node)) {
    for (let i = node.length - 1; i >= 0; i--) {
      const v = node[i];
      if (typeof v === 'string') fn(node, i, v, trail);
      else if (v && typeof v === 'object') walk(v, fn, trail.concat(i));
    }
  } else if (node && typeof node === 'object') {
    for (const k of Object.keys(node)) {
      if (k === 'before') continue; // 옛 원문 기록은 보존
      const v = node[k];
      if (typeof v === 'string') fn(node, k, v, trail.concat(k));
      else if (v && typeof v === 'object') walk(v, fn, trail.concat(k));
    }
  }
}

const edits = Object.entries(spec.edits).map(([uid, e]) => ({ uid, old: oldByUid.get(uid), new: e.new }));
for (const e of edits) if (!e.old) throw new Error(`verdicts 에 ${e.uid} 없음`);

for (const file of JSON_TARGETS) {
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  const isDiet = /text_diet/.test(file);
  const indent = isDiet ? 1 : 2;
  const roundTrip = JSON.stringify(data, null, indent).trimEnd() === raw.trimEnd();
  let changed = 0;
  for (const e of edits) {
    walk(data, (parent, key, val) => {
      if (val !== e.old) return;
      if (e.new === '__ELEM__') {
        if (isDiet) { parent[key] = null; changed++; log(e.uid, file, 'diet after=null'); }
        else if (Array.isArray(parent)) { parent.splice(key, 1); changed++; log(e.uid, file, '원소 삭제'); }
        else log(e.uid, file, '원소 삭제 건너뜀(배열 아님)');
      } else if (e.new === null) {
        if (isDiet) { parent[key] = null; changed++; log(e.uid, file, 'diet after=null'); }
        else if (!Array.isArray(parent)) { delete parent[key]; changed++; log(e.uid, file, `필드 삭제 ${key}`); }
      } else {
        parent[key] = e.new; changed++; log(e.uid, file, '치환');
      }
    });
  }
  if (changed && !DRY) {
    if (!roundTrip) throw new Error(`${file}: 왕복 포맷이 달라 안전하게 쓸 수 없음`);
    fs.writeFileSync(file, JSON.stringify(data, null, indent) + (raw.endsWith('\n') ? '\n' : ''));
  } else if (changed && !roundTrip) log('-', file, '※ 왕복 포맷 불일치');
}

for (const file of CODE_TARGETS) {
  let src = fs.readFileSync(file, 'utf8');
  let changed = false;
  for (const e of edits) {
    if (typeof e.new !== 'string' || e.new === '__ELEM__') continue;
    for (const q of ['"', "'", '`']) {
      const from = q + e.old + q;
      if (src.includes(from)) { src = src.split(from).join(q + e.new + q); changed = true; log(e.uid, file, '코드 리터럴 치환'); }
    }
  }
  if (changed && !DRY) fs.writeFileSync(file, src);
}

console.log(report.join('\n'));
console.log(`\n${DRY ? '[dry-run] ' : ''}총 ${report.length}건`);
