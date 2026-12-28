// FX27: 이벤트 선택지 수·문구 길이 목록(정렬). usage: node tools/fx27_events.mjs
import fs from 'node:fs';
const e = JSON.parse(fs.readFileSync(new URL('../data/v2/events.json', import.meta.url), 'utf8'));
const L = e.events || e;
const rows = L.map((x) => [x.id, x.choices.length, Math.max(...x.choices.map((c) => [...c.label].length)), Math.max(...x.choices.map((c) => (c.require ? 1 : 0)))]);
rows.sort((a, b) => a[2] - b[2]);
for (const r of rows) console.log(r.join('\t'));
