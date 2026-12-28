// FX31: 상태 단어가 들어간 사용자 문구 전수(data/v2/*.json + src 문자열). 출력: 파일 경로·문구
import fs from 'node:fs';
const RE = /축복|징크스|불씨|약화|취약|용해|힘|가시/;
const files = ['keywords', 'coins', 'relics', 'items', 'species', 'events', 'enemies', 'bosses', 'tips', 'help', 'acts', 'achievements', 'curse_spec'];
const bad = /(확률|%)/;
let n = 0;
for (const f of files) {
  const p = new URL(`../../data/v2/${f}.json`, import.meta.url);
  if (!fs.existsSync(p)) continue;
  const walk = (o, path) => {
    if (typeof o === 'string') { if (RE.test(o) && (process.argv[2] === 'all' || bad.test(o) || /영구|계속|턴|전투/.test(o))) { n++; console.log(`${f}:${path}\t${o}`); } }
    else if (Array.isArray(o)) o.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
  };
  walk(JSON.parse(fs.readFileSync(p, 'utf8')), '');
}
console.error('count', n);
