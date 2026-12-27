// [FX9] 냉정 자기 토스 규칙(battle.js CHILL_COUNTS_OWN_TOSS) A/B: 엔진·데이터·봇을 out/fx9/off 로 복사하고 스위치만 false 로 바꿔
// 봇을 그 복사본으로 돌린다(작업 트리는 건드리지 않음).
// 사용: node tools/bot/chill_rule_ab.mjs [--bot autoplay.mjs|bust_stats.js] [봇 인자…]   예) --bot bust_stats.js --runs 600
import { cpSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OFF = join(ROOT, 'out/fx9/off');
let args = process.argv.slice(2);
let bot = 'autoplay.mjs';
const bi = args.indexOf('--bot');
if (bi >= 0) { bot = args[bi + 1]; args = args.filter((_, i) => i !== bi && i !== bi + 1); }
mkdirSync(join(OFF, 'tools/bot'), { recursive: true });
cpSync(join(ROOT, 'src/shared'), join(OFF, 'src/shared'), { recursive: true });
cpSync(join(ROOT, 'data'), join(OFF, 'data'), { recursive: true });
cpSync(join(ROOT, 'tools/bot', bot), join(OFF, 'tools/bot', bot));
const p = join(OFF, 'src/shared/battle.js');
const src = readFileSync(p, 'utf8');
if (!src.includes('const CHILL_COUNTS_OWN_TOSS = true;')) throw new Error('스위치를 찾지 못함');
writeFileSync(p, src.replace('const CHILL_COUNTS_OWN_TOSS = true;', 'const CHILL_COUNTS_OWN_TOSS = false;'));
const r = spawnSync(process.execPath, [join(OFF, 'tools/bot', bot), ...args], { stdio: 'inherit' });
process.exit(r.status ?? 1);
