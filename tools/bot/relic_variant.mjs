// BAL5: 유물 수치 변형 실험 보조 — 현재 tuning.json 에 relics 패치를 얹은 임시 튜닝 파일을 만들고 인과 측정(relic_ev.mjs --causal)을 돌린다.
// 사용: node tools/bot/relic_variant.mjs <유물ID> '<patch.set JSON>' <라벨> [--seeds 60] [--policies c] [--workers 4]
//   예: node tools/bot/relic_variant.mjs REL_monks_calm '{"modifiers.noHeat":null,"modifiers.heatCap":2}' mk_a
// 결과: out/bal5/variant_<라벨>.json 과 표(표준출력). 기준(유물 없음) 런은 같은 튜닝으로 다시 돌린다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const [id, setJson, label, ...rest] = process.argv.slice(2);
const tuning = JSON.parse(readFileSync(join(ROOT, 'data', 'v2', 'tuning.json'), 'utf8'));
tuning.patch.push({ file: 'relics', id, set: JSON.parse(setJson) });
mkdirSync(join(ROOT, 'out', 'bal5'), { recursive: true });
const tf = join(ROOT, 'out', 'bal5', `tuning_${label}.json`);
writeFileSync(tf, JSON.stringify(tuning));
const out = execFileSync(process.execPath, [join(HERE, 'relic_ev.mjs'), '--causal', '--relics', id, '--label', `variant_${label}`, '--tuningfile', tf, ...rest], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 << 20 });
console.log(out);
