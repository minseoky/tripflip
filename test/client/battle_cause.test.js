// K11 자원 변화 원인 추적(src/client/battle/cause.js): 실제 battle.js 로 시나리오를 돌려 원인 판정 정확도를 확인한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent, hasRealContent } from '../helpers/content_loader.js';
import { createBattle, dispatch } from '../../src/shared/battle.js';
import { attributeCauses, bubbleText, logLine } from '../../src/client/battle/cause.js';

const real = hasRealContent();
const pouchOf = (ids) => ids.map((id, i) => ({ inst: `k${i + 1}`, id, up: { H: 0, T: 0 }, merged: false }));
const setupOf = (o = {}) => ({
  seed: 1, kind: 'normal', speciesId: null, player: { hp: 70, maxHp: 70 }, pouch: pouchOf(Array(12).fill('BAS_jab')), enemies: ['EN_slime_slot'],
  relics: [], items: [null, null, null], flags: [], ...o,
});

/** 한 시드로 최대 n 번 던지며 모든 dispatch 묶음(첫 묶음 = createBattle)을 돌려준다. first = 첫 행동 팩토리(선택). */
function play(content, setup, n = 8, first = null) {
  let { state, events } = createBattle(content, setup);
  const batches = [events];
  if (first) { const r = dispatch(content, state, first(state)); state = r.state; batches.push(r.events); }
  for (let i = 0; i < n && state.phase === 'toss' && !state.outcome && !state.pending; i++) {
    const c = state.hand[0];
    if (!c) break;
    const r = dispatch(content, state, { type: 'toss', inst: c.inst });
    if (r.events[0] && r.events[0].t === 'rejected') break;
    state = r.state; batches.push(r.events);
  }
  return batches;
}
const causesOf = (content, batch) => attributeCauses(batch, content);
const find = (batch, causes, t, pred = () => true) => batch.filter((e) => e.t === t && pred(e)).map((e) => ({ e, c: causes.get(e) }));

