// FX35: 코인 키워드 long 에 이름 표기 규칙 한 줄(데이터·내장 복사본 동기화, 멱등).
import fs from 'node:fs';

const OLD = '앞면과 뒷면에 서로 다른 효과가 있어요.';
const ADD = ' 강화한 코인은 이름 뒤에 +, 양면이면 ++. 합성한 코인은 이름 앞에 ◆.';
for (const p of ['data/v2/keywords.json', 'src/shared/v2/keywords.js']) {
  let s = fs.readFileSync(p, 'utf8');
  const key = `손에서 골라 던지는 동전이에요. ${OLD}`;
  if (s.includes(key + ADD)) continue;
  if (!s.includes(key)) { console.log('MISSING', p); continue; }
  s = s.replace(key, () => key + ADD);
  fs.writeFileSync(p, s);
}
