// 도움말(push 오버레이): 핵심 규칙 6장 카드. 예시 그림은 게임 에셋(코인·아이콘·노드·바)으로 그린다.
import { createBackdrop } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawIcon, drawBackground, drawNumber } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { drawText, wrapText, C, PAL } from '../text.js';

export const HELP_CARDS = Object.freeze([
  { id: 'toss', title: '1. 코인 던지기', text: '손패의 코인을 위로 끌어 던져요. 던질 때 모조 1을 써요. 모조가 없으면 트립 +2 로 한 번 더(푸시)!' },
  { id: 'faces', title: '2. 앞면과 뒷면', text: '앞면이면 앞면 효과, 뒷면이면 뒷면 효과! 아주 가끔 가장자리(에지)로 서서 두 효과가 모두 발동해요.' },
  { id: 'settle', title: '3. 정산', text: '정산하면 테이블 코인이 차례로 날아가 피해·방어가 돼요. 같은 면이 이어지면 보너스가 붙어요.' },
  { id: 'trip', title: '4. 트립과 배드 트립', text: '던질수록 트립이 올라가요. 안전선을 넘으면 배드 트립 위험! 터지면 테이블이 녹고 체력을 잃어요.' },
  { id: 'call', title: '5. 콜', text: '던지기 전에 앞/뒤를 콜해요. 맞히면 피해 ×1.5, 틀리면 그 코인은 무효예요. 턴마다 횟수가 정해져 있어요.' },
  { id: 'run', title: '6. 런 진행', text: '전투·상점·휴식·이벤트를 골라 올라가고 보스를 쓰러뜨리면 다음 막! 체력이 0이 되면 런이 끝나요.' },
]);

const CARD = { w: 204, h: 134, gap: 8, x0: 12, y0: 44 };
export const cardRect = (i) => ({ x: CARD.x0 + (i % 3) * (CARD.w + CARD.gap), y: CARD.y0 + Math.floor(i / 3) * (CARD.h + CARD.gap), w: CARD.w, h: CARD.h });

export function createHelpScene(ctx) {
  const backdrop = createBackdrop(ctx, { dim: 0.5, seed: 41, motes: 10 });
  let ui = null;
  let t = 0;
  let views = null;
  let wrapped = [];

  const reduce = () => ctx.cycle.reduceFx;
  const coin = (g, view, cx, cy, frame, o = {}) => drawCoin(g, view, { x: cx - 16, y: cy - 16, frame, scale: 1, clock: ctx.cycle.clock, ...o });

  // 카드별 예시 그림(영역: 카드 안쪽 위 52px, 중심 (cx, cy))
  const ART = {
    toss(g, cx, cy) {
      const up = reduce() ? 0 : Math.abs(Math.round(Math.sin(t / 16) * 8));
      coin(g, views.heads, cx - 44, cy + 6 - up, Math.floor(t / 4) % 12);
      for (let k = 0; k < 3; k++) { g.fillStyle = PAL[29]; g.fillRect(cx - 44, cy + 14 + k * 4, 1, 2); }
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

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      const c = ctx.content;
      const heads = c.coinView({ id: 'BAS_jab' });
      views = { heads, tails: heads, edge: heads };
      wrapped = HELP_CARDS.map((card) => wrapText(card.text, CARD.w - 20, 'sm'));
      ui.button({ x: 268, y: 324, w: 104, h: 28, label: '닫기', variant: 'primary', hotkey: 'Escape', onClick: () => { ctx.audio.playSfx('sfx_ui_cancel'); if (ctx.scenes.depth() > 1) ctx.scenes.pop(); else ctx.scenes.go('hub'); } });
    },
    update() { t++; backdrop.update(); ui.update(); },
    render(g) {
      if (ctx.scenes.depth() <= 1) backdrop.render(g);
      else { g.fillStyle = PAL[1]; g.fillRect(0, 0, 640, 360); drawBackground(g, 'bg_title', ctx.cycle.clock, { reduceFx: reduce(), dim: 0.55 }); }
      drawText(g, '도움말', 20, 12, { font: 'lg', color: C.yellow_3, shadow: true });
      drawText(g, '한 판의 핵심 규칙 여섯 가지', 100, 16, { font: 'sm', color: C.mauve_2, shadow: true });
      HELP_CARDS.forEach((card, i) => {
        const r = cardRect(i);
        drawPanel(g, 'ui_frame_panel', r.x, r.y, r.w, r.h);
        ART[card.id](g, r.x + (r.w >> 1), r.y + 32);
        drawText(g, card.title, r.x + 10, r.y + 62, { font: 'md', color: C.yellow_3, shadow: true });
        wrapped[i].slice(0, 5).forEach((ln, j) => drawText(g, ln, r.x + 10, r.y + 80 + j * 11, { font: 'sm', color: C.white, shadow: true }));
      });
      ui.render(g);
    },
    onInput(ev) { ui.onInput(ev); },
    exit() { /* push 오버레이 */ },
  };
}
