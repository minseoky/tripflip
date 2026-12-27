// K7 탐색: 튜토리얼 시나리오를 인자(코인 id 나열, cash = 정산)대로 돌려 수치를 본다. 사용: node tools/k7_probe.mjs BAS_jab GLM_fortune_dart cash
import { readdirSync, readFileSync } from 'node:fs';
import { createContent } from '../src/shared/content.js';
import { createBattle, dispatch } from '../src/shared/battle.js';
import { tutorialContent, tutorialSetup } from '../src/client/tutorial/scenario.js';
import { forceToss } from '../src/client/tutorial/force.js';

const raw = {};
for (const n of readdirSync('data')) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(`data/${n}`, 'utf8'));
const content = createContent(raw);
const tc = tutorialContent(content);
let { state } = createBattle(tc, tutorialSetup());
console.log(state.hand.map((c) => c.id).join(','), 'hp', state.enemies[0].hp);
const find = (id) => state.hand.find((c) => c.id === id);
const go = (a, f) => {
  if (f && a.inst) forceToss(tc, state, a.inst, f);
  const r = dispatch(tc, state, a);
  state = r.state;
  return r.events;
};
for (const id of process.argv.slice(2)) {
  if (id === 'cash') {
    const ev = go({ type: 'cashout' });
    for (const e of ev) if (['damage', 'cashoutStart', 'victory'].includes(e.t)) console.log(JSON.stringify(e));
    console.log('enemy hp', state.enemies[0].hp, state.outcome);
    continue;
  }
  const c = find(id);
  const ev = go({ type: 'toss', inst: c.inst }, { face: 'H' });
  console.log(id, ev.filter((e) => e.t === 'toss').map((e) => `${e.face} pH${e.pH} trip${e.tripAfter}`).join());
}
