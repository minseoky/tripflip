// FX46: 보스 이름·고유 사건을 말하는 플레이어 대면 문구 전수 나열(경로: 문자열)
import fs from 'node:fs';
const BOSS = /크루피에|달나방|신기루|쌍둥이|모래시계|주교|404|성가대|정전기|[1-4]막 (보스|지배인)/;
const files = ['data/flavor.json', ...fs.readdirSync('data/v2').filter((f) => f.endsWith('.json')).map((f) => `data/v2/${f}`)];
const skip = /bosses\.json|enemies\.json|spec|manual|glossary/;
function walk(o, p, out) {
  if (typeof o === 'string') { if (BOSS.test(o)) out.push([p, o]); return; }
  if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${p}[${i}]`, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${p}.${k}`, out);
}
for (const f of files) {
  if (skip.test(f) && !process.argv.includes('--all')) continue;
  const out = [];
  walk(JSON.parse(fs.readFileSync(f, 'utf8')), f, out);
  for (const [p, s] of out) console.log(`${p}: ${s}`);
}
