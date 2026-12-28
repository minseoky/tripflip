// INT1: v7 ↔ 현재 런·전투 스냅샷 키 차이.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help', 'tips', 'tuning'];
const load = (root) => { const raw = {}; for (const n of FILES) { try { raw[n] = JSON.parse(readFileSync(`${root}/data/v2/${n}.json`, 'utf8')); } catch {} } return raw; };
const OLD = await import(pathToFileURL(resolve('out/int1_v7/src/shared/v2/index.js')).href);
const NEW = await import(pathToFileURL(resolve('src/shared/v2/index.js')).href);
const oc = OLD.createContent(load('out/int1_v7'));
const nc = NEW.createContent(load('.'));
const { run } = OLD.createRun(oc, { seed: 5, speciesId: 'SP_glim', dose: 0 });
const { run: r2 } = NEW.createRun(nc, { seed: 5, speciesId: 'SP_glim', dose: 0 });
console.log('run keys old-only', Object.keys(run).filter((k) => !(k in r2)), 'new-only', Object.keys(r2).filter((k) => !(k in run)));
const node = run.map.nodes.find((n) => n.type === 'combat');
run.map.start.push(node.id);
const a = OLD.dispatchRun(oc, run, { type: 'selectNode', node: node.id }).run;
r2.map.start.push(node.id);
const b = NEW.dispatchRun(nc, r2, { type: 'selectNode', node: node.id }).run;
const diff = (x, y, p) => {
  for (const k of new Set([...Object.keys(x ?? {}), ...Object.keys(y ?? {})])) {
    if (!(k in (x ?? {}))) console.log('new-only', p + k);
    else if (!(k in (y ?? {}))) console.log('old-only', p + k);
  }
};
diff(a.battle, b.battle, 'battle.');
diff(a.battle.stats, b.battle.stats, 'battle.stats.');
diff(a.battle.turnStats, b.battle.turnStats, 'battle.turnStats.');
diff(a.battle.player, b.battle.player, 'battle.player.');
diff(a.battle.enemies[0], b.battle.enemies[0], 'battle.enemy0.');
diff(a.battle.counters, b.battle.counters, 'battle.counters.');
diff(a.battle.modifiers, b.battle.modifiers, 'battle.modifiers.');
diff(a.stats, b.stats, 'stats.');
