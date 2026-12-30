// FX76: 잭팟 줄이 있는 코인의 문구(기본·양면 강화) 출력 — 문구 검토·문서용
import { readFileSync } from 'node:fs';
import * as V from '../../src/shared/v2/index.js';
import { loadRawV2 } from '../../test/helpers/c1_v2.js';
const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
for (const c of raw.coins.coins) {
  const v = C.coinView({ id: c.id, up: { H: 0, T: 0 } });
  if (!v.jackpotText) continue;
  const u = c.up ? C.coinView({ id: c.id, up: { H: 1, T: 1 } }).jackpotText : '';
  console.log(`${c.id}\t${c.name}\t${c.jackpotEdit?.rule ?? 'FX44'}\t${v.jackpotText}${u ? `\t+ ${u}` : ''}`);
}
