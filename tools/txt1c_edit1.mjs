import fs from 'fs';
// 결정 ③: 코드가 읽지 않는 flavor 배열 8개 삭제(reward.gold/skip/relic/item · badTrip · edge · victory · defeat)
const f = JSON.parse(fs.readFileSync('data/flavor.json', 'utf8'));
let n = 0;
for (const k of ['badTrip', 'edge', 'victory', 'defeat']) if (k in f) { delete f[k]; n++; }
for (const k of ['gold', 'skip', 'relic', 'item']) if (f.reward && k in f.reward) { delete f.reward[k]; n++; }
fs.writeFileSync('data/flavor.json', JSON.stringify(f, null, 2) + '\n');
console.log('삭제한 배열', n, Object.keys(f), Object.keys(f.reward));
