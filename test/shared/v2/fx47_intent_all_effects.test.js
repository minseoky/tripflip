// FX47-4: 예고(intentView.parts) == 실제 행동 — 피해만이 아니라 효과 종류 전체(방어·상태·회복·소환·저주 코인).
// 적·보스(party 구성원 포함)의 보이는 행동을 하나씩 강제로 실행해, 그 적 턴에 실제로 일어난 효과가 예고에 모두 있고 수치가 같은지 본다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { makeV2Setup } from '../../helpers/v2.js';

const C = contentV2();
const IDS = [...new Set(C.listEnemies().flatMap((d) => (d.party ? d.party : [d.id])))];

/** 행동 하나를 실행하고 {예고 parts, 실제 효과 집계} 를 돌려준다. 단독으로 만들 수 없는 구성원은 null. */
function runMove(id, move) {
  let state;
  try { state = V.createBattle(C, makeV2Setup({ kind: 'normal', enemies: [id], player: { hp: 400, maxHp: 400 } })).state; } catch { return null; }
  const s = structuredClone(state);
  const e0 = s.enemies[0];
  e0.intent = { move };
  e0.hp = e0.maxHp - 1; // 회복이 일어났는지 보이게 하되 단계 전환 체력선은 넘지 않는다(회복 수치는 체력 상한에 잘려 종류만 본다)
  const view = V.intentView(C, s, e0.instId);
  const r = V.dispatch(C, s, { type: 'cashout' });
  const ev = r.events;
  const i0 = ev.findIndex((x) => x.t === 'enemyMove' && x.instId === e0.instId);
  if (i0 < 0) return null;
  const seg = ev.slice(i0 + 1);
  const end = seg.findIndex((x) => x.t === 'turnEnd' || (x.t === 'turnStart' && x.side === 'enemy'));
  const own = end < 0 ? seg : seg.slice(0, end);
  const act = { block: 0, heal: 0, summon: 0, curse: 0, status: {} };
  for (const x of own) {
    if (x.t === 'block' && x.target === e0.instId && x.delta > 0) act.block += x.delta;
    if (x.t === 'heal' && x.target === e0.instId) act.heal += x.amount;
    if (x.t === 'summon') act.summon += 1;
    if (x.t === 'coinAdded' && /^CUR_/.test(x.id)) act.curse += 1;
    if (x.t === 'status' && x.delta > 0) {
      const side = x.target === 'player' ? 'debuff' : 'buff';
      act.status[`${side}:${x.status}`] = (act.status[`${side}:${x.status}`] ?? 0) + x.delta;
    }
  }
  return { view, act, state: r.state };
}

describe('예고 == 실제 효과 전종(FX47-4)', () => {
  test('보이는 행동 전수: 방어·상태·회복·소환·저주 코인이 예고 parts 와 같은 종류·수치로 일어난다', () => {
    const bad = [];
    let moves = 0;
    for (const id of IDS) {
      for (const [name, mv] of Object.entries(C.getEnemy(id).moves ?? {})) {
        if (mv.hidden) continue;
        const r = runMove(id, name);
        if (!r) continue;
        moves++;
        const parts = r.view.parts ?? [];
        const want = (kind, status = null) => parts.filter((p) => p.kind === kind && (status === null || p.status === status)).reduce((n, p) => n + p.n, 0);
        const where = `${id}.${name}`;
        if (want('defend') !== r.act.block) bad.push(`${where}: 방어 예고 ${want('defend')} ≠ 실제 ${r.act.block}`);
        if (want('summon') !== r.act.summon) bad.push(`${where}: 소환 예고 ${want('summon')} ≠ 실제 ${r.act.summon}`);
        if (want('curse') !== r.act.curse) bad.push(`${where}: 저주 코인 예고 ${want('curse')} ≠ 실제 ${r.act.curse}`);
        const healReal = r.act.heal;
        if ((want('heal') > 0) !== (healReal > 0)) bad.push(`${where}: 회복 예고 ${want('heal')} ≠ 실제 ${healReal}`);
        const keys = new Set([...Object.keys(r.act.status), ...parts.filter((p) => p.status).map((p) => `${p.kind}:${p.status}`)]);
        for (const k of keys) {
          const [kind, status] = k.split(':');
          if ((r.act.status[k] ?? 0) !== want(kind, status)) bad.push(`${where}: ${k} 예고 ${want(kind, status)} ≠ 실제 ${r.act.status[k] ?? 0}`);
        }
      }
    }
    assert.ok(moves >= 100, `행동 ${moves}개`);
    assert.deepEqual(bad, []);
  });

  test('데이터 전수: 행동·보스 ai 에 예고가 모르는 연산이 없다(새 연산을 넣으면 예고도 함께 고쳐야 한다)', () => {
    const KNOWN = new Set(['damage', 'block', 'apply', 'heal', 'summon', 'addCoin', 'if', 'repeat', 'seq']);
    const CMP = new Set(['>=', '<=', '==', '<', '>', '!=', '&&', '||', '!']);
    const unknown = new Set();
    const walk = (o) => {
      if (Array.isArray(o)) o.forEach(walk);
      else if (o && typeof o === 'object') {
        if (typeof o.op === 'string' && !CMP.has(o.op) && !KNOWN.has(o.op)) unknown.add(o.op);
        Object.values(o).forEach(walk);
      }
    };
    for (const d of C.listEnemies()) for (const mv of Object.values(d.moves ?? {})) walk(mv.effects);
    assert.deepEqual([...unknown], []);
  });
});
