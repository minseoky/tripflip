// FX82: 정적 데이터를 다시 만드는 옛 생성 도구·용어집·테스트 기대값의 "열기 +n" 문구를 🔥n 으로 맞춘다(재생성 때 되돌아오지 않게). 멱등.
import fs from 'fs';

const RULES = [
  ['data/v2/glossary.json', [
    ['"열기 +n", "넘어온 열기', '"🔥n(오르는 열기)", "넘어온 열기'],
    ['"use": "넘어온 열기 / 열기 +n"', '"use": "넘어온 열기 / 🔥n"'],
  ]],
  ['tools/fx70_apply.mjs', [['전부 뒷면이면 열기 +3.', '전부 뒷면이면 🔥3.']]],
  ['tools/fx31/apply_keywords.mjs', [['턴 시작 열기 +1/겹', '턴 시작 🔥1/겹']]],
  ['test/shared/v2/migrate.test.js', [["instant: [{ op: 'heat', n: 2 }] }), '열기 +2')", "instant: [{ op: 'heat', n: 2 }] }), '🔥2')"]]],
  ['test/shared/v2/fx70_starter_relic.test.js', [["'열기 +3', '첫 뒷면'", "'🔥3', '첫 뒷면'"]]],
];
for (const [file, pairs] of RULES) {
  let s = fs.readFileSync(file, 'utf8');
  let n = 0;
  for (const [from, to] of pairs) { const parts = s.split(from); n += parts.length - 1; s = parts.join(to); }
  if (n) fs.writeFileSync(file, s);
  console.log(file, n);
}
