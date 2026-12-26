// 툴팁: 코인(앞/뒤/에지·현재 확률), 적 의도(설명·확률 간섭), 상태, 유물·소모품, 게이지·행운·모조·콜.
import { drawPanel } from '../gfx/sprites.js';
import { drawCoinTip } from '../gfx/coins.js';
import { drawText, measureText, wrapText, C } from '../text.js';
import { placePanel } from '../tooltip.js';
import { STATUS_INFO, describeEffects, intentIcons } from './model.js';

const W = 170;

/** 텍스트 줄 목록 → 패널. lines = [{text, color?, font?}]. 반환 크기. */
export function measureLines(lines) {
  let h = 8;
  const out = [];
  for (const l of lines) {
    const font = l.font || 'sm';
    const wrapped = wrapText(l.text, W - 16, font);
    out.push({ ...l, font, wrapped, y: h });
    h += wrapped.length * (font === 'md' ? 13 : 11) + (l.gap || 0);
  }
  const w = Math.max(60, Math.min(W, Math.max(...out.map((o) => Math.max(...o.wrapped.map((s) => measureText(s, o.font)))), 40) + 16));
  return { w, h: h + 4, rows: out };
}

export function drawLinesTip(g, lines, anchor, prefer = 'right') {
  const m = measureLines(lines);
  const p = placePanel({ w: m.w, h: m.h }, anchor, { prefer });
  drawPanel(g, 'ui_frame_tooltip', p.x, p.y, m.w, m.h);
  for (const r of m.rows) drawText(g, r.wrapped.join('\n'), p.x + 8, p.y + r.y, { font: r.font, color: r.color || C.white, lineHeight: r.font === 'md' ? 13 : 11 });
  return p;
}

const luckLine = (v) => {
  const L = v.disp.player.luck;
  return L === 0 ? '행운 0: 코인 기본 확률 그대로.' : `행운 ${L > 0 ? '+' : '−'}${Math.abs(L)}: 모든 코인의 앞면 확률 ${L > 0 ? '+' : '−'}${Math.abs(L)}%p.`;
};

