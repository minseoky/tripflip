// FX51: 방어 코인 전체 면의 "기준 방어 → 열기 h(0~10) 정산 방어" 표. 실제 엔진(cashoutPreview)으로만 잰다.
// 사용: node tools/fx51_block_table.mjs  → out/fx51/block_mult.json
import fs from 'node:fs';
import * as V from '../src/shared/v2/index.js';
import { loadRawV2 } from '../test/helpers/c1_v2.js';
import { startV2, makePouchV2 } from '../test/helpers/v2.js';

export async function buildBlockTable() {
  const raw = loadRawV2();
  raw.tuning = JSON.parse(fs.readFileSync('data/v2/tuning.json', 'utf8'));
  const C = V.createContent(raw);
  const ids = JSON.parse(fs.readFileSync('data/v2/coins.json', 'utf8')).coins.map((c) => c.id);
  const rows = [];
  const measure = (id, face, heat, weak = 0) => {
    const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill(id)), enemies: ['EN_slime_slot'] }, (x) => {
      x.player.heat = heat;
      x.player.statuses.weak = weak || undefined;
      if (!weak) delete x.player.statuses.weak;
      const c = x.hand.shift();
      x.table = [{ inst: c.inst, id: c.id, up: { H: 0, T: 0 }, merged: false, temp: false, face, heatAdded: 0, bonus: 0, order: 1, target: 'e0' }];
      x.counters.order = 1;
    });
    return V.cashoutPreview(C, s).coins[0];
  };
  for (const id of ids) {
    for (const face of ['H', 'T']) {
      let c0;
      try { c0 = measure(id, face, 0); } catch (e) { console.error(id, face, String(e.message).slice(0, 80)); continue; }
      if (!c0 || !c0.block || !c0.blockCalc) continue;
      const byHeat = [];
      for (let h = 0; h <= 10; h++) byHeat.push(measure(id, face, h).block);
      rows.push({ id, face, base: c0.blockCalc.base, byHeat });
    }
  }
  return rows;
}

if (process.argv[1] && process.argv[1].endsWith('fx51_block_table.mjs')) {
  const rows = await buildBlockTable();
  fs.mkdirSync('out/fx51', { recursive: true });
  fs.writeFileSync('out/fx51/block_mult.json', JSON.stringify(rows, null, 1));
  console.log(`방어 면 ${rows.length}개 → out/fx51/block_mult.json`);
}
