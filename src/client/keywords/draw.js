// 키워드 표시: 본문 강조(청록 + 점선 밑줄)와 툴팁 옆 "키워드 패널"(ui_frame_tooltip 작은 박스).
import { drawText, measureText, C } from '../text.js';
import { drawHeatBadge } from '../gfx/heaticon.js';
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { STATUS_INFO } from '../battle/model.js';
import { kwIndex } from './index.js';
import { keywordLines, panelModel, placeBeside, DETAIL_MS } from './layout.js';
import { PANEL_MAX, rankKeywords, segmentLine } from '../../shared/keywords.js';
import { noteTipRect } from '../tooltip.js';

const spansOf = (t) => kwIndex().spans(t);
const LH = { sm: 10, md: 12 };

/** 본문 키워드 강조색. */
export const KW_COLOR = C.cyan_3;
const KW_LINE = C.cyan_2;

/** 텍스트 → 줄바꿈 + 키워드 구간(캐시). */
export const layoutKeywordText = (text, maxWidth, font = 'sm') => keywordLines(text, maxWidth, font, spansOf);

/** layoutKeywordText 결과를 (x,y) 에 그린다. 키워드는 강조색 + 점선 밑줄. 반환 그려진 높이. */
export function drawKeywordLayout(g, kl, x, y, { font = 'sm', color = C.white, hi = KW_COLOR, lineHeight = LH[font] || 10, shadow = false, align = 'left', cx = 0 } = {}) {
  kl.segs.forEach((segs, i) => {
    const ly = y + i * lineHeight;
    let lx = x;
    if (align === 'center') lx = cx - (measureText(segs.map((s) => s[0]).join(''), font) >> 1);
    for (const [s, on] of segs) {
      if (!s) continue;
      const w = measureText(s, font);
      drawText(g, s, lx, ly, { font, color: on ? hi : color, shadow });
      if (on) {
        g.fillStyle = KW_LINE;
        const uy = ly + (font === 'md' ? 12 : 10);
        for (let px = 0; px < w; px += 2) g.fillRect(lx + px, uy, 1, 1);
      }
      lx += w;
    }
  });
  return kl.lines.length * lineHeight;
}

/** 이미 줄바꿈된 줄들(lines)을 원문(fullText) 기준으로 키워드 강조해 그린다. 해설 카드·튜토리얼 본문용. */
export function drawKeywordLines(g, lines, fullText, x, y, { font = 'md', color = C.white, lineHeight = LH[font] || 10, shadow = true } = {}) {
  const spans = kwIndex().spans(fullText || '');
  const segs = spans.length ? segmentLine(lines, fullText, spans) : lines.map((l) => [[l, false]]);
  return drawKeywordLayout(g, { segs, lines, n: spans.length }, x, y, { font, color, lineHeight, shadow });
}

/** 한 번에: 줄바꿈 + 그리기. */
export function drawKeywordText(g, text, x, y, { maxWidth = 160, font = 'sm', maxLines = 0, ...o } = {}) {
  const kl = layoutKeywordText(text, maxWidth, font);
  return drawKeywordLayout(g, maxLines ? clampKeywordLayout(kl, maxLines, maxWidth, font) : kl, x, y, { font, ...o });
}

/** 줄 수 제한(말줄임 …): maxLines 를 넘으면 뒤를 자르고 마지막 줄 끝에 …(폭 안에 들어오게 글자를 덜어 낸다). */
export function clampKeywordLayout(kl, maxLines, maxWidth, font = 'sm') {
  if (kl.segs.length <= maxLines) return kl;
  const segs = kl.segs.slice(0, maxLines).map((l) => l.map((x) => [...x]));
  const lines = kl.lines.slice(0, maxLines);
  const last = segs[maxLines - 1];
  const width = () => measureText(last.map((x) => x[0]).join(''), font) + measureText('…', font);
  while (last.length && width() > maxWidth) {
    const seg = last[last.length - 1];
    seg[0] = [...seg[0]].slice(0, -1).join('');
    if (!seg[0]) last.pop();
  }
  if (last.length) last[last.length - 1][0] += '…';
  else last.push(['…', false]);
  lines[maxLines - 1] = last.map((x) => x[0]).join('');
  return { ...kl, segs, lines };
}

// ───────── 패널 ─────────
let onShown = null;
/** 패널이 화면에 떴을 때 그 키워드 id 들을 받는 훅(도움말 「키워드」 탭의 "만난 것만 밝힘" 기록용). */
export const setKeywordShownHook = (fn) => { onShown = fn; };
const CAT_COLOR = { term: C.cyan_3, tag: C.violet_3, intent: C.orange_3 };
const headColor = (k) => (k.category === 'status' ? ((STATUS_INFO[k.statusKey] || {}).kind === 'buff' ? C.lime_3 : (STATUS_INFO[k.statusKey] || {}).kind === 'debuff' ? C.magenta_3 : C.cyan_3) : CAT_COLOR[k.category] || C.cyan_3);

let kwGate = null;
/** 패널에 보여도 되는 키워드만 통과시키는 필터(FX26 점진적 공개: 첫 전투에서는 핵심 개념만). null 이면 전부. */
export const setKeywordGate = (fn) => { kwGate = fn; };

