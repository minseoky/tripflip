// FX38: 유물 카드·행의 "측정 후 배치" — 이름·칩 줄, 본문, 대가 줄의 상대 좌표와 패널 높이를 순수 계산한다(그리기 코드와 테스트가 공유).
import { measureText, wrapText } from '../text.js';
import { layoutKeywordText } from '../keywords/draw.js';
import { relicChipsWidth } from '../gfx/relicrarity.js';
import { splitRelicText, curseInflow } from './model.js';

export const CHIP_H = 11;
const LH = 10; // 본문 sm 줄 높이
const INFLOW_W = () => measureText('저주 유입', 'sm') + 6;

/** 이름 옆 칩 줄 전체 폭(등급 + 사용형 + 저주 유입). */
export const chipRowWidth = (rel) => relicChipsWidth(rel) + (curseInflow(rel) ? 3 + INFLOW_W() : 0);

/** 이름(md, 필요하면 줄바꿈)과 칩 줄: 마지막 이름 줄 뒤에 들어가면 같은 줄, 아니면 이름 아래 새 줄. 좌표는 (0,0)=텍스트 열 왼쪽 위. */
export function headLayout(rel, tw) {
  const nameLines = wrapText(rel.name, tw, 'md');
  const nameH = nameLines.length * 12;
  const cw = chipRowWidth(rel);
  const last = measureText(nameLines[nameLines.length - 1] || '', 'md');
  const inline = last + 5 + cw <= tw;
  const chips = inline ? { x: last + 5, y: (nameLines.length - 1) * 12 + 1, w: cw, h: CHIP_H } : { x: 0, y: nameH + 1, w: cw, h: CHIP_H };
  return { nameLines, name: { x: 0, y: 0, w: Math.min(tw, Math.max(...nameLines.map((l) => measureText(l, 'md')), 0)), h: nameH }, chips, h: inline ? nameH : nameH + CHIP_H + 2, inline };
}

const kwBox = (text, w, font = 'sm') => { const kl = layoutKeywordText(text, w, font); return { kl, lines: kl.lines.length, h: kl.lines.length * (font === 'md' ? 12 : LH) }; };

/** 이득/대가 분리 본문. */
export const bodyParts = (rel) => {
  const { gain, cost } = splitRelicText(rel.text);
  return { gainText: gain.length ? gain.join(', ') : rel.text, costText: cost.length ? `대가: ${cost.join(', ')}` : '' };
};

/**
 * 보상 자동 유물 카드(폭 w): 윗줄 라벨(y6) · 아이콘(왼쪽) · 이름+칩 · 본문 · 대가 줄. 반환 { h, head, name, chips, body, cost } (패널 기준 상대 좌표).
 * 본문은 이름·칩 줄이 끝난 아래에서 시작하고, 대가 줄은 아이콘 아래(전체 폭)로 내려간다.
 */
export function autoCardLayout(rel, w, { minH = 76 } = {}) {
  const tx = 66;
  const tw = w - 74;
  const top = 21;
  const head = headLayout(rel, tw);
  const { gainText, costText } = bodyParts(rel);
  const bodyY = top + head.h + 3;
  const body = kwBox(gainText, tw);
  const bodyBottom = bodyY + body.h;
  const cost = costText ? kwBox(costText, w - 18) : null;
  const costY = cost ? Math.max(62, bodyBottom + 2) : 0;
  const bottom = Math.max(70, bodyBottom, cost ? costY + cost.h : 0);
  return {
    h: Math.max(minH, bottom + 6),
    head,
    name: { x: tx, y: top, w: head.name.w, h: head.name.h },
    chips: { x: tx + head.chips.x, y: top + head.chips.y, w: head.chips.w, h: CHIP_H },
    body: { x: tx, y: bodyY, w: tw, h: body.h, kl: body.kl },
    cost: cost ? { x: 10, y: costY, w: w - 18, h: cost.h, kl: cost.kl } : null,
  };
}

/** 패널 높이만(순수) — 테스트·reward 레이아웃이 쓴다. */
export const panelHeightFor = (rel, w, o) => autoCardLayout(rel, w, o).h;

/**
 * 선택형 목록 행(폭 w, 높이 h, tag = 상단 태그 줄 유무). 반환 { compact, tx, tw, name, chips, tag, body, cost, truncated }.
 * 이름·칩 줄 아래에서 본문이 시작하고, 행 높이에 안 들어가는 줄은 접는다(truncated → 호버 때 전체 문구 패널).
 */
export function pickRowLayout(rel, w, h, { tag = false } = {}) {
  const compact = h < 52;
  const tx = compact ? 40 : 68;
  const tw = w - (compact ? 48 : 76);
  const head = headLayout(rel, tw);
  let y = 6 + head.h + 3;
  const tagFits = tag && y + LH <= h - 3;
  const tagBox = tagFits ? { x: tx, y, w: tw, h: LH } : null;
  if (tagFits) y += LH + 1;
  const { gainText, costText } = bodyParts(rel);
  const room = Math.max(0, Math.floor((h - 3 - y) / LH));
  const gainL = layoutKeywordText(compact && tag ? '' : gainText || (costText ? '' : rel.text), tw, 'sm');
  const costL = costText ? layoutKeywordText(costText, tw, 'sm') : null;
  const costNeed = costL ? costL.lines.length : 0;
  // 대가 줄이 먼저 자리를 얻고(받기 전 단점이 보여야 한다) 남은 줄만 이득 본문.
  const costN = Math.min(costNeed, Math.max(room > 1 ? 1 : 0, Math.min(costNeed, room - (gainL.lines.length ? 1 : 0))));
  const gainN = Math.min(gainL.lines.length, Math.max(0, room - costN));
  const tagHidden = tag && !tagFits;
  const truncated = tagHidden || gainN < gainL.lines.length || (costL ? costN < costNeed : false);
  const body = { x: tx, y, w: tw, h: gainN * LH, n: gainN };
  const cost = costL && costN ? { x: tx, y: y + gainN * LH + (gainN ? 2 : 0), w: tw, h: costN * LH, n: costN } : null;
  return { compact, tx, tw, head, name: { x: tx, y: 6, w: head.name.w, h: head.name.h }, chips: { x: tx + head.chips.x, y: 7 + head.chips.y, w: head.chips.w, h: CHIP_H }, tag: tagBox, body, cost, truncated, tagHidden, gainL, costL };
}

/**
 * 상점 상세 줄(폭 w, 이름 줄 y0 기준 상대): 이름·칩 → 본문 → 대가 → 설명(flavor). 바닥(limit, 상대)을 넘으면 flavor 부터 뺀다.
 * 반환 { body:{y,h,kl}, cost:{y,h,kl}|null, flavor:{y}|null, bottom }.
 */
export function detailStack(rel, w, { y0 = 17, limit = 70 } = {}) {
  const { gainText, costText } = bodyParts(rel);
  const body = kwBox(gainText, w);
  let y = y0 + body.h + 2;
  const bodyBox = { y: y0, h: body.h, kl: body.kl };
  const cost = costText ? kwBox(costText, w) : null;
  const costBox = cost ? { y, h: cost.h, kl: cost.kl } : null;
  if (cost) y += cost.h + 2;
  const flavor = rel.flavor && y + LH <= limit ? { y } : null;
  return { body: bodyBox, cost: costBox, flavor, bottom: flavor ? y + LH : y - 2 };
}

/** 서로 교차하는가. */
export const hit = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** a 가 b 안에 완전히 들어가는가. */
export const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
