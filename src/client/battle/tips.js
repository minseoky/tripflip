// 툴팁: 코인(앞/뒤/에지·현재 확률), 적 의도(설명·확률 간섭), 상태, 유물·소모품, 게이지·행운·모조·콜.
import { cantTossLine } from './cant_toss.js';
import { relicTitle } from '../gfx/relicrarity.js';
import { relicUseState, useTipLines } from '../gfx/relicfx.js';
import { drawPanel } from '../gfx/sprites.js';
import { drawCoinTip, coinTipModel, tipKeywordTexts } from '../gfx/coins.js';
import { planCached } from './v2/tipplan.js';
import { drawText, measureText, wrapText, C } from '../text.js';
import { placePanel, noteTipRect } from '../tooltip.js';
import { STATUS_INFO, describeEffects, intentIcons } from './model.js';
import { kwIndex, kwEpoch } from '../keywords/index.js';
import { keywordLines, panelModel } from '../keywords/layout.js';
import { drawKeywordLayout, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';
import { statusNowLine } from '../keywords/status_tip.js';
import { mojoLines, recentChangeLines, resonanceLines, resonanceTiers } from './res_tips.js';
import { tipFonts, tipLh, tipW, kwW, tipSize } from '../gfx/tipfont.js';
import { bustTipLines, bustRunLine, liveBustStats, rollDetailLine } from './bust_text.js';

const kwSpans = (t) => kwIndex().spans(t);
kwSpans.epoch = kwEpoch;


/** 텍스트 줄 목록 → 패널. lines = [{text, color?, font?}]. 반환 크기. */
export function measureLines(lines) {
  const F = tipFonts(); // FX36: 제목(font:'md' 로 표시된 줄) = title, 나머지 = body — 설정 글자 크기를 따른다
  const W = tipW();
  let h = 8;
  const out = [];
  for (const l of lines) {
    const font = l.font ? F.title : F.body;
    const kl = !l.font && l.kw !== false ? keywordLines(l.text, W - 16, font, kwSpans) : null;
    const wrapped = kl ? kl.lines : wrapText(l.text, W - 16, font);
    out.push({ ...l, font, wrapped, kl, y: h });
    h += wrapped.length * tipLh(font) + (l.gap || 0);
  }
  const w = Math.max(60, Math.min(W, Math.max(...out.map((o) => Math.max(...o.wrapped.map((s) => measureText(s, o.font)))), 40) + 16));
  return { w, h: h + 4, rows: out };
}

/** 줄 목록 툴팁 + 키워드 패널. opts: { kwIds(추가 키워드 id), exclude(패널에서 뺄 id), panel:false, avoid }. 반환 툴팁 사각형. */
export function drawLinesTip(g, lines, anchor, prefer = 'right', opts = {}) {
  // FX45: 글자가 커져 패널이 버튼 줄까지 닿으면(자리가 안 나옴) optional 로 표시된 보조 줄을 뒤에서부터 덜어 낸다.
  let m = measureLines(lines);
  let p = placePanel({ w: m.w, h: m.h }, anchor, { prefer });
  while (!p.clear && lines.some((l) => l.optional)) {
    const k = lines.map((l) => !!l.optional).lastIndexOf(true);
    lines = lines.filter((_, i) => i !== k);
    m = measureLines(lines);
    p = placePanel({ w: m.w, h: m.h }, anchor, { prefer });
  }
  if (globalThis.__tf) globalThis.__tf.tipLast = { text: lines.map((l) => l.text).join('\n'), at: Date.now() }; // 디버그 훅(?debug=1): 스모크용
  drawPanel(g, 'ui_frame_tooltip', p.x, p.y, m.w, m.h);
  noteTipRect('lines', { x: p.x, y: p.y, w: m.w, h: m.h });
  for (const r of m.rows) {
    const o = { font: r.font, color: r.color || C.white, lineHeight: tipLh(r.font) };
    if (r.kl && r.kl.n) drawKeywordLayout(g, r.kl, p.x + 8, p.y + r.y, o);
    else drawText(g, r.wrapped.join('\n'), p.x + 8, p.y + r.y, o);
  }
  const rect = { x: p.x, y: p.y, w: m.w, h: m.h };
  if (opts.panel !== false) {
    const texts = m.rows.filter((r) => r.kl).map((r) => r.text);
    drawKeywordPanel(g, keywordsFor(texts, { extraIds: opts.kwIds || [], exclude: opts.exclude || [] }), rect, anchor, { avoid: opts.avoid });
  }
  return rect;
}

/** 적 의도 아이콘 → 사전 id(공격 예고·배드 바이브 등). */
function intentKeywordIds(view, mv) {
  if (!view || view.hidden || view.icon === 'unknown') return ['intent_unknown'];
  const ids = [];
  const map = { attack: 'intent_attack', defend: 'intent_defend', buff: 'intent_buff', debuff: 'intent_debuff', summon: 'intent_summon', stun: 'intent_stun' };
  if (map[view.icon]) ids.push(map[view.icon]);
  if (view.vibe || view.icon === 'vibe') ids.push('vibe');
  void mv;
  return ids;
}

const luckLine = (v) => {
  const L = v.disp.player.luck;
  return L === 0 ? '행운 0: 코인 기본 확률 그대로.' : `행운 ${L > 0 ? '+' : '−'}${Math.abs(L)}: 모든 코인의 앞면 확률 ${L > 0 ? '+' : '−'}${Math.abs(L)}%p.`;
};

// 그 항목 자신을 설명하는 툴팁은 패널에서 자기 키워드를 뺀다.
const SELF_KW = { gauge: ['trip'], luck: ['luck'], mojo: ['mojo'], call: ['call'], pile: ['pile'], resLabel: ['streak'] };
const RC = { head: C.yellow_3, text: C.white, on: C.lime_3, off: C.mauve_2, dim: C.mauve_2, src: C.cyan_4 };

/** 핫 영역 → 툴팁 내용({coin} | {lines, kwIds?, exclude?}). */
export function tipFor(v, h) {
  const t = tipForRaw(v, h);
  if (t && SELF_KW[h.kind]) t.exclude = [...(t.exclude || []), ...SELF_KW[h.kind]];
  return t;
}

function tipForRaw(v, h) {
  const { content, disp } = v;
  switch (h.kind) {
    case 'handCoin': {
      const c = disp.hand[h.index];
      if (!c) return null;
      const info = v.handInfo(c.inst);
      return { coin: v.viewOf(c), odds: info.pH != null ? { pH: info.pH, pE: info.pE } : null, extra: info.ok ? (info.mode === 'push' ? '푸시: 모조 없이 던져요(트립 +2).' : null) : reasonText(info.reason, !!(v.real && v.real.modifiers.noTrip)) };
    }
    case 'tableCoin': {
      const e = disp.table[h.index];
      if (!e) return null;
      const pv = v.previewMap.get(e.inst);
      const bits = [];
      if (pv) { if (pv.damage) bits.push(`피해 ${pv.damage}`); if (pv.block) bits.push(`방어 ${pv.block}`); if (pv.heal) bits.push(`회복 ${pv.heal}`); }
      const base = e.miss ? '콜이 빗나가 무효예요.' : bits.length ? `지금 정산하면 ${bits.join(' · ')}` : null;
      // 터치에서도 공명 보상을 알 수 있게: 이 코인이 받은 단계까지의 보상(K11)
      const got = e.streakAt >= 2 && e.resOn ? resonanceTiers(content, v.real).filter((x) => x.n <= e.streakAt).map((x) => x.text).join(' · ') : '';
      const extra = got ? `${base ? `${base}\n` : ''}공명 ×${e.streakAt}: ${got}` : base;
      return { coin: v.viewOf(e), odds: null, extra };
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
      return { lines, kwIds: intentKeywordIds(view, mv) };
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
      const k = kwIndex().status(h.status);
      const lines = [{ text: `${info.name} ${h.n}`, color: info.kind === 'buff' ? C.lime_3 : C.magenta_3, font: 'md' }, { text: k ? k.long : info.desc, color: C.white }];
      const now = statusNowLine(h.status, h.n);
      if (now) lines.push({ text: now, color: info.kind === 'buff' ? C.lime_4 : C.orange_3, gap: 2, kw: false });
      return { lines, exclude: [h.status] };
    }
    case 'relic': {
      const def = content.getRelic(h.id);
      const info = relicUseState({ def, sealed: disp.sealed.includes(h.id), uses: v.real.relicUses[h.id] ?? 0, tableCount: disp.table ? disp.table.length : null });
      const lines = [...useTipLines(info), { text: relicTitle(def), color: C.yellow_3, font: 'md' }, { text: def.text, color: C.white }];
      if (info.state === 'sealed') lines.push({ text: '봉인되어 효과가 멈췄어요.', color: C.magenta_3 });
      else if (info.state === 'ready') lines.push({ text: `이번 전투 ${info.left}회 남음`, color: C.lime_3, gap: 2 });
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
        { text: '안전선을 넘으면 토스마다 배드 트립 판정!', color: v.bustPct > 0 ? C.orange_3 : C.lime_3 },
        ...bustTipLines(v.bust, content.constants).map((text, i) => ({ text, color: i === 0 ? (v.bustPct > 0 ? C.orange_3 : C.lime_3) : C.violet_4 })), // [FX9] 산식·면별 값
        ...(v.lastRoll ? [{ text: rollDetailLine(v.lastRoll), color: C.mauve_2 }] : []), // S1: 판정 숫자는 호버 한 줄에만
        { text: '배드 트립이 터지면 테이블 코인을 전부 잃어요.', color: C.mauve_2 },
        ...(v.run && v.run.stats ? [{ text: bustRunLine(liveBustStats(v.run)), color: C.mauve_2, optional: true }] : []), // [FX9] 운인지 확인용
        ...recentChangeLines(v.res, 'trip', RC).map((l) => ({ ...l, optional: true })),
      ] };
    }
    case 'luck': return { lines: [{ text: '행운', color: C.yellow_3, font: 'md' }, { text: luckLine(v), color: C.white }, { text: '콜이 맞으면 +5, 틀리면 −5. 턴이 시작되면 처음 값으로 돌아가요.', color: C.mauve_2 }, ...recentChangeLines(v.res, 'luck', RC)] };
    case 'mojo': return { lines: mojoLines(content, v.real, v.res, disp.player.mojo, RC) };
    case 'call': return { lines: [{ text: h.face === 'H' ? '앞면 콜' : '뒷면 콜', color: h.face === 'H' ? C.orange_3 : C.cyan_3, font: 'md' }, { text: '던지기 전에 예측해요. 맞으면 효과 ×1.5(행운 +5), 틀리면 그 코인은 무효(행운 −5). 턴당 횟수 제한.', color: C.white }, { text: `콜 ${disp.player.callsLeft}`, color: C.yellow_3 }, ...recentChangeLines(v.res, 'calls', RC)] };
    case 'resLabel': return { lines: resonanceLines(content, v.real, h.n, RC) };
    case 'pile': return { lines: [{ text: '주머니', color: C.yellow_3, font: 'md' }, { text: '눌러서 뽑기·버림 더미에 든 코인을 봐요.', color: C.white }] };
    case 'hp': return { lines: [{ text: `체력 ${disp.player.hp}/${disp.player.maxHp}`, color: C.orange_3, font: 'md' }, { text: '0 이 되면 런이 끝나요.', color: C.white }] };
    case 'block': return { lines: [{ text: `방어 ${disp.player.block}`, color: C.cyan_3, font: 'md' }, { text: '받는 공격을 먼저 막아요. 다음 턴 시작에 사라져요.', color: C.white }] };
    case 'floor': return { lines: [{ text: `${v.run.act >= 4 ? '최종막' : `${v.run.act}막`} · ${Math.max(1, v.disp.turn)}턴`, color: C.mauve_2, font: 'md' }] };
    case 'gold': return { lines: [{ text: '하우스 칩', color: C.yellow_3, font: 'md' }, { text: '상점·보상에 쓰는 재화예요.', color: C.white }] };
    case 'speed': return { lines: [{ text: `연출 속도 ${v.speed || 1}×`, color: C.white }, { text: '누르면 1× → 1.5× → 2× 로 바뀌어요 (V)', color: C.mauve_2 }] };
    case 'menu': return { lines: [{ text: '메뉴 (Esc)', color: C.white }] };
    default: return null;
  }
}

