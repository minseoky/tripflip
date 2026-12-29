// 서사 컷 씬: 첫 런 시작 인트로 · 하우스 격파 엔딩. 장면(scene) 단위로 줄이 차례로 떠오르고, 탭/Space/Enter = 다음, Esc·건너뛰기 = 전부 넘김.
// params = { kind: 'intro'|'ending', scenes: [{ bg?, portrait?, who?, label?, lines[] }], seenKey, onDone(), species? }
// 끝나거나 건너뛰면 settings.tutorialSeen[seenKey] 에 '봤음'을 남기고 onDone() 을 부른다. 효과 줄이기: 코인 회전·배경 흔들림 정지, 페이드만.
import { createUi } from '../gfx/widgets.js';
import { drawBackground, drawPanel, drawAsset } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { drawText, PAL, C } from '../text.js';
import { seenCutPatch, wrapWords } from '../story.js';

const LINE_GAP = 42; // 한 장면 안에서 줄이 뜨는 간격(틱)
const FIRST_AT = 10;
const FADE = 16;
const TEXT_W = 560;

export function createCutsceneScene(ctx) {
  let ui = null;
  let p = null;
  let idx = 0;
  let t = 0;
  let done = false;
  let coinView = null;

  const sc = () => p.scenes[idx];
  const allShownAt = () => FIRST_AT + (sc().lines.length - 1) * LINE_GAP + FADE;

  function finish() {
    if (done) return;
    done = true;
    try { if (p.seenKey) ctx.state.patchSettings(seenCutPatch(ctx.state.save.settings, p.seenKey)); } catch { /* 저장 실패는 컷 진행을 막지 않는다 */ }
    ctx.audio.playSfx('sfx_ui_click');
    if (p.onDone) p.onDone();
  }

  function advance() {
    if (done) return;
    if (t < allShownAt()) { t = allShownAt(); return; } // 첫 탭: 이 장면 줄을 한꺼번에
    if (idx + 1 >= p.scenes.length) { finish(); return; }
    idx++;
    t = 0;
    ctx.audio.playSfx('sfx_ui_click');
  }

  const alphaOf = (i) => Math.max(0, Math.min(1, (t - FIRST_AT - i * LINE_GAP) / FADE));

  function drawIntroScene(g, s) {
    // 배경
    if (s.bg) drawBackground(g, s.bg, ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, camera: { x: 0, y: 0 } });
    g.globalAlpha = s.portrait ? 0.82 : 0.55;
    g.fillStyle = PAL[0];
    g.fillRect(0, 0, 640, 360);
    g.globalAlpha = 1;
    if (s.portrait) {
      const a = Math.min(1, t / 14);
      g.globalAlpha = a;
      drawPanel(g, 'ui_frame_act_mauve', 256, 40, 128, 128);
      const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 22) * 1.5);
      drawAsset(g, s.portrait, 256 + 4, 40 + 4 + bob, { scale: 1.875 });
      if (s.who) drawText(g, s.who, 320, 174, { font: 'md', align: 'center', color: C.yellow_3, shadow: true });
      g.globalAlpha = 1;
    }
    // 본문 패널
    // UIQ4: 본문 lg(16px) · 상자 높이는 글 줄 수에 맞춘다(아래 끝 y 328 고정)
    const lines = s.lines.map((l) => wrapWords(l, TEXT_W, 'lg'));
    const total = lines.reduce((n, l) => n + l.length, 0) * 18 + (lines.length - 1) * 8;
    const boxH = Math.min(150, Math.max(56, total + 28));
    const boxTop = 328 - boxH;
    drawPanel(g, 'ui_frame_dark', 24, boxTop, 592, boxH);
    let y = boxTop + ((boxH - total) >> 1);
    s.lines.forEach((raw, i) => {
      const a = alphaOf(i);
      const ls = lines[i];
      if (a > 0) {
        g.globalAlpha = a;
        const quote = raw.startsWith('“');
        drawText(g, ls.join('\n'), 320, y + Math.round((1 - a) * 4), { font: 'lg', align: 'center', color: quote ? C.cyan_3 : C.white, shadow: true, lineHeight: 18 });
        g.globalAlpha = 1;
      }
      y += ls.length * 18 + 8;
    });
    if (t < 12) { g.globalAlpha = 1 - t / 12; g.fillStyle = PAL[0]; g.fillRect(0, 0, 640, 360); g.globalAlpha = 1; } // 장면 사이 페이드 12틱
  }

  function drawEndingScene(g, s) {
    drawBackground(g, 'bg_final', ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, camera: { x: 0, y: 0 } });
    g.globalAlpha = 0.9;
    g.fillStyle = PAL[0];
    g.fillRect(0, 0, 640, 360);
    g.globalAlpha = 1;
    // 검은 벨벳 위에서 천천히 내려오는 코인 한 장(효과 줄이기: 회전 정지)
    if (coinView) {
      const k = Math.min(1, (idx * 90 + t) / (Math.max(1, p.scenes.length) * 90));
      const y = Math.round(-30 + k * 110);
      const frame = ctx.cycle.reduceFx ? 0 : Math.floor((idx * 90 + t) / 6) % 12;
      drawCoin(g, coinView, { rarityMark: false, x: 304, y, frame, scale: 1, clock: ctx.cycle.clock });
    }
    const a = alphaOf(0);
    g.globalAlpha = a;
    if (s.kind === 'species' && p.species) {
      drawAsset(g, p.species.portrait, 288, 120, {});
      drawText(g, p.species.name, 320, 190, { font: 'md', align: 'center', color: C.cyan_3, shadow: true });
    } else if (s.kind === 'epilogue' && s.title) {
      drawText(g, s.title, 320, 150, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
    }
    const big = s.kind === 'line' && idx === p.scenes.length - 1 ? 'lg' : 'md';
    const ls = wrapWords(s.lines[0], 430, big);
    const y0 = s.kind === 'species' ? 210 : s.kind === 'epilogue' ? 176 : 164 + (idx === 0 ? 8 : 0);
    drawText(g, ls.join('\n'), 320, y0 + Math.round((1 - a) * 4), { font: big, align: 'center', color: s.kind === 'species' ? C.white : s.kind === 'epilogue' ? C.mauve_2 : C.white, shadow: true, lineHeight: big === 'lg' ? 18 : 16 });
    g.globalAlpha = 1;
  }

  return {
    enter(_c, params) {
      p = params || {};
      idx = 0;
      t = 0;
      done = false;
      if (!p.scenes || !p.scenes.length) { done = true; if (p.onDone) p.onDone(); return; }
      ui = createUi(ctx);
      ui.button({ x: 540, y: 8, w: 92, h: 24, label: '건너뛰기', font: 'sm', hotkey: 'Escape', onClick: () => finish() });
      coinView = null;
      if (p.kind === 'ending') { try { coinView = ctx.content.coinView({ id: 'BAS_jab' }); } catch { coinView = null; } }
      const need = new Set();
      for (const s of p.scenes) { if (s.portrait) need.add(s.portrait); if (s.bg) need.add(s.bg); }
      if (p.kind === 'ending') need.add('bg_final');
      if (p.species) need.add(p.species.portrait);
      ctx.assets.load((a) => need.has(a.id) || [...need].some((n) => a.id.startsWith(`${n}_`))).catch(() => {});
    },
    update() {
      if (!p || !p.scenes) return;
      t++;
      ui.update();
    },
    render(g) {
      if (!p || !p.scenes || !p.scenes.length) return;
      g.fillStyle = PAL[0];
      g.fillRect(0, 0, 640, 360);
      const s = sc();
      if (p.kind === 'ending') drawEndingScene(g, s); else drawIntroScene(g, s);
      // 진행 점 + 안내
      const n = p.scenes.length;
      for (let i = 0; i < n; i++) { g.fillStyle = i === idx ? PAL[27] : PAL[4]; g.fillRect(320 - n * 5 + i * 10, 344, 6, 3); }
      if (t >= allShownAt() - 8) drawText(g, idx + 1 >= n ? '탭하면 끝나요' : '탭하면 다음', 320, 330, { font: 'sm', align: 'center', color: C.mauve_2 });
      ui.render(g);
    },
    onInput(ev) {
      if (!p || !p.scenes || done) return;
      if (ev.type === 'pointerdown') { if (ui.onInput(ev)) return; return; }
      if (ev.type === 'pointerup') { if (ui.onInput(ev)) return; advance(); return; }
      if (ev.type === 'keydown' && (ev.key === ' ' || ev.key === 'Enter' || ev.key === 'ArrowRight')) { advance(); return; }
      ui.onInput(ev);
    },
    exit() {},
    get debug() { return { idx, t, done, n: p && p.scenes ? p.scenes.length : 0 }; },
  };
}

