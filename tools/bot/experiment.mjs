// 밸런스 실험기 — 패치를 디스크에 쓰지 않고 메모리에서만 적용해 한 종족의 승률 변화를 본다.
// 사용: node tools/bot/experiment.mjs --species SP_carapace [--dose 0] [--seeds 100] --exp '<JSON 패치 배열>' | --expfile <경로>
// 패치 형식은 apply_patch.mjs 와 같다( [{ file, id, set: { "dot.path": value } }] ). file 은 coins/species/relics/enemies/bosses.
import { readFileSync } from 'node:fs';
import { createContent } from '../../src/shared/content.js';
import { loadRaw, runTable } from './autoplay.mjs';

const argv = process.argv.slice(2);
let species = 'SP_carapace';
let dose = 0;
let seeds = 100;
let exp = '[]';
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--species') species = argv[++i];
  else if (argv[i] === '--dose') dose = Number(argv[++i]);
  else if (argv[i] === '--seeds') seeds = Number(argv[++i]);
  else if (argv[i] === '--exp') exp = argv[++i];
  else if (argv[i] === '--expfile') exp = readFileSync(argv[++i], 'utf8');
}
const ROOT_KEY = { coins: 'coins', species: 'species', relics: 'relics', enemies: 'enemies', bosses: 'bosses' };
// --suite <파일>: { "실험명": { species?, patch: [...] }, ... } 를 순서대로 실행
let suite = null;
for (let i = 0; i < argv.length; i++) if (argv[i] === '--suite') suite = JSON.parse(readFileSync(argv[++i], 'utf8'));
const runs = suite ? Object.entries(suite).map(([name, s]) => ({ name, species: s.species ?? species, patch: s.patch })) : [{ name: 'exp', species, patch: JSON.parse(exp) }];
for (const r of runs) {
  const raw = loadRaw();
  for (const p of r.patch) {
    const item = raw[p.file][ROOT_KEY[p.file]].find((x) => x.id === p.id);
    if (!item) throw new Error(`${p.file}: ${p.id} 없음`);
    for (const [path, value] of Object.entries(p.set)) {
      const keys = path.split('.');
      let o = item;
      for (const k of keys.slice(0, -1)) o = o[k];
      if (value === null) delete o[keys.at(-1)];
      else o[keys.at(-1)] = value;
    }
  }
  const content = createContent(raw);
  const { rows, extra } = runTable(content, { seeds, dose, species: r.species.split(',') });
  rows.forEach((row, i) => console.log(`[${r.name}] ${row.species} dose${dose}: 승률 ${row.winRate} 층 ${row.avgFloors} 턴 ${row.avgBattleTurns} 토스/턴 ${row.tossPerTurn} 푸시/턴 ${row.pushPerTurn} 준 ${extra[i].dealtPerTurn} 받음 ${extra[i].takenPerTurn} 사망막 ${extra[i].deathAct}`));
}
