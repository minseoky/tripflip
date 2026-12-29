// 전투 화면의 씬 단위 연출 레이어: 큰 글자(EDGE!·배드 트립!·턴 배너), 테이블 띠·플래시, 배드 트립 숫자 롤, 테이블 용해.
import { drawTextScaled, drawText, measureText, PAL, C } from '../text.js';
import { wrapWords } from '../story.js';
import { drawPanel, drawAsset } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { TURN_BANNER_TICKS } from '../tosscinema.js';
import { TABLE_PANEL, tableSlot } from './geom.js';
import { strokeRect, fillEllipse } from './draw.js';
import { ease } from '../tween.js';
import { rollVerdict } from './bust_text.js';

export function createOverlay({ reduceFx }) {
  let tick = 0;
  const texts = [];
  let banner = null;
  let flash = 0;
  let bandUntil = 0;
  let bandColor = PAL[24];
  let roll = null;
  let last = null; // S1: 방금 판정(호버 한 줄용)
  let melt = null;
  let boostUntil = 0;
  let intro = null;
  let wash = null; // 화면 번쩍(1회) { color, t, ticks }
  let speech = null; // 보스 대사 컷인 { name, portrait, text, t, ticks }
  let stripe = null; // D3: 정산 끝 저주 — 화면 하단 보라 줄무늬 { color, t, ticks }
  // UIQ3: 배너·타이틀 카드·대사는 동시에 1개 — 입장 순서(타이틀 카드 → 대사 → 「전투 시작」 배너)로 줄을 세운다.
  const stageQ = [];
  const STAGE_RANK = { intro: 0, say: 1, banner: 2 };
  const BOSS_CARD_TICKS = 56; // 타이틀 카드 단독 ≈ 0.9초(페이드 포함)
  let washUsed = false; // 전면 플래시는 전투당 1회(보스 격파)
  let bigPeak = 0; // 한 프레임에 보인 큰 글씨(lg×2 이상) 최대 개수 — smoke 가 ≤ 1 을 검사한다
  const isBig = (q) => q.scale >= 2;
  const stageBusy = () => !!(intro || speech || banner);
  function stageStart(it) {
    if (it.kind === 'intro') intro = { name: it.name, sub: it.sub, t: 0, ticks: it.ticks, kind: it.k };
    else if (it.kind === 'say') speech = { ...it.line, t: 0, ticks: it.ticks };
    else banner = { text: it.text, color: it.color, tone: it.tone, t: 0, ticks: TURN_BANNER_TICKS + 20 };
  }
  function stagePush(it) {
    if (it.kind === 'banner') { const at = stageQ.findIndex((x) => x.kind === 'banner'); if (at >= 0) stageQ.splice(at, 1); } // 대기 중 배너는 최신 것만
    if (!stageBusy() && !stageQ.length) { stageStart(it); return; }
    stageQ.push(it);
    stageQ.sort((a, b) => STAGE_RANK[a.kind] - STAGE_RANK[b.kind]);
  }

  return {
    update() {
      tick++;
      for (const q of texts) q.t++;
      for (let i = texts.length - 1; i >= 0; i--) if (texts[i].t >= texts[i].ticks) texts.splice(i, 1);
      if (banner && ++banner.t >= banner.ticks) banner = null;
      if (flash > 0) flash--;
      if (roll && ++roll.t >= roll.ticks + 14) roll = null;
      if (melt && ++melt.t >= melt.ticks + 8) melt = null;
      if (intro && ++intro.t >= intro.ticks) intro = null;
      if (wash && ++wash.t >= wash.ticks) wash = null;
      if (speech && ++speech.t >= speech.ticks) speech = null;
      if (stripe && ++stripe.t >= stripe.ticks) stripe = null;
      if (!stageBusy() && stageQ.length) stageStart(stageQ.shift());
      let big = 0;
      for (const q of texts) if (isBig(q)) big++;
      if (big > bigPeak) bigPeak = big;
    },
    get tick() { return tick; },
    /** 큰 글자 팝업: 크기 scale(정수), 색수차(chroma px), 잠깐 튀어 오르며 유지 후 사라짐. */
    bigText(text, x, y, { ticks = 44, scale = 2, color = C.white, chroma = 0, outline = PAL[6], font = 'lg' } = {}) {
      if (scale >= 2) this.clearBig(); // UIQ3: 큰 글씨는 화면에 1개 — 새 것이 오면 이전 것을 즉시 지운다
      texts.push({ text, x, y, t: 0, ticks, scale, color, chroma: reduceFx() ? 0 : chroma, outline, font });
    },
    /** 턴 배너만 즉시 걷는다(적 행동 예고 라벨이 뜰 때). */
    endBanner() { banner = null; for (let i = stageQ.length - 1; i >= 0; i--) if (stageQ[i].kind === 'banner') stageQ.splice(i, 1); },
    /** 큰 글씨(lg×2 이상)만 즉시 지운다 — 턴 전환·단계 전환에서 부른다. */
    clearBig() { for (let i = texts.length - 1; i >= 0; i--) if (isBig(texts[i])) texts.splice(i, 1); },
    get bigCount() { let n = 0; for (const q of texts) if (isBig(q)) n++; return n; },
    /** 연출 점검용 카운터: 지금·최대 큰 글씨 수, 배너·카드·대사 대기 수. */
    stats() { return { big: this.bigCount, bigPeak, stage: (intro ? 1 : 0) + (speech ? 1 : 0) + (banner ? 1 : 0), kind: intro ? 'intro' : speech ? 'say' : banner ? 'banner' : null, queued: stageQ.length, wash: washUsed }; },
    /** 하단에서 줄무늬 띠가 올라왔다 사라진다(점멸 없음 — 한 방향 이동 + 페이드). 효과 줄이기: 움직임 없이 옅게 잠깐. */
    stripe(color = PAL[7], ticks = 40) { stripe = { color, t: 0, ticks }; },
    get stripeActive() { return !!stripe; },
    banner(text, color = C.yellow_3, tone = 'neon') { stagePush({ kind: 'banner', text, color, tone }); },
    /** kind: 'plain'(기존 띠) | 'boss'(화면 어두워짐 + 타이틀 카드) | 'elite'(붉은 띠 스팅). */
    intro(name, sub, ticks = 70, kind = 'plain') { stagePush({ kind: 'intro', name, sub, ticks: kind === 'boss' ? Math.min(ticks, BOSS_CARD_TICKS) : ticks, k: kind }); },
    /** 보스 대사 컷인(초상화 + 한 줄). 입력은 막지 않고 짧게 떠 있다 — 탭/Esc 는 endSpeech. 효과 줄이기에서도 슬라이드 없이 같은 문구를 보여 준다. */
    say({ name, portrait, text }, ticks = 150) { stagePush({ kind: 'say', line: { name, portrait, text }, ticks }); },
    /** 화면 전체 번쩍 1회(점멸 한도: 한 번에 하나, 효과 줄이기에서는 호출하지 않는다). */
    screenFlash(color = PAL[31], ticks = 8) { if (reduceFx() || washUsed) return; washUsed = true; wash = { color, t: 0, ticks }; },
    get speaking() { return !!speech || stageQ.some((x) => x.kind === 'say'); },
    /** 입장 연출 건너뛰기: 카드·대사(대기 중 포함)를 걷고, 대기 중 배너는 이어서 뜬다. */
    endSpeech() { speech = null; intro = null; for (let i = stageQ.length - 1; i >= 0; i--) if (stageQ[i].kind !== 'banner') stageQ.splice(i, 1); },
    tableFlash() { flash = 2; }, // 큐가 update 안에서 불리므로 2 → 화면에는 정확히 1프레임(점멸 한도 §11.1)
    tableBand(until, color = PAL[24]) { bandUntil = until; bandColor = color; },
    bgBoost(until) { boostUntil = Math.max(boostUntil, until); },
    boosting: () => tick < boostUntil,
    bustRoll(pBust, r, bust, ticks = 18) { roll = { pBust, r, bust, t: 0, ticks }; last = { pBust, r, bust }; },
    get lastRoll() { return last; },
    startMelt(coins, ticks = 18) { melt = { t: 0, ticks, coins }; },
    get melting() { return !!melt && melt.t < melt.ticks; },
    get meltActive() { return !!melt; },
    clearMelt() { melt = null; },
    clear() { stageQ.length = 0; washUsed = false; bigPeak = 0; texts.length = 0; banner = null; flash = 0; roll = null; last = null; melt = null; intro = null; speech = null; stripe = null; wash = null; },
    isIdle: () => !texts.length && !banner && !roll && !melt && !stageQ.length,

    /** 테이블 아래 띠·플래시(점멸 없이 1틱 플래시 한 번만). */
    drawTable(g, t) {
      const r = TABLE_PANEL;
      if (tick < bandUntil) {
        const pulse = reduceFx() ? 1 : 0.55 + 0.25 * Math.sin(t / 5);
        g.globalAlpha = pulse;
        strokeRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, bandColor);
        strokeRect(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, bandColor);
        g.globalAlpha = 1;
      }
      if (flash > 0) {
        g.globalAlpha = 0.5;
        g.fillStyle = PAL[31];
        g.fillRect(r.x + 4, r.y + r.h - 6, r.w - 8, 2);
        g.globalAlpha = 1;
      }
    },

    /** 용해 중인 코인(테이블 위 코인들이 흘러내림). */
    drawMelt(g, clock) {
      if (!melt) return;
      const k = Math.min(1, melt.t / melt.ticks);
      for (const c of melt.coins) {
        const slot = c.slot;
        const h = Math.max(4, Math.round(32 * (1 - ease.inQuad(k) * 0.85)));
        const fade = melt.t > melt.ticks ? 1 - (melt.t - melt.ticks) / 8 : 1;
        g.globalAlpha = Math.max(0, fade);
        // 웅덩이
        fillEllipse(g, slot.cx, slot.cy + 14, Math.round(10 + 8 * k), Math.max(2, Math.round(4 * k + 1)), PAL[7]);
        g.save();
        g.beginPath();
        g.rect(slot.x - 1, slot.y + (32 - h), 34, h + 1);
        g.clip();
        drawCoin(g, c.view, { rarityMark: false, x: slot.x, y: slot.y + (32 - h) + Math.round(k * 4), frame: c.frame, clock, disabled: false, alpha: 0.9 });
        g.restore();
        // 방울
        g.fillStyle = PAL[9];
        for (let i = 0; i < 3; i++) {
          const dx = slot.cx - 8 + i * 8;
          const dy = slot.cy + 6 + Math.round(((melt.t * (1 + i * 0.4)) % 16));
          g.fillRect(dx, dy, 2, 3);
        }
        g.globalAlpha = 1;
      }
    },

    draw(g) {
      if (wash) {
        g.globalAlpha = 0.45 * (1 - wash.t / wash.ticks);
        g.fillStyle = wash.color;
        g.fillRect(0, 0, 640, 360);
        g.globalAlpha = 1;
      }
      if (stripe) {
        const k = stripe.t / stripe.ticks;
        const rise = reduceFx() ? 1 : Math.min(1, stripe.t / 14);
        const h = Math.round(48 * rise);
        g.globalAlpha = (reduceFx() ? 0.3 : 0.55) * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
        g.fillStyle = stripe.color;
        for (let yy = 360 - h; yy < 360; yy += 6) g.fillRect(0, yy, 640, 3);
        g.globalAlpha = 1;
      }
      // 턴 배너
      if (banner) {
        const t = banner.t;
        const total = banner.ticks;
        const inK = Math.min(1, t / 6);
        const outK = Math.min(1, (total - t) / 6);
        const k = ease.outCubic(Math.min(inK, outK));
        const w = Math.max(150, measureText(banner.text, 'lg') + 40);
        const x = Math.round(320 - w / 2 + (1 - k) * (t < total / 2 ? -240 : 240));
        drawPanel(g, banner.tone === 'danger' ? 'ui_frame_danger' : 'ui_frame_neon', x, 34, w, 26);
        drawText(g, banner.text, x + (w >> 1), 38, { font: 'lg', align: 'center', color: banner.color, shadow: true });
      }
      for (const q of texts) {
        const p = q.t / q.ticks;
        const pop = q.t < 6 ? [0, 8, 12, 8, 3, 0][q.t] : 0;
        const a = p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1;
        g.globalAlpha = a;
        const y = Math.round(q.y - pop - (p > 0.6 ? (p - 0.6) * 20 : 0));
        const wide = measureText(q.text, q.font) * q.scale;
        if (q.chroma) {
          drawTextScaled(g, q.text, q.x - (wide >> 1) - q.chroma, y, q.scale, { font: q.font, color: PAL[9] });
          drawTextScaled(g, q.text, q.x - (wide >> 1) + q.chroma, y, q.scale, { font: q.font, color: PAL[13] });
        }
        drawTextScaled(g, q.text, q.x - (wide >> 1), y, q.scale, { font: q.font, color: q.color, outline: q.outline });
        g.globalAlpha = 1;
      }
      // 배드 트립 판정(S1): 굴리는 동안 점멸 점, 결과는 한 단어(안전! / 배드 트립!). 숫자는 게이지 호버에만
      if (roll) {
        const x = 256;
        const y = 90;
        const settled = roll.t >= roll.ticks || reduceFx();
        drawPanel(g, 'ui_frame_dark', x - 52, y, 104, 22);
        const col = settled ? (roll.bust ? C.magenta_3 : C.cyan_3) : C.white;
        const word = settled ? rollVerdict(roll.bust) : '판정' + '.'.repeat(1 + (Math.floor(tick / 4) % 3));
        drawText(g, word, x, y + 5, { font: 'md', align: 'center', color: col, outline: PAL[0] });
      }
      // 입장 연출: 일반 < 정예 < 보스(FX25)
      if (intro) {
        const inK = Math.min(1, intro.t / 8);
        const k = inK * Math.min(1, (intro.ticks - intro.t) / 10);
        const off = Math.round((1 - inK) * 40);
        if (intro.kind === 'boss') {
          const dimK = Math.min(1, intro.t / 12) * Math.min(1, (intro.ticks - intro.t) / 14);
          g.globalAlpha = 0.62 * dimK;
          g.fillStyle = PAL[0];
          g.fillRect(0, 0, 640, 360);
          g.globalAlpha = k;
          g.fillRect(0, 108, 640, 74);
          g.fillStyle = PAL[9];
          g.fillRect(0, 108, 640, 2);
          g.fillRect(0, 180, 640, 2);
          g.globalAlpha = 1;
          const w = measureText(intro.name, 'lg') * 3;
          g.globalAlpha = k;
          drawTextScaled(g, intro.name, 320 - (w >> 1) - off * 2, 118, 3, { font: 'lg', color: C.yellow_4, outline: PAL[6] });
          if (intro.sub) drawText(g, intro.sub, 320, 168 - 2, { font: 'sm', align: 'center', color: C.violet_4, maxWidth: 600 });
          g.globalAlpha = 1;
        } else if (intro.kind === 'elite') {
          g.globalAlpha = 0.55 * k;
          g.fillStyle = PAL[6];
          g.fillRect(0, 122, 640, 34);
          g.fillStyle = PAL[23];
          g.fillRect(0, 122, Math.round(640 * inK), 2);
          g.fillRect(640 - Math.round(640 * inK), 154, Math.round(640 * inK), 2);
          g.globalAlpha = k;
          drawTextScaled(g, intro.name, 320 - (measureText(intro.name, 'lg') >> 1) - off, 130, 1, { font: 'lg', color: C.orange_4, outline: PAL[6] });
          // UIQ3: 정예 입장은 타이틀 1장만(부제 삭제 — 글자 덩어리 1개)
          g.globalAlpha = 1;
        } else {
          g.globalAlpha = k;
          g.fillStyle = PAL[0];
          g.fillRect(0, 118, 640, 52);
          g.globalAlpha = 1;
          drawTextScaled(g, intro.name, 320 - (measureText(intro.name, 'lg') >> 1) - off, 124, 2, { font: 'lg', color: C.yellow_3, outline: PAL[6] });
          if (intro.sub) drawText(g, intro.sub, 320, 158, { font: 'sm', align: 'center', color: C.mauve_2, maxWidth: 600 });
        }
      }
      // 보스 대사 컷인
      if (speech) {
        const k = Math.min(1, speech.t / 8) * Math.min(1, (speech.ticks - speech.t) / 10);
        const rise = reduceFx() ? 0 : Math.round((1 - Math.min(1, speech.t / 8)) * 8);
        g.globalAlpha = k;
        drawPanel(g, 'ui_frame_dark', 110, 178 + rise, 420, 78);
        if (speech.portrait) drawAsset(g, speech.portrait, 118, 185 + rise, {});
        drawText(g, speech.name, 192, 186 + rise, { font: 'sm', color: C.yellow_3 });
        drawText(g, wrapWords(speech.text, 326, 'md').join('\n'), 192, 200 + rise, { font: 'md', color: C.white, lineHeight: 14 });
        drawText(g, '탭: 넘기기', 522, 244 + rise, { font: 'sm', align: 'right', color: C.violet_4 });
        g.globalAlpha = 1;
      }
    },
  };
}

export { tableSlot };