describe('cause.js — 원인 판정(실제 엔진 이벤트)', { skip: !real }, () => {
  test('턴 시작 충전: 첫 turnStart 직후 mojo +3 은 turn, 라벨 "턴 시작 충전"', async () => {
    const content = await loadRealContent();
    const [b0] = play(content, setupOf(), 0);
    const cs = causesOf(content, b0);
    const m = find(b0, cs, 'mojo');
    assert.equal(m.length, 1);
    assert.equal(m[0].e.delta, 3);
    assert.equal(m[0].c.kind, 'turn');
    assert.equal(m[0].c.label, '턴 시작 충전');
    assert.equal(bubbleText(m[0].c, 3), '← 턴 시작 충전');
    const d = find(b0, cs, 'draw');
    assert.ok(d.length > 0 && d.every((x) => x.c.kind === 'turn'));
  });

  test('던지기 비용·트립은 toss 원인, 로그 "−1 코인 던지기"', async () => {
    const content = await loadRealContent();
    const [, b] = play(content, setupOf(), 1);
    const cs = causesOf(content, b);
    const m = find(b, cs, 'mojo', (e) => e.delta < 0);
    assert.equal(m.length, 1);
    assert.equal(m[0].c.kind, 'toss');
    assert.equal(logLine({ delta: m[0].e.delta, cause: m[0].c }), '−1 코인 던지기');
    for (const x of find(b, cs, 'trip')) assert.equal(x.c.kind, 'toss');
  });

  test('콜 결과: calls·luck 은 toss 원인(콜 적중/빗나감 라벨)', async () => {
    const content = await loadRealContent();
    let { state } = createBattle(content, setupOf({ seed: 3 }));
    const r = dispatch(content, state, { type: 'toss', inst: state.hand[0].inst, call: 'H' });
    const cs = causesOf(content, r.events);
    const lk = find(r.events, cs, 'luck')[0];
    assert.ok(lk, '콜이면 행운 ±5');
    assert.equal(lk.c.kind, 'toss');
    assert.match(lk.c.label, /^콜 (적중|빗나감)$/);
    assert.equal(find(r.events, cs, 'calls')[0].c.label, '콜 사용');
  });

  test('공명: streak 의 mojo>0 보상은 resonance("공명 ×4"), 라벨 "← 공명 ×4 보너스"', async () => {
    const content = await loadRealContent();
    let hit = null;
    for (let seed = 1; seed < 600 && !hit; seed++) {
      const batches = play(content, setupOf({ seed, pouch: pouchOf(Array(14).fill('BAS_jab')) }), 10);
      for (const b of batches) { const s = b.find((e) => e.t === 'streak' && e.mojo > 0); if (s) { hit = { b, s }; break; } }
    }
    assert.ok(hit, '공명 4 이상을 만드는 시드를 못 찾음');
    const cs = causesOf(content, hit.b);
    const idx = hit.b.indexOf(hit.s);
    const mojoAfter = hit.b.slice(idx + 1).find((e) => e.t === 'mojo' && e.delta > 0);
    assert.ok(mojoAfter);
    assert.equal(cs.get(mojoAfter).kind, 'resonance');
    assert.equal(cs.get(mojoAfter).label, `공명 ×${hit.s.streakAt}`);
    assert.equal(bubbleText(cs.get(mojoAfter)), `← 공명 ×${hit.s.streakAt} 보너스`);
    const dr = hit.b.slice(idx + 1).find((e) => e.t === 'draw');
    if (dr) assert.equal(cs.get(dr).kind, 'resonance');
  });

  test('종족 패시브(지지: 공명 3 이상 모조 +1) → species', async () => {
    const content = await loadRealContent();
    let hit = null;
    for (let seed = 1; seed < 600 && !hit; seed++) {
      const batches = play(content, setupOf({ seed, speciesId: 'SP_zizi', pouch: pouchOf(Array(14).fill('BAS_jab')) }), 10);
      for (const b of batches) { const t = b.findIndex((e) => e.t === 'trigger' && e.source === 'species'); if (t >= 0 && b.slice(t + 1, t + 4).some((e) => e.t === 'mojo')) { hit = b; break; } }
    }
    assert.ok(hit, '지지 패시브 발동 시드를 못 찾음');
    const cs = causesOf(content, hit);
    const t = hit.findIndex((e) => e.t === 'trigger' && e.source === 'species');
    const m = hit.slice(t + 1).find((e) => e.t === 'mojo');
    assert.equal(cs.get(m).kind, 'species');
    assert.equal(bubbleText(cs.get(m)), '← 종족 패시브');
    assert.match(cs.get(m).label, /지지/);
  });

  test('코인 즉시 효과(mojo op) → coin "코인 「모조 콩」"', async () => {
    const content = await loadRealContent();
    const [, b] = play(content, setupOf({ pouch: pouchOf(Array(8).fill('COM_mojo_bean')) }), 1);
    const cs = causesOf(content, b);
    const ms = find(b, cs, 'mojo');
    const cost = ms.find((x) => x.e.delta < 0);
    const gain = ms.find((x) => x.e.delta > 0);
    assert.equal(cost.c.kind, 'toss');
    assert.ok(gain, '모조 콩이 모조를 줘야 함');
    assert.equal(gain.c.kind, 'coin');
    assert.equal(gain.c.label, '코인 「모조 콩」');
  });

  test('소모품(모조 소다) → item, 그 뒤 던지기는 다시 toss', async () => {
    const content = await loadRealContent();
    const batches = play(content, setupOf({ items: ['ITM_mojo_soda', null, null] }), 1, () => ({ type: 'useItem', slot: 0 }));
    const b = batches[1];
    const m = find(b, causesOf(content, b), 'mojo')[0];
    assert.equal(m.c.kind, 'item');
    assert.equal(m.c.label, '소모품 「모조 소다」');
    const b2 = batches[2];
    const m2 = find(b2, causesOf(content, b2), 'mojo')[0];
    assert.equal(m2.c.kind, 'toss');
  });

  test('유물 트리거(트리플 왕관) → relic "유물 「트리플 왕관」"', async () => {
    const content = await loadRealContent();
    let hit = null;
    for (let seed = 1; seed < 600 && !hit; seed++) {
      const batches = play(content, setupOf({ seed, relics: ['REL_triple_crown'], pouch: pouchOf(Array(14).fill('BAS_jab')) }), 10);
      for (const b of batches) { const t = b.findIndex((e) => e.t === 'trigger' && e.source === 'relic'); if (t >= 0 && b.slice(t + 1, t + 4).some((e) => e.t === 'mojo')) { hit = b; break; } }
    }
    assert.ok(hit, '트리플 왕관 발동 시드를 못 찾음');
    const cs = causesOf(content, hit);
    const t = hit.findIndex((e) => e.t === 'trigger' && e.source === 'relic');
    const m = hit.slice(t + 1).find((e) => e.t === 'mojo');
    assert.equal(cs.get(m).kind, 'relic');
    assert.equal(cs.get(m).label, '유물 「트리플 왕관」');
  });

  test('공명 트리거(뱀장어 코일: 피해)가 낀 뒤의 코인 즉시 효과(행운)는 코인 원인 — 유물로 오판하지 않는다', async () => {
    const content = await loadRealContent();
    let hit = null;
    for (let seed = 1; seed < 400 && !hit; seed++) {
      const batches = play(content, setupOf({ seed, speciesId: 'SP_zizi', relics: ['REL_eel_coil'], pouch: pouchOf(Array(12).fill('GLM_star_chart')) }), 6);
      for (const b of batches) {
        const t = b.findIndex((e) => e.t === 'trigger' && e.source === 'relic');
        if (t >= 0 && b.slice(t + 1).some((e) => e.t === 'luck')) { hit = b; break; }
      }
    }
    assert.ok(hit, '공명 트리거 뒤 코인 행운 효과를 만드는 시드를 못 찾음');
    const cs = causesOf(content, hit);
    const t = hit.findIndex((e) => e.t === 'trigger' && e.source === 'relic');
    const lk = hit.slice(t + 1).find((e) => e.t === 'luck');
    assert.equal(cs.get(lk).kind, 'coin');
    assert.equal(cs.get(lk).label, '코인 「별자리표」');
  });

  test('모르는 흐름은 unknown(라벨 없음), 자원 아닌 이벤트는 맵에 없음', () => {
    const evs = [{ t: 'luck', value: 5, delta: 5 }, { t: 'damage', target: 'e0' }];
    const cs = attributeCauses(evs, null);
    assert.equal(cs.get(evs[0]).kind, 'unknown');
    assert.equal(bubbleText(cs.get(evs[0])), null);
    assert.equal(cs.has(evs[1]), false);
  });

  test('logLine 문구', () => {
    assert.equal(logLine({ delta: 1, cause: { kind: 'resonance', label: '공명 ×4' } }), '+1 공명 ×4');
    assert.equal(logLine({ delta: 3, cause: { kind: 'turn', label: '턴 시작 충전' } }), '+3 턴 시작');
    assert.equal(logLine({ delta: 2, cause: { kind: 'unknown' } }), '+2');
    assert.equal(logLine({ delta: 1, cause: { kind: 'species', label: '종족 패시브 「지지」' } }), '+1 종족 패시브');
  });
});
