// 키워드 패널·강조 텍스트의 순수 레이아웃(640×360 논리 좌표, DOM 없음; Node 테스트가 import 한다).
import { wrapText, measureText } from '../text.js';
import { segmentLine } from '../../shared/keywords.js';
import { avoidRects } from '../tooltip.js';

export const PANEL_W = 190;
const PAD_X = 6;
const ICON_W = 14;
export const DETAIL_MS = 700; // 이만큼 가만히 보고 있으면 짧은 설명 → 긴 설명
const SCREEN = Object.freeze({ w: 640, h: 360 });

/** 본문(text)을 maxWidth 로 줄바꿈하고 키워드 구간을 나눈다. 반환 { lines, segs, n } (segs[줄] = [[문자열, 강조], …]). 결과 캐시. */
const textCache = new Map();
export function keywordLines(text, maxWidth, font, spansOf) {
  const key = `${font}|${maxWidth}|${text}`;
  const hit = textCache.get(key);
  if (hit && hit.spansOf === spansOf) return hit.v;
  const lines = wrapText(text, maxWidth, font);
  const spans = spansOf ? spansOf(text) : [];
  const segs = spans.length ? segmentLine(lines, text, spans) : lines.map((l) => [[l, false]]);
  const v = { lines, segs, n: spans.length };
  if (textCache.size > 600) textCache.clear();
  textCache.set(key, { spansOf, v });
  return v;
}

/**
 * 패널 크기·행 계산. entries = 사전 항목[]. 압축: "이름 — short"(줄바꿈), 상세: 이름 + long.
 * 반환 { w, h, rows:[{ k, y, h, lines, nameLen }] }.
 */
export function panelModel(entries, { detail = false, w = PANEL_W } = {}) {
  const inner = w - PAD_X * 2 - ICON_W;
  const rows = [];
  let y = 5;
  for (const k of entries) {
    const text = detail ? `${k.name}\n${k.long}` : `${k.name} — ${k.short}`;
    const lines = wrapText(text, inner, 'sm');
    const h = Math.max(12, lines.length * 10) + 4;
    rows.push({ k, y, h, lines, nameLen: [...k.name].length });
    y += h;
  }
  return { w, h: y + 3, rows };
}

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export { overlap as rectsOverlap };

/**
 * 패널(size)을 메인 툴팁(main) 바로 옆에 놓는다. avoid 로 준 사각형(앵커·메인)과는 겹치지 않고 화면 안에 들어오는 쪽:
 * 메인 오른쪽 → 아래 → 위 → 왼쪽(메인/앵커 중 더 왼쪽 기준) → 화면 모서리 고정 자리.
 * 조작 버튼(tooltip.avoid 로 등록된 금지 영역)은 절대 덮지 않는다: 그 자리는 후보에서 빠지고, 전부 막히면 { blocked: true } 로 돌려준다(호출 쪽이 접거나 숨긴다).
 * 그 밖에 어디도 안 맞으면 겹침이 가장 적은 후보를 화면 안으로 민다.
 */
export function placeBeside(size, main, anchor, { screen = SCREEN, gap = 4, margin = 4, avoid = [], buttons = avoidRects() } = {}) {
  const block = [main, anchor, ...avoid].filter((r) => r && r.w > 0 && r.h > 0);
  const cx = (x) => Math.max(margin, Math.min(screen.w - margin - size.w, x));
  const cy = (y) => Math.max(margin, Math.min(screen.h - margin - size.h, y));
  const leftEdge = Math.min(main.x, anchor ? anchor.x : main.x);
  const cands = [
    { side: 'right', x: main.x + main.w + gap, y: cy(main.y) },
    { side: 'below', x: cx(main.x), y: main.y + main.h + gap },
    { side: 'above', x: cx(main.x), y: main.y - gap - size.h },
    { side: 'left', x: leftEdge - gap - size.w, y: cy(main.y) },
    { side: 'rightUp', x: main.x + main.w + gap, y: cy(main.y + main.h - size.h) },
    { side: 'leftUp', x: leftEdge - gap - size.w, y: cy(main.y + main.h - size.h) },
  ];
  for (const x of [margin, (screen.w - size.w) / 2, screen.w - margin - size.w]) for (const y of [margin, screen.h - margin - size.h]) cands.push({ side: 'fixed', x, y });
  let best = null;
  let bestFree = null;
  for (const c of cands) {
    const r = { x: c.x, y: c.y, w: size.w, h: size.h };
    const inside = r.x >= margin && r.y >= margin && r.x + r.w <= screen.w - margin && r.y + r.h <= screen.h - margin;
    const onBtn = buttons.some((b) => overlap(r, b));
    const hits = block.filter((b) => overlap(r, b)).length;
    if (inside && !hits && !onBtn) return { x: Math.round(r.x), y: Math.round(r.y), side: c.side, clear: true, blocked: false };
    const score = hits * 1000 + (inside ? 0 : 500);
    if (!onBtn && (!bestFree || score < bestFree.score)) bestFree = { score, x: cx(c.x), y: cy(c.y), side: c.side };
    if (!best || score < best.score) best = { score, x: cx(c.x), y: cy(c.y), side: c.side };
  }
  // 버튼을 안 덮는 후보가 있으면 그중(밀어 넣은 뒤에도 버튼과 안 겹치는 것) 최선
  const pick = (c) => c && !buttons.some((b) => overlap({ x: c.x, y: c.y, w: size.w, h: size.h }, b));
  if (pick(bestFree)) return { x: Math.round(bestFree.x), y: Math.round(bestFree.y), side: bestFree.side, clear: false, blocked: false };
  return { x: Math.round(best.x), y: Math.round(best.y), side: best.side, clear: false, blocked: true };
}

export const textWidth = (s, font = 'sm') => measureText(s, font);
