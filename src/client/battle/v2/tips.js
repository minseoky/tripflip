// 전투 툴팁 v2: 열기 게이지·두 버튼·손/판 코인·적 의도·상태 8종(한 문장). 나머지(유물·소모품·체력·방어…)는 v1 tips.js 를 그대로 쓴다.
import { tipFor as tipForV1, drawTip as drawTipV1 } from '../tips.js';
import { C, PAL, drawText, wrapText } from '../../text.js';
import { drawPanel } from '../../gfx/sprites.js';
import { placePanel, noteTipRect } from '../../tooltip.js';
import { tipFonts, tipLh, tipW } from '../../gfx/tipfont.js';
import { rollDetailLine, bustRunLine, liveBustStats } from '../bust_text.js';
import { STATUS_INFO_V2, statusLineV2, describeEffectsV2, intentChipParts, multText, multSourceLine, multBonusSource, bustStage, coinFormulaLines, settleFormulaLines } from './model.js';
import { stageText } from './hud.js';
import { oddsBarModel, barString } from './oddsbar.js';
import { badgeSentence, breakdownText, tossBustText } from './bustbadge.js';

import { carryHeat, headsChance } from '../../../shared/v2/index.js';
import { statusExplainer } from '../../keywords/status_explain.js';
import { curseCounts } from '../../gfx/cursechip.js';

const curseCountsOf = (v) => { try { return v.real ? curseCounts(v.content, v.real) : null; } catch { return null; } };

const SELF_KW = { gauge: ['heat'], pile: ['pouch'] };
const decayOf = (v) => v.content.constants.HEAT_DECAY_FLAT ?? 3; // 턴 사이 열기 감소량(0 이면 이월 — DIFF1)

