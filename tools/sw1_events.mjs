// SW1: v2 이벤트 25종 × 모든 선택지를 엔진(dispatchRun)으로 끝까지 — 선택 → (pending 이면 합법 행동 첫째로 해결) → 이벤트 종료.
// 예외·막힘 0 이어야 통과. 사용: node tools/sw1_events.mjs [--seeds 6]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as V2 from '../src/shared/v2/index.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SEEDS = Number(args[args.indexOf('--seeds') + 1]) || 4;
const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help'];
const raw = {};
for (const n of FILES) raw[n] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'v2', `${n}.json`), 'utf8'));
const content = V2.createContent(raw);
const events = raw.events.events;
const problems = [];
let cases = 0;
const kinds = {};

for (const ev of events) {
  for (let ci = 0; ci < ev.choices.length; ci++) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      cases++;
      const tag = `${ev.id}#c${ci}/s${seed}`;
      try {
        let { run } = V2.createRun(content, { seed, speciesId: 'SP_glim', dose: 0 });
        run = { ...run, gold: 200, screen: 'event', event: { id: ev.id, chosen: null, result: null, success: null, toss: null }, seenEvents: [...run.seenEvents, ev.id] };
        const first = V2.legalRunActions(content, run).filter((a) => a.type === 'eventChoice');
        const act = first.find((a) => a.index === ci);
        if (!act) { kinds.locked = (kinds.locked || 0) + 1; continue; } // 조건 미충족(require) 선택지는 잠김 — 정상
        let r = V2.dispatchRun(content, run, act);
        run = r.run;
        for (let step = 0; step < 12 && (run.pending || run.screen === 'event'); step++) {
          const legal = V2.legalRunActions(content, run);
          if (!legal.length) throw new Error(`막힘: 합법 행동 없음 (screen ${run.screen}, pending ${run.pending && run.pending.kind})`);
          const pick = legal.find((a) => a.type !== 'abandon') || legal[0];
          run = V2.dispatchRun(content, run, pick).run;
          kinds[pick.type] = (kinds[pick.type] || 0) + 1;
        }
        if (run.pending || run.screen === 'event') throw new Error(`12 단계 안에 끝나지 않음 (screen ${run.screen}, pending ${run.pending && run.pending.kind})`);
        if (run.screen === 'battle' && !run.battle) throw new Error('battle 화면인데 battle 상태 없음');
      } catch (e) {
        problems.push(`${tag}: ${e.message}`);
      }
    }
  }
}
console.log(`이벤트 ${events.length}종, 케이스 ${cases}건, 행동 종류`, JSON.stringify(kinds));
if (problems.length) { console.log(problems.slice(0, 30).join('\n')); console.log(`문제 ${problems.length}건`); process.exit(1); }
console.log('문제 0건');
