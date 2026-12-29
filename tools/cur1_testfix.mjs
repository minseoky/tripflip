// CUR1: v1(동결) 키워드 사전을 보는 테스트는 옛 이름을 유지하고, v2 키워드 순서 테스트는 새 이름으로.
import fs from 'node:fs';
const edit = (f, a, b) => {
  const s = fs.readFileSync(f, 'utf8');
  if (!s.includes(a)) { console.log('miss', f); return; }
  fs.writeFileSync(f, s.replace(a, b));
};
edit('test/shared/v2/keywords_v2.test.js', "run: ['칩', '유물'", "run: ['하우스 칩', '유물'");
edit('test/shared/keywords.test.js', "'정예', '유물', '소모품', '칩'", "'정예', '유물', '소모품', '별빛 조각'");