/** 텍스트(들)에 든 키워드 → 패널용 사전 항목(우선순위 정렬, 최대 max). 이미 가진 id(exclude)는 뺀다. */
export function keywordsFor(texts, { max = PANEL_MAX, exclude = [], extraIds = [], tags = false } = {}) {
  const list = Array.isArray(texts) ? texts.filter(Boolean) : [texts];
  if (!list.length && !extraIds.length) return [];
  const idx = kwIndex();
  const hits = [];
  const seen = new Set(exclude);
  for (const t of list) for (const h of idx.hits(t)) if (!seen.has(h.id)) { seen.add(h.id); hits.push(h); }
  for (const id of extraIds) if (!seen.has(id)) { seen.add(id); hits.unshift({ id, start: 0, end: 0 }); }
  if (kwGate) hits.splice(0, hits.length, ...hits.filter((h) => kwGate(h.id)));
  if (!tags) { const k = (h) => idx.get(h.id); hits.splice(0, hits.length, ...hits.filter((h) => !k(h) || k(h).category !== 'tag')); }
  return rankKeywords(hits, idx.list, max);
}

// 같은 패널을 계속 보고 있는 시간(상세 전환). 프레임이 끊기면(툴팁이 닫혔다 열림) 다시 센다.
const dwell = { sig: '', since: 0, last: 0 };
function dwellMs(sig, now) {
  if (sig !== dwell.sig || now - dwell.last > 150) { dwell.sig = sig; dwell.since = now; }
  dwell.last = now;
  return now - dwell.since;
}

/**
 * 메인 툴팁(main = {x,y,w,h}) 옆에 키워드 패널을 그린다. entries 가 비면 아무것도 안 그린다.
 * anchor = 툴팁이 가리키는 대상(코인 등; 가리지 않도록 피한다). 반환 그려진 사각형 또는 null.
 */
export function drawKeywordPanel(g, entries, main, anchor, { now = Date.now(), detail, avoid, at } = {}) {
  if (!entries || !entries.length) return null;
  const sig = entries.map((k) => k.id).join(',');
  if (globalThis.__tf) globalThis.__tf.kwPanel = { ids: entries.map((k) => k.id), at: Date.now() }; // 디버그 훅(?debug=1): 스모크가 "어떤 키워드 패널이 떴나"를 읽는다
  const det = detail !== undefined ? detail : dwellMs(sig, now) >= DETAIL_MS;
  let m = panelModel(entries, { detail: det, w: at ? at.w : undefined });
  if (at && at.maxH) {
    // 붙박이 자리(at)에 높이가 모자라면 상세 → 압축 → 항목 줄이기 순으로 줄인다.
    if (m.h > at.maxH && det) m = panelModel(entries, { detail: false, w: at.w });
    let n = entries.length;
    while (m.h > at.maxH && n > 1) m = panelModel(entries.slice(0, --n), { detail: false, w: at.w });
    if (m.h > at.maxH) return null;
  }
  let p = at ? { x: at.x, y: at.y, side: 'at' } : placeBeside({ w: m.w, h: m.h }, main, anchor, { avoid });
  if (!at && p.blocked) {
    // 조작 버튼을 덮게 되면 키워드를 접는다: 압축 모드로 한 항목씩 줄여 보고, 그래도 안 되면 패널을 그리지 않는다(메인 툴팁은 남는다).
    let n = entries.length;
    p = null;
    while (n > 1 && !p) {
      m = panelModel(entries.slice(0, --n), { detail: false });
      const q = placeBeside({ w: m.w, h: m.h }, main, anchor, { avoid });
      if (!q.blocked) p = q;
    }
    if (!p) return null;
  }
  drawPanel(g, 'ui_frame_tooltip', p.x, p.y, m.w, m.h);
  noteTipRect('kw', { x: p.x, y: p.y, w: m.w, h: m.h });
  if (onShown) onShown(m.rows.map((r) => r.k.id));
  for (const r of m.rows) {
    const ry = p.y + r.y;
    const ix = p.x + 6;
    if (r.k.id === 'heat') drawHeatBadge(g, ix - 1, ry - 2, 'sm', 5, { reduce: true }); // 열기 항목은 본문과 같은 불꽃 배지
    else if (r.k.icon) drawIcon(g, r.k.icon, ix, ry);
    else { g.fillStyle = headColor(r.k); g.fillRect(ix + 4, ry + 4, 4, 4); }
    const tx = ix + 14;
    r.lines.forEach((ln, i) => {
      const y = ry + 1 + i * 10;
      if (i === 0) {
        const nm = [...ln].slice(0, r.nameLen).join('');
        drawText(g, nm, tx, y, { font: 'sm', color: headColor(r.k), shadow: true });
        const rest = [...ln].slice(r.nameLen).join('');
        if (rest) drawText(g, rest, tx + measureText(nm, 'sm'), y, { font: 'sm', color: C.mauve_2 });
      } else drawText(g, ln, tx, y, { font: 'sm', color: C.white });
    });
  }
  return { x: p.x, y: p.y, w: m.w, h: m.h, side: p.side, detail: det };
}

/** 텍스트(들)에 패널로 띄울 키워드가 있는가(tipRegion 등록 여부 판단). */
export const hasKeywords = (texts, opts) => keywordsFor(texts, opts).length > 0;

/**
 * tipRegion 콘텐츠: 화면에 이미 있는 본문(texts)의 키워드 패널만 그린다(메인 툴팁 없음). texts 는 문자열[] 또는 () => 문자열[].
 * 패널은 호버한 영역(anchor) 옆에 놓인다. 키워드가 없으면 아무것도 안 그린다.
 */
export const keywordPanelTip = (texts, opts = {}) => (g, anchor) => {
  drawKeywordPanel(g, keywordsFor(typeof texts === 'function' ? texts() : texts, opts), anchor, null);
};
