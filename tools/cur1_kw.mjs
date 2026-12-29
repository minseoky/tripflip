// CUR1: 키워드 사전(shard)의 이름·설명을 "하우스 칩" 으로. 멱등.
import fs from 'node:fs';
const OLD_DESC = '"short": "상점에서 쓰는 돈",\n      "long": "전투와 이벤트에서 모아 상점에서 써요."';
const NEW_DESC = '"short": "상점·보상에 쓰는 재화",\n      "long": "전투와 이벤트에서 모아 상점에서 써요. 화면에는 줄여서 칩이라고 나와요. 코인과는 달라요."';
const fix = (f, pairs) => {
  let s = fs.readFileSync(f, 'utf8');
  for (const [a, b] of pairs) {
    if (!s.includes(a)) { console.log('miss', f, a.slice(0, 30)); continue; }
    s = s.split(a).join(b);
  }
  fs.writeFileSync(f, s);
};
fix('data/v2/keywords.json', [['"name": "칩",', '"name": "하우스 칩",'], [OLD_DESC, NEW_DESC]]);
fix('src/shared/v2/keywords.js', [['"name": "칩",', '"name": "하우스 칩",'], [OLD_DESC, NEW_DESC], ["k('shard', '칩', 'run')", "k('shard', '하우스 칩', 'run')"]]);