/** 열기 게이지 툴팁 줄(순수 입력: heat, row(table[heat]), carryNext, safeHeat, ember). */
export function gaugeTipLines({ heat, row, carryNext, safeHeat = 0, ember = 0, roll = null, runLine = null, nextRow = null, decay = 3, multSrc = '' }) {
  const st = bustStage(row.bust);
  const lines = [
    { text: `열기 🔥${heat} · 이 열기에서 터지는 확률 ${row.bust}%`, color: stageText(st), font: 'md' },
    { text: '면에 적힌 만큼 열기가 먼저 오르고, 그 열기로 터짐을 판정해요. 이번 토스 터짐은 코인을 고르면 손 위 막대에 나와요.', color: C.white },
    { text: `배수 ${multText(row.mult)}${multSrc ? ` (${multSrc})` : ''} — 정산할 때 코인의 면 피해와 방어에 곱해져요.`, color: stageText(st) },
    ...(nextRow ? [{ text: `한 칸 더 오르면 터질 확률 ${row.bust}% → ${nextRow.bust}%`, color: stageText(bustStage(nextRow.bust)) }] : []), // FX26
    { text: decay > 0 ? `턴이 바뀌면 열기가 ${decay} 줄어요. 지금 정산하면 다음 턴 열기 ${Math.min(10, carryNext + ember)}.` : `열기는 턴이 바뀌어도 그대로 남아요. 식히기나 터짐으로만 내려가요.${ember > 0 ? ` 다음 턴은 불씨 ${ember}가 더해져 열기 ${Math.min(10, carryNext + ember)}로 시작해요.` : ''}`, color: C.mauve_2 },
  ];
  if (safeHeat > 0) lines.push({ text: `열기 ${safeHeat}까지는 터지지 않아요.`, color: C.lime_3 });
  lines.push({ text: '터지면 판의 코인이 모두 사라지고 열기는 0이 돼요.', color: C.mauve_2 });
  if (roll) lines.push({ text: rollDetailLine(roll).replace('배드 트립', '터짐'), color: C.mauve_2, optional: true });
  if (runLine) lines.push({ text: runLine.replace(/배드 트립/g, '터짐'), color: C.mauve_2, optional: true });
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

/** 손·판 코인의 지금 확률 { pH, pJ }(FX79) — 엔진 coinChances. 세션이 못 주면 드라이런 값, 그것도 없으면 null(기본값 표기). */
function liveOddsOf(v, c, od) {
  const ch = v.chancesOf ? v.chancesOf(c) : null;
  if (ch) return ch;
  return od && od.pH != null ? { pH: od.pH, pJ: od.pJ } : null;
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
      const live = liveOddsOf(v, c, od); // FX79: 기본·상세·호버가 같은 tossChances 값
      if (opts.level === 'basic') return { coin: v.viewOf(c), level: 'basic', normal: { bust: bd ? { text: tossBustText(bd), kind: bd.kind } : null, odds: live } }; // FX41(기본)
      const bust = bd ? { kind: bd.kind, lines: [badgeSentence(bd), breakdownText(bd)].filter(Boolean) } : null; // FX26
      return { coin: v.viewOf(c), odds: live, extra: headsStatusLine(v, c), counts: curseCountsOf(v), bust };
    }
    case 'tableCoin': {
      const e = disp.table[h.index];
      if (!e) return null;
      const pv = v.previewMap.get(e.inst);
      let name = e.id;
      try { name = content.getCoin(e.id).name; } catch { /* id 그대로 */ }
      if (opts.level === 'basic') { // FX41: 나온 면 하나 + 지금 정산하면 한 줄
        const bits = [];
        if (pv) { if (pv.damage) bits.push(`피해 ${pv.damage}`); if (pv.block) bits.push(`방어 ${pv.block}`); if (pv.heal) bits.push(`회복 ${pv.heal}`); }
        const note = e.miss ? '콜이 빗나가 무효예요.' : bits.length ? `지금 정산하면 ${bits.join(' · ')}` : null;
        return { coin: v.viewOf(e), level: 'basic', normal: { odds: liveOddsOf(v, e, null), face: e.face === 'H' || e.face === 'T' ? e.face : null, extra: note } };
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
      const heat = Math.max(0, Math.min(10, Math.round(v.heatShown)));
      const hv = v.heatView;
      const row = hv.table[heat];
      const table = { heat, rows: hv.table.map((r) => ({ bust: r.bust, mult: r.mult })) };
      const src = multSourceLine(row.mult, v.content.constants.MULT_PCT[heat], multBonusSource(v.content, v.real ? v.real.relics : [])); // FX69·FX70: 보너스가 있으면 합계 옆에 출처(유물 이름)
      if (opts.level !== 'detail') return { heatTable: table, rule: (decayOf(v) > 0 ? `열기가 높을수록 터질 확률과 배수가 함께 커져요. 턴이 바뀌면 열기가 ${decayOf(v)} 줄어요.` : '열기가 높을수록 터질 확률과 배수가 함께 커져요. 열기는 턴이 바뀌어도 그대로 남아요.') + (src ? ` 지금 배수는 ${src}.` : ''), exclude: ['heat'] }; // UIQ1: 기본 = 표 + 규칙 한 줄(≤ 14줄), 자세히는 Shift·길게 누르기
      return { heatTable: table, lines: gaugeTipLines({ heat, row, nextRow: heat < 10 ? hv.table[heat + 1] : null, carryNext: carryHeat(heat, 0, v.content.constants), safeHeat: hv.safeHeat, ember: disp.player.statuses.ember || 0, decay: decayOf(v), multSrc: src, roll: v.lastRoll, runLine: v.run && v.run.stats ? bustRunLine(liveBustStats(v.run)) : null }) };
    }
    case 'settleLine': {
      const pvs = v.previewMap ? [...v.previewMap.values()] : [];
      const f = settleFormulaLines(pvs, v.preview || { damage: 0, block: 0, heal: 0 }, v.previewMult || 100).map((text) => ({ text, color: C.yellow_4 }));
      return { panel: false, lines: [{ text: '지금 정산하면', color: C.yellow_3, font: 'md' }, { text: '판 위의 코인이 왼쪽부터 차례로 효과를 내요. 피해와 방어에 배수가 곱해져요.', color: C.white }, ...f] };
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

/**
 * 열기 띠 툴팁(UIQ1): 제목 한 줄 + 11행 표(열기·터짐%·배수, 현재 행 강조) + 규칙 한 줄. detail 이면 규칙 아래에 설명 줄을 덧붙인다.
 * 표는 숫자 열 오른쪽 정렬이라 기본 글꼴(body)의 고정 자리로 그린다.
 */
function drawHeatTableTip(g, tip, anchor, prefer) {
  const F = tipFonts();
  const W = tipW();
  const lhT = tipLh(F.title);
  const lhB = tipLh(F.body);
  const { heat, rows } = tip.heatTable;
  const cur = rows[heat];
  const title = wrapText(`열기 ${heat} · 터짐 ${cur.bust}%`, W - 16, F.title);
  const rule = tip.rule ? wrapText(tip.rule, W - 16, F.body) : [];
  const extra = (tip.lines || []).map((l) => ({ ...l, wrapped: wrapText(l.text, W - 16, l.font ? F.title : F.body) }));
  let h = 8 + title.length * lhT + 3 + rows.length * lhB + (rule.length ? 4 + rule.length * lhB : 0);
  for (const l of extra) h += 2 + l.wrapped.length * tipLh(l.font ? F.title : F.body);
  h += 4;
  const size = { w: W, h };
  const p = placePanel(size, anchor, { prefer });
  if (globalThis.__tf) globalThis.__tf.tipLast = { text: [title.join(' '), ...rows.map((r, k) => `열기 ${k} ${r.bust}% ×${(r.mult / 100).toFixed(1)}`), tip.rule || ''].join('\n'), at: Date.now() };
  drawPanel(g, 'ui_frame_tooltip', p.x, p.y, W, h);
  noteTipRect('lines', { x: p.x, y: p.y, w: W, h });
  let y = p.y + 6;
  drawText(g, title.join('\n'), p.x + 8, y, { font: F.title, color: stageTextOf(cur.bust), lineHeight: lhT });
  y += title.length * lhT + 3;
  const colB = W - 8 - 52; // 터짐% 오른쪽 끝
  const colM = W - 8; // 배수 오른쪽 끝
  rows.forEach((r, k) => {
    const st = bustStage(r.bust);
    const here = k === heat;
    if (here) { g.globalAlpha = 0.55; g.fillStyle = PAL[29]; g.fillRect(p.x + 4, y - 1, W - 8, lhB); g.globalAlpha = 1; }
    const col = here ? C.white : stageTextOf(r.bust);
    g.globalAlpha = here || k > heat ? 1 : 0.72;
    drawText(g, `열기 ${k}`, p.x + 10, y, { font: F.body, color: col });
    drawText(g, `${r.bust}%`, p.x + colB, y, { font: F.body, color: col, align: 'right' });
    drawText(g, `×${(r.mult / 100).toFixed(1)}`, p.x + colM, y, { font: F.body, color: col, align: 'right' });
    g.globalAlpha = 1;
    void st;
    y += lhB;
  });
  if (rule.length) { y += 4; drawText(g, rule.join('\n'), p.x + 8, y, { font: F.body, color: C.mauve_2, lineHeight: lhB }); y += rule.length * lhB; }
  for (const l of extra) { y += 2; const f = l.font ? F.title : F.body; drawText(g, l.wrapped.join('\n'), p.x + 8, y, { font: f, color: l.color || C.white, lineHeight: tipLh(f) }); y += l.wrapped.length * tipLh(f); }
  return { x: p.x, y: p.y, w: W, h };
}
const stageTextOf = (bust) => stageText(bustStage(bust));

export function drawTip(g, tip, anchor, prefer, place = null) {
  if (tip && tip.heatTable) return drawHeatTableTip(g, tip, anchor, prefer);
  return drawTipV1(g, tip, anchor, prefer, place);
}

export { barString };
