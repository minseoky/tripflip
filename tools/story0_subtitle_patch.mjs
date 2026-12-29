// STORY0 일회용: v2 종족 부제에서 "외계인" 라벨을 뺀다(형태의 기억 — 종족은 별개 외계 종족이 아니라 주인공이 갖게 된 몸). 멱등.
import fs from 'node:fs';
const p = 'data/v2/species.json';
let s = fs.readFileSync(p, 'utf8');
const rep = {
  '별눈 외계인 · 확률 조작형': '별눈 · 확률 조작형',
  '버섯 외계인 · 탐욕형': '버섯 모자 · 탐욕형',
  '갑각 외계인 · 방어·반격형': '갑각 · 방어·반격형',
  '전기 뱀장어 외계인 · 연속형': '전기 뱀장어 · 연속형',
  '그림자 외계인 · 뒷면 특화': '그림자 · 뒷면 특화',
  '쌍둥이 젤리 외계인 · 복제형': '쌍둥이 젤리 · 복제형',
};
let n = 0;
for (const [a, b] of Object.entries(rep)) { if (s.includes(a)) { s = s.replace(a, b); n += 1; } else if (!s.includes(b)) throw new Error(`missing: ${a}`); }
fs.writeFileSync(p, s);
console.log('replaced', n);
