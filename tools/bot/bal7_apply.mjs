// BAL7: 채택 변형(v2c)을 data/v2/tuning.json 에 반영한다(멱등). 사전 조건: node tools/bot/bal7_variants.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const t = JSON.parse(readFileSync('data/v2/tuning.json', 'utf8'));
const v = JSON.parse(readFileSync('out/bal7/tun_v2c.json', 'utf8'));
t.constants.MULT_PCT = v.constants.MULT_PCT;
t.constants.BUST_PCT = v.constants.BUST_PCT;
t.actHpPct = v.actHpPct;
if (!t._note.includes('BAL7')) t._note += ' BAL7: 열기 4~8 배수 상향·터짐 완화·막 체력 97/106/120.';
writeFileSync('data/v2/tuning.json', JSON.stringify(t, null, 2) + '\n');
