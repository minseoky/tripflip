#!/usr/bin/env node
// C1 밸런스 봇 — data/coins.json · data/species.json 을 읽어
//  (A) 코인 90 개별 기대값 표(1회 토스, 행운 −20/0/+20, 비용별 중앙값 대비 편차)
//  (B) 종족 6 시작 주머니 몬테카를로(2턴, 단순 탐욕 정책) — 종족 EV 비교
// 실행: node tools/bot/pouch_sim.mjs [--episodes 20000] [--md]   (의존성 0, 시드 고정)
// 수식은 RULES §6·§7·§8·§9 를 따르되, 상태이상·드로우·행운 같은 비수치 효과는 "포인트" 로 환산한다(아래 POINTS).
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
// COINS_PATH 환경변수로 다른 코인 파일을 넣어 밸런스 변형을 실험할 수 있다.
const coins = JSON.parse(readFileSync(process.env.COINS_PATH ?? resolve(ROOT, 'data/coins.json'), 'utf8')).coins;
const species = JSON.parse(readFileSync(resolve(ROOT, 'data/species.json'), 'utf8')).species;
const byId = Object.fromEntries(coins.map((c) => [c.id, c]));
const args = process.argv.slice(2);
const EPISODES = Number(args[args.indexOf('--episodes') + 1]) || 20000;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 비수치 효과의 환산 포인트(피해 1 = 1.0). 밸런스 메모에 명시.
const POINTS = {
  block: 0.7, heal: 1.0, draw: 2.0, mojo: 3.0, foresee: 0.8, calls: 0.8, luckPer5: 0.6,
  blessed: 1.2, chill: 1.5, hype: 1.0, tripMinus: 0.8, tripPlus: -0.8, dazedSelf: -2.0, jinxSelf: -1.2,
  weak: 2.0, vulnerable: 2.5, melt: (n) => (n * (n + 1)) / 2, marked: 1.5, spikes: 1.2, regen: (n) => (n * (n + 1)) / 2 * 0.8,
  stun: 6, strength: 3, dexterity: 2.5, cleanse: 3, flip: 2.0, retoss: 1.5, clonePer: 3.5, vision: 4,
};

