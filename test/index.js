// `node --test test/` 진입점. Node 22 는 `test/` 를 디렉터리가 아니라 모듈 경로(test/index.js)로 해석하므로,
// 여기서 test/**/*.test.js 를 경로 정렬 순으로 import 해 한 프로세스에서 실행한다.
// 파일별 격리 실행은 `npm run test:iso`. (계약서 §0.1)
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile() && e.name.endsWith('.test.js')) out.push(p);
  }
  return out;
}

for (const file of walk(root).sort()) {
  await import(pathToFileURL(file).href);
}
