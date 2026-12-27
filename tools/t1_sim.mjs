// T1: v2 튜토리얼 시나리오 헤드리스 점검. usage: node tools/t1_sim.mjs
import { readFileSync } from 'node:fs';
import * as V2 from '../src/shared/v2/index.js';
import { simulate } from '../src/client/tutorial/v2/scenario.js';

const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants'];
const raw = {};
for (const n of FILES) raw[n] = JSON.parse(readFileSync(new URL(`../data/v2/${n}.json`, import.meta.url), 'utf8'));
const content = V2.createContent(raw);
const r = simulate(content);
console.log(JSON.stringify({ ok: r.ok, why: r.why, log: r.log }));
if (r.log.events) console.log(r.log.events.map((e) => JSON.stringify(e)).join('\n'));
if (r.state) {
  console.log('hp', r.state.player.hp, 'enemy', r.state.enemies[0].hp, 'turn', r.state.turn, 'hand', r.state.hand.map((c) => c.id).join(','));
}