const reasonText = (r, noTrip = false) => (r ? `던질 수 없음 — ${cantTossLine(r, { noTrip })}` : null);

/** 키워드 패널 크기 사다리(FX34): 상세 전부 → 압축 전부 → 압축 항목 줄이기. */
function kwLadder(entries) {
  if (!entries.length) return null;
  const out = [];
  const add = (n, detail, lv) => { const m = panelModel(entries.slice(0, n), { detail, lv, w: lv ? kwW(lv) : undefined }); out.push({ w: m.w, h: m.h, n, detail, lv }); };
  add(entries.length, true);
  if (entries.some((e) => e.category === 'coinref')) add(entries.length, 'coin'); // FX32: 코인 카드만 상세 — 키워드 설명이 길어 못 붙을 때 카드는 살린다
  for (let n = entries.length; n >= 1; n--) add(n, false);
  if (tipSize() !== 'normal') for (let n = entries.length; n >= 1; n--) add(n, false, 'normal'); // FX36: 크게로는 못 붙으면 보통 크기 패널로(정보 손실보다 가림이 나쁘다)
  return out;
}

/**
 * 코인 상세 툴팁 한 덩어리(FX34). 세 조각(코인 툴팁·공식 상자·키워드 패널)의 크기를 먼저 재고, tipplan 이 서로 닿되 겹치지 않으며
 * 핵심 정보(plan.hard)를 덮지 않는 자리에 한꺼번에 놓는다. 키워드 패널은 부모(코인 툴팁/상자)에 붙어 같은 순간에 같이 나타나고 같이 사라진다.
 * plan = { hard:[rect], soft:[rect] }.
 */
