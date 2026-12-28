// FX33 일회용: migrate.js 의 condText~faceText 블록을 tools/fx33_block.txt 로 교체(멱등: 이미 교체됐으면 건너뜀)
import fs from 'node:fs';
const P = 'src/shared/v2/migrate.js';
const src = fs.readFileSync(P, 'utf8');
if (src.includes('function effectSegs(')) { console.log('이미 적용됨'); process.exit(0); }
const a = src.indexOf('function condText(c) {');
const b = src.indexOf('// ---------------------------------------------------------------- 효과·조건 변환(§14.1)');
if (a < 0 || b < 0) throw new Error('블록 위치를 못 찾음');
fs.writeFileSync(P, `${src.slice(0, a)}${fs.readFileSync('tools/fx33_block.txt', 'utf8')}\n${src.slice(b)}`);
console.log('교체 완료');
