// 코인 상세(SCR_coin_detail, push): 확대 코인(드래그로 회전·앞/뒤/세움 프리뷰) · 면별 효과 · 확률(행운 반영) · 강화 미리보기 · 플레이버.
// params: { card: CoinInst } 또는 { coinId }, 선택 { odds:{pH,pE}(전투 중 현재값), title }
import { createUi } from '../gfx/widgets.js';
import { dimScreen } from './common.js';
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { drawText, wrapText, measureText, C, PAL } from '../text.js';
import { headsChance, edgeChance, faceOddsPct } from '../../shared/toss.js';
import { rarityColor, rarityLabel } from '../runscreens/cards.js';
import { upgradePreview } from '../runscreens/model.js';
import { tagText } from '../tags.js';
import { isV2View, typeLabel, coinOddsFor } from '../gfx/coinfaces.js';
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
      drawPanel(g, 'ui_frame_popup', 40, 14, 560, 332);
      // 확대 코인
      drawPanel(g, 'ui_frame_dark', 56, 30, 176, 232);
      const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 24) * 3);
      drawCoin(g, { ...view, up: card.up }, { x: 64, y: 64 + bob, frame: angle, scale: 5, clock: ctx.cycle.clock, shadow: 0, aura: 'full', auraClip: { x: -86, y: -112, w: 172, h: 210 } });
      drawText(g, '드래그해서 돌려 보세요', 144, 246, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      // 정보
      const X = 248;
      drawText(g, view.name, X, 28, { font: 'lg', color: rarityColor(view.rarity), shadow: true });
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
      drawText(g, odds.live ? '지금 행운 반영' : '기본 행운 반영', X + bw, 80, { font: 'sm', color: C.lime_3, align: 'right', shadow: true });
      // 면 효과
      let y = 100;
      for (const f of ['H', 'T', 'E']) {
        const fv = view.faces[f];
        const isDefault = f === 'E' && !fv;
        const kl = layoutKeywordText(isDefault ? (isV2View(view) ? '잭팟: 앞·뒤 효과가 둘 다 나와요 (열기 없음)' : '기본: 앞면 효과 → 뒷면 효과가 연달아 발동') : fv.text || '효과 없음', 290, 'md');
        const lines = kl.lines;
        if (!isDefault && fv) kwTexts.push(fv.text);
        drawPanel(g, f === 'H' ? 'ui_frame_warm' : f === 'T' ? 'ui_frame_cool' : 'ui_frame_neon', X, y, 340, Math.max(26, lines.length * 13 + 12));
        drawIcon(g, `icon_face_${f.toLowerCase()}`, X + 8, y + 7);
        drawKeywordLayout(g, kl, X + 26, y + 7, { font: 'md', color: isDefault ? C.mauve_2 : C.white, shadow: true, lineHeight: 13 });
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
      // 태그·플레이버
      const coin = ctx.content.getCoin(card.id);
      if (view.tags && view.tags.length) drawText(g, tagText(view.tags), X, 270, { font: 'sm', color: C.violet_3, shadow: true });
      if (coin.flavor) drawText(g, coin.flavor, X, 284, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 330 });
      // 키워드 패널: 왼쪽 아래(코인 프레임 밑) 붙박이 — 면 효과·강화 문장에 나온 용어
      drawKeywordPanel(g, keywordsFor(kwTexts), null, null, { at: { x: 52, y: 266, w: 188, maxH: 76 } });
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
