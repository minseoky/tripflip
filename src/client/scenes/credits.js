// 크레딧(push): 제작·폰트·모델·라이선스·"실제 돈이 오가지 않습니다" 고지. 자동 스크롤(휠·드래그·↑↓ 로 수동), 눌러서 닫기.
import { createBackdrop, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawAsset } from '../gfx/sprites.js';
import { drawText, wrapText, measureText, C, PAL } from '../text.js';

export const CREDITS = [
  ['TRIPFLIP', '트립플립'],
  ['제작', ['기획·개발: minseoky', 'AI 협업: Claude (Anthropic)']],
  ['그래픽', ['코드로 그린 코인·UI·배경·효과와', 'RD Flow 64 로 만든 외계인·초상화·이벤트 일러스트를', '32색 팔레트(trip32)로 정리했어요.']],
  ['음악·효과음', ['배경음악: ACE-Step 1.5 (Apache-2.0)', '효과음: 웹 오디오로 합성']],
  ['폰트', ['Galmuri11 · Galmuri9 — Lee Minseo (SIL Open Font License 1.1)', 'Neo둥근모 — Eunbin Jeong (SIL Open Font License 1.1)', 'Pretendard · Kil Hyung-jin (OFL 1.1)']],
  ['라이선스', ['코드는 MIT, 폰트는 각각 OFL 1.1 이에요.', 'AI 이미지는 RD Flow 64(개인용 무료 가중치)로 만들었어요.', '런타임에 외부 서비스를 부르지 않아요.']],
  ['안내', ['이 게임의 코인과 별빛 조각은 전부 가상이에요.', '실제 돈이 오가지 않고, 결제도 없어요.', '만 14세 이상 이용 가능 · 닉네임 외 개인정보를 받지 않아요.']],
  ['감사', ['플레이해 주셔서 고마워요. 문어 딜러의 월급은 다음 런에 나온대요.']],
];

/** 크레딧을 세로 배치한 항목 목록 + 총 높이(순수). */
export function layoutCredits(wrapWidth = 420) {
  const items = [];
  let y = 0;
  const push = (kind, text, h) => { items.push({ kind, text, y }); y += h; };
  push('title', CREDITS[0][0], 106);
  push('sub', CREDITS[0][1], 44);
  for (const [head, lines] of CREDITS.slice(1)) {
    push('head', head, 22);
    for (const l of lines) for (const w of wrapText(l, wrapWidth, 'md')) push('line', w, 15);
    y += 24;
  }
  return { items, total: y };
}

export function createCreditsScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.6, seed: 41, motes: 20 });
  let ui = null;
  let scroll = -140;
  let lay = { items: [], total: 0 };
  let auto = true;
  let t = 0;

  function leave() {
    ctx.audio.playSfx('sfx_ui_cancel');
    if (ctx.scenes.depth() > 1) ctx.scenes.pop(); else ctx.scenes.go('title');
  }

  return {
    enter() {
      t = 0;
      scroll = ctx.cycle.reduceFx ? 0 : -70; // 효과 줄이기에선 자동 스크롤이 없으므로 처음부터 보이게
      auto = !ctx.cycle.reduceFx;
      lay = layoutCredits();
      ui = createUi(ctx);
      ui.button({ x: 546, y: 8, w: 84, h: 24, label: '닫기', font: 'sm', hotkey: 'Escape', onClick: leave });
    },
    update() {
      t++;
      backdrop.update();
      if (auto && !ctx.cycle.reduceFx) scroll += 0.45;
      scroll = Math.max(-160, Math.min(lay.total, scroll));
      ui.update();
    },
    render(g) {
      backdrop.render(g);
      g.save();
      g.beginPath();
      g.rect(0, 40, 640, 300);
      g.clip();
      for (const it of lay.items) {
        const y = 330 - scroll + it.y - 120;
        if (y < 20 || y > 345) continue;
        if (it.kind === 'title') drawAsset(g, 'logo_main', 160, Math.round(y));
        else if (it.kind === 'sub') drawText(g, it.text, 320, y + 18, { font: 'lg', align: 'center', color: C.white, shadow: true });
        else if (it.kind === 'head' || it.kind === 'line') {
          // 글자 줄마다 어두운 띠: 모자이크 배경 위에서도 흰 글씨가 읽히게(DY-28)
          const w = measureText(it.text, 'md');
          g.globalAlpha = 0.55; g.fillStyle = PAL[0]; g.fillRect(320 - (w >> 1) - 6, Math.round(y) - 1, w + 12, 15); g.globalAlpha = 1;
          drawText(g, it.text, 320, y, { font: 'md', align: 'center', color: it.kind === 'head' ? C.yellow_3 : C.white, shadow: true });
        }
      }
      g.restore();
      if (!auto) drawText(g, '휠·드래그·↑↓ 로 넘겨요', 12, 346, { font: 'sm', color: C.mauve_2, shadow: true });
      ui.render(g);
    },
    onInput(ev) {
      if (ev.type === 'wheel') { scroll += Math.sign(ev.dy) * 24; auto = false; return; }
      if (ev.type === 'drag') { scroll -= ev.dy; auto = false; return; }
      if (ev.type === 'keydown' && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { scroll += ev.key === 'ArrowDown' ? 30 : -30; auto = false; return; }
      ui.onInput(ev);
    },
    exit() { /* push 오버레이: 아래 씬의 트윈을 건드리지 않는다 */ },
  };
}