// ---------- 면 효과 해석(공통) ----------
// ctx: { trip, streak, streakAt, tableCount, headsOnTable, tailsOnTable, block, mojo, luck, pattern, strength }
function scaleVal(n, s, ctx) {
  if (!s) return n;
  const src = ctx[s.by] ?? 0;
  return clamp(n + Math.floor((src * (s.mul ?? 1)) / (s.div ?? 1)), s.min ?? 0, s.max ?? 999);
}
function condOk(c, ctx) {
  if (c.pattern) return ctx.pattern.endsWith(c.pattern);
  if (c.all) return c.all.every((x) => condOk(x, ctx));
  if (c.any) return c.any.some((x) => condOk(x, ctx));
  if (c.not) return !condOk(c.not, ctx);
  const v = ctx[c.var] ?? 0;
  switch (c.op) { case '<': return v < c.value; case '<=': return v <= c.value; case '==': return v === c.value; case '>=': return v >= c.value; case '>': return v > c.value; case '!=': return v !== c.value; }
  return false;
}
// payout 해석 → { dmg, block, heal, pts } (트립·콜 배수는 호출자가 dmg 에 적용; bonus 는 첫 damage/block/heal 에)
function resolvePayout(list, ctx, out, first = { done: false }, mult = 10, callMul = false) {
  for (const e of list) {
    if (e.op === 'if') { resolvePayout(condOk(e.cond, ctx) ? e.then : (e.else ?? []), ctx, out, first, mult, callMul); continue; }
    if (e.op === 'repeat') { for (let i = 0; i < e.n; i++) resolvePayout(e.effects, ctx, out, first, mult, callMul); continue; }
    if (e.op === 'damage' || e.op === 'block' || e.op === 'heal') {
      let n = scaleVal(e.n, e.scale, ctx);
      if (!first.done) { n += ctx.bonus ?? 0; first.done = true; }
      if (callMul) n = Math.floor((n * 3) / 2);
      if (e.op === 'damage') {
        let times = e.times ?? 1;
        if (e.timesScale) times += Math.floor(((ctx[e.timesScale.by] ?? 0) * (e.timesScale.mul ?? 1)) / (e.timesScale.div ?? 1));
        const per = Math.floor(((n + (ctx.strength ?? 0)) * mult) / 10);
        const targets = e.target === 'allEnemies' ? ctx.enemyCount ?? 1 : 1;
        out.dmg += per * times * targets;
        if (e.target === 'allEnemies') out.aoe = true;
      } else if (e.op === 'block') { out.block += n; ctx.block = (ctx.block ?? 0) + n; }
      else out.heal += n;
      continue;
    }
    if (e.op === 'apply') {
      const targets = e.target === 'allEnemies' ? ctx.enemyCount ?? 1 : 1;
      const p = POINTS[e.status];
      if (e.status === 'dazed') out.pts += POINTS.dazedSelf * e.n;
      else if (e.status === 'jinx') out.pts += POINTS.jinxSelf * e.n;
      else if (typeof p === 'function') out.pts += p(e.n) * targets;
      else if (typeof p === 'number') out.pts += p * e.n * targets;
      continue;
    }
    if (e.op === 'cleanse') out.pts += POINTS.cleanse;
  }
  return out;
}
// instant 해석(포인트 환산 + 실제 상태 변화는 콜백으로)
function resolveInstant(list, ctx, out, hooks = {}) {
  for (const e of list) {
    switch (e.op) {
      case 'if': resolveInstant(condOk(e.cond, ctx) ? e.then : (e.else ?? []), ctx, out, hooks); break;
      case 'draw': out.pts += POINTS.draw * e.n; hooks.draw?.(e.n); break;
      case 'mojo': out.pts += POINTS.mojo * e.n; hooks.mojo?.(e.n); break;
      case 'luck': out.pts += (POINTS.luckPer5 * Math.abs(e.n)) / 5 * (hooks.luckSign ?? 1) * Math.sign(e.n); hooks.luck?.(e.n); break;
      case 'trip': out.pts += e.n < 0 ? POINTS.tripMinus * -e.n : POINTS.tripPlus * e.n; hooks.trip?.(e.n); break;
      case 'calls': out.pts += POINTS.calls * e.n; hooks.calls?.(e.n); break;
      case 'foresee': out.pts += POINTS.foresee * e.n; break;
      case 'flip': out.pts += POINTS.flip; hooks.flip?.(e.target); break;
      case 'retoss': out.pts += POINTS.retoss; hooks.retoss?.(e.target); break;
      case 'clone': out.pts += POINTS.clonePer * (e.n ?? 1); hooks.clone?.(e.target, e.n ?? 1); break;
      case 'apply': {
        if (e.status === 'dazed') out.pts += POINTS.dazedSelf * e.n;
        else if (e.status === 'jinx') out.pts += POINTS.jinxSelf * e.n;
        else { const p = POINTS[e.status]; out.pts += typeof p === 'function' ? p(e.n) : (p ?? 0) * e.n; }
        hooks.apply?.(e.status, e.n); break;
      }
      case 'vision': out.pts += POINTS.vision; break;
      case 'cleanse': out.pts += POINTS.cleanse; break;
      default: break;
    }
  }
  return out;
}
function faceValue(c, face, ctx, up = false) {
  const base = c.faces[face];
  if (!base) { // 기본 가장자리 = 양면 동시
    return ['H', 'T'].reduce((acc, f) => { const v = faceValue(c, f, { ...ctx }, up); acc.dmg += v.dmg; acc.block += v.block; acc.heal += v.heal; acc.pts += v.pts; return acc; },
      { dmg: 0, block: 0, heal: 0, pts: 0 });
  }
  const u = (up && c.up && c.up[face]) || null;
  const def = { instant: (u ? u.instant ?? base.instant : base.instant) ?? [], payout: (u ? u.payout ?? base.payout : base.payout) ?? [] };
  const out = { dmg: 0, block: 0, heal: 0, pts: 0 };
  resolveInstant(def.instant, ctx, out);
  resolvePayout(def.payout, { ...ctx }, out, { done: false }, 10 + (ctx.trip ?? 0));
  return out;
}

