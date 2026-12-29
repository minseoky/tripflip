// FX45: 면 문구에 특정 문자열이 있는 코인 id 목록. usage: node tools/fx45_consume_ids.mjs [문자열=(소진)]
import { readFileSync } from 'node:fs';
const d = JSON.parse(readFileSync(new URL('../data/v2/coins.json', import.meta.url)));
const list = Array.isArray(d) ? d : d.coins;
const needle = process.argv[2] || '(소진)';
console.log(list.filter((c) => JSON.stringify(c).includes(needle)).map((c) => c.id).join(' '));
