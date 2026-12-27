// FX5 퍼저: 적 전종 + 보스 + 다중 적 인카운터를 한 번씩 상대로 몇 턴 진행하며, 매 사건 묶음의 해설 카드 주체·스포트라이트 사각형이
// 사건 주체의 화면 영역과 겹치는지 검사한다. 사용: node tools/explain_subject_fuzz.mjs [턴수=4] [시드수=2]  (tools/explain_subject_fuzz.py 가 감싼다)
import { readFileSync } from 'node:fs';
import { loadRealContent } from '../test/helpers/content_loader.js';
import { makeSetup, makePouch } from '../test/helpers/battle_setup.js';
import { mockSession, checkBatch } from '../test/helpers/explain_subject.js';
import { conceptsFromEvents } from '../src/client/explain/detect.js';
import { CONCEPT_BY_ID } from '../src/client/explain/concepts.js';
import { battleTargets, resolveDeadSubject } from '../src/client/explain/targets.js';
import { createBattle, dispatch, legalActions } from '../src/shared/battle.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}.json`, import.meta.url), 'utf8'));
const turns = Number(process.argv[2] || 4);
const seeds = Number(process.argv[3] || 2);
const content = await loadRealContent();
const ed = read('enemies');
const bosses = read('bosses').bosses.filter((b) => !/_(l|r|sop|alto|bass)$/.test(b.id));
const cases = [...ed.enemies.map((e) => ({ name: e.id, ids: [e.id], kind: 'normal' })), ...bosses.map((b) => ({ name: b.id, ids: [b.id], kind: 'boss' }))];
const seen = new Set();
for (const act of Object.values(ed.encounters)) for (const tier of Object.values(act)) for (const enc of Array.isArray(tier) ? tier : []) if (Array.isArray(enc) && enc.length >= 2) { const k = enc.join('+'); if (!seen.has(k)) { seen.add(k); cases.push({ name: k, ids: enc, kind: 'normal' }); } }

let batches = 0; let items = 0; let skipped = 0; let deadChecks = 0;
const violations = [];
const tally = {};
for (const cs of cases) {
  for (let sd = 0; sd < seeds; sd++) {
    let state;
    try {
      ({ state } = createBattle(content, makeSetup({ seed: 1000 + sd * 77, kind: cs.kind, player: { hp: 99999, maxHp: 99999 }, pouch: makePouch(Array(5).fill('BAS_jab')), enemies: cs.ids })));
    } catch (e) { skipped++; break; }
    let cashouts = 0;
    for (let i = 0; i < turns * 8 && state.phase !== 'over' && cashouts < turns; i++) {
      const acts = legalActions(content, state);
      if (!acts.length) break;
      const a = acts.find((x) => x.type === 'toss') || acts.find((x) => x.type === 'cashout') || acts[0];
      if (a.type === 'cashout') cashouts++;
      const r = dispatch(content, state, a);
      state = r.state;
      batches++;
      const S = mockSession(state);
      for (const it of conceptsFromEvents(r.events, { content })) { items++; tally[it.id] = (tally[it.id] || 0) + 1; }
      for (const v of checkBatch(S, r.events, content)) violations.push(`${cs.name} seed${sd}: ${v}`);
      // FX8 대상 처치 후 카드: 죽은 적을 가리키던 대기 카드는 폐기되거나 사각형 없는 과거형 카드가 되어야 한다(살아 있는 적 영역 침범 금지)
      for (const d of state.enemies.filter((e) => e.alive === false)) {
        deadChecks++;
        for (const ev of [{ t: 'status', target: d.instId, status: 'marked', delta: 1 }, { t: 'status', target: d.instId, status: 'vulnerable', delta: 1 }, { t: 'block', target: d.instId, delta: 3 }, { t: 'heal', target: d.instId, amount: 1 }]) {
          for (const it of conceptsFromEvents([ev], { content })) {
            const x = resolveDeadSubject(S, it);
            if (!x) { if (CONCEPT_BY_ID[it.id].status) violations.push(`${cs.name} seed${sd}: 죽은 ${d.instId} 의 ${it.id} 가 폐기됨(과거형이어야 함)`); continue; }
            const rects = battleTargets(S, CONCEPT_BY_ID[x.id].target, x);
            if (rects.length) violations.push(`${cs.name} seed${sd}: 죽은 ${d.instId} 의 ${it.id} 카드가 사각형을 가짐`);
          }
        }
      }
    }
  }
}
console.log(`cases ${cases.length} (적 ${ed.enemies.length}·보스 ${bosses.length}·다중 ${cases.length - ed.enemies.length - bosses.length}), 묶음 ${batches}, 카드 후보 ${items}, 처치 뒤 카드 검사 ${deadChecks}, 건너뜀 ${skipped}`);
console.log('개념별:', JSON.stringify(tally));
console.log(`위반 ${violations.length}건`);
for (const v of violations.slice(0, 40)) console.log(' -', v);
process.exit(violations.length ? 1 : 0);
