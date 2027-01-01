// FX82: 코인 면 밖의 정적 "열기 +n" 문구(상태·유물·키워드)를 🔥n 으로 바꾼다. 멱등 — 두 번째 실행은 0 건.
// 코인 면 text(coins·coin_pool_spec·curse_spec)는 tools/heat_text_apply.mjs 가 맡는다(같은 단일 기준 함수).
// 사용: node tools/fx82/apply_static.mjs [--dry]
import fs from 'fs';

const dry = process.argv.includes('--dry');
const RULES = [
  ['src/client/keywords/status_explain.js', [
    ['턴 시작 열기 +${n}', '턴 시작 🔥${n}'],
    ['다음 턴 시작 열기 +${n}', '다음 턴 시작 🔥${n}'],
    ['다음 턴 열기 +${m}', '다음 턴 🔥${m}'],
    ['이번 턴 열기에 이미 +${n} 반영', '이번 턴 열기에 이미 🔥${n} 반영'],
  ]],
  ['src/client/battle/v2/model.js', [['턴 시작 열기 +${n}', '턴 시작 🔥${n}']]],
  ['src/shared/v2/keywords.js', [['턴 시작 열기 +1/겹', '턴 시작 🔥1/겹']]],
  ['data/v2/keywords.json', [['턴 시작 열기 +1/겹', '턴 시작 🔥1/겹']]],
  ['data/v2/relics.json', [['전부 뒷면이면 열기 +3.', '전부 뒷면이면 🔥3.']]],
  ['data/v2/text_resolved.json', [['전부 뒷면이면 열기 +3.', '전부 뒷면이면 🔥3.']]],
];
let total = 0;
for (const [file, pairs] of RULES) {
  let s = fs.readFileSync(file, 'utf8');
  let n = 0;
  for (const [from, to] of pairs) {
    const parts = s.split(from);
    n += parts.length - 1;
    s = parts.join(to);
  }
  if (n && !dry) fs.writeFileSync(file, s);
  console.log(file, n);
  total += n;
}
console.log(dry ? '(dry)' : '', 'total', total);
