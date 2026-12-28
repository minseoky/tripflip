// 런 pending(선택 대기) 처리: 이벤트·보상·유물 효과가 만든 `run.pending` 을 화면으로 풀어 `choose` 행동으로 되돌린다.
// 코인 대상 선택(제거·강화·합성·변환·면 교환)은 pouchView 를 pick 모드로 push, 카드형(코인/유물 선택·소모품 교체·유물 잃기)은 오버레이 선택기.
import { createPicker } from './picker.js';
import { runAct } from './flow.js';

const TITLES = {
  coinChoice: ['코인을 하나 골라요', ''], // 부제(건너뛰면 별빛 조각 +n)는 check() 가 채운다
  relicChoice: ['유물을 하나 골라요', ''],
  itemReplace: ['어떤 소모품과 바꿀까요?', '칸이 가득 찼어요. 고른 소모품은 사라져요 · 건너뛰면 새 것을 버려요'],
  loseRelic: ['잃을 유물을 골라요', '이 선택은 되돌릴 수 없어요'],
};

/** pending → pouchView pick 사양(코인 대상형). 카드형이면 null. */
export function pickSpecFor(pending) {
  switch (pending.kind) {
    case 'upgradeFace': {
      const byInst = new Map();
      for (const o of pending.options) { if (!byInst.has(o.inst)) byInst.set(o.inst, []); byInst.get(o.inst).push(o.face); }
      return { mode: 'face', kind: 'upgrade', title: '강화할 코인 면을 골라요', entries: [...byInst].map(([inst, faces]) => ({ inst, faces })), required: true };
    }
    case 'removeCoin':
      return { mode: 'single', kind: 'remove', title: pending.remaining > 1 ? `제거할 코인을 골라요 (${pending.remaining}장 남음)` : '제거할 코인을 골라요', entries: pending.options.map((inst) => ({ inst })), required: true };
    case 'merge':
      return { mode: 'merge', kind: 'merge', title: '합성할 같은 코인 두 장을 골라요', groups: pending.options, required: true };
    case 'transform':
      return { mode: 'single', kind: 'transform', title: '다른 코인으로 바꿀 코인을 골라요', entries: pending.options.map((inst) => ({ inst })), required: true };
    case 'swapFaces':
      return { mode: 'single', kind: 'swap', title: '앞면·뒷면을 맞바꿀 코인을 골라요', entries: pending.options.map((inst) => ({ inst })), required: true };
    default:
      return null;
  }
}

/** pouchView 결과 → choose 행동. */
export function chooseFromPick(pending, res) {
  if (!res) return null;
  if (pending.kind === 'merge') return res.a && res.b ? { type: 'choose', a: res.a, b: res.b } : null;
  if (pending.kind === 'upgradeFace') return res.inst && res.face ? { type: 'choose', inst: res.inst, face: res.face } : null;
  return res.inst ? { type: 'choose', inst: res.inst } : null;
}

/**
 * owner = { ui, onSettled(res) , refresh?() }. 반환 { check(), onResume(result), picker(s) 의 update/render/onInput 위임 }.
 * check(): run.pending 이 있으면 UI 를 열고 true. 선택이 끝나면 owner.onSettled(res) — 다시 pending 이 생기면 이어서 연다.
 */
export function createPendingFlow(ctx, owner) {
  const colsPicker = createPicker(ctx, owner.ui, { x: 20, y: 90, w: 600, h: 230 }, { layout: 'cols', overlay: true, onFly: null });
  colsPicker.addSkipButton(245, 322, 150, 28);
  const rowsPicker = createPicker(ctx, owner.ui, { x: 120, y: 64, w: 400, h: 260 }, { layout: 'rows', rowH: 70, overlay: true });
  rowsPicker.addSkipButton(245, 322, 150, 28);
  let current = null;

  function settle(res) {
    current = null;
    colsPicker.close();
    rowsPicker.close();
    if (owner.refresh) owner.refresh();
    // 선택이 이어질 때(면 강화 2회 등) 중간 단계의 이벤트도 놓치지 않도록 매 단계 알린다(결과 칩 누락 방지).
    if (owner.onStep) owner.onStep(res);
    if (!check() && owner.onSettled) owner.onSettled(res);
  }

  function act(action) {
    const res = runAct(ctx, action);
    if (!res) return false;
    settle(res);
    return true;
  }

  function check() {
    const run = ctx.state.run;
    if (!run || !run.pending || current) return !!current;
    const p = run.pending;
    current = p;
    const [title, t0] = TITLES[p.kind] || ['하나를 골라요', ''];
    const K = (ctx.content && ctx.content.constants) || {};
    const sub = p.kind === 'coinChoice' && p.skippable !== false ? `건너뛰면 별빛 조각 +${(K.SKIP_GOLD ?? 5) + ((run.modifiers && run.modifiers.skipGoldBonus) || 0)}` : t0;
    const target = { x: 466, y: 16 };
    if (p.kind === 'coinChoice') {
      colsPicker.open({
        title, sub, skippable: p.skippable !== false, skipLabel: '건너뛰기', entries: p.coins.map((id, i) => ({ kind: 'coin', id, mark: !!(p.coinMarks && p.coinMarks[i]) })), target: () => target,
        onPick: (i) => act({ type: 'choose', index: i }), onSkip: () => act({ type: 'choose', skip: true }),
      });
      return true;
    }
    if (p.kind === 'relicChoice' || p.kind === 'loseRelic') {
      const ids = p.kind === 'relicChoice' ? p.relics : p.options;
      rowsPicker.open({
        title, sub, skippable: p.kind === 'relicChoice', entries: ids.map((id) => ({ kind: 'relic', id })), target: () => ({ x: 300, y: 16 }),
        onPick: (i) => act(p.kind === 'relicChoice' ? { type: 'choose', index: i } : { type: 'choose', relicId: ids[i] }), onSkip: () => act({ type: 'choose', skip: true }),
      });
      return true;
    }
    if (p.kind === 'itemReplace') {
      const slots = ctx.state.run.items.map((id, slot) => (id ? { kind: 'item', id, slot, tag: `${slot + 1}번 칸 교체` } : null)).filter(Boolean);
      const fresh = ctx.content.getItem(p.item);
      rowsPicker.open({
        title, sub: `${sub}  (새 소모품: ${fresh.name} — ${fresh.text})`, skippable: true, skipLabel: '새 것을 버리기', entries: slots, target: () => ({ x: 440, y: 16 }),
        onPick: (i) => act({ type: 'choose', slot: slots[i].slot }), onSkip: () => act({ type: 'choose', skip: true }),
      });
      return true;
    }
    const spec = pickSpecFor(p);
    if (spec) {
      ctx.scenes.push('pouchView', { mode: 'pick', pick: spec });
      return true;
    }
    current = null;
    return false;
  }

  function onResume(result) {
    const run = ctx.state.run;
    if (!current || !run || !run.pending) { current = null; return false; }
    const action = chooseFromPick(run.pending, result);
    if (!action) { current = null; check(); return true; }
    if (!act(action)) { current = null; check(); }
    return true;
  }

  return {
    check, onResume,
    update() { colsPicker.update(); rowsPicker.update(); },
    render(g) { colsPicker.render(g); rowsPicker.render(g); },
    onInput(ev) { return colsPicker.onInput(ev) || rowsPicker.onInput(ev); },
    get active() { return colsPicker.active || rowsPicker.active || !!current; },
  };
}
