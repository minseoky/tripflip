// VER1: 확인 사항 수치 일괄 출력(키워드 개수·HINT_BITS·잭팟 0 코인·tuning 롤백 영향).
import fs from 'node:fs';
const j = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const kw = j('data/v2/keywords.json');
const list = Array.isArray(kw) ? kw : (kw.keywords || Object.values(kw).find(Array.isArray) || Object.entries(kw));
console.log('keywords.json 항목 수:', Array.isArray(list) ? list.length : '?', Array.isArray(kw) ? '' : `(최상위 키: ${Object.keys(kw).slice(0, 6).join(',')})`);
const coins = j('data/v2/coins.json');
const cs = Array.isArray(coins) ? coins : (coins.coins || Object.values(coins));
console.log('jackpot 0 코인:', cs.filter((c) => c.jackpot === 0).map((c) => c.id).join(', '));
const tun = j('data/v2/tuning.json');
console.log('tuning 최상위 키:', Object.keys(tun).join(', '));
const patches = (tun.patch || tun.patches || []);
console.log('tuning patch 수:', patches.length, '· file별:', JSON.stringify(patches.reduce((a, p) => { a[p.file] = (a[p.file] || 0) + 1; return a; }, {})));
const sp = j('data/v2/species.json');
const sl = Array.isArray(sp) ? sp : (sp.species || Object.values(sp));
console.log('species 키:', [...new Set(sl.flatMap((s) => Object.keys(s)))].join(', '));