function drawCoinLump(g, tip, anchor, plan) {
  // 전체 상세로 hard 를 안 덮는 자리가 없으면 면 설명만(compact)으로 줄여 다시 찾는다 — 그래도 없으면 덜 덮는 쪽.
  let pick = null;
  for (const compact of [false, 'mid', true]) { // FX36: 전부 → 확률·잭팟·면 설명(mid) → 면 설명만
    const copts = { level: 'detail', odds: tip.odds, counts: tip.counts ?? null, bust: tip.bust ?? null, compact };
    const cm = coinTipModel(tip.coin, copts);
    const entries = keywordsFor(tipKeywordTexts('detail', cm));
    const em = tip.extra ? measureLines([{ text: tip.extra, color: C.yellow_4 }]) : null;
    const kw = kwLadder(entries);
    const pl = planCached({ coin: { w: cm.w, h: cm.h }, extra: em ? { w: Math.max(cm.w, em.w), h: em.h } : null, kw }, { hard: plan.hard, soft: plan.soft || [], anchor });
    if (!pick || pl.hard < pick.pl.hard) pick = { copts, cm, entries, em, kw, pl };
    if (pl.hard === 0 && (!kw || pl.kw)) break;
  }
  const { copts, cm, entries, em, kw, pl } = pick;
  if (globalThis.__tf) globalThis.__tf.lumpLast = { compact: !!copts.compact, mode: String(copts.compact), hard: pl.hard, kwOpt: pl.kwOpt, kwN: kw && pl.kwOpt >= 0 ? kw[pl.kwOpt].n : 0, kwAll: entries.length, at: Date.now() }; // 디버그 훅(?debug=1): FX34 검수
  const r = drawCoinTip(g, tip.coin, anchor, { ...copts, at: { x: pl.coin.x, y: pl.coin.y }, panel: false });
  if (em && pl.extra) {
    drawPanel(g, 'ui_frame_tooltip', pl.extra.x, pl.extra.y, pl.extra.w, pl.extra.h);
    noteTipRect('extra', pl.extra);
    drawText(g, em.rows[0].wrapped.join('\n'), pl.extra.x + 8, pl.extra.y + 6, { font: em.rows[0].font, color: C.yellow_4, lineHeight: tipLh(em.rows[0].font) });
  }
  if (kw && pl.kw && pl.kwOpt >= 0) {
    const o = kw[pl.kwOpt];
    drawKeywordPanel(g, entries.slice(0, o.n), r, anchor, { detail: o.detail, at: { x: pl.kw.x, y: pl.kw.y, w: o.w, lv: o.lv } });
  }
  return r;
}