/** 핫 영역 → 툴팁 내용({coin} | {lines}). */
export function tipFor(v, h) {
  const { content, disp } = v;
  switch (h.kind) {
    case 'handCoin': {
      const c = disp.hand[h.index];
      if (!c) return null;
      const info = v.handInfo(c.inst);
      return { coin: v.viewOf(c), odds: info.pH != null ? { pH: info.pH, pE: info.pE } : null, extra: info.ok ? (info.mode === 'push' ? '푸시: 모조 없이 던져요(트립 +2).' : null) : reasonText(info.reason) };
    }
    case 'tableCoin': {
      const e = disp.table[h.index];
      if (!e) return null;
      const pv = v.previewMap.get(e.inst);
      const bits = [];
      if (pv) { if (pv.damage) bits.push(`피해 ${pv.damage}`); if (pv.block) bits.push(`방어 ${pv.block}`); if (pv.heal) bits.push(`회복 ${pv.heal}`); }
      return { coin: v.viewOf(e), odds: null, extra: e.miss ? '콜이 빗나가 무효예요.' : bits.length ? `지금 정산하면 ${bits.join(' · ')}` : null };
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
        const d = describeEffects(mv.effects);
        if (view && view.icon === 'stun') lines.push({ text: '기절해서 이번 턴은 행동하지 못해요.', color: C.mauve_2 });
        else if (d) lines.push({ text: d, color: C.orange_3 });
        if (view && view.total != null && view.times > 1) lines.push({ text: `총 ${view.total} 피해 예정(방어로 막을 수 있어요).`, color: C.mauve_2 });
      }
      const ic = intentIcons(view, mv);
      if (view && (view.vibe || ic.badge) && def.vibe) lines.push({ text: `배드 바이브: ${def.vibe.text}`, color: C.magenta_3, gap: 2 });
      else if (view && view.vibe) lines.push({ text: '배드 바이브: 확률을 건드려요.', color: C.magenta_3 });
      return { lines };
    }
    case 'enemy': {
      const e = disp.enemies.find((x) => x.instId === h.id);
      if (!e) return null;
      const def = content.getEnemy(e.id);
      const lines = [{ text: `${def.name}  ${e.hp}/${e.maxHp}`, color: C.yellow_3, font: 'md' }];
      if (e.block > 0) lines.push({ text: `방어 ${e.block}`, color: C.cyan_3 });
      if (def.mechanic) lines.push({ text: def.mechanic, color: C.white });
      if (def.vibe) lines.push({ text: `배드 바이브: ${def.vibe.text}`, color: C.magenta_3 });
      if (disp.enemies.filter((x) => x.alive).length > 1) lines.push({ text: v.targetId === e.instId ? '현재 대상' : '눌러서 대상으로 지정', color: C.mauve_2 });
      return { lines };
    }
    case 'status': {
      const info = STATUS_INFO[h.status];
      if (!info) return null;
      return { lines: [{ text: `${info.name} ${h.n}`, color: info.kind === 'buff' ? C.lime_3 : C.magenta_3, font: 'md' }, { text: info.desc, color: C.white }] };
    }
    case 'relic': {
      const def = content.getRelic(h.id);
      const lines = [{ text: def.name, color: C.yellow_3, font: 'md' }, { text: def.text, color: C.white }];
      if (disp.sealed.includes(h.id)) lines.push({ text: '봉인되어 효과가 멈췄어요.', color: C.magenta_3 });
      else if (def.manual) {
        const left = def.manual.perCombat - (v.real.relicUses[h.id] ?? 0);
        lines.push({ text: left > 0 ? `눌러서 사용 (이번 전투 ${left}회 남음)` : '이번 전투에서는 다 썼어요.', color: left > 0 ? C.lime_3 : C.mauve_2, gap: 2 });
      }
      return { lines };
    }
    case 'item': {
      if (h.id === null) return { lines: [{ text: '빈 소모품 칸', color: C.mauve_2 }] };
      const def = content.getItem(h.id);
      return { lines: [{ text: def.name, color: C.yellow_3, font: 'md' }, { text: def.text, color: C.white }, { text: '눌러서 사용(1회용)', color: C.lime_3, gap: 2 }] };
    }
    case 'gauge': {
      const p = disp.player;
      return { lines: [
        { text: `트립 ${p.trip} (안전선 ${v.effSafe})`, color: C.cyan_3, font: 'md' },
        { text: '코인을 던질수록 트립이 쌓이고 정산 배수가 올라가요(×' + v.mult.toFixed(1) + ').', color: C.white },
        { text: `안전선을 넘으면 토스마다 배드 트립 판정! ${v.bustPct > 0 ? `다음 토스 ${v.bustPct}%` : '지금은 안전해요.'}`, color: v.bustPct > 0 ? C.orange_3 : C.lime_3 },
        { text: '배드 트립이 터지면 테이블 코인을 전부 잃어요.', color: C.mauve_2 },
      ] };
    }
    case 'luck': return { lines: [{ text: '행운', color: C.yellow_3, font: 'md' }, { text: luckLine(v), color: C.white }, { text: '콜이 맞으면 +5, 틀리면 −5. 턴이 시작되면 처음 값으로 돌아가요.', color: C.mauve_2 }] };
    case 'mojo': return { lines: [{ text: `모조 ${disp.player.mojo}`, color: C.violet_4, font: 'md' }, { text: '코인을 던질 때 내는 비용이에요. 모조가 모자라도 "한 번 더?" 푸시로 던질 수 있지만 트립이 +2 쌓여요.', color: C.white }] };
    case 'call': return { lines: [{ text: h.face === 'H' ? '앞면 콜' : '뒷면 콜', color: h.face === 'H' ? C.orange_3 : C.cyan_3, font: 'md' }, { text: '던지기 전에 예측해요. 맞으면 효과 ×1.5(행운 +5), 틀리면 그 코인은 무효(행운 −5). 턴당 횟수 제한.', color: C.white }] };
    case 'pile': return { lines: [{ text: { draw: '뽑기 더미', discard: '버림 더미', vanish: '소멸 더미' }[h.pile], color: C.yellow_3, font: 'md' }, { text: '눌러서 안에 든 코인을 봐요.', color: C.white }] };
    case 'hp': return { lines: [{ text: `체력 ${disp.player.hp}/${disp.player.maxHp}`, color: C.orange_3, font: 'md' }, { text: '0 이 되면 런이 끝나요.', color: C.white }] };
    case 'block': return { lines: [{ text: `방어 ${disp.player.block}`, color: C.cyan_3, font: 'md' }, { text: '받는 공격을 먼저 막아요. 다음 턴 시작에 사라져요.', color: C.white }] };
    case 'gold': return { lines: [{ text: '별빛 조각', color: C.yellow_3, font: 'md' }, { text: '상점에서 쓰는 돈이에요.', color: C.white }] };
    case 'menu': return { lines: [{ text: '메뉴 (Esc)', color: C.white }] };
    default: return null;
  }
}

function reasonText(r) {
  switch (r) {
    case 'noPush': return '모조가 모자라고 푸시 조건도 아니에요(0비용 코인이 손에 있어요).';
    case 'tableFull': return '테이블이 가득 찼어요.';
    case 'pendingChoice': return '먼저 선택을 끝내 주세요.';
    default: return r ? '지금은 던질 수 없어요.' : null;
  }
}

/** 툴팁 그리기. anchor = 핫 영역. 코인은 gfx/coins.drawCoinTip, 나머지는 줄 목록 패널. */
export function drawTip(g, tip, anchor, prefer) {
  if (!tip) return;
  if (tip.coin) {
    const r = drawCoinTip(g, tip.coin, anchor, { odds: tip.odds, prefer: prefer === 'above' ? 'above' : undefined });
    if (tip.extra) {
      const lines = [{ text: tip.extra, color: C.yellow_4 }];
      const m = measureLines(lines);
      const y = r.y + r.h + 2 + m.h <= 356 ? r.y + r.h + 2 : r.y - m.h - 2;
      drawPanel(g, 'ui_frame_tooltip', r.x, y, r.w, m.h);
      drawText(g, m.rows[0].wrapped.join('\n'), r.x + 8, y + 6, { font: 'sm', color: C.yellow_4, lineHeight: 11 });
    }
    return;
  }
  drawLinesTip(g, tip.lines, anchor, prefer);
}
