// FX45: 데이터 문구 중 "앞면(" / "뒷면(" 류가 들어간 코인 id·문구. usage: node tools/fx45_forbid_list.mjs
import { readFileSync } from 'node:fs';
const d = JSON.parse(readFileSync(new URL('../data/v2/coins.json', import.meta.url)));
const list = Array.isArray(d) ? d : d.coins;
const re = /(앞|뒷)면\s*\(|\((해|달)\)/;
for (const c of list) {
  const s = JSON.stringify(c);
  const m = s.match(/"[^"]*(앞|뒷)면\s*\([^"]*"/);
  if (m) console.log(c.id, m[0].slice(0, 140));
  if (re.test(s) && !m) console.log(c.id, 'other');
}
