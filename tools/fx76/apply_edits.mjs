// FX76: 결정 표(decisions.mjs) → data/v2/coins.json 의 jackpotEdit. 같은 코인이 있으면 coin_pool_spec.json(coins)·curse_spec.json(curses)에도 똑같이.
// 멱등: 표에 있는 코인은 jackpotEdit 를 표 값으로 덮어쓰고, 표에 없는 코인의 jackpotEdit 는 지운다. 키 위치는 up(없으면 faces) 바로 뒤.
// 실행: node tools/fx76/apply_edits.mjs [--dry]
import fs from 'node:fs';
import { DECISIONS } from './decisions.mjs';

const DRY = process.argv.includes('--dry');
const P = (f) => new URL(`../../data/v2/${f}`, import.meta.url);
const rd = (f) => JSON.parse(fs.readFileSync(P(f), 'utf8'));
const wr = (f, j) => { if (!DRY) fs.writeFileSync(P(f), `${JSON.stringify(j, null, 2)}\n`); };

function place(c, edit) {
  const out = {};
  const anchor = 'up' in c ? 'up' : 'faces';
  for (const [k, v] of Object.entries(c)) {
    if (k === 'jackpotEdit') continue;
    out[k] = v;
    if (k === anchor && edit) out.jackpotEdit = edit;
  }
  return out;
}
function patch(list) {
  let n = 0;
  const next = list.map((c) => {
    const d = DECISIONS[c.id];
    const want = d ? d.edit : undefined;
    if (JSON.stringify(c.jackpotEdit) === JSON.stringify(want)) return c;
    n++;
    return place(c, want);
  });
  return { next, n };
}

const coins = rd('coins.json');
const a = patch(coins.coins);
coins.coins = a.next;
wr('coins.json', coins);

const pool = rd('coin_pool_spec.json');
const b = patch(pool.coins);
pool.coins = b.next;
wr('coin_pool_spec.json', pool);

const curse = rd('curse_spec.json');
const c = patch(curse.curses);
curse.curses = c.next;
wr('curse_spec.json', curse);

const ids = new Set(coins.coins.map((x) => x.id));
const missing = Object.keys(DECISIONS).filter((id) => !ids.has(id));
console.log(`${DRY ? '[dry] ' : ''}coins.json ${a.n} · coin_pool_spec ${b.n} · curse_spec ${c.n} 변경, 표 ${Object.keys(DECISIONS).length}종${missing.length ? `, 없는 ID ${missing.join(',')}` : ''}`);
