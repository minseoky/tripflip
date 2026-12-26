// K3 탐색용: 저장된 실패 런 스냅샷으로 winBattle 재현.
import { readdirSync, readFileSync } from 'node:fs';
import { createContent } from '../src/shared/content.js';
import { winBattle } from '../src/client/runscreens/debug.js';
import { dispatchRun } from '../src/shared/run.js';

const raw = {};
for (const n of readdirSync('data')) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(`data/${n}`, 'utf8'));
const content = createContent(raw);
const run = JSON.parse(readFileSync('out/k3/battle_fail.json', 'utf8'));
console.log(run.screen, run.act, run.battle && run.battle.kind, run.relics, run.hp, run.maxHp);
const w = winBattle(content, run);
console.log(w.run && [w.run.screen, w.run.outcome], w.log);
