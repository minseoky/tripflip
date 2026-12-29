// FX58: 소모품 설명을 해요체 한 종으로 통일(의미 불변). 멱등 — 이미 바뀐 문구는 건드리지 않는다.
import fs from 'node:fs';

export const MAP = {
  '식히기 3.': '식히기로 열기를 3 낮춰요.',
  '식히기 2.': '식히기로 열기를 2 낮춰요.',
  '축복 2.': '축복 2를 얻어요.',
  '축복 3.': '축복 3을 얻어요.',
  '판 위 코인 1장을 뒤집는다.': '판 위 코인 1장을 뒤집어요.',
  '뽑기 2.': '코인 2장을 뽑아요.',
  '체력 15 회복.': '체력 15를 회복해요.',
  '방어 12.': '방어 12를 얻어요.',
  '열기 +3.': '열기를 3 올려요.',
  '판의 마지막 코인을 복제한다.': '판 위의 마지막 코인을 복제해요.',
  '나쁜 상태 전부 제거.': '나쁜 상태를 전부 없애요.',
  '모든 적에게 피해 10.': '모든 적에게 피해 10을 줘요.',
};

const FILE = 'data/v2/items.json';
const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
let n = 0;
for (const it of raw.items) if (MAP[it.text]) { it.text = MAP[it.text]; n++; }
const left = raw.items.filter((it) => !/(요|\.)$/.test(it.text) || /다\.$/.test(it.text));
if (n) fs.writeFileSync(FILE, `${JSON.stringify(raw, null, 2)}\n`);
console.log(`${n}개 변경, 남은 평서체 ${left.length}`, left.map((i) => i.text));
