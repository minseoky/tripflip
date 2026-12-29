// UIQ2: data/v2/act_palette.json → src/client/gfx/actpalette_data.js (브라우저는 JSON import 가 불안정해 JS 로 복사해 둔다).
// usage: node tools/uiq2_gen_palette.mjs [--check]   (--check: 동기화 검사만, 다르면 종료코드 1)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'data/v2/act_palette.json');
const dst = path.join(root, 'src/client/gfx/actpalette_data.js');
const json = JSON.parse(fs.readFileSync(src, 'utf8'));
const body = `// 생성 파일 — 고치지 말 것. 원본: data/v2/act_palette.json (node tools/uiq2_gen_palette.mjs 로 다시 만든다).\nexport const ACT_PALETTE_DATA = ${JSON.stringify(json)};\n`;
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(dst) ? fs.readFileSync(dst, 'utf8') : '';
  if (cur !== body) { console.error('actpalette_data.js 가 act_palette.json 과 다릅니다 — node tools/uiq2_gen_palette.mjs'); process.exit(1); }
  console.log('in sync');
} else {
  fs.writeFileSync(dst, body);
  console.log('wrote', path.relative(root, dst));
}
