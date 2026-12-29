// Rules v2 튜토리얼 전투의 단계 목록(5장 · 하위 단계 11개; 상한 12 는 copy.js 의 MAX_STEPS_V2 를 테스트가 강제).
// 장(ch): throw 던지기 · stack 쌓기 · heat 열기와 터짐(보고 → 일부러 터뜨리고 → 결과) · settle 정산(배수 보고 → 누르기) · intent 적의 숫자(+끝).
// 직접 해 보는 단계(action) 위주 — 설명만 하는 info 는 4개(열기·터짐 결과·배수·적의 숫자)뿐이고 끝 안내가 하나 더 있다.
// 문구는 copy.js, 수치(터짐·배수·피해)는 scenario.js 의 고정 시나리오를 test/client/tutorial_v2.test.js 가 검증한다.
import { COPY_V2 } from './copy.js';
import { padRect } from '../spotlight.js';
import { tableRect, tableHitRect } from '../battle_rects.js';
import { GAUGE2, gaugeRowY } from '../../battle/v2/hud.js';
import { THROW_BTN, THROW_HIT, CASHOUT_BTN, CASHOUT_HIT } from '../../battle/v2/buttons.js';

/** 적 머리 위 의도(아이콘 + 한 단어 + 숫자): stage.drawOverhead 의 by = max(54, top) − 10, 의도는 by − 22. */
export const intentRect2 = (cx, headY) => ({ x: cx - 50, y: Math.max(54, headY) - 10 - 28, w: 100, h: 26 });

/** 열기 게이지 전체(칸·라벨·"터짐 n%" 큰 글씨까지). battle/v2/explain.js 의 gaugeRectV2 와 같은 영역. */
export const gaugeRect2 = () => ({ x: 0, y: GAUGE2.y - 4, w: GAUGE2.hotW, h: gaugeRowY(0) + GAUGE2.h + 60 - (GAUGE2.y - 4) });
/** "지금 정산하면 피해 · 방어 · ×배수" 한 줄(판 아래 오른쪽 정렬, 폭은 내용에 따라 다르니 넉넉히). */
export const settleLineRect = () => ({ x: 150, y: 232, w: 204, h: 17 });
export const throwBtnRect = () => padRect(THROW_BTN, 3);
export const cashoutBtnRect = () => padRect(CASHOUT_BTN, 3);

/** 플레이어 체력 막대(+방어 배지): stage.playerHpAnchor() 기준. */
export function playerHpRect2(S) {
  const a = S.stage.playerHpAnchor();
  return { x: a.cx - (a.w >> 1) - 4, y: a.by - 7, w: a.w + 8 + 44, h: 22 };
}

/** 안내 문구에 끼우는 열기·배수: 화면(hud.js)과 같은 값 — 표시 열기(heatShown)와 같은 열기 칸의 배수(hv.table). FX48 */
export function hudHeatMult(S) {
  if (S.refreshHeat) S.refreshHeat();
  const shown = S.heatShown ?? S.real.player.heat;
  const heat = Math.max(0, Math.min(10, Math.round(shown)));
  const row = S.hv && S.hv.table ? S.hv.table[heat] : null;
  return { heat, mult: row ? row.mult : 100, bust: row ? row.bust : 0 };
}

