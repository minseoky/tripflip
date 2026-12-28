// INT1: 이벤트 require 에 쓰인 변수 중 requireText 라벨이 없는 것(UI 에 변수명이 그대로 노출된다).
import { readFileSync } from 'node:fs';
const src = readFileSync('src/client/runscreens/model.js', 'utf8');
const labels = new Set([...src.match(/const VAR_LABEL = \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map((m) => m[1]));
const vars = new Set();
const walk = (x) => {
  if (Array.isArray(x)) x.forEach(walk);
  else if (x && typeof x === 'object') {
    if (typeof x.var === 'string') vars.add(x.var);
    Object.values(x).forEach(walk);
  }
};
for (const e of JSON.parse(readFileSync('data/v2/events.json', 'utf8')).events) for (const c of e.choices) walk(c.require);
console.log('사용 변수', [...vars].join(' '));
console.log('라벨 없음', [...vars].filter((v) => !labels.has(v) && !v.startsWith('has')).join(' ') || '없음');
