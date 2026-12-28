// BAL7: 현행 tuning.json 에 열기 곡선 변형을 얹은 tuningfile 을 out/bal7/tun_<이름>.json 으로 쓴다.
// 사용: node tools/bot/bal7_variants.mjs   (그 뒤 bal7_run.sh <이름> S,M,R,d 30 --tuningfile out/bal7/tun_<이름>.json)
import { readFileSync, writeFileSync } from 'node:fs';
const base = JSON.parse(readFileSync('data/v2/tuning.json', 'utf8'));
const V = {
  // 중간 열기(4~7) 배수만 상향
  v1: { constants: { MULT_PCT: [100, 110, 120, 140, 175, 210, 245, 270, 290, 310, 330] } },
  // v1 + 중간 열기 터짐 확률 완화
  v2: { constants: { MULT_PCT: [100, 110, 120, 140, 175, 210, 245, 270, 290, 310, 330], BUST_PCT: [0, 2, 5, 10, 16, 26, 38, 52, 66, 82, 95] } },
  // 터짐만 완화
  v3: { constants: { BUST_PCT: [0, 2, 5, 10, 15, 24, 34, 46, 62, 80, 95] } },
};
for (const [name, v] of Object.entries(V)) {
  const t = structuredClone(base);
  t.constants = { ...t.constants, ...v.constants };
  writeFileSync(`out/bal7/tun_${name}.json`, JSON.stringify(t, null, 1));
}
// v2b: v2 + 적 체력 보정(d 클리어율이 오르는 만큼 되돌림)
const t2 = JSON.parse(readFileSync('out/bal7/tun_v2.json', 'utf8'));
t2.actHpPct = { 1: 90, 2: 97, 3: 109 };
writeFileSync('out/bal7/tun_v2b.json', JSON.stringify(t2, null, 1));
// v2c: v2 + 적 체력 크게 보정 / v2m: 배수 완만(v2 의 절반 폭) + 체력 보정
const t3 = JSON.parse(readFileSync('out/bal7/tun_v2.json', 'utf8'));
t3.actHpPct = { 1: 97, 2: 106, 3: 120 };
writeFileSync('out/bal7/tun_v2c.json', JSON.stringify(t3, null, 1));
const t4 = JSON.parse(readFileSync('out/bal7/tun_v2.json', 'utf8'));
t4.constants.MULT_PCT = [100, 110, 120, 140, 165, 190, 220, 245, 265, 285, 300];
t4.actHpPct = { 1: 93, 2: 100, 3: 112 };
writeFileSync('out/bal7/tun_v2m.json', JSON.stringify(t4, null, 1));
console.log(Object.keys(V).join(' '), 'v2b v2c v2m');