// ---------- (A) 코인별 기대값 ----------
function pHeads(heads, luck) { return clamp(heads + luck, 5, 95); }
function faceProbs(c, luck) { const e = clamp(c.edge ?? 2, 0, 50) / 100; const h = pHeads(c.heads, luck) / 100; return { E: e, H: (1 - e) * h, T: (1 - e) * (1 - h) }; }
const STD_CTX = { trip: 3, streak: 2, streakAt: 2, tableCount: 3, headsOnTable: 2, tailsOnTable: 1, block: 6, mojo: 1, luck: 0, pattern: 'HHT', strength: 0, enemyCount: 1, bonus: 0 };
function coinEv(c, luck, up = false) {
  const p = faceProbs(c, luck);
  const tot = { dmg: 0, block: 0, heal: 0, pts: 0 };
  for (const f of ['H', 'T', 'E']) {
    const v = faceValue(c, f, { ...STD_CTX, luck }, up);
    for (const k of Object.keys(tot)) tot[k] += p[f] * v[k];
  }
  tot.score = tot.dmg + tot.block * POINTS.block + tot.heal * POINTS.heal + tot.pts;
  return tot;
}
const f1 = (n) => Number(n).toFixed(1);
function roleOf(c, ev) {
  const atk = ev.dmg, grd = ev.block * POINTS.block + ev.heal;
  if (atk === 0 && grd === 0) return 'support';
  if (atk >= grd && atk >= ev.pts) return 'strike';
  if (grd >= atk && grd >= ev.pts) return 'guard';
  return 'support';
}
function tableA() {
  const lines = [];
  lines.push('| ID | 이름 | 비용 | 앞% | 역할 | 피해/방어/회복/포인트 (행운 0) | 점수 −20 | 점수 0 | 점수 +20 | 강화 0 | 그룹 중앙값 대비 |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|');
  const rows = coins.map((c) => { const ev0 = coinEv(c, 0); return { c, m: coinEv(c, -20), ev0, p: coinEv(c, 20), up: coinEv(c, 0, true), role: roleOf(c, ev0) }; });
  const groups = {};
  for (const r of rows) { if (r.c.rarity === 'curse') continue; const k = `${r.c.cost}/${r.role}`; (groups[k] ||= []).push(r.ev0.score); }
  const med = {};
  for (const [k, arr] of Object.entries(groups)) { const s = [...arr].sort((a, b) => a - b); med[k] = s[Math.floor(s.length / 2)]; }
  const outliers = [];
  for (const r of rows) {
    const k = `${r.c.cost}/${r.role}`;
    const dev = r.c.rarity === 'curse' ? 0 : ((r.ev0.score - med[k]) / med[k]) * 100;
    if (r.c.rarity !== 'curse' && Math.abs(dev) > 20) outliers.push(`${r.c.id} ${dev > 0 ? '+' : ''}${f1(dev)}% (${r.c.rarity}, ${k})`);
    lines.push(`| ${r.c.id} | ${r.c.name} | ${r.c.cost} | ${r.c.heads} | ${r.role} | ${f1(r.ev0.dmg)}/${f1(r.ev0.block)}/${f1(r.ev0.heal)}/${f1(r.ev0.pts)} | ${f1(r.m.score)} | ${f1(r.ev0.score)} | ${f1(r.p.score)} | ${f1(r.up.score)} | ${dev > 0 ? '+' : ''}${f1(dev)}% |`);
  }
  lines.push('');
  lines.push('비용/역할 그룹 중앙값: ' + Object.entries(med).sort().map(([k, v]) => `${k} ${f1(v)}(n=${groups[k].length})`).join(' · '));
  lines.push(`그룹 중앙값 ±20% 바깥 ${outliers.length}개: ${outliers.join(', ')}`);
  return lines.join('\n');
}

