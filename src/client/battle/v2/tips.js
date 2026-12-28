// 전투 툴팁 v2: 열기 게이지·두 버튼·손/판 코인·적 의도·상태 8종(한 문장). 나머지(유물·소모품·체력·방어…)는 v1 tips.js 를 그대로 쓴다.
import { tipFor as tipForV1, drawTip } from '../tips.js';
import { C } from '../../text.js';
import { rollDetailLine, bustRunLine, liveBustStats } from '../bust_text.js';
import { STATUS_INFO_V2, statusLineV2, describeEffectsV2, intentChipParts, multText, bustStage, coinFormulaLines, settleFormulaLines } from './model.js';
import { stageText } from './hud.js';
import { oddsBarModel, barString } from './oddsbar.js';
import { badgeSentence, breakdownText, tossBustText } from './bustbadge.js';

import { carryHeat, headsChance } from '../../../shared/v2/index.js';
import { statusExplainer } from '../../keywords/status_explain.js';
import { curseCounts } from '../../gfx/cursechip.js';

export { drawTip };
const curseCountsOf = (v) => { try { return v.real ? curseCounts(v.content, v.real) : null; } catch { return null; } };

const SELF_KW = { gauge: ['heat'], pile: ['pouch'] };

/** 열기 게이지 툴팁 줄(순수 입력: heat, row(table[heat]), carryNext, safeHeat, ember). */
export function gaugeTipLines({ heat, row, carryNext, safeHeat = 0, ember = 0, roll = null, runLine = null, nextRow = null }) {
  const st = bustStage(row.bust);
  const lines = [
    { text: `열기 🔥${heat} · 이 열기에서 터지는 확률 ${row.bust}%`, color: stageText(st), font: 'md' },
    { text: '면에 적힌 만큼 열기가 먼저 오르고, 그 열기로 터짐을 판정해요. 이번 토스 터짐은 코인을 고르면 손 위 막대에 나와요.', color: C.white },
    { text: `배수 ${multText(row.mult)} — 정산할 때 코인의 면 피해에만 곱해져요.`, color: stageText(st) },
    ...(nextRow ? [{ text: `한 칸 더 오르면 터질 확률 ${row.bust}% → ${nextRow.bust}%`, color: stageText(bustStage(nextRow.bust)) }] : []), // FX26
    { text: `턴이 바뀌면 열기가 3 줄어요. 지금 정산하면 다음 턴 열기 ${Math.min(10, carryNext + ember)}.`, color: C.mauve_2 },
  ];
  if (safeHeat > 0) lines.push({ text: `열기 ${safeHeat}까지는 터지지 않아요.`, color: C.lime_3 });
  lines.push({ text: '터지면 판의 코인이 모두 사라지고 열기는 0이 돼요.', color: C.mauve_2 });
  if (roll) lines.push({ text: rollDetailLine(roll).replace('배드 트립', '터짐'), color: C.mauve_2 });
  if (runLine) lines.push({ text: runLine.replace(/배드 트립/g, '터짐'), color: C.mauve_2 });
  return lines;
}

const TIP_COLOR = { now: () => C.white, example: () => C.yellow_4, coin: () => C.yellow_4, decay: () => C.mauve_2, next: () => C.mauve_2, cap: () => C.mauve_2, end: () => C.mauve_2 };

/** 코인의 상태 반영 전 앞면 %(없으면 null) — "이 코인 60% → 90%" 의 앞쪽. */
function coinBasePct(v, inst) {
  try {
    const c = inst != null ? v.disp.hand.find((x) => x.inst === inst) : null;
    const view = c ? v.viewOf(c) : null;
    if (!view || view.heads === undefined) return null;
    return headsChance({ heads: view.heads, merged: view.merged }, { headsBonus: v.real ? v.real.modifiers.headsBonus : 0 }, v.content.constants);
  } catch { return null; }
}

/** 손 코인 호버(FX31): 축복·징크스가 이 코인 앞면 확률을 얼마나 바꾸는지 한 줄. 상태가 없으면 null. */
export function headsStatusLine(v, c) {
  const st = v.disp.player.statuses || {};
  const b = st.blessed || 0;
  const j = st.jinx || 0;
  if (!b && !j) return null;
  const base = coinBasePct(v, c.inst);
  if (base == null) return null;
  const after = headsChance({ heads: v.viewOf(c).heads, merged: v.viewOf(c).merged }, { blessed: b, jinx: j, headsBonus: v.real ? v.real.modifiers.headsBonus : 0 }, v.content.constants);
  const tags = [b ? `축복 ${b}겹` : '', j ? `징크스 ${j}겹` : ''].filter(Boolean).join('·');
  return `${tags}: 앞면 ${base}% → ${after}%`;
}

