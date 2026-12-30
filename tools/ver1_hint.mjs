// VER1: HINT_BITS 사용량·남은 비트, 키워드 내장 복사본 개수.
import { HINT_BITS } from '../src/client/explain/schedule.js';
console.log('HINT_BITS 사용', HINT_BITS.length, '/ 64 → 남은 비트', 64 - HINT_BITS.length);
const kw = await import('../src/shared/v2/keywords.js');
const names = Object.keys(kw).filter((k) => /keyword/i.test(k));
console.log('keywords.js export:', names.join(', '));
for (const n of names) { const v = kw[n]; if (Array.isArray(v)) console.log(n, v.length); else if (v && typeof v === 'object') console.log(n, Object.keys(v).length); }
