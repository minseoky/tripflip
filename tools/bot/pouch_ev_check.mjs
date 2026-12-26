// 시작 주머니 EV 검사(test/data/real_content.test.js 의 정적 포인트 모델과 동일) — 데이터를 고치기 전에 허용 범위를 확인한다.
// 사용: node tools/bot/pouch_ev_check.mjs
import { readFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}`, import.meta.url), 'utf8'));
const coins = read('coins.json').coins;
const species = read('species.json').species;
const coinById = new Map(coins.map((c) => [c.id, c]));
const ST_PTS = { blessed: 1.2, chill: 1.5, hype: 1, weak: 2, vulnerable: 2.5, marked: 1.5, spikes: 1.2, strength: 3, dexterity: 2.5, regen: 0.8, frail: 2, dazed: -2, jinx: -1.2, stun: 4 };
function effPts(list) {
  let s = 0;
  for (const e of list ?? []) {
    const n = e.n ?? 0;
    switch (e.op) {
      case 'damage': s += n * (e.times ?? 1) * (e.target === 'allEnemies' ? 1.5 : 1); break;
      case 'block': s += n * 0.7; break;
      case 'heal': s += n; break;
      case 'draw': s += 2 * n; break;
      case 'mojo': s += 3 * n; break;
      case 'luck': s += 0.12 * n; break;
      case 'foresee': case 'calls': s += 0.8 * n; break;
      case 'trip': s -= 0.8 * n; break;
      case 'loseHp': s -= n; break;
      case 'apply': s += e.status === 'melt' ? (n * (n + 1)) / 2 : (ST_PTS[e.status] ?? 1) * n; break;
      case 'flip': s += 2; break;
      case 'retoss': s += 1.5; break;
      case 'clone': s += 3.5 * (e.n ?? 1); break;
      case 'vision': s += 4; break;
      case 'if': s += (effPts(e.then) + effPts(e.else)) / 2; break;
      case 'repeat': s += n * effPts(e.effects); break;
      default: break;
    }
  }
  return s;
}
const facePts = (f) => (f ? effPts(f.instant) + effPts(f.payout) : 0);
function coinEv(c, luck) {
  const pE = (c.edge ?? 2) / 100;
  const pH = Math.min(95, Math.max(5, c.heads + luck)) / 100;
  const e = c.faces.E ? facePts(c.faces.E) : facePts(c.faces.H) + facePts(c.faces.T);
  return pE * e + (1 - pE) * (pH * facePts(c.faces.H) + (1 - pH) * facePts(c.faces.T));
}
const rows = species.map((s) => {
  const luck = s.modifiers?.luckBase ?? 0;
  const per = s.pouch.map((p) => ({ id: p.id, ev: coinEv(coinById.get(p.id), luck) * p.count, one: coinEv(coinById.get(p.id), luck) }));
  const total = per.reduce((a, x) => a + x.ev, 0);
  const own = per.filter((x) => !x.id.startsWith('BAS_')).reduce((a, x) => a + x.ev, 0);
  const cost = s.pouch.reduce((n, p) => n + coinById.get(p.id).cost * p.count, 0);
  const maxOne = Math.max(...per.filter((x) => !x.id.startsWith('BAS_')).map((x) => x.one));
  return { id: s.id, hp: s.maxHp, luck, total, own, cost, maxOnePct: (maxOne / total) * 100, per };
});
const meanT = rows.reduce((a, r) => a + r.total, 0) / rows.length;
const meanO = rows.reduce((a, r) => a + r.own, 0) / rows.length;
console.log(`평균 총 ${meanT.toFixed(2)} (허용 ${(meanT * 0.8).toFixed(1)}~${(meanT * 1.2).toFixed(1)}, 최대/최소 ≤1.35) · 평균 종족4종 ${meanO.toFixed(2)} (허용 ${(meanO * 0.65).toFixed(1)}~${(meanO * 1.35).toFixed(1)})`);
for (const r of rows) {
  const flag = [];
  if (Math.abs(r.total - meanT) / meanT > 0.2) flag.push('총EV');
  if (Math.abs(r.own - meanO) / meanO > 0.35) flag.push('종족EV');
  if (r.maxOnePct > 30) flag.push('단일30%');
  if (r.cost < 8 || r.cost > 10) flag.push('비용');
  console.log(`${r.id.padEnd(12)} hp${r.hp} luck${String(r.luck).padStart(3)} 총 ${r.total.toFixed(2)} 종족 ${r.own.toFixed(2)} 비용 ${r.cost} 최대단일 ${r.maxOnePct.toFixed(0)}% ${flag.length ? '!! ' + flag.join(',') : 'ok'}`);
  console.log('   ' + r.per.filter((x) => !x.id.startsWith('BAS_')).map((x) => `${x.id}=${x.one.toFixed(1)}`).join(' '));
}
const vals = rows.map((r) => r.total);
console.log(`최대/최소 = ${(Math.max(...vals) / Math.min(...vals)).toFixed(3)}`);
