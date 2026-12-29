// FX56: data/v2/events.json 이 JSON.stringify(…, null, 2) + 개행 으로 왕복되는지 확인(refs 주입 도구가 서식을 안 바꾸는지).
import fs from 'node:fs';
const p = new URL('../data/v2/events.json', import.meta.url);
const raw = fs.readFileSync(p, 'utf8');
console.log(JSON.stringify(JSON.parse(raw), null, 2) + '\n' === raw ? 'ROUNDTRIP_OK' : (JSON.stringify(JSON.parse(raw), null, 2) === raw ? 'ROUNDTRIP_OK_NO_NEWLINE' : 'ROUNDTRIP_DIFF'));
