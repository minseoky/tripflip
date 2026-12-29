// RS1 캡처용: 봇이 v2 런을 끝까지 두어 실제 summary·패인 기록을 out/rs1/summaries.json 에 쓴다.
// 터짐 패배(기본 봇: 정산 거의 안 함)·적 공격 패배·승리(실제 승리가 없으면 패배 summary 를 승리로 표시만 바꾼 것)를 모은다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as V2 from '../src/shared/v2/index.js';
import { createTurnLog, defeatCause, defeatTip, turnLine } from '../src/client/battle/v2/turnlog.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help'];
const raw = {};
for (const n of FILES) raw[n] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'v2', `${n}.json`), 'utf8'));
const content = V2.createContent(raw);

function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function play(seed, cashP) {
  const rnd = rngOf(seed);
  let { run } = V2.createRun(content, { seed, speciesId: 'SP_glim', dose: 0 });
  let log = createTurnLog();
  for (let step = 0; step < 4000 && run.outcome === null; step++) {
    const legal = V2.legalRunActions(content, run);
    if (!legal.length) break;
    let act;
    if (run.screen === 'battle') {
      const b = legal.filter((a) => a.type === 'battle').map((a) => a.action);
      const cash = b.find((a) => a.type === 'cashout');
      const toss = b.filter((a) => a.type === 'toss');
      const end = b.find((a) => a.type === 'endTurn');
      const pick = cash && rnd() < cashP ? cash : toss.length ? toss[Math.floor(rnd() * toss.length)] : cash || end || b[0];
      act = { type: 'battle', action: pick };
    } else act = legal.filter((a) => a.type !== 'abandon')[Math.floor(rnd() * legal.filter((a) => a.type !== 'abandon').length)];
    const turn = run.battle ? run.battle.turn : 0;
    const r = V2.dispatchRun(content, run, act);
    if (r.events[0] && r.events[0].t === 'rejected') break;
    if (act.type === 'battle') log.feed(r.battleEvents, turn);
    else if (act.type === 'selectNode') log = createTurnLog();
    run = r.run;
  }
  if (run.outcome === null) return null;
  const summary = V2.summarizeRun(content, run);
  let defeatLog = null;
  if (run.outcome === 'defeat') { const cause = defeatCause(log); defeatLog = { cause, tip: defeatTip(cause, log), turns: log.last(3).map(turnLine) }; }
  return { summary, defeatLog };
}

const out = { bust: null, enemy: null, deep: null };
for (let seed = 1; seed < 400 && !(out.bust && out.enemy && out.deep); seed++) {
  for (const cashP of [0.05, 0.5]) {
    const r = play(seed * 7 + 3, cashP);
    if (!r || !r.defeatLog) continue;
    const bust = r.defeatLog.cause.headline.startsWith('터짐');
    if (bust && !out.bust && r.defeatLog.cause.odds) out.bust = r;
    if (!bust && !out.enemy) out.enemy = r;
    if (!out.deep || r.summary.floors > out.deep.summary.floors) out.deep = r;
  }
}
fs.mkdirSync(path.join(ROOT, 'out/rs1'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'out/rs1/summaries.json'), JSON.stringify(out));
for (const [k, v] of Object.entries(out)) console.log(k, v ? `${v.summary.floors}층 토스 ${v.summary.stats.tosses} maxMult ${v.summary.stats.maxMult} dmg ${v.summary.stats.damageDealt} blk ${v.summary.stats.blockGained} ${v.defeatLog.cause.headline} ${JSON.stringify(v.defeatLog.cause.odds)}` : '없음');
