// BAL11: tuning.json 복사본에 constants 덮어쓰기 — 사용: node tools/bal11_variant.mjs <출력> '{"ENEMY_DMG_PCT":115}'
import { readFileSync, writeFileSync } from 'node:fs';
const [out, over] = process.argv.slice(2);
const t = JSON.parse(readFileSync('data/v2/tuning.json', 'utf8'));
t.constants = { ...t.constants, ...JSON.parse(over) };
writeFileSync(out, JSON.stringify(t, null, 2));
