// 키워드 표시: 본문 강조(청록 + 점선 밑줄)와 툴팁 옆 "키워드 패널"(ui_frame_tooltip 작은 박스).
import { drawText, measureText, pxKey, C } from '../text.js';
import { drawHeatBadge } from '../gfx/heaticon.js';
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { STATUS_INFO } from '../battle/model.js';
import { kwIndex, kwEpoch } from './index.js';
import { coinRefEntry } from './coinref.js';
import { drawCurseChip } from '../gfx/cursechip.js';
import { isCoinRefId } from '../../shared/coinrefs.js';
import { keywordLines, panelModel, placeBeside, COIN_PAD } from './layout.js';
import { currentTipLevel } from '../tipstate.js';
import { PANEL_MAX, rankKeywords, segmentLine } from '../../shared/keywords.js';
import { noteTipRect } from '../tooltip.js';
import { toneMap, toneColor } from '../gfx/facetone.js';
import { isCondFace } from '../../shared/v2/facecond.js';

/** 문자열 s(전체 문구의 at 번째부터)를 같은 구간끼리 묶어 [[조각, 구간|null]] 로(공백은 앞 조각에 붙는다). */
function toneRuns(s, tmap, at) {
  const out = [];
  for (let k = 0; k < s.length; k++) {
    const t = tmap[at + k] === 'text' || tmap[at + k] === 'heat' ? null : tmap[at + k];
    const last = out[out.length - 1];
    if (last && (last[1] === t || /\s/.test(s[k]))) last[0] += s[k]; else out.push([s[k], t]);
  }
  return out;
}

const spansOf = (t) => kwIndex().spans(t);
spansOf.epoch = kwEpoch; // 사전·코인 이름 목록이 바뀌면 줄바꿈 캐시를 버린다
const LH = { sm: 10, md: 12, lg: 18 };

/** 본문 키워드 강조색. */
export const KW_COLOR = C.cyan_3;
const KW_LINE = C.cyan_2;
/** FX32: 코인 이름 참조 — 보라 계열 + 이어진 밑줄(키워드의 청록 점선과 구분). */
export const COIN_REF_COLOR = C.violet_4;
const COIN_REF_LINE = C.violet_3;

/** 텍스트 → 줄바꿈 + 키워드 구간(캐시). */
export const layoutKeywordText = (text, maxWidth, font = 'sm') => keywordLines(text, maxWidth, font, spansOf);