/** 단계 목록 생성. S = v2 전투 세션. */
export function buildStepsV2(S) {
  const eng = () => S.real;
  const firstOf = (id) => eng().hand.find((c) => c.id === id) || null;
  const handIdx = (inst) => S.disp.hand.findIndex((c) => c.inst === inst);
  const coinCenter = (inst) => {
    const i = handIdx(inst);
    if (i < 0) return { x: 320, y: 312 };
    const p = S.ht.handCenter(inst, i, S.disp.hand.length);
    return { x: p.x, y: p.y };
  };
  const coinRect = (inst) => { const i = handIdx(inst); if (i < 0) return null; const c = coinCenter(inst); return { x: c.x - 20, y: c.y - 20, w: 40, h: 64 }; }; // 코인 + 아래 면 요약(🔥·수치) 두 줄까지
  /** 손의 코인 전부(+면 요약 줄): 불꽃(열기) 설명용. */
  const handRectAll = () => {
    const rs = S.disp.hand.map((c) => coinRect(c.inst)).filter(Boolean);
    if (!rs.length) return null;
    const x0 = Math.min(...rs.map((r) => r.x)); const x1 = Math.max(...rs.map((r) => r.x + r.w));
    return { x: x0, y: rs[0].y, w: x1 - x0, h: rs[0].h };
  };
  // 연출이 끝난 뒤 잠깐(숫자 팝업이 사라질 때까지) 더 기다렸다가 설명을 띄운다.
  let calmSince = -1;
  const settled = () => {
    if (!(S.canAct() && !S.dir.busy && S.dir.jobs.length === 0)) { calmSince = -1; return false; }
    if (calmSince < 0) calmSince = S.tick;
    return S.tick - calmSince >= 30;
  };
  const live = () => S.disp.enemies.find((e) => e.alive) || S.disp.enemies[0];
  const enemyX = () => { const e = live(); const u = e ? S.stage.unit(e.instId) : null; return u ? Math.round(u.actor.x) : 500; };
  const enemyHead = () => { const e = live(); return e ? S.stage.head(e.instId).y : 100; };
  const tossOf = (a) => a.type === 'toss';
  const tableTarget = { x: 254, y: 176 };

  const info = (id, ch, copy, targets, o = {}) => ({ id, ch, chLabel: true, kind: 'info', title: copy.title, body: copy.body, targets, noBack: true, ...o });

  /** 특정 코인(id 의 손 첫 장)을 던지게 하는 행동 단계. force = FORCE 키. */
  const throwStep = (id, ch, copy, coin, force, o = {}) => {
    const inst = () => { const c = firstOf(coin); return c ? c.inst : null; };
    let want = null;
    return {
      id, ch, chLabel: true, kind: 'action', prefer: 'top', title: copy.title, body: copy.body, force, noBack: true, ...o,
      onEnter() { want = inst(); S.sel = null; },
      targets: () => [coinRect(inst()), tableRect(), ...(o.extraTargets ? o.extraTargets() : [])].filter(Boolean),
      allow: () => [coinRect(inst()), tableHitRect(), THROW_HIT].filter(Boolean),
      hint: () => ({ from: coinCenter(inst()), to: tableTarget }),
      accept: (a) => tossOf(a) && a.inst === inst(),
      done: () => !!want && (o.doneWhen ? o.doneWhen(want) : eng().table.some((c) => c.inst === want)),
      when: o.when || settled,
    };
  };

  return [
    throwStep('throw1', 'throw', COPY_V2.throw1, 'BAS_jab', 'a', { when: () => S.canAct() && !S.dir.busy }),
    throwStep('stack', 'stack', COPY_V2.stack, 'BAS_jab', 'b'),
    info('heat', 'heat', { title: COPY_V2.heat.title, body: () => COPY_V2.heat.body(hudHeatMult(S).bust) }, () => [gaugeRect2(), handRectAll()].filter(Boolean), { when: settled, prefer: 'top' }),
    throwStep('burst', 'heat', COPY_V2.burst, 'GLM_fortune_dart', 'burst', { extraTargets: () => [gaugeRect2()], doneWhen: () => eng().stats.busts > 0, minTicks: 30 }),
    info('bustDone', 'heat', COPY_V2.bustDone, () => [tableRect(), gaugeRect2()], { when: settled, prefer: 'right' }),
    throwStep('throw3', 'settle', COPY_V2.throw3, 'BAS_jab', 'safe'),
    throwStep('throw4', 'settle', COPY_V2.throw4, 'BAS_shell', 'safe'),
    info('mult', 'settle', { title: COPY_V2.mult.title, body: () => { const h = hudHeatMult(S); return COPY_V2.mult.body(h.heat, h.mult); } }, () => [gaugeRect2(), settleLineRect()], { when: settled, prefer: 'top', avoid: () => [tableRect()] }),
    {
      id: 'cashout', ch: 'settle', chLabel: true, kind: 'action', prefer: 'top', avoid: () => [tableRect()], title: COPY_V2.cashout.title, body: COPY_V2.cashout.body, noBack: true, when: () => S.canAct() && !S.dir.busy,
      onEnter() { S.sel = null; },
      targets: () => [cashoutBtnRect(), settleLineRect()],
      allow: () => [CASHOUT_HIT],
      hint: () => ({ from: { x: 500, y: 272 }, to: { x: 592, y: 318 }, period: 80 }),
      accept: (a) => a.type === 'cashout',
      done: () => eng().stats.cashouts > 0,
      after: 0,
    },
    info('intent', 'intent', COPY_V2.intent, () => [intentRect2(enemyX(), enemyHead()), playerHpRect2(S)], { when: () => eng().turn >= 2 && settled() && !S.note, prefer: 'bottom' }),
    info('finish', 'intent', COPY_V2.finish, [], { nextLabel: '끝내기' }),
  ];
}