/** 상태 호버 툴팁 줄(FX31): 제목 + statusExplainer 줄. 고른 코인이 있으면 그 코인의 확률 변화까지. side='enemy' 면 적이 가진 상태. */
export function statusTipLines(v, key, n, side = 'player') {
  const info = STATUS_INFO_V2[key];
  const heat = v.disp.player.heat;
  const x = statusExplainer(key, n, { side, phase: 'player', heat, carryHeat: (hh, e) => carryHeat(hh, e, v.content.constants), coinBase: side === 'player' ? coinBasePct(v, v.selInst) : null });
  const lines = [{ text: x.head, color: info.kind === 'buff' ? C.lime_3 : C.magenta_3, font: 'md' }];
  for (const l of x.lines) lines.push({ text: l.text, color: (TIP_COLOR[l.kind] || TIP_COLOR.now)(), kw: false });
  return lines;
}

/** 핫 영역 → 툴팁 내용({coin} | {lines, kwIds?, exclude?}). */
export function tipForV2(v, h, opts = {}) {
  const t = tipForV2Raw(v, h, opts);
  if (t && SELF_KW[h.kind]) t.exclude = [...(t.exclude || []), ...SELF_KW[h.kind]];
  return t;
}

function tipForV2Raw(v, h, opts = {}) {
  const { content, disp } = v;
  switch (h.kind) {
    case 'handCoin': {
      const c = disp.hand[h.index];
      if (!c) return null;
      const od = v.oddsOf(c.inst);
      const model = od ? oddsBarModel(od, v.viewOf(c)) : null;
      // 터질 확률 합계는 손 위 던지기 직전 막대가 이미 보여 준다 — 툴팁에서 되풀이하지 않는다(KID: 같은 숫자가 두 군데).
      void model;
      const bd = v.badges && v.showProb ? v.badges.get(c.inst) : null;
      if (opts.level === 'normal') return { coin: v.viewOf(c), level: 'normal', normal: { bust: bd ? { text: tossBustText(bd), kind: bd.kind } : null, hint: opts.hint || null } }; // FX29a
      const bust = bd ? { kind: bd.kind, lines: [badgeSentence(bd), breakdownText(bd)].filter(Boolean) } : null; // FX26
      return { coin: v.viewOf(c), odds: od ? { pH: od.pH, pJ: od.pJ } : null, extra: headsStatusLine(v, c), counts: curseCountsOf(v), bust };
    }
    case 'tableCoin': {
      const e = disp.table[h.index];
      if (!e) return null;
      const pv = v.previewMap.get(e.inst);
      let name = e.id;
      try { name = content.getCoin(e.id).name; } catch { /* id 그대로 */ }
      if (opts.level === 'normal') { // FX29a: 나온 면 하나 + 지금 정산하면 한 줄
        const bits = [];
        if (pv) { if (pv.damage) bits.push(`피해 ${pv.damage}`); if (pv.block) bits.push(`방어 ${pv.block}`); if (pv.heal) bits.push(`회복 ${pv.heal}`); }
        const note = e.miss ? '콜이 빗나가 무효예요.' : bits.length ? `지금 정산하면 ${bits.join(' · ')}` : null;
        return { coin: v.viewOf(e), level: 'normal', normal: { face: e.face === 'H' || e.face === 'T' ? e.face : null, extra: note, hint: opts.hint || null } };
      }
      const lines = pv ? coinFormulaLines(pv, { name, face: e.face }) : [];
      return { coin: v.viewOf(e), odds: null, extra: lines.length ? lines.join('\n') : null, counts: curseCountsOf(v) };
    }
    case 'intent':
    case 'enemy': return enemyTipV2(v, h.id);
    case 'status': { // FX31: 지금 값 기준 계산(효과·예시·줄어드는 시점·상한) — statusExplainer 한 곳
      const info = STATUS_INFO_V2[h.status];
      if (!info) return null;
      return { lines: statusTipLines(v, h.status, h.n, String(h.owner || '').startsWith('e:') ? 'enemy' : 'player'), exclude: [h.status], panel: false };
    }
    case 'gauge': {
      const heat = Math.round(v.heatShown);
      const hv = v.heatView;
      const row = hv.table[Math.max(0, Math.min(10, heat))];
      return { lines: gaugeTipLines({ heat, row, nextRow: heat < 10 ? hv.table[heat + 1] : null, carryNext: carryHeat(heat, 0, v.content.constants), safeHeat: hv.safeHeat, ember: disp.player.statuses.ember || 0, roll: v.lastRoll, runLine: v.run && v.run.stats ? bustRunLine(liveBustStats(v.run)) : null }) };
    }
    case 'settleLine': {
      const pvs = v.previewMap ? [...v.previewMap.values()] : [];
      const f = settleFormulaLines(pvs, v.preview || { damage: 0, block: 0, heal: 0 }, v.previewMult || 100).map((text) => ({ text, color: C.yellow_4 }));
      return { panel: false, lines: [{ text: '지금 정산하면', color: C.yellow_3, font: 'md' }, { text: '판 위의 코인이 왼쪽부터 차례로 효과를 내요. 피해에만 배수가 곱해져요.', color: C.white }, ...f] };
    }
    case 'throw': return { lines: [{ text: '던지기', color: C.orange_4, font: 'md' }, { text: v.selInst ? '고른 코인을 던져요. 코인을 위로 끌어 올려도 돼요 (Enter).' : '손에서 코인을 먼저 골라요 (1~9).', color: C.white }] };
    case 'cashout': return { panel: false, lines: [{ text: '정산', color: C.yellow_4, font: 'md' }, { text: '판 위의 코인 효과를 한꺼번에 내고 턴을 끝내요 (Space).', color: C.white }, { text: '판이 비어 있어도 누를 수 있어요.', color: C.mauve_2 }] };
    default: return tipForV1(v, h);
  }
}

