// 도움말(push 오버레이): 「규칙」 탭 = 핵심 규칙 6장 카드 슬라이드(이전/다음/닫기·진행 점·←→ 키), 「용어 사전」 탭 = 지금까지 본 상황 해설 개념 목록(못 본 건 ???). 예시 그림은 게임 에셋(코인·아이콘·노드·바)을 2배로 그린다.
import { createBackdrop, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawIcon, drawBackground } from '../gfx/sprites.js';
import { drawText, wrapText, C, PAL } from '../text.js';
import { inRect } from '../gfx/widgets.js';
import { CONCEPTS } from '../explain/concepts.js';
import { createGlossaryTab } from '../keywords/glossary_tab.js';
import { drawKeywordText, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';
import { hasV2, pickRulesVersion } from '../rules.js';
import { TIP_HELP } from '../tipcoach.js';

/** S1: 「규칙」은 1화면 「이것만 알면 돼요」 — 문구는 data/help.json 한 곳(Rules v2 에서 그 파일만 교체). */
export const HELP_FALLBACK = Object.freeze({ title: '이것만 알면 돼요', lines: [] });
export const helpOf = (raw) => (raw && raw.help && Array.isArray(raw.help.lines) ? raw.help : HELP_FALLBACK);

/** 슬라이드 한 장의 사각형(640×360 논리). */
export const SLIDE = Object.freeze({ x: 56, y: 40, w: 528, h: 262 });
/** 슬라이드 이동(순수): 끝에서 멈춘다. */
/** 용어 사전 쪽 나누기(순수): 한 쪽 8칸(2열×4행, 칸 높이 36 ≥ 터치 40 에 가깝게). */
export const GLOSS = Object.freeze({ cols: 2, rows: 4, x: 68, y: 50, w: 246, h: 36, gapX: 12, gapY: 2 });
export const GLOSS_PER_PAGE = GLOSS.cols * GLOSS.rows;
export const glossPages = (n) => Math.max(1, Math.ceil(n / GLOSS_PER_PAGE));
export const glossRect = (slot) => ({ x: GLOSS.x + (slot % GLOSS.cols) * (GLOSS.w + GLOSS.gapX), y: GLOSS.y + Math.floor(slot / GLOSS.cols) * (GLOSS.h + GLOSS.gapY), w: GLOSS.w, h: GLOSS.h });
const GROUP_LABEL = { battle: '전투', status: '상태', run: '화면' };

export const slideTo = (page, delta, n = 1) => Math.max(0, Math.min(n - 1, page + delta));

export function createHelpScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.5, seed: 41, motes: 10 });
  let ui = null;
  let t = 0;
  let wrapped = [];
  let helpData = HELP_FALLBACK;
  let swipeX = null;
  let prevBtn = null;
  let nextBtn = null;
  let mode = 'rules'; // 'rules' | 'glossary'
  let gpage = 0;
  let gsel = 0;
  let gdown = -1;
  let gloss = [];
  let kwTab = null; // 「키워드」 탭(keywords/glossary_tab.js)

  const reduce = () => ctx.cycle.reduceFx;
  /** 지금 규칙이 v2 인가: 진행 중인 런이 있으면 그 런, 없으면 새 런이 따를 규칙. */
  const v2on = () => { if (!hasV2()) return false; const run = ctx.state && ctx.state.run; return run ? run.rulesVersion === 2 : pickRulesVersion(ctx) === 2; };

  function go(d) {
    if (mode === 'keywords') { kwTab.page(d); ctx.audio.playSfx('sfx_ui_click'); sync(); return; }
    if (mode === 'glossary') { const n = slideTo(gpage, d, glossPages(gloss.length)); if (n !== gpage) { gpage = n; gsel = gpage * GLOSS_PER_PAGE; ctx.audio.playSfx('sfx_ui_click'); } sync(); return; }
    sync();
  }
  function sync() {
    if (mode === 'keywords') { prevBtn.hidden = nextBtn.hidden = false; const e = kwTab.edges(); prevBtn.disabled = e.atStart; nextBtn.disabled = e.atEnd; nextBtn.variant = e.atEnd ? 'normal' : 'primary'; return; }
    prevBtn.hidden = nextBtn.hidden = mode === 'rules'; // 규칙은 1화면 — 넘김 버튼 없음
    const cur = gpage;
    const last = glossPages(gloss.length) - 1;
    prevBtn.disabled = cur === 0; nextBtn.disabled = cur === last; nextBtn.variant = cur === last ? 'normal' : 'primary';
  }
  const slotAt = (x, y) => { for (let i = 0; i < GLOSS_PER_PAGE; i++) if (gpage * GLOSS_PER_PAGE + i < gloss.length && inRect(glossRect(i), x, y)) return gpage * GLOSS_PER_PAGE + i; return -1; };
  function renderGlossary(g) {
    const seenN = gloss.filter((e) => e.seen).length;
    drawText(g, `만난 개념 ${seenN}/${gloss.length} · ${gpage + 1}/${glossPages(gloss.length)}쪽`, 100, 16, { font: 'sm', color: C.mauve_2, shadow: true });
    drawPanel(g, 'ui_frame_act_mauve', SLIDE.x, SLIDE.y, SLIDE.w, SLIDE.h);
    for (let i = 0; i < GLOSS_PER_PAGE; i++) {
      const k = gpage * GLOSS_PER_PAGE + i;
      if (k >= gloss.length) break;
      const e = gloss[k];
      const r = glossRect(i);
      drawPanel(g, k === gsel ? 'ui_frame_neon' : 'ui_frame_act_mauve', r.x, r.y, r.w, r.h);
      drawText(g, e.name, r.x + 12, r.y + 12, { font: 'md', color: e.seen ? C.yellow_3 : C.mauve_1, shadow: true });
      drawText(g, GROUP_LABEL[e.group] || '', r.x + r.w - 10, r.y + 14, { font: 'sm', align: 'right', color: e.seen ? C.cyan_3 : C.mauve_1, shadow: true });
    }
    const e = gloss[gsel];
    if (!e) return;
    const dy = GLOSS.y + GLOSS.rows * (GLOSS.h + GLOSS.gapY) + 4;
    drawText(g, e.title, SLIDE.x + 24, dy, { font: 'md', color: e.seen ? C.yellow_3 : C.mauve_2, shadow: true });
    drawKeywordText(g, e.body, SLIDE.x + 24, dy + 20, { font: 'md', color: e.seen ? C.white : C.mauve_2, shadow: true, lineHeight: 15, maxWidth: SLIDE.w - 48, hi: e.seen ? undefined : C.cyan_2 });
  }

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      helpData = helpOf(v2on() && ctx.raw2 && ctx.raw2.help ? ctx.raw2 : ctx.raw);
      wrapped = helpData.lines.map((l) => wrapText(l.text, SLIDE.w - 84, 'md'));
      mode = 'rules'; gpage = 0; gsel = 0;
      kwTab = createGlossaryTab(ctx, { gate: v2on });
      // 규칙 슬라이드·용어 사전 본문 안 키워드 → 호버/길게 누르기 패널
      ui.tipRegion({ x: SLIDE.x + 24, y: SLIDE.y + 46, w: SLIDE.w - 48, h: 210 }, (g, anchor) => {
        const texts = mode === 'rules' ? helpData.lines.map((l) => l.text) : mode === 'glossary' && gloss[gsel] && gloss[gsel].seen ? [gloss[gsel].body] : [];
        drawKeywordPanel(g, keywordsFor(texts), anchor, null);
      }, 'help_body');
      gloss = ctx.explain ? ctx.explain.glossary() : CONCEPTS.map((c) => ({ id: c.id, group: c.group, seen: false, name: '???', title: '???', body: '' }));
      // v2: 규칙 + 용어 사전(= 키워드 36, 만난 것만 밝힘) 두 탭. v1: 규칙 · 용어 사전(상황 해설 개념) · 키워드.
      const tabItems = v2on() ? [{ id: 'rules', label: '규칙' }, { id: 'keywords', label: '용어 사전' }] : [{ id: 'rules', label: '규칙' }, { id: 'glossary', label: '용어 사전' }, { id: 'keywords', label: '키워드' }];
      ui.tabs({ x: 380, y: 10, items: tabItems, active: 0, onChange: (id) => { mode = id; ctx.audio.playSfx('sfx_ui_click'); sync(); } });
      prevBtn = ui.button({ x: 150, y: 314, w: 100, h: 32, label: '◀ 이전', hotkey: 'ArrowLeft', onClick: () => go(-1) });
      ui.button({ x: 270, y: 314, w: 100, h: 32, label: '닫기', variant: 'primary', hotkey: 'Escape', onClick: () => { ctx.audio.playSfx('sfx_ui_cancel'); if (ctx.scenes.depth() > 1) ctx.scenes.pop(); else ctx.scenes.go('hub'); } });
      nextBtn = ui.button({ x: 390, y: 314, w: 100, h: 32, label: '다음 ▶', hotkey: 'ArrowRight', onClick: () => go(1) });
      sync();
    },
    update() { t++; backdrop.update(); ui.update(); },
    render(g) {
      if (ctx.scenes.depth() <= 1) backdrop.render(g);
      else { g.fillStyle = PAL[1]; g.fillRect(0, 0, 640, 360); drawBackground(g, META_BG, ctx.cycle.clock, { reduceFx: reduce(), dim: 0.55 }); }
      drawText(g, '도움말', 20, 12, { font: 'lg', color: C.yellow_3, shadow: true });
      if (mode === 'glossary') { renderGlossary(g); ui.render(g); return; }
      if (mode === 'keywords') { kwTab.render(g, ctx.input ? ctx.input.pointer : { x: -1, y: -1 }); ui.render(g); return; }
      drawPanel(g, 'ui_frame_act_mauve', SLIDE.x, SLIDE.y, SLIDE.w, SLIDE.h);
      drawText(g, helpData.title, SLIDE.x + 24, SLIDE.y + 12, { font: 'lg', color: C.yellow_3, shadow: true });
      let y = SLIDE.y + 44;
      helpData.lines.forEach((l, i) => {
        const bob = reduce() ? 0 : Math.round(Math.sin((t + i * 9) / 14));
        drawText(g, `${i + 1}`, SLIDE.x + 22, y + 2, { font: 'lg', color: C.yellow_3, shadow: true });
        drawIcon(g, l.icon, SLIDE.x + 40, y + bob);
        drawKeywordText(g, l.text, SLIDE.x + 66, y, { font: 'md', color: C.white, shadow: true, lineHeight: 15, maxWidth: SLIDE.w - 84 });
        y += Math.max(30, wrapped[i].length * 15 + 12);
      });
      drawText(g, TIP_HELP, 320, SLIDE.y + SLIDE.h + 3, { font: 'sm', align: 'center', color: C.cyan_3, shadow: true });
      ui.render(g);
    },
    onInput(ev) {
      if (mode === 'keywords' && kwTab.onInput(ev)) return;
      if (mode === 'glossary' && ev.x !== undefined) {
        if (ev.type === 'pointerdown') gdown = slotAt(ev.x, ev.y);
        else if (ev.type === 'pointerup') {
          const k = slotAt(ev.x, ev.y);
          const was = gdown; gdown = -1;
          if (k >= 0 && k === was && !ev.dragged) { gsel = k; ctx.audio.playSfx('sfx_ui_click'); return; }
        }
      }
      // 좌우로 60px 이상 끌었다 놓으면 슬라이드 넘김(터치·마우스)
      if (ev.type === 'pointerdown') swipeX = ev.x;
      else if (ev.type === 'pointerup' && swipeX !== null) {
        const dx = ev.x - swipeX;
        swipeX = null;
        if (Math.abs(dx) >= 60 && ev.dragged) { go(dx < 0 ? 1 : -1); return; }
      }
      ui.onInput(ev);
    },
    exit() { /* push 오버레이 */ },
  };
}