/** layoutKeywordText 결과를 (x,y) 에 그린다. 키워드는 강조색 + 점선 밑줄. 반환 그려진 높이. */
export function drawKeywordLayout(g, kl, x, y, { font = 'sm', color = C.white, hi = KW_COLOR, lineHeight = LH[font] || 10, shadow = false, align = 'left', cx = 0, tone = false } = {}) {
  // FX33: tone=true 면 "조건이면 참 혹은 거짓" 구간(조건·참·혹은·거짓·가산항·소진)마다 색을 입힌다(키워드 강조가 우선)
  const tmap = tone ? toneMap(kl.lines.join('\n')) : null;
  let base = 0;
  kl.segs.forEach((segs, i) => {
    const ly = y + i * lineHeight;
    let lx = x;
    if (align === 'center') lx = cx - (measureText(segs.map((s) => s[0]).join(''), font) >> 1);
    let at = base;
    base += kl.lines[i].length + 1;
    for (const [s, on] of segs) {
      if (!s) continue;
      const runs = tmap && !on ? toneRuns(s, tmap, at) : [[s, null]];
      const w = measureText(s, font);
      for (const [rs, t] of runs) {
        drawText(g, rs, lx, ly, { font, color: on === 'coin' ? COIN_REF_COLOR : on ? hi : (t && toneColor(t)) || color, shadow });
        lx += measureText(rs, font);
      }
      at += s.length;
      if (on) {
        const uy = ly + (pxKey(font) === 'lg' ? 16 : pxKey(font) === 'md' ? 12 : 10);
        if (on === 'coin') { g.fillStyle = COIN_REF_LINE; g.fillRect(lx - w, uy, w, 1); } else {
          g.fillStyle = KW_LINE;
          for (let px = 0; px < w; px += 2) g.fillRect(lx - w + px, uy, 1, 1);
        }
      }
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

/** FX70: 면 문구엔 문장 끝 마침표가 없다. 마침표가 있으면 여러 문장짜리 유물·설명 문구라 "…이면" 이 있어도 조건 구간 색을 입히지 않는다. */
export const SENTENCE_END = /\.(?:\s|$)/;

/** 한 번에: 줄바꿈 + 그리기. */
export function drawKeywordText(g, text, x, y, { maxWidth = 160, font = 'sm', maxLines = 0, ...o } = {}) {
  const kl = layoutKeywordText(text, maxWidth, font);
  return drawKeywordLayout(g, maxLines ? clampKeywordLayout(kl, maxLines, maxWidth, font) : kl, x, y, { font, tone: isCondFace(text) && !SENTENCE_END.test(text), ...o }); // FX33·FX61: 조건 문구는 구간 색(하늘·회색·살구)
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
const COIN_RARITY_COLOR = { basic: () => C.cream, common: () => C.white, uncommon: () => C.cyan_3, rare: () => C.yellow_4, curse: () => C.magenta_3 };
const headColor = (k) => k.category === 'coinref' ? (COIN_RARITY_COLOR[k.rarity] || (() => C.white))() : (k.category === 'status' ? ((STATUS_INFO[k.statusKey] || {}).kind === 'buff' ? C.lime_3 : (STATUS_INFO[k.statusKey] || {}).kind === 'debuff' ? C.magenta_3 : C.cyan_3) : CAT_COLOR[k.category] || C.cyan_3);

let coinIcon = null;
/** 코인 카드 행의 미니 코인 그리기(gfx/coins.js 가 등록 — draw.js 가 coins.js 를 직접 import 하면 순환). (g, view, x, y) => void */
export const setCoinIconDrawer = (fn) => { coinIcon = fn; };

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
  // FX32: 코인 이름 참조는 키워드와 따로 모아(점진 공개 게이트 대상 아님) 패널 맨 위에 최대 COIN_REF_MAX 장
  const coinEntries = [];
  for (const h of hits.filter((x) => isCoinRefId(x.id))) { const e = coinEntries.length < COIN_REF_MAX ? coinRefEntry(h.id) : null; if (e) coinEntries.push(e); }
  const kw = hits.filter((h) => !isCoinRefId(h.id));
  if (kwGate) kw.splice(0, kw.length, ...kw.filter((h) => kwGate(h.id)));
  if (!tags) { const k = (h) => idx.get(h.id); kw.splice(0, kw.length, ...kw.filter((h) => !k(h) || k(h).category !== 'tag')); }
  return [...coinEntries, ...rankKeywords(kw, idx.list, Math.max(1, max - coinEntries.length))];
}
/** 한 패널에 띄울 코인 카드 수 상한(키워드 패널은 한 번에 하나 — 카드는 그 안의 행이다). */
export const COIN_REF_MAX = 2;

/**
 * 메인 툴팁(main = {x,y,w,h}) 옆에 키워드 패널을 그린다. entries 가 비면 아무것도 안 그린다.
 * anchor = 툴팁이 가리키는 대상(코인 등; 가리지 않도록 피한다). 반환 그려진 사각형 또는 null.
 */
export function drawKeywordPanel(g, entries, main, anchor, { now = Date.now(), detail, avoid, at } = {}) {
  if (!entries || !entries.length) return null;
  if (globalThis.__tf) globalThis.__tf.kwPanel = { ids: entries.map((k) => k.id), at: Date.now() }; // 디버그 훅(?debug=1): 스모크가 "어떤 키워드 패널이 떴나"를 읽는다
  const det0 = detail !== undefined ? detail : currentTipLevel() === 'detail'; // FX42: 상세는 Shift·길게 누르기만(시간으로 커지지 않는다)
  const det = det0 || (detail === undefined && entries.some((e) => e.category === 'coinref') ? 'coin' : false); // FX32: 호출부가 단계를 안 정했으면 코인 카드는 상세(타이밍 설명·확률), 키워드는 압축 그대로. 명시한 단계(배치 사다리)는 그대로 따른다
  let m = panelModel(entries, { detail: det, w: at ? at.w : undefined, lv: at ? at.lv : undefined });
  if (at && at.maxH) {
    // 붙박이 자리(at)에 높이가 모자라면 상세 → 압축 → 항목 줄이기 순으로 줄인다.
    if (m.h > at.maxH && det) m = panelModel(entries, { detail: false, w: at.w, lv: at.lv });
    let n = entries.length;
    while (m.h > at.maxH && n > 1) m = panelModel(entries.slice(0, --n), { detail: false, w: at.w, lv: at.lv });
    if (m.h > at.maxH) return null;
  }
  let p = at ? { x: at.x, y: at.y, side: 'at' } : placeBeside({ w: m.w, h: m.h }, main, anchor, { avoid });
  if (!at && !p.blocked && !p.clear) {
    // FX41: 툴팁·대상과 겹치는 자리뿐이면 상세 → 압축 → 항목 줄이기 순으로 줄여 겹침 0 인 자리를 찾는다(못 찾으면 처음 결과 유지)
    const tries = [];
    if (det) tries.push({ list: entries, detail: false });
    for (let n = entries.length - (det ? 0 : 1); n >= 1; n--) tries.push({ list: entries.slice(0, n), detail: false });
    for (const tr of tries) {
      const m2 = panelModel(tr.list, { detail: tr.detail });
      const q = placeBeside({ w: m2.w, h: m2.h }, main, anchor, { avoid });
      if (q.clear) { m = m2; p = q; break; }
    }
  }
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
  if (!(at && at.bare)) { // FX66: bare = 도감 설명 상자 안 줄 — 틀·감사 사각형 없이 줄만 그린다(스크롤로 클립)
    drawPanel(g, 'ui_frame_tooltip', p.x, p.y, m.w, m.h);
    noteTipRect('kw', { x: p.x, y: p.y, w: m.w, h: m.h });
  }
  if (onShown) onShown(m.rows.filter((r) => r.k.category !== 'coinref').map((r) => r.k.id));
  for (const r of m.rows) {
    const ry = p.y + r.y;
    const ix = p.x + 6;
    if (r.k.category === 'coinref') { if (coinIcon) coinIcon(g, r.k.view, ix - 1, ry - 1); } // FX32: 코인 카드 행 — 미니 코인(16×16)
    else if (r.k.id === 'heat') drawHeatBadge(g, ix - 1, ry - 2, 'sm', 5, { reduce: true }); // 열기 항목은 본문과 같은 불꽃 배지
    else if (r.k.icon) drawIcon(g, r.k.icon, ix, ry);
    else { g.fillStyle = headColor(r.k); g.fillRect(ix + 4, ry + 4, 4, 4); }
    const tx = ix + 14 + (r.k.category === 'coinref' ? COIN_PAD : 0);
    r.lines.forEach((ln, i) => {
      const y = ry + 1 + i * m.lh;
      if (i === 0) {
        const nm = [...ln].slice(0, r.nameLen).join('');
        drawText(g, nm, tx, y, { font: m.font, color: headColor(r.k), shadow: true });
        const rest = [...ln].slice(r.nameLen).join('');
        if (rest) drawText(g, rest, tx + measureText(nm, m.font), y, { font: m.font, color: C.mauve_2 });
        else if (r.k.chip) drawCurseChip(g, r.k.chip, tx + measureText(nm, m.font) + 5, y - 1, { drawText, measure: measureText }); // 저주 타이밍 칩(이름 옆)
      } else drawText(g, ln, tx, y, { font: m.font, color: C.white });
    });
  }
  return { x: p.x, y: p.y, w: m.w, h: m.h, side: p.side, detail: !!det0 };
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
