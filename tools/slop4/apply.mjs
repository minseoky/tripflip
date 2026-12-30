// SLOP4: 주인님 승인 문구 수정을 데이터 원천·복제 파일 전수에 적용한다. 멱등(old 가 없으면 건너뜀).
// 사용: node tools/slop4/apply.mjs [--dry-run]
import fs from 'node:fs';

const DRY = process.argv.includes('--dry-run');
const { edits } = JSON.parse(fs.readFileSync('tools/slop4/edits.json', 'utf8'));
const JSON_TARGETS = [
  ...fs.readdirSync('data/v2').filter((f) => f.endsWith('.json')).map((f) => `data/v2/${f}`),
  'data/flavor.json', 'data/lore.json', 'data/text_diet.json',
  ...fs.readdirSync('data').filter((f) => /^text_diet_new_.*\.json$/.test(f)).map((f) => `data/${f}`),
].filter((f) => fs.existsSync(f));
// 왕복 포맷이 다른 baseline 은 원문 치환으로 다룬다.
const CODE_TARGETS = ['tools/story0_subtitle_patch.mjs', 'data/slop_baseline.json', 'data/relics.json'].filter((f) => fs.existsSync(f));

function walk(node, fn) {
  if (Array.isArray(node)) {
    for (let i = node.length - 1; i >= 0; i--) {
      const v = node[i];
      if (typeof v === 'string') fn(node, i, v);
      else if (v && typeof v === 'object') walk(v, fn);
    }
  } else if (node && typeof node === 'object') {
    for (const k of Object.keys(node)) {
      if (k === 'before') continue;
      const v = node[k];
      if (typeof v === 'string') fn(node, k, v);
      else if (v && typeof v === 'object') walk(v, fn);
    }
  }
}

let total = 0;
for (const file of JSON_TARGETS) {
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  const indent = /text_diet/.test(file) ? 1 : 2;
  const roundTrip = JSON.stringify(data, null, indent).trimEnd() === raw.trimEnd();
  let changed = 0;
  for (const e of edits) {
    walk(data, (parent, key, val) => {
      if (val !== e.old) return;
      if (e.new === '__ELEM__') {
        if (Array.isArray(parent)) { parent.splice(key, 1); changed++; console.log(`${e.uid}\t${file}\t원소 삭제`); }
      } else { parent[key] = e.new; changed++; console.log(`${e.uid}\t${file}\t치환`); }
    });
  }
  total += changed;
  if (changed && !DRY) {
    if (!roundTrip) throw new Error(`${file}: 왕복 포맷 불일치`);
    fs.writeFileSync(file, JSON.stringify(data, null, indent) + (raw.endsWith('\n') ? '\n' : ''));
  }
}
for (const file of CODE_TARGETS) {
  let src = fs.readFileSync(file, 'utf8');
  for (const e of edits) {
    if (e.new === '__ELEM__') continue;
    for (const q of ['"', "'", '`']) {
      if (src.includes(q + e.old + q)) { src = src.split(q + e.old + q).join(q + e.new + q); total++; console.log(`${e.uid}\t${file}\t코드 리터럴`); }
    }
  }
  if (!DRY) fs.writeFileSync(file, src);
}
console.log(`${DRY ? '[dry-run] ' : ''}총 ${total}건`);
