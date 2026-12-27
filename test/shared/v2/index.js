// `node --test test/shared/v2` 진입점(v2 테스트만). Node 22 는 디렉터리 인자를 모듈 경로(…/v2/index.js)로 해석하므로
// test/index.js 와 같은 방식으로 이 폴더의 *.test.js 를 이름 순으로 import 한다. (API_CONTRACT_V2 §0.1, TEST_PLAN_V2)
// test/index.js 는 *.test.js 만 모으므로 이 파일이 두 번 실행되지는 않는다.
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
for (const name of readdirSync(here).filter((f) => f.endsWith('.test.js')).sort()) {
  await import(pathToFileURL(join(here, name)).href);
}
