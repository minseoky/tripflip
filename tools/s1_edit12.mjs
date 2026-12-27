import fs from 'node:fs';
let s = fs.readFileSync('src/client/scenes/battle.js', 'utf8');
const a = "const line = `${view.name}  ·  ${mode}  ·  ${odds}`;";
if (!s.includes(a)) throw new Error('missing');
s = s.replace(a, () => "const line = info.ok ? `${view.name}  ·  ${mode}  ·  ${odds}` : mode; // S1: 던질 수 없을 땐 이유+해결 한 줄만");
fs.writeFileSync('src/client/scenes/battle.js', s);
