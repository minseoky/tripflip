// FX28: 예고(intentView) ≠ 실제 행동 감사. 모든 적·보스를 막/난이도·플레이어/적 상태를 흔들며 무작위 정책으로 돌려,
// 정산(cashout) 직전의 예고 수치(live)와 그 적 턴에 실제 들어간 피해·방어를 비교한다.
// 사용: node tools/fx28_repro.mjs [--seeds 6] [--verbose]
import { argv } from 'node:process';
import * as V from '../src/shared/v2/index.js';
import { contentV2 } from '../test/helpers/c1_v2.js';
import { makeV2Setup, makePouchV2 } from '../test/helpers/v2.js';

const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const SEEDS = +arg('seeds', 6);
const VERBOSE = argv.includes('--verbose');
const C = contentV2();
const POUCH = ['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'COM_weakener', 'MOG_spore', 'BAS_penny'].filter((id) => { try { C.getCoin(id); return true; } catch { return false; } });

const mulberry = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function auditEnemy(enemyId, seed, { act = 1, scale = {}, playerStatus = {}, enemyStrength = 0, onPhase = null, content = C } = {}) {
  const C = content; // eslint-disable-line no-shadow — DIFF1: tuning(heatUp)을 얹은 콘텐츠로도 감사한다
  const rnd = mulberry(seed * 7919 + 13);
  const setup = makeV2Setup({
    seed, pouch: makePouchV2(POUCH), enemies: [enemyId], player: { hp: 400, maxHp: 400 }, playerStatus,
    enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: enemyStrength, houseHp: null, sealRelic: false, ...scale },
  });
  let s = V.createBattle(C, setup).state;
  const mismatches = [];
  const stats = { turns: 0, phases: 0, skips: 0, heatTurns: 0 };
  for (let guard = 0; guard < 400 && s.phase !== 'over'; guard++) {
    const acts = V.legalActions(C, s);
    const tosses = acts.filter((a) => a.type === 'toss');
    const choose = acts.find((a) => a.type === 'choose');
    if (choose) { s = V.dispatch(C, s, choose.skip ? choose : { type: 'choose', index: 0 }).state; continue; }
    if (tosses.length && s.table.length < 3 && rnd() < 0.7) {
      s = V.dispatch(C, s, tosses[Math.floor(rnd() * tosses.length)]).state;
      continue;
    }
    const before = s.enemies.filter((e) => e.alive).map((e) => ({ instId: e.instId, id: e.id, view: V.intentView(C, s, e.instId), move: e.intent?.move ?? null }));
    const r = V.dispatch(C, s, { type: 'cashout' });
    stats.turns += 1;
    const ev = r.events;
    for (const b of before) {
      const moved = ev.some((x) => x.t === 'enemyMove' && x.instId === b.instId);
      if (ev.some((x) => x.t === 'phase' && x.instId === b.instId)) stats.phases += 1;
      if (ev.some((x) => x.t === 'phaseSkip' && x.instId === b.instId)) stats.skips += 1;
      if (!moved) continue;
      const mv = ev.find((x) => x.t === 'enemyMove' && x.instId === b.instId);
      const i0 = ev.indexOf(mv);
      // 정산 중 바뀐 예고(전환·반응·죽음 트리거)는 마지막 intent 이벤트가 정본 — 클라이언트가 보는 값
      const lastIntent = ev.slice(0, i0).filter((x) => x.t === 'intent' && x.instId === b.instId).pop();
      if (lastIntent && lastIntent.view) { b.view = lastIntent.view; b.move = lastIntent.move; }
      const after = ev.slice(i0 + 1);
      const nextMove = after.findIndex((x) => x.t === 'turnStart' && x.side === 'enemy' || x.t === 'turnEnd');
      const own = after.slice(0, nextMove < 0 ? after.length : nextMove);
      const dealt = own.filter((x) => x.t === 'damage' && x.source === b.instId && x.target === 'player' && x.kind === 'attack').reduce((n, x) => n + x.amount, 0);
      // DIFF1: 달아오름 예고(parts.heat.gain) == 그 행동이 실제로 올린 열기
      const heatPart = b.view.parts?.find((p) => p.kind === 'heat');
      const heatDealt = own.filter((x) => x.t === 'heat' && x.cause === 'enemy').reduce((n, x) => n + x.delta, 0);
      if (heatPart && heatDealt > 0) stats.heatTurns += 1;
      const cut = ev.some((x) => x.t === 'defeat'); // 플레이어가 쓰러지면 남은 타격(과 달아오름)은 일어나지 않는다
      if (!cut && b.move === mv.move && !b.view.hidden && (heatPart ? heatPart.gain : 0) !== heatDealt) mismatches.push({ enemyId, seed, turn: s.turn, move: mv.move, kind: 'heat', preview: heatPart ? heatPart.gain : 0, actual: heatDealt, heatBefore: s.player.heat, heatEv: ev.filter((x) => x.t === 'heat').map((x) => `${x.cause}:${x.delta}→${x.value}`), intents: ev.filter((x) => x.t === 'intent' && x.instId === b.instId).map((x) => x.reason) });
      const prevDmg = b.view.hidden ? null : (b.view.total ?? 0);
      if (prevDmg !== null && b.move === mv.move && prevDmg !== dealt && !cut) mismatches.push({ enemyId, seed, turn: s.turn, move: mv.move, preview: prevDmg, actual: dealt });
      if (b.move !== mv.move) mismatches.push({ enemyId, seed, turn: s.turn, kind: 'moveChanged', was: b.move, now: mv.move });
    }
    s = r.state;
    if (onPhase) onPhase(ev);
  }
  return { mismatches, stats, state: s };
}

if (import.meta.url === `file://${argv[1]}`) {
  const ids = [...C.listEnemies({ kind: 'normal' }), ...C.listEnemies({ kind: 'elite' }), ...C.listEnemies({ kind: 'boss' })].map((e) => e.id);
  const variants = [
    {}, { playerStatus: { vulnerable: 2 } }, { enemyStrength: 2 }, { scale: { bossDmgPct: 130 } }, { playerStatus: { vulnerable: 1, weak: 1 }, enemyStrength: 1 },
  ];
  let bad = 0; let total = 0; let sumPhases = 0; let sumSkips = 0;
  for (const id of ids) {
    for (let seed = 1; seed <= SEEDS; seed++) for (const v of variants) {
      let r;
      try { r = auditEnemy(id, seed, v); } catch (e) { if (VERBOSE) console.log('skip', id, e.message); continue; }
      total += r.stats.turns;
      sumPhases += r.stats.phases;
      sumSkips += r.stats.skips;
      for (const m of r.mismatches) { bad++; if (VERBOSE || bad <= 40) console.log(JSON.stringify(m), JSON.stringify(v)); }
    }
  }
  console.log(`turns=${total} phases=${sumPhases} skips=${sumSkips} mismatches=${bad}`);
}
