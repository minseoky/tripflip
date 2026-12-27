// 도움말(push 오버레이): 「규칙」 탭 = 핵심 규칙 6장 카드 슬라이드(이전/다음/닫기·진행 점·←→ 키), 「용어 사전」 탭 = 지금까지 본 상황 해설 개념 목록(못 본 건 ???). 예시 그림은 게임 에셋(코인·아이콘·노드·바)을 2배로 그린다.
import { createBackdrop } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawIcon, drawBackground, drawNumber } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { drawText, wrapText, C, PAL } from '../text.js';
import { inRect } from '../gfx/widgets.js';
import { CONCEPTS } from '../explain/concepts.js';
import { createGlossaryTab } from '../keywords/glossary_tab.js';
import { drawKeywordText, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';

export const HELP_CARDS = Object.freeze([
  { id: 'toss', title: '1. 코인 던지기', text: '손패의 코인을 위로 끌어 던져요. 던질 때 모조 1을 써요. 모조가 없으면 트립 +2 로 한 번 더(푸시) 던질 수 있어요.' },
  { id: 'faces', title: '2. 앞면과 뒷면', text: '앞면이면 앞면 효과, 뒷면이면 뒷면 효과가 나와요. 아주 가끔 가장자리로 서서 두 효과가 모두 발동해요.' },
  { id: 'settle', title: '3. 정산', text: '정산하면 테이블 코인이 차례로 날아가 피해·방어가 돼요. 같은 면이 이어지면 보너스가 붙어요.' },
  { id: 'trip', title: '4. 트립과 배드 트립', text: '던질수록 트립이 올라가요. 안전선(4)을 넘으면 던질 때마다 (초과분×20%) 확률로 배드 트립이 터져요. 터지면 테이블의 코인이 모두 녹고 체력도 잃어요.' },
  { id: 'call', title: '5. 콜과 행운', text: '던지기 전에 앞/뒤를 콜해요. 맞히면 효과 ×1.5, 틀리면 그 코인은 무효! 행운은 앞면 확률을 올려 줘요. 앞면 확률이 67% 이상일 때 콜이 이득이에요.' },
  { id: 'run', title: '6. 런 진행', text: '맵에서 전투·상점·휴식·이벤트를 골라 올라가고, 보스를 쓰러뜨리면 다음 막으로 가요. 3막을 넘어 최종 보스를 이기면 클리어, 체력이 바닥나면 런이 끝나요.' },
]);

/** 슬라이드 한 장의 사각형(640×360 논리). */
export const SLIDE = Object.freeze({ x: 56, y: 40, w: 528, h: 262 });
/** 슬라이드 이동(순수): 끝에서 멈춘다. */
/** 용어 사전 쪽 나누기(순수): 한 쪽 8칸(2열×4행, 칸 높이 36 ≥ 터치 40 에 가깝게). */
export const GLOSS = Object.freeze({ cols: 2, rows: 4, x: 68, y: 50, w: 246, h: 36, gapX: 12, gapY: 2 });
export const GLOSS_PER_PAGE = GLOSS.cols * GLOSS.rows;
export const glossPages = (n) => Math.max(1, Math.ceil(n / GLOSS_PER_PAGE));
export const glossRect = (slot) => ({ x: GLOSS.x + (slot % GLOSS.cols) * (GLOSS.w + GLOSS.gapX), y: GLOSS.y + Math.floor(slot / GLOSS.cols) * (GLOSS.h + GLOSS.gapY), w: GLOSS.w, h: GLOSS.h });
const GROUP_LABEL = { battle: '전투', status: '상태', run: '화면' };

export const slideTo = (page, delta, n = HELP_CARDS.length) => Math.max(0, Math.min(n - 1, page + delta));

export function createHelpScene(ctx) {
  const backdrop = createBackdrop(ctx, { dim: 0.5, seed: 41, motes: 10 });
  let ui = null;
  let t = 0;
  let views = null;
  let wrapped = [];
  let page = 0;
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
  const coin = (g, view, cx, cy, frame, o = {}) => drawCoin(g, view, { x: cx - 16, y: cy - 16, frame, scale: 1, clock: ctx.cycle.clock, ...o });

  // 카드별 예시 그림(영역: 카드 안쪽 위 52px, 중심 (cx, cy))
  const ART = {
    toss(g, cx, cy) {
      const up = reduce() ? 0 : Math.abs(Math.round(Math.sin(t / 16) * 8));
      // 옆면(3·9)·세움(12) 프레임을 건너뛰어, 납작한 막대가 placeholder 처럼 보이지 않게 한다(HW-28)
      coin(g, views.heads, cx - 56, cy + 2 - up, reduce() ? 0 : [0, 1, 2, 4, 5, 6, 7, 8, 10, 11][Math.floor(t / 3) % 10]);
      g.fillStyle = PAL[27];
      g.fillRect(cx - 56, cy + 18, 1, 1); g.fillRect(cx - 57, cy + 19, 3, 1); g.fillRect(cx - 58, cy + 20, 5, 1); // 위로 던지는 점선 화살표
      g.fillRect(cx - 56, cy + 22, 1, 2); g.fillRect(cx - 56, cy + 26, 1, 2);
      g.fillStyle = PAL[29]; g.fillRect(cx - 24, cy + 2, 6, 1); g.fillRect(cx - 21, cy, 1, 5); // → 모조를 내고 던진다
      drawIcon(g, 'icon_res_mojo', cx + 20, cy - 6);
      drawText(g, '모조 1', cx + 36, cy - 4, { font: 'sm', color: C.mojo, shadow: true });
      drawText(g, '푸시 트립 +2', cx + 20, cy + 10, { font: 'sm', color: C.orange_3, shadow: true });
    },
    faces(g, cx, cy) {
      coin(g, views.heads, cx - 56, cy, 0);
      drawIcon(g, 'icon_face_h', cx - 62, cy + 17);
      coin(g, views.tails, cx, cy, 6);
      drawIcon(g, 'icon_face_t', cx - 6, cy + 17);
      coin(g, views.edge, cx + 56, cy, 12);
      drawIcon(g, 'icon_face_e', cx + 50, cy + 17);
    },
    settle(g, cx, cy) {
      const k = reduce() ? 0 : (t >> 1) % 60;
      for (let i = 0; i < 3; i++) {
        const p = Math.max(0, Math.min(1, (k - i * 8) / 24));
        coin(g, views.heads, cx - 68 + i * 14 + Math.round(p * 86), cy - 2 - Math.round(Math.sin(p * Math.PI) * 10), 0, { scale: 1 });
      }
      drawIcon(g, 'icon_intent_attack', cx + 34, cy - 8);
      drawNumber(g, 18, cx + 54, cy - 4, { sheet: 'fx_num_dmg' });
    },
    trip(g, cx, cy) {
      const x = cx - 80;
      const w = 160;
      drawPanel(g, 'ui_bar_trip', x, cy - 4, w, 10, { slice: 3, frame: 0 });
      const fill = 70 + (reduce() ? 0 : Math.round(Math.sin(t / 20) * 10)) + (t % 240 > 200 ? 20 : 0);
      drawPanel(g, 'ui_bar_trip', x, cy - 4, Math.min(w, fill), 10, { slice: 3, frame: 1 });
      g.fillStyle = PAL[27];
      g.fillRect(x + 100, cy - 9, 1, 20);
      drawText(g, '안전선', x + 100, cy + 13, { font: 'sm', align: 'center', color: C.yellow_3, shadow: true });
      drawIcon(g, 'icon_res_trip', x - 14, cy - 5);
      if (t % 240 > 200) drawText(g, '배드 트립!', x + w + 2, cy - 12, { font: 'sm', align: 'right', color: C.red, outline: PAL[0] });
    },
    call(g, cx, cy) {
      for (const [i, f] of [['H', '앞'], ['T', '뒤']].entries()) {
        const x = cx - 62 + i * 54;
        drawPanel(g, 'ui_button', x, cy - 8, 48, 20, { frame: 0 });
        drawIcon(g, f[0] === 'H' ? 'icon_face_h' : 'icon_face_t', x + 6, cy - 4);
        drawText(g, `${f[1]} 콜`, x + 22, cy - 3, { font: 'sm', color: C.white, shadow: true });
      }
      drawText(g, '×1.5', cx + 70, cy - 8, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
      drawIcon(g, 'icon_res_call', cx + 60, cy + 12);
    },
    run(g, cx, cy) {
      const ids = ['icon_node_battle', 'icon_node_shop', 'icon_node_rest', 'icon_node_event', 'icon_node_elite', 'icon_node_boss'];
      ids.forEach((id, i) => {
        const x = cx - 96 + i * 32;
        if (i) { g.fillStyle = PAL[29]; g.fillRect(x - 10, cy, 5, 1); }
        drawIcon(g, id, x - 8, cy - 8 + (reduce() ? 0 : Math.round(Math.sin((t + i * 9) / 14))));
      });
    },
  };

  function go(d) {
    if (mode === 'keywords') { kwTab.page(d); ctx.audio.playSfx('sfx_ui_click'); sync(); return; }
    if (mode === 'glossary') { const n = slideTo(gpage, d, glossPages(gloss.length)); if (n !== gpage) { gpage = n; gsel = gpage * GLOSS_PER_PAGE; ctx.audio.playSfx('sfx_ui_click'); } sync(); return; }
    const n = slideTo(page, d); if (n !== page) { page = n; ctx.audio.playSfx('sfx_ui_click'); } sync();
  }
  function sync() {
    if (mode === 'keywords') { const e = kwTab.edges(); prevBtn.disabled = e.atStart; nextBtn.disabled = e.atEnd; nextBtn.variant = e.atEnd ? 'normal' : 'primary'; return; }
    const cur = mode === 'glossary' ? gpage : page;
    const last = (mode === 'glossary' ? glossPages(gloss.length) : HELP_CARDS.length) - 1;
    prevBtn.disabled = cur === 0; nextBtn.disabled = cur === last; nextBtn.variant = cur === last ? 'normal' : 'primary';
  }
  const slotAt = (x, y) => { for (let i = 0; i < GLOSS_PER_PAGE; i++) if (gpage * GLOSS_PER_PAGE + i < gloss.length && inRect(glossRect(i), x, y)) return gpage * GLOSS_PER_PAGE + i; return -1; };
  function renderGlossary(g) {
    const seenN = gloss.filter((e) => e.seen).length;
    drawText(g, `지금까지 본 개념 ${seenN}/${gloss.length} · ${gpage + 1}/${glossPages(gloss.length)}쪽`, 100, 16, { font: 'sm', color: C.mauve_2, shadow: true });
    drawPanel(g, 'ui_frame_panel', SLIDE.x, SLIDE.y, SLIDE.w, SLIDE.h);
    for (let i = 0; i < GLOSS_PER_PAGE; i++) {
      const k = gpage * GLOSS_PER_PAGE + i;
      if (k >= gloss.length) break;
      const e = gloss[k];
      const r = glossRect(i);
      drawPanel(g, k === gsel ? 'ui_frame_neon' : 'ui_frame_panel', r.x, r.y, r.w, r.h);
      drawText(g, e.name, r.x + 12, r.y + 12, { font: 'md', color: e.seen ? C.yellow_3 : C.mauve_1, shadow: true });
      drawText(g, GROUP_LABEL[e.group] || '', r.x + r.w - 10, r.y + 14, { font: 'sm', align: 'right', color: e.seen ? C.cyan_3 : C.mauve_1, shadow: true });
    }
    const e = gloss[gsel];
    if (!e) return;
    const dy = GLOSS.y + GLOSS.rows * (GLOSS.h + GLOSS.gapY) + 4;
    drawText(g, e.seen ? e.title : '???', SLIDE.x + 24, dy, { font: 'md', color: C.yellow_3, shadow: true });
    drawKeywordText(g, e.body, SLIDE.x + 24, dy + 20, { font: 'md', color: e.seen ? C.white : C.mauve_2, shadow: true, lineHeight: 15, maxWidth: SLIDE.w - 48, hi: e.seen ? undefined : C.cyan_2 });
  }

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      const c = ctx.content;
      const heads = c.coinView({ id: 'BAS_jab' });
      views = { heads, tails: heads, edge: heads };
      wrapped = HELP_CARDS.map((card) => wrapText(card.text, SLIDE.w - 48, 'md'));
      page = 0;
      mode = 'rules'; gpage = 0; gsel = 0;
      kwTab = createGlossaryTab(ctx);
      // 규칙 슬라이드·용어 사전 본문 안 키워드 → 호버/길게 누르기 패널
      ui.tipRegion({ x: SLIDE.x + 24, y: SLIDE.y + 162, w: SLIDE.w - 48, h: 64 }, (g, anchor) => {
        const texts = mode === 'rules' ? [HELP_CARDS[page].text] : mode === 'glossary' && gloss[gsel] && gloss[gsel].seen ? [gloss[gsel].body] : [];
        drawKeywordPanel(g, keywordsFor(texts), anchor, null);
      }, 'help_body');
      gloss = ctx.explain ? ctx.explain.glossary() : CONCEPTS.map((c) => ({ id: c.id, group: c.group, seen: false, name: '???', title: '???', body: '' }));
      ui.tabs({ x: 380, y: 10, items: [{ id: 'rules', label: '규칙' }, { id: 'glossary', label: '용어 사전' }, { id: 'keywords', label: '키워드' }], active: 0, onChange: (id) => { mode = id; ctx.audio.playSfx('sfx_ui_click'); sync(); } });
      prevBtn = ui.button({ x: 150, y: 314, w: 100, h: 32, label: '◀ 이전', hotkey: 'ArrowLeft', onClick: () => go(-1) });
      ui.button({ x: 270, y: 314, w: 100, h: 32, label: '닫기', variant: 'primary', hotkey: 'Escape', onClick: () => { ctx.audio.playSfx('sfx_ui_cancel'); if (ctx.scenes.depth() > 1) ctx.scenes.pop(); else ctx.scenes.go('hub'); } });
      nextBtn = ui.button({ x: 390, y: 314, w: 100, h: 32, label: '다음 ▶', hotkey: 'ArrowRight', onClick: () => go(1) });
      sync();
    },
    update() { t++; backdrop.update(); ui.update(); },
    render(g) {
      if (ctx.scenes.depth() <= 1) backdrop.render(g);
      else { g.fillStyle = PAL[1]; g.fillRect(0, 0, 640, 360); drawBackground(g, 'bg_title', ctx.cycle.clock, { reduceFx: reduce(), dim: 0.55 }); }
      drawText(g, '도움말', 20, 12, { font: 'lg', color: C.yellow_3, shadow: true });
      if (mode === 'glossary') { renderGlossary(g); ui.render(g); return; }
      if (mode === 'keywords') { kwTab.render(g, ctx.input ? ctx.input.pointer : { x: -1, y: -1 }); ui.render(g); return; }
      drawText(g, `한 판의 핵심 규칙 여섯 가지 · ${page + 1}/${HELP_CARDS.length}`, 100, 16, { font: 'sm', color: C.mauve_2, shadow: true });
      const card = HELP_CARDS[page];
      drawPanel(g, 'ui_frame_panel', SLIDE.x, SLIDE.y, SLIDE.w, SLIDE.h);
      // 예시 그림: 1× 로 그리는 ART 를 2배 확대(정수 배율 — 도트가 그대로 커진다)
      g.save();
      g.translate(SLIDE.x + (SLIDE.w >> 1), SLIDE.y + 70);
      g.scale(2, 2);
      ART[card.id](g, 0, 0);
      g.restore();
      drawText(g, card.title, SLIDE.x + 24, SLIDE.y + 138, { font: 'lg', color: C.yellow_3, shadow: true });
      drawKeywordText(g, card.text, SLIDE.x + 24, SLIDE.y + 166, { font: 'md', color: C.white, shadow: true, lineHeight: 15, maxWidth: SLIDE.w - 48 });
      // 진행 점
      for (let i = 0; i < HELP_CARDS.length; i++) {
        g.fillStyle = i === page ? PAL[27] : PAL[3];
        g.fillRect(320 - HELP_CARDS.length * 7 + i * 14 + 2, SLIDE.y + SLIDE.h - 14, 8, 6);
      }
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
