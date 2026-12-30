// FX76: 결정 표 ↔ 조정 전 감사(out/fx76/audit_before.json)의 비정상 코인 비교
import fs from 'node:fs';
import { DECISIONS } from './decisions.mjs';
const before = JSON.parse(fs.readFileSync('out/fx76/audit_before.json', 'utf8'));
const bad = new Set(before.filter((r) => r.cls === 'loss' || r.cls === 'conflict').map((r) => r.id));
const dec = new Set(Object.keys(DECISIONS));
console.log('표에만:', [...dec].filter((x) => !bad.has(x)).map((x) => `${x}(${before.find((r) => r.id === x)?.cls})`).join(' ') || '-');
console.log('감사에만:', [...bad].filter((x) => !dec.has(x)).join(' ') || '-');
