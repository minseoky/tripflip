// 튜토리얼 전투의 단계 목록(8단계; 상한 12 는 battle_copy.js 의 MAX_TUTORIAL_STEPS 를 테스트가 강제).
// 직관적인 요소(체력·방어·유물·더미 등)는 설명하지 않고, 나머지 규칙은 처음 일어났을 때 explain/ 가 해설한다.
// 문구는 battle_copy.js, 수치(피해 7+12 등)는 scenario.js 의 고정 시나리오를 test/client/tutorial_scenario.test.js 가 검증한다.
import { drawNodeRow, drawFaceKey } from './diagrams.js';
import { COPY } from './battle_copy.js';
import * as R from './battle_rects.js';

/** 단계 목록 생성. S = 전투 세션, env = {}. */
export function buildBattleSteps(S) {
  const eng = () => S.real;
  const firstOf = (id) => eng().hand.find((c) => c.id === id) || null;
  const dispIdx = (inst) => S.disp.hand.findIndex((c) => c.inst === inst);
  // 손패 칸은 코인이 빠져도 고정이라(DY-10) 구멍도 handtable 의 실제 칸을 따라간다.
  const coinRect = (inst) => { const i = dispIdx(inst); if (i < 0) return null; const sl = S.ht.slotOf(inst); return sl ? R.handCoinRect(sl.i, sl.n) : R.handCoinRect(i, S.disp.hand.length); };
  const coinCenter = (inst) => { const i = dispIdx(inst); if (i < 0) return { x: 320, y: 312 }; const sl = S.ht.slotOf(inst) || { i, n: S.disp.hand.length }; const p = S.ht.handCenter(inst, sl.i, sl.n); return { x: p.x, y: p.y }; };
  // 연출이 끝난 뒤 잠깐(숫자 팝업이 사라질 때까지) 더 기다렸다가 설명을 띄운다.
  let calmSince = -1;
  const settled = () => {
    if (!(S.canAct() && !S.dir.busy)) { calmSince = -1; return false; }
    if (calmSince < 0) calmSince = S.tick;
    return S.tick - calmSince >= 36;
  };
  const live = () => S.disp.enemies.find((e) => e.alive) || S.disp.enemies[0];
  const enemyX = () => { const e = live(); const u = e ? S.stage.unit(e.instId) : null; return u ? Math.round(u.actor.x) : R.enemyCx(1, 0); };
  const enemyHead = () => { const e = live(); return e ? S.stage.head(e.instId).y : 100; };
  const tossOf = (a) => a.type === 'toss' && !a.call;
  const tableTarget = { x: 254, y: 176 };
  const info = (id, ch, copy, targets, o = {}) => ({ id, ch, kind: 'info', title: copy.title, body: copy.body, targets, ...o });

  /** 특정 코인만 던지게 하는 행동 단계. */
  const throwStep = (id, copy, coin, force, o = {}) => {
    const inst = () => { const c = firstOf(coin); return c ? c.inst : null; };
    let want = null;
    return {
      id, ch: id, kind: 'action', prefer: 'top', title: copy.title, body: copy.body, force,
      onEnter() { want = inst(); S.sel = null; S.callSel = null; },
      targets: () => [coinRect(inst()), R.tableRect(), ...(o.extraTargets ? o.extraTargets() : [])].filter(Boolean),
      allow: () => [coinRect(inst()), R.tableHitRect()].filter(Boolean),
      hint: () => ({ from: coinCenter(inst()), to: tableTarget }),
      accept: (a) => tossOf(a) && a.inst === inst(),
      done: () => !!want && eng().table.some((c) => c.inst === want),
    };
  };

  return [
    info('welcome', 'welcome', COPY.welcome, [], { extraH: 34, draw: (g, r) => drawNodeRow(g, r) }),
    info('intent', 'battle', COPY.intent, () => [R.enemyHpRect(enemyX(), enemyHead()), R.enemyIntentRect(enemyX(), enemyHead()), R.hpRect(S.stage.head('player').y)], { prefer: 'bottom' }),
    throwStep('throw1', COPY.throw1, 'BAS_jab', 'jab'),
    info('stake', 'throw1', COPY.stake, () => [R.tableCoinRect(0)], { when: settled, extraH: 18, draw: (g, r) => drawFaceKey(g, r), prefer: 'bottom' }),
    info('gauge', 'throw1', COPY.gauge, () => [R.gaugeRect()], { prefer: 'right' }),
    throwStep('throw2', COPY.throw2, 'GLM_fortune_dart', 'dart', { extraTargets: () => [R.mojoRect()] }),
    {
      id: 'cashout', ch: 'cashout', kind: 'action', prefer: 'top', title: COPY.cashout.title, when: settled,
      body: () => COPY.cashout.body(Math.round(S.preview.damage)),
      onEnter() { S.sel = null; },
      targets: () => [R.cashoutRect(true)],
      allow: () => [R.cashoutButtonRect()],
      hint: () => ({ from: { x: 500, y: 250 }, to: { x: 592, y: 312 }, period: 80 }),
      accept: (a) => a.type === 'cashout',
      done: () => S.run.screen !== 'battle' || eng().phase === 'over',
      after: 0,
    },
    // 승리 연출이 끝나면(S.ending) 마지막 안내를 띄우고, 닫으면 허브로 나간다(battle.js 가 안내가 끝날 때까지 퇴장을 미룬다).
    info('finish', 'finish', COPY.finish, [], { when: () => !!S.ending && !S.dir.busy, nextLabel: '끝내기' }),
  ];
}