/** 적 호버 한 장: 이름·체력 → 이번 행동(의도) → 상태 → 특징 → 대상 안내. 용어 패널은 붙이지 않는다(FX16-4: 겹치는 툴팁 1개). */
export function enemyTipV2(v, instId) {
  const { content, disp } = v;
  const e = disp.enemies.find((x) => x.instId === instId);
  if (!e) return null;
  const def = content.getEnemy(e.id);
  const lines = [{ text: `${def.name}  ${e.hp}/${e.maxHp}`, color: C.yellow_3, font: 'md' }];
  if (e.block > 0) lines.push({ text: `방어 ${e.block}`, color: C.cyan_3 });
  const mv = e.move ? def.moves[e.move] : null;
  const view = e.view;
  if (!mv || (view && view.hidden)) lines.push({ text: '다음 행동: 숨기고 있어요.', color: C.mauve_2 });
  else {
    const chip = intentChipParts(view);
    if (chip.length) {
      // FX24-5: 칩에 보이는 구성요소마다 한 줄 풀이(복합 행동도 전부)
      lines.push({ text: `${view && view.phaseSkip ? '다음 턴 행동' : '다음 행동'}: ${mv.name}`, color: C.orange_3 });
      for (const c of chip) lines.push({ text: c.line, color: C.white });
    } else {
      const d = describeEffectsV2(mv.effects);
      lines.push({ text: `${view && view.phaseSkip ? '다음 턴 행동' : '다음 행동'}: ${mv.name}${d ? ` — ${d}` : ''}`, color: C.orange_3 });
    }
    // FX28: 단계 전환 — 전환한 턴에는 행동을 건너뛰고, 새 단계 행동은 다음 턴부터
    if (view && view.phaseSkip) lines.push({ text: '단계가 바뀌었어요. 이번 턴은 쉬고, 이 행동은 다음 턴에 해요.', color: C.magenta_3 });
    else if (e.shift) lines.push({ text: '이번 정산으로 단계가 바뀌어요. 이번 턴 행동은 건너뛰어요.', color: C.magenta_3 });
    if (view && view.total != null && view.times > 1) lines.push({ text: `총 ${view.total} 피해 예정(방어로 막을 수 있어요).`, color: C.mauve_2 });
  }
  for (const [key, n] of Object.entries(e.statuses || {})) {
    const info = STATUS_INFO_V2[key];
    if (info && n) lines.push({ text: statusLineV2(key, n, 'enemy'), color: info.kind === 'buff' ? C.lime_3 : C.magenta_3, kw: false });
  }
  if (def.mechanic) lines.push({ text: def.mechanic, color: C.white });
  if (disp.enemies.filter((x) => x.alive).length > 1) lines.push({ text: v.targetId === e.instId ? '← 지금 공격 대상' : '눌러서 공격 대상으로 지정', color: C.yellow_3 });
  return { lines, panel: false };
}

export { barString };
