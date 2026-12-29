// FX51: 방어도 배수 문구 갱신(일회성 패치)
import fs from 'node:fs';
function sub(p, a, b) {
  const t = fs.readFileSync(p, 'utf8');
  if (!t.includes(a)) throw new Error(`${p}: ${a}`);
  fs.writeFileSync(p, t.replace(a, b));
}
sub('src/client/tutorial/v2/copy.js', '열기 🔥${heat}면 피해가 ${mult(m)}배예요. 높을수록 커져요.', '열기 🔥${heat}면 피해와 방어가 ${mult(m)}배예요. 높을수록 커져요.');
sub('src/client/tutorial/v2/copy.js', '방어가 큰 면도 열기가 올라요. 코인 밑 🔥 숫자를 봐요.', '방어가 큰 면도 열기가 올라요. 정산 때 방어도 배수를 받아요.');
sub('data/v2/tips.json', '정산 배수는 피해에만 곱해져요. 방어와 회복은 그대로예요.', '정산 배수는 피해와 방어에 곱해져요. 회복은 그대로예요.');
sub('data/v2/keywords.json', '"short": "정산 때 피해에 곱해지는 수"', '"short": "정산 때 피해와 방어에 곱해지는 수"');
sub('data/v2/keywords.json', '피해에만 곱해지고 방어와 회복은 그대로예요.', '정산 때 피해와 방어에 곱해지고 회복은 그대로예요. 던지자마자 생기는 방어는 그대로예요.');
sub('data/v2/keywords.json', '"long": "받는 피해를 먼저 막아 줘요. 턴이 바뀌면', '"long": "받는 피해를 먼저 막아 줘요. 정산 때 얻는 방어는 배수가 곱해져요. 턴이 바뀌면');
sub('data/v2/glossary.json', '정산 때 피해에 곱하는 수.', '정산 때 피해와 방어에 곱하는 수.');
sub('docs/TERMS.md', '| 정산 때 피해에 곱하는 수 |', '| 정산 때 피해와 방어에 곱하는 수 |');
