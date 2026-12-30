// FX76: 새 잭팟 줄 문구(기본·강화)를 슬롭 린트 --strings 입력으로 → out/fx76/lint_strings.json
import { readFileSync, writeFileSync } from 'node:fs';
import * as V from '../../src/shared/v2/index.js';
import { loadRawV2 } from '../../test/helpers/c1_v2.js';
import { jackpotRowText } from '../../src/client/gfx/coins.js';
const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const strings = [];
for (const c of raw.coins.coins) {
  for (const up of [{ H: 0, T: 0 }, { H: 1, T: 1 }]) {
    if (up.H && !c.up) continue;
    const t = jackpotRowText(C.coinView({ id: c.id, up }));
    if (t && !strings.some((s) => s.text === t)) strings.push({ id: `${c.id}${up.H ? '+' : ''}.jackpot`, text: t, kind: 'ui:tooltip' });
  }
}
writeFileSync('out/fx76/lint_strings.json', JSON.stringify({ strings }, null, 1));
console.log(strings.length, 'strings');
