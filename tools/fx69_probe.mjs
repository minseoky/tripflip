// FX69: 글림 새 런 첫 전투 열기 0 의 엔진 배수. tuning 을 포함해 로드해야 클라이언트와 같다(c1_probe 는 tuning 누락).
import fs from 'node:fs';
import * as V2 from '../src/shared/v2/index.js';

const withTuning = process.argv[2] !== 'notuning';
const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants'];
if (withTuning) FILES.push('tuning');
const raw = {};
for (const n of FILES) raw[n] = JSON.parse(fs.readFileSync(`data/v2/${n}.json`, 'utf8'));
const content = V2.createContent(raw);
const { run } = V2.createRun(content, { seed: 7, speciesId: 'SP_glim', dose: 0 });
const node = run.map.nodes.find((n) => n.type === 'combat');
run.map.start.push(node.id);
const st = V2.dispatchRun(content, run, { type: 'selectNode', node: node.id }).run.battle;
const hv = V2.heatView(content, st);
console.log(withTuning ? 'tuning ON' : 'tuning OFF', 'heat', st.player.heat, 'multBonus', st.modifiers.multBonus, 'mult@0', hv.mult, 'table', hv.table.map((r) => r.mult).join(','));
