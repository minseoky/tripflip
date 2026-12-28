// Rules v2 — 상태 8종(힘·약화·취약·용해·가시·축복·징크스·불씨): 규칙·스택·범위·감소 시점·플레이어 전용·면역.
// 근거: REDESIGN_V2 §4.8(표)·§4.4 턴 시작 4·턴 종료 3·적 턴, §5.2(삭제 상태 12종), 부록 B V14·V16.
// 계약: API_CONTRACT_V2 §2.2·§6·§4.3(REMOVED_STATUS), 결정 D19.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, firstEvent } from '../../helpers/index.js';
import { loadV2, v2Raw, startV2, tossAs, handInst, makePouchV2, coin, face, applyOp, checkV2Invariants } from '../../helpers/v2.js';

let V;
let C;
describe('Rules v2 · status(상태 8종)', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  const hitsOn = (events, target) => eventsOf(events, 'damage').filter((e) => e.target === target);
  const endTurn = (s) => V.dispatch(C, s, { type: 'cashout' });

  describe('§2.2 열거형', () => {
    test('STATUS_KEYS 8종 · 범위 · 플레이어 전용 · 감소 목록', () => {
      assert.deepEqual([...V.STATUS_KEYS], ['strength', 'weak', 'vulnerable', 'melt', 'spikes', 'blessed', 'jinx', 'ember']);
      assert.deepEqual(V.STATUS_RANGE.strength, [-99, 99]);
      assert.deepEqual(V.STATUS_RANGE.blessed, [0, 6]);
      assert.deepEqual(V.STATUS_RANGE.jinx, [0, 6]);
      assert.deepEqual(V.STATUS_RANGE.ember, [0, 5]);
      for (const k of ['weak', 'vulnerable', 'melt', 'spikes']) assert.deepEqual(V.STATUS_RANGE[k], [0, 99]);
      assert.deepEqual([...V.PLAYER_ONLY_STATUSES].sort(), ['blessed', 'ember', 'jinx']);
      assert.deepEqual([...V.PLAYER_DECAY].sort(), ['blessed', 'ember', 'jinx', 'vulnerable', 'weak']);
      assert.deepEqual([...V.ENEMY_DECAY].sort(), ['vulnerable', 'weak']);
    });
    test('v1 상태(민첩·허약·재생·기절·표적·글리치·저주·혼미·틸트·냉정·과열)는 콘텐츠 검증 REMOVED_STATUS', () => {
      for (const st of ['dexterity', 'frail', 'regen', 'stun', 'marked', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']) {
        const raw = v2Raw((r) => { r.coins.coins.push(coin('COM_bad_status', face(0, { instant: [applyOp(st, 1)] }), face(0, {}))); });
        const v = V.validateContent(raw);
        assert.equal(v.ok, false, st);
        assert.ok(v.errors.some((e) => e.code === 'REMOVED_STATUS' && e.id === 'COM_bad_status'), `${st}: ${JSON.stringify(v.errors)}`);
      }
    });
  });

  describe('힘 strength — 공격 1타 +n(배수 전)', () => {
    test('적 힘 2 → 강타 10 이 12', () => {
      const s = startV2(V, C, { enemies: ['EN_hitter'] }, (x) => { x.enemies[0].statuses.strength = 2; });
      assert.equal(hitsOn(endTurn(s).events, 'player')[0].amount, 12);
    });
    test('플레이어 힘 2 · 열기 7 → (6+2)×2.2 = 17', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 5; x.player.statuses.strength = 2; });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      assert.equal(hitsOn(endTurn(t).events, 'e0').find((e) => e.kind === 'attack').amount, 17);
    });
    test('힘은 감소하지 않는다', () => {
      const s = startV2(V, C, {}, (x) => { x.player.statuses.strength = 2; });
      assert.equal(endTurn(s).state.player.statuses.strength, 2);
    });
  });

  describe('약화 weak — 주는 피해 ×3/4, 얻는 방어 ×3/4', () => {
    test('플레이어 약화: 방어 6 → 4', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) }, (x) => { x.player.statuses.weak = 1; });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      const b = eventsOf(endTurn(t).events, 'block').find((e) => e.target === 'player' && e.delta > 0);
      assert.equal(b.delta, 4);
    });
    test('적 약화: 강타 10 → 7', () => {
      const s = startV2(V, C, { enemies: ['EN_hitter'] }, (x) => { x.enemies[0].statuses.weak = 1; });
      assert.equal(hitsOn(endTurn(s).events, 'player')[0].amount, 7);
    });
    test('플레이어 약화는 플레이어 턴 종료에 −1', () => {
      const s = startV2(V, C, {}, (x) => { x.player.statuses.weak = 2; });
      assert.equal(endTurn(s).state.player.statuses.weak, 1);
    });
    test('적 약화는 그 적의 행동 뒤 −1(행동 중엔 적용)', () => {
      const s = startV2(V, C, { enemies: ['EN_hitter'] }, (x) => { x.enemies[0].statuses.weak = 2; });
      const res = endTurn(s);
      assert.equal(hitsOn(res.events, 'player')[0].amount, 7);
      assert.equal(res.state.enemies[0].statuses.weak, 1);
    });
  });

  describe('취약 vulnerable — 받는 공격 피해 ×3/2', () => {
    test('플레이어 취약 2: 턴 종료에 1 로 줄어도 적 행동 때 남아 있다 → 강타 10 이 15', () => {
      const s = startV2(V, C, { enemies: ['EN_hitter'] }, (x) => { x.player.statuses.vulnerable = 2; });
      const res = endTurn(s);
      assert.equal(hitsOn(res.events, 'player')[0].amount, 15);
      assert.equal(res.state.player.statuses.vulnerable, 1);
    });
    test('플레이어 취약 1 은 적 행동 전(플레이어 턴 종료)에 사라진다', () => {
      const s = startV2(V, C, { enemies: ['EN_hitter'] }, (x) => { x.player.statuses.vulnerable = 1; });
      const res = endTurn(s);
      assert.equal(hitsOn(res.events, 'player')[0].amount, 10);
      assert.ok(!('vulnerable' in res.state.player.statuses), '값 0 이면 키 삭제');
    });
  });

  describe('용해 melt — 턴 시작 체력 −n(방어 무시) 후 n−1', () => {
    test('플레이어 용해 3 → 다음 턴 시작 체력 −3, 용해 2', () => {
      const s = startV2(V, C, { enemies: ['EN_idle'] }, (x) => { x.player.statuses.melt = 3; });
      const res = endTurn(s);
      const m = eventsOf(res.events, 'damage').find((e) => e.kind === 'melt' && e.target === 'player');
      assert.equal(m.amount, 3);
      assert.equal(res.state.player.hp, 67);
      assert.equal(res.state.player.statuses.melt, 2);
    });
    test('적 용해 2 → 적 턴 시작에 체력 −2, 용해 1', () => {
      const s = startV2(V, C, { enemies: ['EN_idle'] }, (x) => { x.enemies[0].statuses.melt = 2; });
      const res = endTurn(s);
      assert.equal(res.state.enemies[0].hp, 298);
      assert.equal(res.state.enemies[0].statuses.melt, 1);
    });
  });

  describe('가시 spikes — 공격 1타를 받을 때 공격자에게 n 비공격 피해', () => {
    test('플레이어 가시 2 · 적 연타 3×2 → 적이 가시 피해 2×2', () => {
      const s = startV2(V, C, { enemies: ['EN_double'] }, (x) => { x.player.statuses.spikes = 2; });
      const res = endTurn(s);
      const sp = eventsOf(res.events, 'damage').filter((e) => e.kind === 'spikes');
      assert.deepEqual(sp.map((e) => [e.target, e.amount]), [['e0', 2], ['e0', 2]]);
      assert.equal(res.state.enemies[0].hp, 26);
    });
    test('적 가시 2 · 플레이어 피해 3×3 → 플레이어가 가시 피해 6', () => {
      const s = startV2(V, C, { enemies: ['EN_idle'], pouch: makePouchV2(Array(5).fill('COM_multi')) }, (x) => { x.enemies[0].statuses.spikes = 2; });
      const t = tossAs(V, C, s, handInst(s), 'H').state;
      const res = endTurn(t);
      const sp = eventsOf(res.events, 'damage').filter((e) => e.kind === 'spikes' && e.target === 'player');
      assert.equal(sp.length, 3);
      assert.equal(sp.reduce((a, e) => a + e.amount, 0), 6);
    });
    test('가시는 감소하지 않는다', () => {
      const s = startV2(V, C, { enemies: ['EN_idle'] }, (x) => { x.player.statuses.spikes = 2; });
      assert.equal(endTurn(s).state.player.statuses.spikes, 2);
    });
  });

  describe('축복·징크스·불씨 — 플레이어 전용, 턴 종료 −1', () => {
    test('V16: 축복 1 → 다음 토스 pH 60, 징크스 1 → 40', () => {
      const b = startV2(V, C, {}, (x) => { x.player.statuses.blessed = 1; });
      assert.equal(firstEvent(tossAs(V, C, b, handInst(b), 'H').events, 'toss').pH, 60);
      const j = startV2(V, C, {}, (x) => { x.player.statuses.jinx = 1; });
      assert.equal(firstEvent(tossAs(V, C, j, handInst(j), 'H').events, 'toss').pH, 40);
    });
    test('턴 종료 감소: 축복 2→1, 징크스 1→삭제, 불씨 3→2', () => {
      const s = startV2(V, C, { enemies: ['EN_idle'] }, (x) => { Object.assign(x.player.statuses, { blessed: 2, jinx: 1, ember: 3 }); });
      const st = endTurn(s).state.player.statuses;
      assert.equal(st.blessed, 1);
      assert.ok(!('jinx' in st));
      assert.equal(st.ember, 2);
    });
    test('V14: 불씨는 턴 시작 잔열에 더해진다(적 턴에 받은 불씨 2)', () => {
      const s = startV2(V, C, { enemies: ['EN_ember_imp'] }, (x) => { x.player.heat = 7; });
      assert.equal(endTurn(s).state.player.heat, 6); // RULE1: (7−3) + 불씨 2
    });
    test('스택과 상한: 축복 1+1 = 2, 축복 상한 6, 불씨 상한 5', () => {
      const s = startV2(V, C);
      const r1 = V.resolveEffects(C, s, [applyOp('blessed', 1), applyOp('blessed', 1)]);
      assert.equal(r1.state.player.statuses.blessed, 2);
      const r2 = V.resolveEffects(C, s, [applyOp('blessed', 10), applyOp('ember', 9), applyOp('jinx', 8)]);
      assert.equal(r2.state.player.statuses.blessed, 6);
      assert.equal(r2.state.player.statuses.ember, 5);
      assert.equal(r2.state.player.statuses.jinx, 6);
    });
    test('플레이어 전용 상태는 target 을 무시하고 플레이어에게', () => {
      const s = startV2(V, C);
      const r = V.resolveEffects(C, s, [applyOp('blessed', 1, { target: 'enemy' }), applyOp('ember', 1, { target: 'allEnemies' })]);
      assert.equal(r.state.player.statuses.blessed, 1);
      assert.equal(r.state.player.statuses.ember, 1);
      assert.deepEqual(r.state.enemies[0].statuses, {});
    });
    test('emberImmune: 불씨 부여 차단(statusBlocked immune)', () => {
      const s = startV2(V, C, { extraModifiers: [{ emberImmune: true }] });
      const r = V.resolveEffects(C, s, [applyOp('ember', 2)]);
      assert.ok(!('ember' in r.state.player.statuses));
      const blocked = firstEvent(r.events, 'statusBlocked');
      assert.equal(blocked.status, 'ember');
      assert.equal(blocked.reason, 'immune');
    });
    test('ignoreFirstJinx: 첫 징크스 차단(jinxShield), 두 번째는 걸린다', () => {
      const s = startV2(V, C, { enemies: ['EN_jinxer'], extraModifiers: [{ ignoreFirstJinx: 1 }] });
      assert.equal(s.player.jinxShield, 1);
      const t1 = endTurn(s);
      assert.equal(firstEvent(t1.events, 'statusBlocked').reason, 'jinxShield');
      assert.equal(t1.state.player.jinxShield, 0);
      assert.ok(!('jinx' in t1.state.player.statuses));
      const t2 = endTurn(t1.state);
      assert.equal(t2.state.player.statuses.jinx, 1);
    });
  });

  describe('적 상태 부여·불변 조건', () => {
    test('코인 apply: 적 약화 1 / 적 취약 1 (기본 대상 enemy)', () => {
      const s = startV2(V, C, { enemies: ['EN_idle'], pouch: makePouchV2(Array(5).fill('COM_weakener')) });
      const h = tossAs(V, C, s, handInst(s), 'H').state;
      assert.equal(endTurn(h).state.enemies[0].statuses.weak, undefined, '적 약화 1 은 적 행동 뒤 소멸');
      const t = tossAs(V, C, s, handInst(s), 'T').state;
      const res = endTurn(t);
      const st = eventsOf(res.events, 'status').find((e) => e.target === 'e0' && e.status === 'vulnerable');
      assert.equal(st.value, 1);
      assert.deepEqual(checkV2Invariants(res.state), []);
    });
    test('적 행동으로 플레이어에게 약화 부여(hinder)', () => {
      const s = startV2(V, C, { enemies: ['EN_weakener'] });
      assert.equal(endTurn(s).state.player.statuses.weak, 1);
    });
  });
});
