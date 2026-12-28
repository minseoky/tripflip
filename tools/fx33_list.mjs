// FX33 조사: 조건/소멸/복제 등 범위가 있는 면 문구 전수 목록
import fs from 'fs';
const d = JSON.parse(fs.readFileSync('data/v2/coins.json', 'utf8'));
const arr = d.coins || d;
const re = new RegExp(process.argv[2] || ' / |소멸|복제|제거|: ');
for (const c of arr) {
  for (const F of ['H', 'T']) {
    for (const k of [null, 'up']) {
      const f = k ? c.up && c.up[F] : c.faces[F];
      if (!f || !f.text) continue;
      if (re.test(f.text)) console.log(c.id, F, k || '', '|', f.text);
    }
  }
}
