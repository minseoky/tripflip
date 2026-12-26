// 밸런스 라운드 실행기 — 종족 6 × 도즈 0/5/10 × 시드 N 을 돌려 마크다운 표(승률·전투 길이·배드 트립·푸시·콜·피해)를 출력한다.
// 사용: node tools/bot/balance_rounds.mjs [--seeds 100] [--doses 0,5,10] [--species SP_a,SP_b]
import { createContent } from '../../src/shared/content.js';
import { loadRaw, runTable } from './autoplay.mjs';

const argv = process.argv.slice(2);
let seeds = 100;
let doses = [0, 5, 10];
let species = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--seeds') seeds = Number(argv[++i]);
  else if (argv[i] === '--doses') doses = argv[++i].split(',').map(Number);
  else if (argv[i] === '--species') species = argv[++i].split(',');
}
const content = createContent(loadRaw());
const KO = { SP_glim: '글림', SP_moog: '무그', SP_carapace: '카라파스', SP_zizi: '지지', SP_null: '눌', SP_echo: '에코' };
for (const dose of doses) {
  const { rows, extra, totalErrors, totalSoftlocks } = runTable(content, { seeds, dose, species });
  console.log(`\n### 도즈 ${dose} (시드 ${seeds}, 오류 ${totalErrors}, 소프트락 ${totalSoftlocks})`);
  console.log('| 종족 | 승률 | 평균 층 | 전투 턴 | 토스/턴 | 푸시/턴 | 배드 트립/토스 | 콜/턴 | 콜 적중 | 준 피해/턴 | 받은 피해/턴 | 사망 막(1/2/3/4) |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
  rows.forEach((r, i) => {
    const x = extra[i];
    console.log(`| ${KO[r.species] ?? r.species} | **${r.winRate}** | ${r.avgFloors} | ${r.avgBattleTurns} | ${r.tossPerTurn} | ${r.pushPerTurn} | ${r.bustPerToss} | ${x.callsPerTurn} | ${x.callHit} | ${x.dealtPerTurn} | ${x.takenPerTurn} | ${x.deathAct} |`);
  });
  const wins = rows.map((r) => Number.parseInt(r.winRate, 10));
  console.log(`격차(최대−최소): ${Math.max(...wins) - Math.min(...wins)}%p`);
}
