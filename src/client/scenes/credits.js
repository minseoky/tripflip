// 크레딧: DLG_credits 대사를 스크롤로 + 폰트·모델·라이선스. 엔딩 뒤에도 재사용한다(params: { returnTo, afterEnding }).
import { drawText, drawTextScaled, wrapText, C } from '../text.js';
import { createBackdrop } from './title.js';

const LICENSES = [
  ['사용 폰트', ['Galmuri11 · Galmuri9 (SIL Open Font License 1.1)', 'Neo둥근모 (SIL Open Font License 1.1)']],
  ['사용 모델', ['Animagine XL 4.0 (Fair AI Public License 1.0-SD)', 'pixel-art-xl LoRA (CreativeML OpenRAIL-M)', 'ACE-Step 1.5 (Apache-2.0) — 배경음악']],
  ['라이선스', ['에셋 라이브러리 minseoky/pixel-asset-library (CC-BY-4.0)', '런타임 외부 의존성 없음 · 외부 요청 없음']],
];

/** DLG_credits 의 first 체인을 [{ lines }] 로 펼친다(순수에 가깝게: raw 만 읽음). */
export function creditsBlocks(raw) {
  const dlg = raw && raw.story && raw.story.dialogs && raw.story.dialogs.DLG_credits;
  if (!dlg) return [{ lines: ['딥 스테이트 오브 르뤼에', '플레이해 주셔서 감사합니다.'] }];
  const blocks = [];
  const seen = new Set();
  let id = 'first';
  while (id && dlg.nodes[id] && !seen.has(id)) {
    seen.add(id);
    blocks.push({ lines: dlg.nodes[id].lines });
    id = dlg.nodes[id].next;
  }
  return blocks;
}

export function createCreditsScene(ctx) {
  const backdrop = createBackdrop(ctx);
  let params = {};
  let scroll = 0;
  let t = 0;
  let layout = [];
  let total = 0;
  let fast = false;
  let endFrames = 0;

  function build() {
    layout = [];
    let y = 0;
    const push = (kind, text, h) => { layout.push({ kind, text, y }); y += h; };
    const blocks = creditsBlocks(ctx.raw);
    blocks.forEach((b, bi) => {
      b.lines.forEach((l, li) => {
        if (bi === 0 && li === 0) { push('title', l, 40); y += 6; } else {
          const wrapped = wrapText(l, 440, 'md');
          for (const w of wrapped) push('line', w, 15);
          y += 2;
        }
      });
      y += 22;
    });
    for (const [head, lines] of LICENSES) {
      push('head', head, 20);
      for (const l of lines) { for (const w of wrapText(l, 440, 'sm')) push('small', w, 13); }
      y += 22;
    }
    push('thanks', 'THANK YOU FOR PLAYING', 30);
    total = y;
  }

  function leave() {
    ctx.audio.playSfx('sfx_ui_cancel');
    if (ctx.scenes.depth() > 1) ctx.scenes.pop();
    else ctx.scenes.go(params.returnTo || 'title');
  }

  return {
    enter(_c, p) {
      params = p || {};
      t = 0;
      scroll = -40;
      endFrames = 0;
      build();
      ctx.audio.playBgm(params.afterEnding ? 'bgm_ending' : 'bgm_hub');
      const st = ctx.state;
      if (st.save && !st.story.flags.includes('seen_credits') && ctx.content) {
        try { st.setFlags(['seen_credits']); } catch { /* 스토리 모듈 문제는 크레딧 진행을 막지 않는다 */ }
      }
    },
    update() {
      t++;
      backdrop.update();
      const speed = fast ? 2.4 : 0.55;
      if (scroll < total - 140) scroll += speed;
      else endFrames++;
      if (t % 50 === 0) ctx.fx.burst('dot', 40 + Math.random() * 560, 360, { count: 1, color: C.foam, speed: 0.5 });
    },
    render(g) {
      backdrop.render(g);
      g.fillStyle = 'rgba(11,10,26,0.72)';
      g.fillRect(0, 0, 640, 360);
      const top = 360 - Math.round(scroll) - 20;
      for (const l of layout) {
        const y = top + l.y;
        if (y < -40 || y > 364) continue;
        if (l.kind === 'title') drawTextScaled(g, l.text, 320, y, 2, { font: 'lg', align: 'center', color: C.gold, shadow: C.red });
        else if (l.kind === 'head') drawText(g, l.text, 320, y, { font: 'md', align: 'center', color: C.cyan, shadow: true });
        else if (l.kind === 'small') drawText(g, l.text, 320, y, { font: 'sm', align: 'center', color: C.fog, shadow: true });
        else if (l.kind === 'thanks') drawText(g, l.text, 320, y, { font: 'lg', align: 'center', color: C.glow, shadow: true });
        else drawText(g, l.text, 320, y, { font: 'md', align: 'center', color: C.paper, shadow: true });
      }
      // 위아래 페이드
      g.fillStyle = C.ink;
      g.fillRect(0, 0, 640, 16);
      g.fillRect(0, 344, 640, 16);
      drawText(g, endFrames > 30 ? '아무 키나 눌러 돌아가기' : 'Esc: 돌아가기 · 누르고 있으면 빨리 감기', 320, 348, { font: 'sm', align: 'center', color: endFrames > 30 && (t >> 5) % 2 ? C.gold : C.fog });
    },
    onInput(ev) {
      if (ev.type === 'pointerdown' && ev.button === 0) fast = true;
      else if (ev.type === 'pointerup') { fast = false; if (endFrames > 30) leave(); } else if (ev.type === 'keydown') {
        if (ev.key === 'Escape' || (endFrames > 30 && ev.key !== 'Shift')) leave();
        else if (ev.key === ' ' || ev.key === 'ArrowDown') fast = true;
      } else if (ev.type === 'keyup') fast = false;
    },
    exit() {},
  };
}
