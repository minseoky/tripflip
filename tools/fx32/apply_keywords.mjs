// FX32: 키워드 "소진"(consume) 신설(36 → 37) + 일회용 설명에 구분 한 줄. data/v2/keywords.json 과 내장 복사본(src/shared/v2/keywords.js KEYWORDS_JSON)을 같이 맞춘다. 멱등.
// 엔진 근거: battle.js amountOf → doConsume — 효과의 수치를 계산하는 그 순간(그 코인의 payout 단계) 값을 읽고 곧바로 0으로 만든다.
// 정산 배수는 cashoutStart 에 이미 정해져 있어 영향 없음. 같은 정산에서 뒤에 오는 코인은 0 을 읽는다.
import fs from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const P = (f) => new URL(f, ROOT);

const CONSUME = {
  id: 'consume',
  name: '소진',
  aliases: [],
  category: 'term',
  group: 'coin',
  short: '쓴 만큼 0이 돼요',
  long: '열기·방어·적 상태 수치를 피해 계산에 쓰고 나면 그 수치가 0이 돼요. 예: 피해 4+열기×3(소진)에 열기 7 → 피해 25, 열기 0. 정산 중에는 뒤에 오는 코인도 0으로 읽어요. 코인이 사라지는 일회용과는 달라요.',
};
const ONESHOT_LONG = '한 번 쓰면 이번 전투에서 사라져요. 다음 전투에는 다시 돌아와요. 수치를 0으로 만드는 소진과는 달라요.';

const kwPath = P('data/v2/keywords.json');
const kw = JSON.parse(fs.readFileSync(kwPath, 'utf8'));
const list = kw.keywords;
const at = list.findIndex((k) => k.id === 'consume');
if (at >= 0) list[at] = CONSUME;
else list.splice(list.findIndex((k) => k.id === 'oneshot') + 1, 0, CONSUME);
list.find((k) => k.id === 'oneshot').long = ONESHOT_LONG;
kw._doc = kw._doc.replace('키워드 사전 v2(36항목', '키워드 사전 v2(37항목').replace('group = core(13)|status(8)|coin(5)', 'group = core(13)|status(8)|coin(6)');
fs.writeFileSync(kwPath, `${JSON.stringify(kw, null, 2)}\n`);

const jsPath = P('src/shared/v2/keywords.js');
let src = fs.readFileSync(jsPath, 'utf8');
const start = src.indexOf('const KEYWORDS_JSON = ');
const end = src.indexOf('const HELP_JSON = ');
if (start < 0 || end < 0) throw new Error('KEYWORDS_JSON 블록을 못 찾음');
src = src.slice(0, start) + `const KEYWORDS_JSON = ${JSON.stringify(kw, null, 2)};\n` + src.slice(end);
src = src.replace("k('vanish', '일회용', 'coin'), k('cool', '식히기', 'coin'),", "k('vanish', '일회용', 'coin'), k('consume', '소진', 'coin'), k('cool', '식히기', 'coin'),");
src = src.replace('// Rules v2 키워드 36개', '// Rules v2 키워드 37개').replace('  // 코인 5\n', '  // 코인 6\n');
fs.writeFileSync(jsPath, src);
console.log('ok', list.length);
