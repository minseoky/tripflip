// 데이터 패치 적용기 — JSON 패치 파일( [{ file, id, set: { "dot.path": value, ... } }, ... ] )을 data/<file>.json 의 배열 항목(id 일치)에 적용한다.
// coins·species 처럼 JSON.stringify(…, null, 2) 서식인 파일에만 쓴다. 사용: node tools/bot/apply_patch.mjs <patch.json>
import { readFileSync, writeFileSync } from 'node:fs';
const patchPath = process.argv[2];
if (!patchPath) throw new Error('패치 파일 경로 필요');
const patches = JSON.parse(readFileSync(patchPath, 'utf8'));
const ROOT_KEY = { coins: 'coins', species: 'species' };
const cache = {};
for (const p of patches) {
  const url = new URL(`../../data/${p.file}.json`, import.meta.url);
  cache[p.file] ??= JSON.parse(readFileSync(url, 'utf8'));
  const list = cache[p.file][ROOT_KEY[p.file]];
  const item = list.find((x) => x.id === p.id);
  if (!item) throw new Error(`${p.file}: ${p.id} 없음`);
  for (const [path, value] of Object.entries(p.set)) {
    const keys = path.split('.');
    let o = item;
    for (const k of keys.slice(0, -1)) {
      if (o[k] === undefined) throw new Error(`${p.id}: 경로 ${path} 없음(${k})`);
      o = o[k];
    }
    const last = keys.at(-1);
    if (o[last] === undefined && value !== null) console.warn(`주의: ${p.id}.${path} 는 새 키`);
    if (value === null) delete o[last];
    else o[last] = value;
    console.log(`${p.file}/${p.id}: ${path} = ${JSON.stringify(value)}`);
  }
}
for (const [file, obj] of Object.entries(cache)) writeFileSync(new URL(`../../data/${file}.json`, import.meta.url), `${JSON.stringify(obj, null, 2)}\n`);