// ---------- (B) 종족 주머니 몬테카를로 ----------
function streakAt(table, i) {
  let n = 1;
  for (let j = i; j > 0; j--) { const a = table[j].face, b = table[j - 1].face; if (a === 'E' || b === 'E' || a === b) n++; else break; }
  return n;
}
function simSpecies(sp, rng, episodes) {
  const mod = sp.modifiers ?? {};
  const luckBase = mod.luckBase ?? 0;
  const safe = 4 + (mod.tripSafe ?? 0);
  const bustPct = mod.bustDamagePct ?? 100;
  const tailsBonus = mod.tailsBonus ?? 0;
  const drawN = 5 + (mod.drawPerTurn ?? 0);
  const callsPerTurn = 1 + (mod.calls ?? 0);
  const trig = sp.triggers ?? [];
  const zizi = trig.some((t) => t.on === 'streak');
  const nullTrip = trig.find((t) => t.on === 'tossed' && t.filter?.face === 'T');
  const echoCall = trig.some((t) => t.on === 'call');
  const echoCloned = trig.some((t) => t.on === 'cloned');
  const keepBlock = mod.keepBlockPct ?? 0;
  const relic = sp.relic; // 시작 유물(GDD §7.6 시작 6) — 전투 시작·토스·정산 훅으로 근사
  const acc = { dmg: 0, block: 0, heal: 0, pts: 0, bust: 0, selfDmg: 0, tosses: 0, pushes: 0, turns: 0, calls: 0, callHits: 0, samples: [] };

  for (let ep = 0; ep < episodes; ep++) {
    let pile = [];
    for (const p of sp.pouch) for (let i = 0; i < p.count; i++) pile.push(p.id);
    for (let i = pile.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pile[i], pile[j]] = [pile[j], pile[i]]; }
    let discard = [];
    let hand = [];
    let carriedBlock = 0;
    let strength = 0;
    let echoUsed = false;
    const draw = (n) => { for (let k = 0; k < n; k++) { if (hand.length >= 10) return; if (!pile.length) { pile = discard; discard = []; for (let i = pile.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pile[i], pile[j]] = [pile[j], pile[i]]; } } if (!pile.length) return; hand.push(pile.pop()); } };
    for (let turn = 1; turn <= 2; turn++) {
      acc.turns++;
      let luck = luckBase, mojo = 3, trip = 0, hype = 0, chill = 0, callsLeft = callsPerTurn;
      if (relic === 'REL_lucky_antenna' && turn === 1) luck = clamp(luck + 5, -60, 60); // 전투 시작 축복 1(턴 종료 −1 → 1턴만)
      let ziziUsed = false, nullUses = 0;
      let block = Math.floor((carriedBlock * keepBlock) / 100);
      const table = [];
      const turnOut = { dmg: 0, block: 0, heal: 0, pts: 0 };
      draw(drawN);
      let busted = false;
      const pattern = () => table.map((t) => t.face).join('');
      const ctxOf = (t) => ({ trip, streak: streakAt(table, table.length - 1), streakAt: t.streakAt, tableCount: table.length, headsOnTable: table.filter((x) => x.face === 'H').length, tailsOnTable: table.filter((x) => x.face === 'T').length, block, mojo, luck, pattern: pattern(), strength, enemyCount: 1, bonus: t.bonus });
      const hooksFor = (t) => ({
        draw: (n) => draw(n), mojo: (n) => { mojo += n; }, luck: (n) => { luck = clamp(luck + n, -60, 60); }, trip: (n) => { trip = clamp(trip + n, 0, 12); }, calls: (n) => { callsLeft += n; },
        apply: (st, n) => { if (st === 'hype') hype += n; if (st === 'chill') chill += n; if (st === 'strength') strength += n; },
        flip: (target) => { const idx = target === 'prev' ? table.indexOf(t) - 1 : target === 'last' ? table.indexOf(t) : (target === 'choose' ? pickWorst() : -1); if (idx >= 0 && !table[idx].miss) { const x = table[idx]; x.face = x.face === 'H' ? 'T' : 'H'; x.streakAt = streakAt(table, idx); if (x.streakAt >= 2) x.bonus += 2; } if (target === 'allTails') for (const x of table) if (x.face === 'T' && !x.miss) x.face = 'H'; if (target === 'allHeads') for (const x of table) if (x.face === 'H' && !x.miss) x.face = 'T'; },
        retoss: (target) => { const idx = target === 'prev' ? table.indexOf(t) - 1 : target === 'choose' ? pickWorst() : -1; if (idx >= 0 && !table[idx].miss) { const x = table[idx]; x.face = roll(byId[x.id]); x.streakAt = streakAt(table, idx); if (x.streakAt >= 2) x.bonus += 2; } },
        clone: (target, n) => { const idx = target === 'prev' ? table.indexOf(t) - 1 : table.indexOf(t); if (idx < 0) return; for (let k = 0; k < n && table.length < 10; k++) { const src = table[idx]; const cl = { id: src.id, face: src.face, bonus: 0, miss: src.miss, streakAt: 0, temp: true, called: false }; table.push(cl); cl.streakAt = streakAt(table, table.length - 1); if (cl.streakAt >= 2) cl.bonus += 2; if (echoCloned) luck = clamp(luck + 5, -60, 60); } },
      });
      // 플립/리토스 choose: 가장 가치 낮은 면의 코인(간단히 payout 피해+방어가 가장 작은 코인)
      const pickWorst = () => { let best = -1, bv = Infinity; table.forEach((x, i) => { if (x.miss) return; const v = faceValue(byId[x.id], x.face, ctxOf(x)); const s = v.dmg + v.block * 0.7 + v.pts; if (s < bv) { bv = s; best = i; } }); return best; };
      const roll = (c) => { const r1 = Math.floor(rng() * 100); if (r1 < clamp(c.edge ?? 2, 0, 50)) return 'E'; const r2 = Math.floor(rng() * 100); return r2 < pHeads(c.heads, luck) ? 'H' : 'T'; };
      // 정책: 즉시 효과만 있는 코인(세팅) → 비용 낮은 순 → 나머지. 모조로 던질 수 있는 동안 던지고, 그 뒤 손에 코인이 남았고 푸시 후 버스트 확률 ≤20% 면 1회 푸시.
      const order = (id) => { const c = byId[id]; const setup = !(c.faces.H.payout?.length) && !(c.faces.T.payout?.length); return (setup ? 0 : 10) + c.cost; };
      let gambled = false; // 턴당 한 번만 20% 위험(안전선 +1)을 받아들인다
      const okRisk = (gain) => { const after = trip + gain; if (after <= safe) return true; if (gambled) return false; return 20 * (after - safe) <= 20; };
      while (!busted) {
        hand.sort((a, b) => order(a) - order(b));
        let idx = hand.findIndex((id) => byId[id].cost <= mojo && okRisk(Math.max(0, (byId[id].trip ?? 1) - (chill > 0 ? 1 : 0))));
        let isPush = false;
        if (idx < 0) {
          if (!hand.length) break;
          if (hand.some((id) => byId[id].cost <= mojo)) break; // 모조로 던질 코인이 있으면 푸시 불가(RULES §3.4)
          idx = hand.findIndex((id) => okRisk(Math.max(0, (byId[id].trip ?? 1) + 1 - (chill > 0 ? 1 : 0))));
          if (idx < 0) break;
          isPush = true; acc.pushes++;
        }
        { const c0 = byId[hand[idx]]; const g = Math.max(0, (c0.trip ?? 1) + (isPush ? 1 : 0) - (chill > 0 ? 1 : 0)); if (trip + g > safe) gambled = true; }
        const id = hand.splice(idx, 1)[0];
        const c = byId[id];
        if (!isPush) mojo -= c.cost;
        acc.tosses++;
        // 콜: 공격·방어 payout 코인에서 pH ≥ 67 → H, ≤ 33 → T
        let called = null;
        const hasPay = (c.faces.H.payout?.length || c.faces.T.payout?.length);
        const ph = pHeads(c.heads, luck);
        if (callsLeft > 0 && hasPay) { if (ph >= 67) called = 'H'; else if (ph <= 33) called = 'T'; }
        const face = roll(c);
        const t = { id, face, bonus: 0, miss: false, streakAt: 0, called: !!called, hit: null };
        table.push(t);
        if (called) { callsLeft--; acc.calls++; t.hit = face === called || face === 'E'; if (t.hit) { acc.callHits++; luck = clamp(luck + 5, -60, 60); } else { t.miss = true; luck = clamp(luck - 5, -60, 60); } }
        const gain = Math.max(0, (c.trip ?? 1) + (isPush ? 1 : 0) - (chill > 0 ? 1 : 0));
        const before = trip; trip = clamp(trip + gain, 0, 12);
        t.streakAt = streakAt(table, table.length - 1);
        if (t.streakAt >= 2) t.bonus += 2;
        if (t.streakAt >= 3) draw(1);
        if (t.streakAt >= 4) mojo += 1;
        if (t.streakAt >= 5) callsLeft += 1;
        if (zizi && t.streakAt >= 3 && !ziziUsed) { mojo += 1; ziziUsed = true; }
        if (relic === 'REL_eel_coil' && t.streakAt >= 2) turnOut.dmg += 2; // 스트릭 ≥2 마다 무작위 적 피해 2(배수 없음)
        if (relic === 'REL_twin_bell' && table.length === 1 && face === 'H' && !t.miss) hooksFor(t).clone('last', 1); // 턴 첫 토스 앞면 → 복제
        if (!t.miss) {
          const def = c.faces[face] ?? null;
          const inst = def ? (def.instant ?? []) : [...(c.faces.H.instant ?? []), ...(c.faces.T.instant ?? [])];
          const o = { dmg: 0, block: 0, heal: 0, pts: 0 };
          resolveInstant(inst, ctxOf(t), o, hooksFor(t));
          turnOut.pts += o.pts;
        }
        if (nullTrip && face === 'T' && nullUses < (nullTrip.perTurn ?? 99)) { trip = clamp(trip - 1, 0, 12); nullUses++; }
        if (echoCall && t.hit && !echoUsed) { echoUsed = true; hooksFor(t).clone('last', 1); }
        if (trip > before && trip > safe) {
          const pBust = Math.min(95, 20 * (trip - safe));
          if (Math.floor(rng() * 100) < pBust) {
            busted = true; acc.bust++;
            acc.selfDmg += bustPct ? Math.max(1, Math.floor((table.length * bustPct) / 100)) : 0;
            for (const x of table) if (!x.temp) discard.push(x.id);
            table.length = 0; trip = 0;
          }
        }
      }
      // 정산
      if (relic === 'REL_void_pupil' && table.length >= 1 && table.every((x) => x.face === 'T')) hype += 3; // 전부 뒷면 → 과열 +3
      const mult = 10 + trip + hype;
      if (relic === 'REL_spore_cap' && trip >= 5) turnOut.heal += 2;
      if (relic === 'REL_chitin_plate' && table.filter((x) => x.face === 'T').length >= 2) turnOut.block += 4;
      let blockGained = 0;
      for (const t of table) {
        if (t.miss) continue;
        const c = byId[t.id];
        const def = c.faces[t.face];
        const pays = def ? (def.payout ?? []) : [...(c.faces.H.payout ?? []), ...(c.faces.T.payout ?? [])];
        const ctx = ctxOf(t);
        ctx.block = blockGained + block;
        ctx.bonus = t.bonus + (t.face === 'T' ? tailsBonus : 0);
        const o = { dmg: 0, block: 0, heal: 0, pts: 0 };
        resolvePayout(pays, ctx, o, { done: false }, mult, t.hit === true);
        blockGained += o.block;
        turnOut.dmg += o.dmg; turnOut.block += o.block; turnOut.heal += o.heal; turnOut.pts += o.pts;
      }
      for (const x of table) if (!x.temp) discard.push(x.id);
      for (const id of hand) if (!byId[id].retain) discard.push(id);
      hand = hand.filter((id) => byId[id].retain);
      carriedBlock = block + blockGained + (relic === 'REL_chitin_plate' && table.filter((x) => x.face === 'T').length >= 2 ? 4 : 0);
      acc.dmg += turnOut.dmg; acc.block += turnOut.block; acc.heal += turnOut.heal; acc.pts += turnOut.pts;
      acc.samples.push(turnOut.dmg + turnOut.block * POINTS.block + turnOut.heal + turnOut.pts);
    }
  }
  const T = acc.turns;
  acc.samples.sort((a, b) => a - b);
  const q = (p) => acc.samples[Math.floor(acc.samples.length * p)];
  return { p25: q(0.25), p50: q(0.5), p75: q(0.75), dmg: acc.dmg / T, block: acc.block / T, heal: acc.heal / T, pts: acc.pts / T, bust: (acc.bust / T) * 100, selfDmg: acc.selfDmg / T,
    tosses: acc.tosses / T, pushes: (acc.pushes / T) * 100, callRate: acc.calls ? (acc.callHits / acc.calls) * 100 : 0, callsPerTurn: acc.calls / T };
}
function tableB(md) {
  const lines = [];
  lines.push(`| 종족 | 체력 | 피해/턴 | 방어/턴 | 회복/턴 | 포인트/턴 | 종합 점수 | 토스/턴 | 푸시율 | 버스트율 | 자해/턴 | 콜/턴 (적중률) | 턴 점수 p25/p50/p75 |`);
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  const res = [];
  for (const sp of species) {
    const r = simSpecies(sp, mulberry32(12345), EPISODES);
    r.score = r.dmg + r.block * POINTS.block + r.heal + r.pts;
    res.push({ sp, r });
    lines.push(`| ${sp.name} | ${sp.maxHp} | ${f1(r.dmg)} | ${f1(r.block)} | ${f1(r.heal)} | ${f1(r.pts)} | **${f1(r.score)}** | ${f1(r.tosses)} | ${f1(r.pushes)}% | ${f1(r.bust)}% | ${f1(r.selfDmg)} | ${f1(r.callsPerTurn)} (${f1(r.callRate)}%) | ${f1(r.p25)}/${f1(r.p50)}/${f1(r.p75)} |`);
  }
  const scores = res.map((x) => x.r.score);
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const spread = res.map((x) => `${x.sp.name} ${((x.r.score - mean) / mean * 100).toFixed(1)}%`).join(', ');
  lines.push('');
  lines.push(`종합 점수 평균 ${f1(mean)}, 종족별 편차: ${spread}`);
  return { text: lines.join('\n'), res, mean };
}

const A = tableA();
const B = tableB();
console.log('### A. 코인별 기대값(1회 토스, 표준 문맥: 트립 3·공명 2·테이블 3장·방어 6)');
console.log(A);
console.log('\n### B. 종족 시작 주머니 몬테카를로(에피소드 ' + EPISODES + ' × 2턴, 시드 12345)');
console.log(B.text);
