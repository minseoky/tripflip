// 종족 선택: 카드 6(전신 idle) · 선택 종족의 시작 주머니 8코인(툴팁) · 시작 유물(종족 효과 전부 — FX70) · 도즈 · 출발.
import { createBackdrop, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { avoidRects } from '../tooltip.js';
import { drawAsset, drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawCoin, drawCoinTip } from '../gfx/coins.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, wrapText, measureText, col, PAL, C } from '../text.js';
import { drawTagIcon } from '../gfx/stratchip.js';
import { STRAT_META } from '../strat.js';
import { drawKeywordText, keywordPanelTip, hasKeywords, layoutKeywordText } from '../keywords/draw.js';
import { createRun, hasV2, pickRulesVersion } from '../rules.js';
import { createStartingPouch } from '../../shared/pouch.js';
import { goRunStart } from './runstart.js';
import { hasSavedRun } from '../resume.js';
import { storyGate } from '../../shared/save.js';
import { DEFAULT_SPECIES } from '../../shared/constants.js';
import { ladderHidden } from '../meta/ladder.js';

/** 종족 선택 기본 포커스 카드 번호(순수): DEFAULT_SPECIES(글림) 카드, 목록에 없으면 0. 데이터 순서에 의존하지 않는다. */
export function defaultSpeciesIndex(list) {
  return Math.max(0, list.findIndex((s) => s.id === DEFAULT_SPECIES));
}

/** 종족 잠금 설명(순수): unlock.ach 가 있으면 업적 이름·조건. */
export function unlockHint(content, species, save) {
  const u = species.unlock || {};
  if (u.ach && !(save && ladderHidden(save))) { // ST4: 진엔딩 전에는 조건을 보이지 않는다
    const a = content.getAchievement(u.ach);
    return `해금: 업적 「${a.name}」 — ${a.text}`;
  }
  return '아직 열리지 않았어요.';
}

export function newSeed() {
  const c = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : Math.floor(Math.random() * 4294967296);
  return c >>> 0;
}

const CARD = { x: 10, y: 34, w: 100, h: 84, gap: 4 };
/** S1: 종족 한 줄 요약 옆 아이콘(종족별). v1 은 긴 설명(desc)을 「자세히」로 펼친다. */
export const PASSIVE_ICON = Object.freeze({ SP_glim: 'icon_res_luck', SP_moog: 'icon_res_trip', SP_carapace: 'icon_status_spikes', SP_zizi: 'icon_status_hype', SP_null: 'icon_face_t', SP_echo: 'icon_res_pouch' });
/** DP1: 도전 모드(AFTER TRIP)는 진엔딩(스토리 승리 3회, storyGate) 뒤에만 열린다. 도전 승리는 이 수에 들지 않는다. */
export const challengeOpen = (save) => storyGate(save);
/** Trip Depth 라벨 툴팁(도전 모드). */
const TRIP_DEPTH_TIP = '도전 모드(AFTER TRIP)의 난이도 1~10. 깊을수록 위험이 늘고 점수 배수가 (10+Depth)/10 이에요. 앞 Depth 를 이기면 다음 Depth 가 열려요.';
/** DP1: 고를 수 있는 모드. 스토리는 Depth 선택이 없고, 도전은 Trip Depth 1~10 을 고른다. */
export const modeChoices = (save) => [{ id: 'story', label: '스토리' }, ...(challengeOpen(save) ? [{ id: 'challenge', label: 'AFTER TRIP' }] : [])];
/** DP1: 도전 모드에서 고를 수 있는 Trip Depth 범위(열린 최대 Depth, 최소 1). */
export const depthRange = (unlocks) => ({ min: 1, max: Math.max(1, Math.min(10, unlocks ? unlocks.doseMax : 1)) });
const MORE = { x: 556, y: 124, w: 68, h: 16 };
/** FX70: 시작 유물 문구 폭(이름 오른쪽부터 패널 끝까지). 종족 효과가 전부 이 문구에 있어 두 줄까지 늘어난다. */
export const RELIC_TEXT_W = 400;
/** 시작 유물 문구가 첫 줄을 넘는 줄 수 × 줄 높이(10) — 그 아래 블록(직업군·주머니·도즈)이 내려가는 양. */
// VER2b: 도전 모드 Trip Depth 설명(폭 170) — 3줄(깊이 10)이면 바닥(358)을 넘지 않게 위로 당긴다(모드 버튼 줄 아래까지)
export const DEPTH_TEXT_W = 170;
export const depthTextY = (text, sh) => Math.min(296 + sh, 358 - layoutKeywordText(text, DEPTH_TEXT_W, 'sm').lines.length * 10);
export const relicExtra = (relic) => Math.max(0, layoutKeywordText(relic.text, RELIC_TEXT_W, 'sm').lines.length - 1) * 10;

export function createSpeciesSelectScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.5, seed: 21, motes: 16 });
  let ui = null;
  let list = [];
  let sel = 0;
  let dose = 0; // 스토리 = 0, 도전 = Trip Depth 1~10
  let mode = 'story';
  let modeBtns = [];
  let cardActors = [];
  let big = null;
  let t = 0;
  let coinViews = [];
  let hoverCoin = -1;
  let goBtn = null;
  let moreBtn = null;
  let detail = false; // S1: 긴 설명 펼침
  let doseMinus = null;
  let dosePlus = null;
  const cardW = [];
  let rx = 0; // FX70: 시작 유물 문구가 둘째 줄로 넘어가면 그 아래 블록이 줄 높이만큼 더 내려간다
  const SH = () => (isV2Select() ? 24 : 0) + rx; // D4: v2 는 시작 유물 아래에 직업군 2줄이 들어가 아래 블록이 24px 내려간다

  /** 새 런이 따를 규칙의 콘텐츠: v2 규칙(?rules=2·설정)이면 v2 종족·코인·유물, 아니면 현행. 런이 없어 ctx.content 는 v1 이다. */
  const cont = () => (hasV2() && pickRulesVersion(ctx) === 2 && ctx.contentV2 ? ctx.contentV2 : ctx.content);
  const isV2Select = () => cont() !== ctx.content;
  const save = () => ctx.state.save;
  const unlocked = (s) => save().unlocks.species.includes(s.id);
  const cardRect = (i) => ({ x: CARD.x + i * (CARD.w + CARD.gap), y: CARD.y, w: CARD.w, h: CARD.h });

  function pickSpecies(i) {
    sel = i;
    detail = false;
    const s = list[i];
    rx = relicExtra(cont().getRelic(s.relic));
    if (doseMinus) doseMinus.y = dosePlus.y = 296 + SH();
    modeBtns.forEach((b) => { b.y = 278 + SH(); });
    big = new AlienActor({ id: s.sprite, x: 92, y: 350, scale: 3, seed: 7 + i });
    const pouch = createStartingPouch(cont(), s.id);
    coinViews = pouch.cards.map((c) => cont().coinView(c));
    rebuildTips();
    updateControls();
  }

  /** 코인 툴팁 + 종족 설명·시작 유물·도즈 문구의 키워드(가리키거나 길게 누르면 패널; 유물은 이름+텍스트 툴팁 포함). */
  function rebuildTips() {
    const s = list[sel];
    ui.clearTips();
    coinViews.forEach((v, k) => {
      const r = { x: 184 + k * 38, y: 244 + SH(), w: 34, h: 34 };
      ui.tipRegion(r, (g, anchor) => drawCoinTip(g, v, anchor, { prefer: 'above', avoid: [...avoidRects(), ...list.map((_, i) => cardRect(i))] }), `coin${k}`, { coin: true }); // FX34: 종족 카드(눌러 고르는 것)는 상세 툴팁·키워드 패널도 덮지 않는다
    });
    const relic = cont().getRelic(s.relic);
    ui.tipRegion({ x: 184, y: 170, w: 70, h: 12 }, keywordPanelTip(['시작 유물']), 'lbl_relic');
    if (mode === 'challenge') ui.tipRegion({ x: 322, y: 282 + SH(), w: 60, h: 12 }, ['Trip Depth', TRIP_DEPTH_TIP], 'lbl_dose');
    ui.tipRegion({ x: 184, y: 226 + SH(), w: 80, h: 12 }, keywordPanelTip(['시작 주머니']), 'lbl_pouch');
    const descText = unlocked(s) ? s.desc : unlockHint(cont(), s, save());
    if (hasKeywords([descText])) ui.tipRegion({ x: 180, y: 122, w: 448, h: 44 }, keywordPanelTip([descText]), 'desc');
    ui.tipRegion({ x: 184, y: 184, w: 250, h: 34 + rx }, [relic.name, relic.text], 'relic');
    // D4: 직업군 두 줄 — 가리키면 플레이 느낌 한 줄
    if (isV2Select() && unlocked(s)) (s.jobClasses ?? []).forEach((jc, k) => ui.tipRegion({ x: 180, y: 214 + rx + k * 12, w: 448, h: 12 }, [jc.name, jc.feel], `job${k}`));
    const d = dose ? cont().getDose(dose) : null;
    if (d && mode === 'challenge' && hasKeywords([d.text])) ui.tipRegion({ x: 290, y: 296 + SH(), w: 170, h: 24 }, keywordPanelTip([d.text]), 'dose');
  }

  function updateControls() {
    const s = list[sel];
    const ok = unlocked(s);
    goBtn.disabled = !ok;
    moreBtn.hidden = !ok || isV2Select() || !s.pitch; // FX70: v2 는 효과 전부가 시작 유물 문구에 있어 「자세히」가 없다
    moreBtn.label = '자세히';
    const { min, max } = depthRange(save().unlocks);
    doseMinus.disabled = dose <= min;
    dosePlus.disabled = dose >= max;
    doseMinus.hidden = dosePlus.hidden = mode !== 'challenge';
    modeBtns.forEach((b, i) => { b.hidden = !challengeOpen(save()); b.variant = modeChoices(save())[i] && modeChoices(save())[i].id === mode ? 'primary' : 'normal'; });
    doseMinus.hit = { x: doseMinus.x - 8, y: doseMinus.y - 8, w: 40, h: 40 };
  }

  function go() {
    const s = list[sel];
    const begin = () => {
      const seed = newSeed();
      const { run } = createRun(cont(), { seed, speciesId: s.id, dose, mode, unlocks: { coins: save().unlocks.coins, relics: save().unlocks.relics } }, ctx);
      ctx.state.commitRun(run);
      ctx.state.codex({ species: [s.id] });
      ctx.audio.playSfx('sfx_node_select');
      goRunStart(ctx, run);
    };
    if (hasSavedRun(ctx)) {
      ui.modal({ title: '진행 중인 런', body: '저장된 런이 있어요. 새로 시작하면 그 런은 사라져요. 새로 시작할까요?', buttons: [{ label: '새로 시작', variant: 'danger', onClick: begin }, { label: '취소' }] });
    } else begin();
  }

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      list = cont().listSpecies();
      cardW.length = 0;
      dose = 0;
      mode = 'story';
      cardActors = list.map((s, i) => new AlienActor({ id: s.sprite, x: cardRect(i).x + 50, y: cardRect(i).y + 66, scale: 1, seed: 3 + i, shadow: false }));
      ui.button({ x: 12, y: 6, w: 64, h: 22, label: '뒤로', font: 'sm', hotkey: 'Escape', onClick: () => ctx.scenes.go('hub') });
      list.forEach((s, i) => {
        const r = cardRect(i);
        const w = ui.add({ type: 'card', x: r.x, y: r.y, w: r.w, h: r.h, label: s.name, activate: () => { ctx.audio.playSfx('sfx_ui_click'); pickSpecies(i); }, silent: true, render: () => {} });
        cardW.push(w);
      });
      goBtn = ui.button({ x: 468, y: 318, w: 160, h: 34, label: '출발', font: 'lg', variant: 'primary', hotkey: 'Enter', onClick: go });
      doseMinus = ui.button({ x: 186, y: 296 + SH(), w: 24, h: 24, label: '−', onClick: () => { dose = Math.max(depthRange(save().unlocks).min, dose - 1); rebuildTips(); updateControls(); } });
      dosePlus = ui.button({ x: 252, y: 296 + SH(), w: 24, h: 24, label: '+', onClick: () => { dose = Math.min(depthRange(save().unlocks).max, dose + 1); rebuildTips(); updateControls(); } });
      modeBtns = [['story', 184, 50], ['challenge', 238, 78]].map(([id, x, w]) => ui.button({
        x, y: 278 + SH(), w, h: 16, label: id === 'story' ? '스토리' : 'AFTER TRIP', font: 'sm',
        onClick: () => { mode = id; dose = id === 'challenge' ? depthRange(save().unlocks).min : 0; if (doseMinus) doseMinus.y = dosePlus.y = 296 + SH(); rebuildTips(); updateControls(); },
      }));
      moreBtn = ui.button({ x: MORE.x, y: MORE.y, w: MORE.w, h: MORE.h, label: '자세히', font: 'sm', onClick: () => { detail = !detail; moreBtn.label = detail ? '접기' : '자세히'; } });
      moreBtn.hit = { x: MORE.x - 6, y: MORE.y - 6, w: MORE.w + 12, h: 40 }; // 터치 40px
      pickSpecies(defaultSpeciesIndex(list));
      ctx.audio.playBgm('bgm_hub');
    },
    update() {
      t++;
      backdrop.update();
      for (const a of cardActors) { a.setReduceFx(ctx.cycle.reduceFx); a.update(); }
      big.setReduceFx(ctx.cycle.reduceFx);
      big.update();
      ui.update();
    },
    render(g) {
      backdrop.render(g);
      drawText(g, '종족 선택', 84, 8, { font: 'lg', color: C.white, shadow: true });
      // 카드 6
      list.forEach((s, i) => {
        const r = cardRect(i);
        const on = i === sel;
        const lock = !unlocked(s);
        drawPanel(g, on ? 'ui_frame_neon' : 'ui_frame_act_mauve', r.x, r.y, r.w, r.h);
        if (ui.focused() === cardW[i] && !on) { g.fillStyle = PAL[27]; g.fillRect(r.x, r.y - 2, r.w, 1); }
        if (lock) {
          drawAsset(g, s.sprite, r.x + 18, r.y + 2, { tint: PAL[3], alpha: 0.9 });
          drawText(g, '잠김', r.x + 50, r.y + 68, { font: 'md', align: 'center', color: C.mauve_1, shadow: true });
        } else {
          cardActors[i].draw(g);
          drawText(g, s.name, r.x + 50, r.y + 68, { font: 'md', align: 'center', color: on ? C.yellow_3 : C.white, shadow: true });
        }
      });
      const s = list[sel];
      const lock = !unlocked(s);
      // 왼쪽: 이름·전신
      drawText(g, s.name, 92, 128, { font: 'lg', align: 'center', color: lock ? C.mauve_1 : C.white, shadow: true });
      drawText(g, s.subtitle, 92, 148, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true, maxWidth: 170 });
      if (lock) {
        drawAsset(g, s.sprite, 92, 350, { anchor: 'bottom', scale: 3, tint: PAL[2] });
      } else big.draw(g);
      // 오른쪽: 설명
      drawPanel(g, 'ui_frame_dark', 180, 122, 448, 44);
      if (lock) {
        drawKeywordText(g, unlockHint(cont(), s, save()), 192, 130, { font: 'md', color: C.orange_3, shadow: true, maxWidth: 424 });
      } else {
        // JA-14: 용어 벽 앞에 한 줄 요약(pitch)을 먼저 — 수치 설명은 그 아래 작게
        if (isV2Select() && s.desc) {
          // v2: 종족 한 줄 요약(desc)을 크게, 종족 소개(pitch)는 그 아래 작게(효과 수치는 시작 유물 문구가 전부 말한다 — FX70)
          const ic = PASSIVE_ICON[s.id];
          if (ic) drawIcon(g, ic, 188, 128);
          drawKeywordText(g, s.desc, ic ? 208 : 192, 130, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: ic ? 344 : 360 });
          drawText(g, s.pitch || '', 192, 150, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 424 });
        } else if (s.pitch) {
          const ic = PASSIVE_ICON[s.id];
          if (ic) drawIcon(g, ic, 188, detail ? 124 : 132);
          drawText(g, s.pitch, ic ? 208 : 192, detail ? 126 : 134, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: ic ? 344 : 360 });
          if (detail) drawKeywordText(g, s.desc, 192, 143, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 424 });
        } else drawKeywordText(g, s.desc, 192, 130, { font: 'md', color: C.white, shadow: true, maxWidth: 424 });
      }
      const relic = cont().getRelic(s.relic);
      drawKeywordText(g, '시작 유물', 184, 172, { font: 'sm', color: C.mauve_2, shadow: true });
      drawAsset(g, 'ui_slot_relic', 184, 184, { frame: 0 });
      drawIcon(g, relic.art, 185, 185);
      drawText(g, relic.name, 218, 186, { font: 'md', color: C.yellow_3, shadow: true });
      drawKeywordText(g, relic.text, 218, 201, { font: 'sm', color: C.white, shadow: true, maxWidth: RELIC_TEXT_W });
      drawText(g, `체력 ${s.maxHp}`, 628, 172, { font: 'md', align: 'right', color: C.orange_3, shadow: true });
      // D4: 이 종족의 직업(전략 태그 아이콘 + 직업군 이름 — 한 줄)
      if (isV2Select() && !lock) {
        (s.jobClasses ?? []).forEach((jc, k) => {
          const jy = 214 + rx + k * 12;
          drawTagIcon(g, jc.tag, 184, jy + 1);
          drawText(g, jc.name, 197, jy, { font: 'sm', color: col(STRAT_META[jc.tag].ci), shadow: true });
          drawText(g, `— ${jc.line}`, 197 + measureText(jc.name, 'sm') + 5, jy, { font: 'sm', color: C.cream, shadow: true, maxWidth: 628 - (197 + measureText(jc.name, 'sm') + 5) });
        });
      }
      // 주머니
      const sh = SH();
      drawKeywordText(g, '시작 주머니 · 코인 8 (가리키거나 길게 누르면 앞/뒷면)', 184, 228 + sh, { maxWidth: 440, font: 'sm', color: C.mauve_2, shadow: true });
      coinViews.forEach((v, k) => {
        const hovering = hoverCoin === k;
        const bob = hovering ? -2 : 0;
        drawCoin(g, v, { x: 185 + k * 38, y: 246 + sh + bob, frame: 0, scale: 1, clock: ctx.cycle.clock, selected: false, shadow: hovering ? 6 : 0 });
      });
      // DP1: 모드(진엔딩 뒤에만 선택 노출) · 도전 모드의 Trip Depth
      if (challengeOpen(save())) {
        if (mode === 'challenge') {
          drawText(g, 'Trip Depth', 322, 282 + sh, { font: 'sm', color: C.mauve_2, shadow: true });
          drawText(g, String(dose), 231, 301 + sh, { font: 'lg', align: 'center', color: C.orange_3, shadow: true });
          const d = cont().getDose(dose);
          const dt = `${d.name} — ${d.text}`;
          drawKeywordText(g, dt, 290, depthTextY(dt, sh), { font: 'sm', color: C.orange_3, shadow: true, maxWidth: DEPTH_TEXT_W });
        } else drawText(g, '이야기를 따라가는 모드예요.', 324, 282 + sh, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 220 });
      }
      ui.render(g);
    },
    onInput(ev) {
      if (ev.type === 'pointermove') {
        hoverCoin = -1;
        coinViews.forEach((v, k) => { if (ev.x >= 184 + k * 38 && ev.x < 184 + k * 38 + 34 && ev.y >= 244 + SH() && ev.y < 278 + SH()) hoverCoin = k; });
      }
      if (ev.type === 'keydown' && !ui.hasModal()) {
        if (ev.key === 'ArrowLeft' && ui.focused() && ui.focused().type === 'card') { pickSpecies((sel + list.length - 1) % list.length); return; }
        if (ev.key === 'ArrowRight' && ui.focused() && ui.focused().type === 'card') { pickSpecies((sel + 1) % list.length); return; }
        if (ev.key === '[') { pickSpecies((sel + list.length - 1) % list.length); return; }
        if (ev.key === ']') { pickSpecies((sel + 1) % list.length); return; }
      }
      ui.onInput(ev);
    },
    exit() { ctx.tweens.clear(); },
  };
}
