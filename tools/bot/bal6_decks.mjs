// BAL6 S7: 대표 덱 16(F4 12 + F5 4)의 원본·55~70% 재구성 덱 파일을 만들고 주 태그 점유율을 표로 낸다.
// 사용: node tools/bot/bal6_decks.mjs  → out/bal6/decks_orig.json · decks_recomp.json · decks_share.md
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadRawV2, buildContent } from './depth_audit_v2.mjs';
import { tagShare } from '../../src/shared/v2/jobbias.js';

const raw = loadRawV2();
const C = buildContent(null);
const orig = [...raw.coin_pool_spec.decks, ...raw.curse_spec.decks];
const spec = JSON.parse(readFileSync('data/v2/job_spec.json', 'utf8')).decks;
const recomp = orig.map((d) => {
  const s = spec.find((x) => x.name === d.name);
  return { ...d, coins: s?.after?.coins ?? d.coins };
});
mkdirSync('out/bal6', { recursive: true });
writeFileSync('out/bal6/decks_orig.json', JSON.stringify(orig));
writeFileSync('out/bal6/decks_recomp.json', JSON.stringify(recomp));
const top = (coins) => Object.entries(tagShare(C, coins)).sort((a, b) => b[1] - a[1])[0];
const rows = ['| # | 덱 | 원본 주 태그 점유율(1위) | 재구성 | 55~70% |', '|---|---|---|---|---|'];
let inR = 0;
orig.forEach((d, i) => {
  const [ta, sa] = top(d.coins);
  const [tb, sb] = top(recomp[i].coins);
  const ok = sb >= 0.55 - 1e-9 && sb <= 0.7 + 1e-9;
  if (ok) inR += 1;
  rows.push(`| ${i + 1} | ${d.name} | ${sa.toFixed(3)} (${ta}) | ${sb.toFixed(3)} (${tb}) | ${ok ? '✅' : '—'} |`);
});
rows.push('', `재구성 55~70% 안: ${inR}/16`);
writeFileSync('out/bal6/decks_share.md', rows.join('\n') + '\n');
console.log(rows.join('\n'));
