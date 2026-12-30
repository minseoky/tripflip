// 코인 상세(SCR_coin_detail, push): 확대 코인(드래그로 회전·앞/뒤/세움 프리뷰) · 면별 효과 · 확률(행운 반영) · 강화 미리보기 · 플레이버.
// params: { card: CoinInst } 또는 { coinId }, 선택 { odds:{pH,pE}(전투 중 현재값), title }
import { createUi } from '../gfx/widgets.js';
import { dimScreen } from './common.js';
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawCoin, jackpotRowText } from '../gfx/coins.js';
import { drawText, wrapText, measureText, C, PAL } from '../text.js';
import { headsChance, edgeChance, faceOddsPct } from '../../shared/toss.js';
import { rarityColor, rarityLabel } from '../runscreens/cards.js';
import { upgradePreview } from '../runscreens/model.js';
import { tagText } from '../tags.js';
import { drawStratRow } from '../gfx/stratchip.js';
import { jobTipText, stratChips } from '../strat.js';
import { isV2View, typeLabel, coinOddsFor, readRepeat, jackpotTipOf, SYMBOL_GUIDE } from '../gfx/coinfaces.js';
import { hintSeen, hintSeenPatch } from '../explain/schedule.js';
import { curseChipOf, drawCurseChip, synergyLine, curseCounts } from '../gfx/cursechip.js';
import { drawCoinName, coinNameWidth } from '../gfx/coinname.js';
import { layoutKeywordText, drawKeywordLayout, drawKeywordText, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';

const ROT_FRAMES = 12;

/** 코인 확률 {H,T,E}(정수 %): odds 가 주어지면 그 값, 없으면 런 수정자(기본 행운·가장자리 보너스)를 반영. */
export function coinOdds(ctx, view, merged, odds) {
  const K = ctx.content.constants;
  const run = ctx.state.run;
  const mod = (run && run.modifiers) || {};
  if (isV2View(view)) return coinOddsFor(view, merged, { odds, mod, K });
  const pH = odds ? odds.pH : headsChance({ heads: view.heads, merged }, { luck: mod.luckBase || 0 }, K);
  const pE = odds ? odds.pE : edgeChance({ edge: view.edge ?? K.EDGE_BASE, merged }, { edgeBonus: mod.edgeBonus || 0 }, K);
  return { ...faceOddsPct(pH, pE), live: !!odds };
}

export function createCoinDetailScene(ctx) {
  let ui = null;
  let t = 0;
  let params = {};
  let view = null;
  let card = null;
  let odds = null;
  let angle = 0; // 0~11
  let frozen = null; // 'H' | 'T' | 'E' | null
  let dragX = null;
  let dragAcc = 0;
  let previews = [];
  let guideOpen = false; // 「기호 해설」 접이식(FX26): 첫 방문에만 펼쳐서 보여 준다

  function build() {
    const c = ctx.content;
    card = params.card || { id: params.coinId, up: { H: 0, T: 0 }, merged: false };
    view = c.coinView(card);
    odds = coinOdds(ctx, view, !!card.merged, params.odds);
    const coin = c.getCoin(card.id);
    previews = [];
    if (!card.merged) {
      for (const f of ['H', 'T']) {
        if (card.up && card.up[f] === 1) continue;
        if (coin.up && coin.up[f]) previews.push({ face: f, ...upgradePreview(c, card, f) });
      }
    }
  }

  return {
    enter(_c, p) {
      params = p || {};
      t = 0;
      angle = 0;
      frozen = null;
      ui = createUi(ctx);
      build();
      guideOpen = false;
      if (isV2View(view)) {
        guideOpen = !hintSeen(ctx.state.settings, 'ui_symbol_guide');
        if (guideOpen) { try { ctx.state.patchSettings(hintSeenPatch(ctx.state.settings, 'ui_symbol_guide')); } catch { /* 저장 실패해도 진행 */ } }
        ui.button({ x: 420, y: 312, w: 96, h: 24, label: '기호 해설', font: 'sm', onClick: () => { guideOpen = !guideOpen; ctx.audio.playSfx('sfx_ui_click'); } });
      }
      ui.button({ x: 524, y: 306, w: 80, h: 26, label: '닫기', font: 'sm', hotkey: 'Escape', onClick: () => ctx.scenes.pop(null) });
      for (const [i, [k, label]] of [['H', '앞면'], ['T', '뒷면'], [null, '회전']].entries()) {
        ui.button({ x: 248 + i * 56, y: 312, w: 52, h: 24, label, font: 'sm', onClick: () => { frozen = k; if (k === 'H') angle = 0; if (k === 'T') angle = 6; } });
      }
      ctx.audio.playSfx('sfx_ui_click');
    },
    update() {
      if (!ui) return;
      t++;
      ui.update();
      if (!frozen && dragX === null && !ctx.cycle.reduceFx && t % 5 === 0) angle = (angle + 1) % ROT_FRAMES;
    },
    render(g) {
      if (!ui) return;
      dimScreen(g);
      drawPanel(g, 'ui_frame_act_mauve', 40, 14, 560, 332);
      // 확대 코인
      drawPanel(g, 'ui_frame_dark', 56, 30, 176, 232);
      const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 24) * 3);
      drawCoin(g, { ...view, up: card.up }, { x: 64, y: 64 + bob, frame: angle, scale: 5, clock: ctx.cycle.clock, shadow: 0, aura: 'full', auraClip: { x: -86, y: -112, w: 172, h: 210 } });
      drawText(g, '끌어서 돌려요', 144, 246, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      // 정보
      const X = 248;
      drawCoinName(g, view, X, 28, { font: 'lg', color: rarityColor(view.rarity) });
      const chip = curseChipOf(view);
      if (chip) drawCurseChip(g, chip, X + coinNameWidth(view, 'lg') + 8, 31, { drawText, measure: measureText });
      const flags = [rarityLabel(view.rarity)];
      if (view.merged) flags.push('합성됨');
      if (view.swapped) flags.push('면 교환');
      if (view.vanish) flags.push('소멸');
      if (view.retain) flags.push('보유');
      drawKeywordText(g, flags.join(' · '), X, 50, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 400 });
      drawText(g, isV2View(view) ? `  ·  ${typeLabel(view)}` : `  ·  모조 ${view.cost}  ·  트립 +${view.trip ?? 1}`, X + measureText(flags.join(' · '), 'sm'), 50, { font: 'sm', color: C.mauve_2, shadow: true });
      const kwTexts = [flags.join(' · ')];
      // 확률 막대
      const bw = 330;
      let bx = X;
      for (const [f, color] of [['H', C.orange_3], ['T', C.cyan_3], ['E', C.yellow_3]]) {
        const w = Math.round((bw * odds[f]) / 100);
        if (w > 0) { g.fillStyle = color; g.fillRect(bx, 66, w, 8); bx += w; }
      }
      g.fillStyle = PAL[0];
      g.fillRect(X, 74, bw, 1);
      let ox = X;
      for (const [f, color] of [['H', C.orange_3], ['T', C.cyan_3], ['E', C.yellow_3]]) {
        drawIcon(g, `icon_face_${f.toLowerCase()}`, ox, 79);
        drawText(g, `${odds[f]}%`, ox + 14, 80, { font: 'sm', color, shadow: true });
        ox += 56;
      }
      drawText(g, odds.live ? '지금 전투 기준' : '기본 확률 기준', X + bw, 80, { font: 'sm', color: C.lime_3, align: 'right', shadow: true });
      // 면 효과
      let y = 100;
      for (const f of ['H', 'T', 'E']) {
        const fv = view.faces[f];
        const isDefault = f === 'E' && !fv;
        const jt = f === 'E' && isV2View(view) ? jackpotRowText(view) : ''; // FX44·FX76: 잭팟이 앞+뒤 그대로가 아닌 코인은 E 칸에 "★ 잭팟: …"
        const kl = layoutKeywordText(jt || (isDefault ? (isV2View(view) ? jackpotTipOf(view) : '기본: 앞면 효과 → 뒷면 효과가 연달아 발동') : readRepeat(fv.text) || '효과 없음'), 290, 'md');
        const lines = kl.lines;
        if (!isDefault && fv) kwTexts.push(fv.text);
        drawPanel(g, f === 'H' ? 'ui_frame_warm' : f === 'T' ? 'ui_frame_cool' : 'ui_frame_neon', X, y, 340, Math.max(26, lines.length * 13 + 12));
        drawIcon(g, `icon_face_${f.toLowerCase()}`, X + 8, y + 7);
        drawKeywordLayout(g, kl, X + 26, y + 7, { font: 'md', color: jt ? C.yellow_4 : isDefault ? C.mauve_2 : C.white, shadow: true, lineHeight: 13 });
        if (fv && fv.up) drawText(g, '▲ 강화', X + 332, y + 8, { font: 'sm', color: C.lime_3, align: 'right', shadow: true });
        y += Math.max(26, lines.length * 13 + 12) + 4;
      }
      // 강화 미리보기
      if (previews.length || view.merged) {
        drawText(g, view.merged ? '합성 완료 — 양면이 모두 강화됐어요' : '강화하면', X, y + 2, { font: 'sm', color: C.lime_3, shadow: true });
        y += 14;
        for (const p of previews) {
          drawKeywordText(g, `${p.face === 'H' ? '앞면' : '뒷면'}: ${p.from} ▸ ${p.to}`, X + 6, y, { font: 'sm', color: C.white, shadow: true, maxWidth: 330 });
          kwTexts.push(`${p.from} ${p.to}`);
          y += 12;
        }
      }
      // 저주: 시점 설명·남기면 효과, 지원 코인: 현재 저주 수(CURSE_V2 §7)
      const chip2 = curseChipOf(view);
      const rn = ctx.state.run;
      const bs = rn && rn.screen === 'battle' && rn.battle ? rn.battle : null;
      const syn = synergyLine(view, bs ? curseCounts(ctx.content, bs) : { cursesOnTable: 0, curses: curseCounts(ctx.content, { hand: [], table: [], drawPile: [], discardPile: rn ? rn.pouch.cards : [] }).curses, cursesInHand: 0 });
      let ly = 246;
      if (chip2) {
        drawText(g, `${chip2.mode === 'fixed' ? '효과만 있는 저주' : '던져지는 저주'} · ${chip2.tip}`, X, ly, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 340 });
        ly += 12;
        if (chip2.held) { drawText(g, chip2.held, X, ly, { font: 'sm', color: C.orange_3, shadow: true, maxWidth: 340 }); ly += 12; }
      }
      if (syn) drawText(g, bs ? `${syn.text} (지금 전투)` : `${syn.text} (주머니 기준)`, X, ly, { font: 'sm', color: syn.active ? C.lime_3 : C.mauve_2, shadow: true, maxWidth: 340 });
      // 태그·플레이버
      const coin = ctx.content.getCoin(card.id);
      const fy = coin.flavor ? 0 : 10; // TXT1c: 플레이버가 없으면 태그 줄이 그 자리를 이어받아 아래(버튼 쪽)로 내려앉는다 — 빈 줄을 남기지 않는다
      // D4: 전략 태그 칩 · 직업 표지 · 직업군 이름(툴팁 문구와 같은 말) — 효과 태그(#타격…)는 같은 줄 오른쪽 끝
      const sr = stratChips(view).length ? drawStratRow(g, view, X, 270 + fy, { align: 'left', maxW: 150, tick: t, reduceFx: ctx.cycle.reduceFx }) : null;
      if (sr && view.job) drawText(g, jobTipText(view).replace('직업 코인 · ', ''), X + sr.w + 6, 271 + fy, { font: 'sm', color: C.cream, shadow: true, maxWidth: 176 });
      if (view.tags && view.tags.length) drawText(g, tagText(view.tags), X + 340, 272 + fy, { font: 'sm', color: C.mauve_2, align: 'right', shadow: true });
      if (coin.flavor) drawText(g, coin.flavor, X, 286, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 330 });
      // 키워드 패널: 왼쪽 아래(코인 프레임 밑) 붙박이 — 면 효과·강화 문장에 나온 용어
      if (guideOpen) { // 기호 해설이 열려 있으면 키워드 패널은 쉰다(설명 패널 1개, FX26 정보 위계)
        drawPanel(g, 'ui_frame_tooltip', 52, 266, 188, 76);
        drawText(g, '기호 해설', 60, 272, { font: 'sm', color: C.yellow_3, shadow: true });
        SYMBOL_GUIDE.forEach((r, i) => drawText(g, r.text, 60, 283 + i * 11, { font: 'sm', color: C.white, maxWidth: 174 }));
      } else drawKeywordPanel(g, keywordsFor(kwTexts), null, null, { at: { x: 52, y: 266, w: 188, maxH: 76 } });
      ui.render(g);
    },
    onInput(ev) {
      if (!ui) return;
      if (ev.type === 'pointerdown' && ev.x >= 56 && ev.x < 232 && ev.y >= 30 && ev.y < 262) { dragX = ev.x; dragAcc = 0; frozen = null; }
      else if (ev.type === 'drag' && dragX !== null) {
        dragAcc += ev.dx || 0;
        const steps = Math.trunc(dragAcc / 8);
        if (steps) { angle = (angle + steps + ROT_FRAMES * 10) % ROT_FRAMES; dragAcc -= steps * 8; frozen = 'drag'; }
      } else if (ev.type === 'pointerup') dragX = null;
      ui.onInput(ev);
    },
    exit() { ui = null; },
  };
}
