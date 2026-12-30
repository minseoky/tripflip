// VER1: ?debug=1 의 v2 autoWin 은 정책 봇이 정예·보스에게 져서 런이 끝나도(DIFF1 난이도 상향) 보상 화면으로 가야 한다.
// (resume_audit·smoke_fx55·fx38 이 autoWin 직후 런이 null 이 되는 하네스 문제로 깨졌다 — 세이브 버그가 아니었다)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../../src/client/battle/v2/debug.js', import.meta.url), 'utf8');

test("v2 autoWin: 정책 봇이 지면('over') 치트 봇 winBattle 로 다시 이긴다", () => {
  assert.match(src, /import \{ winBattle \} from '\.\.\/\.\.\/runscreens\/debug\.js'/);
  const i = src.indexOf('const autoWin = () =>');
  const body = src.slice(i, src.indexOf('tf.autoWinV2', i));
  assert.match(body, /const start = run;/);
  assert.match(body, /run\.screen === 'over'[\s\S]*winBattle\(ctx\.content, start\)/);
});
