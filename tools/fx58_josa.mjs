// FX58: 플레이어에게 보이는 v2 문구의 "수 + 공백 + 조사"(체력 7 을 → 체력 7을)를 고친다. 멱등. `🔥1 이 코인`(지시어)은 건드리지 않는다.
// usage: node tools/fx58_josa.mjs [--check]   (--check: 고칠 곳이 있으면 목록을 찍고 종료코드 1)
import fs from 'node:fs';

export const FILES = [
  'data/v2/enemies.json', 'data/v2/bosses.json', 'data/v2/relics.json', 'data/v2/achievements.json', 'data/v2/keywords.json',
  'data/v2/species.json', 'data/v2/text_resolved.json', 'data/v2/events.json', 'data/v2/items.json', 'data/v2/coins.json',
  'src/client/species_passives.js', 'src/client/runscreens/hud.js', 'src/client/battle/v2/bustresult.js', 'src/shared/v2/keywords.js',
];
const RX = /(?<!🔥)(\d) ([을를이가은는의일로와과만라]|에서|으로)(?=[ .,)·"'`]|$)/gu;
const RX_FLAME = /🔥\d 이 코인/u;

export function fixLine(line) {
  if (/^\s*(\/\/|\*|\/\*)/.test(line)) return line; // 주석은 플레이어 문구가 아니다
  return line.replace(RX, (m, d, j, off, s) => (RX_FLAME.test(s.slice(Math.max(0, off - 3), off + 8)) && j === '이' && s.startsWith(' 코인', off + m.length) ? m : `${d}${j}`)).replace(/(\d) 씩 /gu, '$1씩 ');
}

if (process.argv[1] && process.argv[1].endsWith('fx58_josa.mjs')) {
  const check = process.argv.includes('--check');
  let n = 0;
  for (const f of FILES) {
    if (!fs.existsSync(f)) continue;
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    const out = lines.map((l, i) => {
      const r = fixLine(l);
      if (r !== l) { n++; console.log(`${f}:${i + 1}: ${l.trim().slice(0, 90)}  →  ${r.trim().slice(0, 90)}`); }
      return r;
    });
    if (!check) { const t = out.join('\n'); if (f.endsWith('.json')) JSON.parse(t); fs.writeFileSync(f, t); }
  }
  console.log(`${n}줄`);
  if (check && n) process.exit(1);
}
