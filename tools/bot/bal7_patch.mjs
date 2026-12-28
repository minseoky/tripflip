// 일회성: depth_audit_v2.mjs 에 BAL7 정책 S/M/R·계측을 넣는다(멱등).
import { readFileSync, writeFileSync } from 'node:fs';
const f = 'tools/bot/depth_audit_v2.mjs';
let s = readFileSync(f, 'utf8');
if (s.includes('BAL7')) { console.log('already'); process.exit(0); }
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing ' + a.slice(0, 40)); s = s.replace(a, () => b); };
rep(`    d(b, rng) {
      if (b.pending !== null) return legal(b)[0];
      const opts = evaluate`, `    // BAL7: 안전 고착 점검 — c 와 같은 안전 우선 토스, 정산 열기 임계만 다르다(S 3 · M 5 · R 7)
    S: (b) => stopAt(b, 3),
    M: (b) => stopAt(b, 5),
    R: (b) => stopAt(b, 7),
    d(b, rng) {
      if (b.pending !== null) return legal(b)[0];
      const opts = evaluate`);
rep(`  const policies = {
    a(b, rng) {`, `  const stopAt = (b, heat) => {
    if (b.pending !== null) return legal(b)[0];
    const tosses = tossOptions(b);
    if (!tosses.length) return { type: 'cashout' };
    if (b.table.length > 0) {
      if (b.player.heat >= heat) return { type: 'cashout' };
      if (B.cashoutPreview(content, b).lethal) return { type: 'cashout' };
    }
    const cands = tosses.map((a) => ({ a, h: expHeat(b, a), sc: coinStatic(content, handCoin(b, a)) }));
    cands.sort((x, y) => x.h - y.h || y.sc - x.sc);
    return cands[0].a;
  };
  const policies = {
    a(b, rng) {`);
rep(`if (b.table.length > 0) { st.cashouts += 1; st.cashHeatSum += b.player.heat; }`, `if (b.table.length > 0) { st.cashouts += 1; st.cashHeatSum += b.player.heat; (st.cashHist ??= {})[Math.min(10, b.player.heat)] = ((st.cashHist ?? {})[Math.min(10, b.player.heat)] ?? 0) + 1; }`);
rep(`info = { bustMax: o ? o.bustMax : 0, pre: tvSum(b) };`, `info = { bustMax: o ? o.bustMax : 0, pre: tvSum(b), heat: b.player.heat };`);
rep(`      if (evs.some((e) => e.t === 'bust')) st.busts += 1;
      else if (`, `      { // BAL7: 토스 직전 열기 구간별 토스·터짐·이득(정산 가치 증가)·손실(터짐 직전 정산 가치)
        const hk = info.heat >= 7 ? '7+' : info.heat >= 4 ? '4-6' : '0-3';
        const hs = ((st.heatBand ??= {})[hk] ??= { n: 0, bust: 0, gain: 0, lost: 0 });
        hs.n += 1;
        if (evs.some((e) => e.t === 'bust')) { hs.bust += 1; hs.lost += info.pre; } else if (res.run.battle) hs.gain += Math.max(0, tvSum(res.run.battle) - info.pre);
      }
      if (evs.some((e) => e.t === 'bust')) st.busts += 1;
      else if (`);
rep(`if (curKind === 'boss') st.bossTry[curAct] += 1; }`, `if (curKind === 'boss') st.bossTry[curAct] += 1; hp0 = res.run.hp; }`);
rep(`        st.battles += 1;
        if (e.outcome`, `        st.battles += 1;
        st.hpLoss = (st.hpLoss ?? 0) + Math.max(0, hp0 - res.run.hp); // BAL7: 전투별 체력 손실
        if (e.outcome`);
rep(`  let curAct = 1;`, `  let curAct = 1;
  let hp0 = 0;`);
rep(`    cashHeat: st.cashouts ? st.cashHeatSum / st.cashouts : NaN,`, `    cashHeat: st.cashouts ? st.cashHeatSum / st.cashouts : NaN,
    hpLossPerBattle: (st.hpLoss ?? 0) / Math.max(1, st.battles),`);
writeFileSync(f, s);
console.log('ok');