/** 툴팁 그리기. anchor = 핫 영역. 코인은 gfx/coins.drawCoinTip, 나머지는 줄 목록 패널. 키워드 패널은 툴팁(과 코인의 보조 상자) 옆에 붙는다. */
export function drawTip(g, tip, anchor, prefer, place = null) {
  if (!tip) return;
  if (tip.coin && tip.level === 'basic') { // FX41: 기본 툴팁 — 키워드 패널·보조 상자 없이 한 장. place = { avoid, spots }
    return drawCoinTip(g, tip.coin, anchor, { level: 'basic', normal: tip.normal, avoid: place && place.avoid, spots: place && place.spots, prefer: prefer === 'above' ? 'above' : undefined });
  }
  if (tip.coin && place && place.plan) return drawCoinLump(g, tip, anchor, place.plan); // FX34: 상세 = 코인 툴팁 + 공식 상자 + 키워드 패널 한 덩어리
  if (tip.coin) {
    const r = drawCoinTip(g, tip.coin, anchor, { level: 'detail', odds: tip.odds, counts: tip.counts ?? null, bust: tip.bust ?? null, prefer: prefer === 'above' ? 'above' : undefined, panel: false, avoid: place && place.avoid, spots: place && place.spots });
    let extraRect = null;
    if (tip.extra) {
      const lines = [{ text: tip.extra, color: C.yellow_4 }];
      const m = measureLines(lines);
      const y = r.y + r.h + 2 + m.h <= 356 ? r.y + r.h + 2 : r.y - m.h - 2;
      drawPanel(g, 'ui_frame_tooltip', r.x, y, r.w, m.h);
      drawText(g, m.rows[0].wrapped.join('\n'), r.x + 8, y + 6, { font: m.rows[0].font, color: C.yellow_4, lineHeight: tipLh(m.rows[0].font) });
      extraRect = { x: r.x, y, w: r.w, h: m.h };
    }
    const box = extraRect ? { x: r.x, y: Math.min(r.y, extraRect.y), w: r.w, h: Math.max(r.y + r.h, extraRect.y + extraRect.h) - Math.min(r.y, extraRect.y) } : r;
    drawKeywordPanel(g, keywordsFor(r.texts), box, anchor, { avoid: place && place.avoid ? place.avoid : undefined, detail: true });
    return;
  }
  drawLinesTip(g, tip.lines, anchor, prefer, { kwIds: tip.kwIds, exclude: tip.exclude, panel: tip.panel });
}
