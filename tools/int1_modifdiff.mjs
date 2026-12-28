// INT1: v7 런의 modifiers 가 새 데이터의 expectedModifiers 와 어디서 다른지.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help', 'tips', 'tuning'];
const load = (root) => { const raw = {}; for (const n of FILES) { try { raw[n] = JSON.parse(readFileSync(`${root}/data/v2/${n}.json`, 'utf8')); } catch {} } return raw; };
const imp = (p) => import(pathToFileURL(resolve(p)).href);
const OLD = await imp('out/int1_v7/src/shared/v2/index.js');
const NEW = await imp('src/shared/v2/index.js');
const oldC = OLD.createContent(load('out/int1_v7'));
const newC = NEW.createContent(load('.'));
for (const sp of ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']) {
  const { run } = OLD.createRun(oldC, { seed: 5, speciesId: sp, dose: 0 });
  const exp = newC.modifiersFor ? newC.modifiersFor({ speciesId: sp, relics: run.relics, dose: run.dose }) : null;
  const diff = {};
  for (const k of new Set([...Object.keys(run.modifiers), ...Object.keys(exp ?? {})])) {
    if (JSON.stringify(run.modifiers[k]) !== JSON.stringify(exp?.[k])) diff[k] = [run.modifiers[k], exp?.[k]];
  }
  console.log(sp, run.relics.join(','), JSON.stringify(diff));
  const startOld = run.pouch.cards.map((c) => c.id).join(' ');
  const { run: r2 } = NEW.createRun(newC, { seed: 5, speciesId: sp, dose: 0 });
  console.log('  pouch old:', startOld);
  console.log('  pouch new:', r2.pouch.cards.map((c) => c.id).join(' '));
  console.log('  relic new:', r2.relics.join(','), 'maxHp', run.maxHp, r2.maxHp);
}
