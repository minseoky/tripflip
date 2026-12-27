import fs from 'node:fs';
const f = 'src/client/explain/concepts.js';
let s = fs.readFileSync(f, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
rep("서비스 4종(코인 제거·면 강화·합성·리포지)을 받는 곳이야.", "서비스 2종(코인 제거·면 강화)을 받는 곳이야.");
rep("rule: '회복·강화·합성 중 딱 하나만 고르는 쉼터야.'", "rule: '회복·강화 중 딱 하나만 고르는 쉼터야.'");
fs.writeFileSync(f, s);
