// 전투 툴팁 v2: 열기 게이지·두 버튼·손/판 코인·적 의도·상태 8종(한 문장). 나머지(유물·소모품·체력·방어…)는 v1 tips.js 를 그대로 쓴다.
import { tipFor as tipForV1, drawTip } from '../tips.js';
import { C } from '../../text.js';
import { rollDetailLine, bustRunLine, liveBustStats } from '../bust_text.js';
import { STATUS_INFO_V2, describeEffectsV2, intentIconsV2, multText, bustStage } from './model.js';
import { stageText } from './hud.js';
import { oddsBarModel, barString } from './oddsbar.js';

export { drawTip };

const INTENT_KW = { attack: 'intent_attack', defend: 'intent_defend', buff: 'intent_buff', hinder: 'intent_hinder', summon: 'intent_summon' };
const SELF_KW = { gauge: ['heat'], pile: ['pouch'] };

/** 열기 게이지 툴팁 줄(순수 입력: heat, row(table[heat]), carryNext, safeHeat, ember). */
export function gaugeTipLines({ heat, row, carryNext, safeHeat = 0, ember = 0, roll = null, runLine = null }) {
  const st = bustStage(row.bust);
  const lines = [
    { text: `열기 ${heat} · 터질 확률 ${row.bust}%`, color: stageText(st), font: 'md' },
    { text: '던질 때마다 면에 적힌 만큼 열기가 올라요. 높을수록 정산이 세지고 더 잘 터져요.', color: C.white },
    { text: `정산 배수 ${multText(row.mult)} — 피해에만 곱해져요.`, color: stageText(st) },
    { text: `턴이 바뀌면 열기가 반만 남아요(다음 턴 ${Math.min(10, carryNext + ember)}).`, color: C.mauve_2 },
  ];
  if (safeHeat > 0) lines.push({ text: `안전선 +${safeHeat}: 열기가 ${safeHeat} 이하면 터지지 않아요.`, color: C.lime_3 });
  lines.push({ text: '터지면 판의 코인이 모두 사라지고 열기는 0이 돼요.', color: C.mauve_2 });
  if (roll) lines.push({ text: rollDetailLine(roll).replace('배드 트립', '터짐'), color: C.mauve_2 });
  if (runLine) lines.push({ text: runLine.replace(/배드 트립/g, '터짐'), color: C.mauve_2 });
  return lines;
}

/** 핫 영역 → 툴팁 내용({coin} | {lines, kwIds?, exclude?}). */
export function tipForV2(v, h) {
  const t = tipForV2Raw(v, h);
  if (t && SELF_KW[h.kind]) t.exclude = [...(t.exclude || []), ...SELF_KW[h.kind]];
  return t;
}

function tipForV2Raw(v, h) {
  const { content, disp } = v;
  switch (h.kind) {
    case 'handCoin': {
      const c = disp.hand[h.index];
      if (!c) return null;
      const od = v.oddsOf(c.inst);
      const model = od ? oddsBarModel(od, v.viewOf(c)) : null;
      // 터질 확률 합계는 손 위 던지기 직전 막대가 이미 보여 준다 — 툴팁에서 되풀이하지 않는다(KID: 같은 숫자가 두 군데).
      void model;
      return { coin: v.viewOf(c), odds: od ? { pH: od.pH, pJ: od.pJ } : null, extra: null };
    }
    case 'tableCoin': {
      const e = disp.table[h.index];
      if (!e) return null;
      const pv = v.previewMap.get(e.inst);
      const bits = [];
      if (pv) { if (pv.damage) bits.push(`피해 ${pv.damage}`); if (pv.block) bits.push(`방어 ${pv.block}`); if (pv.heal) bits.push(`회복 ${pv.heal}`); }
      return { coin: v.viewOf(e), odds: null, extra: bits.length ? `지금 정산하면 ${bits.join(' · ')}` : null };
    }
    case 'intent': {
      const e = disp.enemies.find((x) => x.instId === h.id);
      if (!e) return null;
      const def = content.getEnemy(e.id);
      const mv = e.move ? def.moves[e.move] : null;
      const view = e.view;
      const lines = [{ text: def.name, color: C.yellow_3, font: 'md' }];
      if (!mv || (view && view.hidden)) lines.push({ text: '무슨 행동을 할지 숨기고 있어요.', color: C.mauve_2 });
      else {
        lines.push({ text: mv.name, color: C.white });
        const d = describeEffectsV2(mv.effects);
        if (d) lines.push({ text: d, color: C.orange_3 });
        if (view && view.total != null && view.times > 1) lines.push({ text: `총 ${view.total} 피해 예정(방어로 막을 수 있어요).`, color: C.mauve_2 });
      }
      const ic = intentIconsV2(view, mv);
      void ic;
      const kw = [];
      if (view && INTENT_KW[view.icon]) kw.push(INTENT_KW[view.icon]);
      if (view && view.secondary && INTENT_KW[view.secondary]) kw.push(INTENT_KW[view.secondary]);
      return { lines, kwIds: kw };
    }
    case 'enemy': {
      const e = disp.enemies.find((x) => x.instId === h.id);
      if (!e) return null;
      const def = content.getEnemy(e.id);
      const lines = [{ text: `${def.name}  ${e.hp}/${e.maxHp}`, color: C.yellow_3, font: 'md' }];
      if (e.block > 0) lines.push({ text: `방어 ${e.block}`, color: C.cyan_3 });
      if (def.mechanic) lines.push({ text: def.mechanic, color: C.white });
      if (disp.enemies.filter((x) => x.alive).length > 1) lines.push({ text: v.targetId === e.instId ? '현재 대상' : '눌러서 대상으로 지정', color: C.mauve_2 });
      return { lines };
    }
    case 'status': {
      const info = STATUS_INFO_V2[h.status];
      if (!info) return null;
      return { lines: [{ text: `${info.name} ${h.n}`, color: info.kind === 'buff' ? C.lime_3 : C.magenta_3, font: 'md' }, { text: info.desc, color: C.white }], exclude: [h.status] };
    }
    case 'gauge': {
      const heat = Math.round(v.heatShown);
      const hv = v.heatView;
      const row = hv.table[Math.max(0, Math.min(10, heat))];
      return { lines: gaugeTipLines({ heat, row, carryNext: Math.floor(heat / 2), safeHeat: hv.safeHeat, ember: disp.player.statuses.ember || 0, roll: v.lastRoll, runLine: v.run && v.run.stats ? bustRunLine(liveBustStats(v.run)) : null }) };
    }
    case 'settleLine': return { lines: [{ text: '지금 정산하면', color: C.yellow_3, font: 'md' }, { text: '판 위의 코인이 차례로 효과를 내요. 피해에만 열기 배수가 곱해져요.', color: C.white }] };
    case 'throw': return { lines: [{ text: '던지기', color: C.orange_4, font: 'md' }, { text: v.selInst ? '고른 코인을 던져요. 코인을 위로 끌어 올려도 돼요 (Enter).' : '손에서 코인을 먼저 골라요 (1~9).', color: C.white }] };
    case 'cashout': return { lines: [{ text: '정산', color: C.yellow_4, font: 'md' }, { text: '판 위의 코인 효과를 한꺼번에 내고 턴을 끝내요 (Space).', color: C.white }, { text: '판이 비어 있어도 누를 수 있어요.', color: C.mauve_2 }] };
    default: return tipForV1(v, h);
  }
}

export { barString };
