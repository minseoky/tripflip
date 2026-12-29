// CUR1: cur1_apply.mjs 가 못 잡는 표시 문자열(단독 "별빛"·첫 설명)을 고친다. 멱등.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const EDITS = [
  ['src/client/meta/model.js', "['gold', '별빛']", "['gold', '칩']"],
  ['src/client/scenes/hub.js', '`별빛 ${summary.gold}`', '`칩 ${summary.gold}`'],
  ['src/client/scenes/codex.js', '소모품 · 별빛 ${r.price}', '소모품 · 칩 ${r.price}'],
  ['src/client/tutorial/battle_rects.js', '별빛(골드)', '칩(골드)'],
  ['src/client/battle/hud.js', '방어·별빛·유물', '방어·칩·유물'],
];
for (const [f, a, b] of EDITS) {
  const p = path.join(ROOT, f);
  const s = fs.readFileSync(p, 'utf8');
  if (!s.includes(a)) { console.log('skip', f); continue; }
  fs.writeFileSync(p, s.split(a).join(b));
  console.log('ok', f);
}
