// 종족 선택: 카드 6(전신 idle) · 선택 종족의 시작 주머니 10코인(툴팁) · 시작 유물 · 패시브 · 도즈 · 출발.
import { createBackdrop, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { avoidRects } from '../tooltip.js';
import { drawAsset, drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawCoin, drawCoinTip } from '../gfx/coins.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, wrapText, measureText, col, PAL, C } from '../text.js';
import { drawTagIcon } from '../gfx/stratchip.js';
import { STRAT_META } from '../strat.js';
import { drawKeywordText, keywordPanelTip, hasKeywords } from '../keywords/draw.js';
import { createRun, hasV2, pickRulesVersion } from '../rules.js';
import { createStartingPouch } from '../../shared/pouch.js';
import { goRunStart } from './runstart.js';
import { hasSavedRun } from '../resume.js';
import { speciesPassives } from '../species_passives.js';
import { STATUS_INFO } from '../battle/model.js';

/** 종족 잠금 설명(순수): unlock.ach 가 있으면 업적 이름·조건. */
export function unlockHint(content, species) {
  const u = species.unlock || {};
  if (u.ach) {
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
/** S1: 패시브 한 줄 옆 아이콘(종족별). 긴 설명(desc)은 「자세히」로 펼친다. */
export const PASSIVE_ICON = Object.freeze({ SP_glim: 'icon_res_luck', SP_moog: 'icon_res_trip', SP_carapace: 'icon_status_spikes', SP_zizi: 'icon_status_hype', SP_null: 'icon_face_t', SP_echo: 'icon_res_pouch' });
/** S1: 도즈(난이도)는 첫 승리(doseMax 가 열린 뒤) 전에는 숨긴다. */
export const doseVisible = (unlocks) => !!unlocks && unlocks.doseMax > 0;
const MORE = { x: 556, y: 124, w: 68, h: 16 };

export function createSpeciesSelectScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.5, seed: 21, motes: 16 });
  let ui = null;
  let list = [];
  let sel = 0;
  let dose = 0;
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
  const SH = () => (isV2Select() ? 24 : 0); // D4: v2 는 시작 유물 아래에 직업군 2줄이 들어가 아래 블록이 24px 내려간다

  /** 새 런이 따를 규칙의 콘텐츠: v2 규칙(?rules=2·설정)이면 v2 종족·코인·유물, 아니면 현행. 런이 없어 ctx.content 는 v1 이다. */
  const cont = () => (hasV2() && pickRulesVersion(ctx) === 2 && ctx.contentV2 ? ctx.contentV2 : ctx.content);
  const isV2Select = () => cont() !== ctx.content;
  const save = () => ctx.state.save;
  const unlocked = (s) => save().unlocks.species.includes(s.id);
  const passives = (s) => speciesPassives(s, cont().constants, (k) => (STATUS_INFO[k] ? STATUS_INFO[k].name : k)); // FX29b: 패시브 수치는 데이터에서 만든다
  const cardRect = (i) => ({ x: CARD.x + i * (CARD.w + CARD.gap), y: CARD.y, w: CARD.w, h: CARD.h });

  function pickSpecies(i) {
    sel = i;
    detail = false;
    const s = list[i];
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
    if (doseVisible(save().unlocks)) ui.tipRegion({ x: 184, y: 280 + SH(), w: 90, h: 12 }, keywordPanelTip(['난이도(도즈)']), 'lbl_dose');
    ui.tipRegion({ x: 184, y: 226 + SH(), w: 80, h: 12 }, keywordPanelTip(['시작 주머니']), 'lbl_pouch');
    const descText = unlocked(s) ? s.desc : unlockHint(cont(), s);
    if (hasKeywords([descText])) ui.tipRegion({ x: 180, y: 122, w: 448, h: 44 }, keywordPanelTip([descText]), 'desc');
    ui.tipRegion({ x: 184, y: 184, w: 250, h: 34 }, [relic.name, relic.text], 'relic');
    // D4: 직업군 두 줄 — 가리키면 플레이 느낌 한 줄
    if (isV2Select() && unlocked(s)) (s.jobClasses ?? []).forEach((jc, k) => ui.tipRegion({ x: 180, y: 214 + k * 12, w: 448, h: 12 }, [jc.name, jc.feel], `job${k}`));
    const d = dose ? cont().getDose(dose) : null;
    if (d && doseVisible(save().unlocks) && hasKeywords([d.text])) ui.tipRegion({ x: 290, y: 296 + SH(), w: 170, h: 24 }, keywordPanelTip([d.text]), 'dose');
  }

  function updateControls() {
    const s = list[sel];
    const ok = unlocked(s);
    goBtn.disabled = !ok;
    moreBtn.hidden = !ok || !(isV2Select() ? passives(s).facts.length : s.pitch); // v2: 수치 한 줄 + 「자세히」에 조건 전체(FX29b)
    moreBtn.label = '자세히';
    doseMinus.disabled = dose <= 0;
    dosePlus.disabled = dose >= save().unlocks.doseMax;
    doseMinus.hidden = dosePlus.hidden = !doseVisible(save().unlocks);
    doseMinus.hit = { x: doseMinus.x - 8, y: doseMinus.y - 8, w: 40, h: 40 };
  }

  function go() {
    const s = list[sel];
    const begin = () => {
      const seed = newSeed();
      const { run } = createRun(cont(), { seed, speciesId: s.id, dose, unlocks: { coins: save().unlocks.coins, relics: save().unlocks.relics } }, ctx);
      ctx.state.commitRun(run);
      ctx.state.codex({ species: [s.id] });
      ctx.audio.playSfx('sfx_node_select');
      goRunStart(ctx, run);
    };
    if (hasSavedRun(ctx)) {
      ui.modal({ title: '진행 중인 런', body: '저장된 런이 있어요. 새로 시작하면 그 런은 사라져요. 새로 시작할까요?', buttons: [{ label: '새로 시작', variant: 'danger', onClick: begin }, { label: '취소' }] });
    } else begin();
  }

  /** 「자세히」: 패시브 수치와 발동 조건 전체(데이터에서 생성) + 모든 종족 공통 터짐 규칙. */
  function drawPassiveDetail(g, s) {
    const pv = passives(s);
    g.fillStyle = PAL[0]; // 아래 줄(직업군·주머니)이 비쳐 보이지 않게 먼저 칠한다
    const ph = Math.min(146, 62 + pv.facts.length * 26);
    g.fillRect(182, 170, 444, ph - 4);
    drawPanel(g, 'ui_frame_dark', 180, 168, 448, ph);
    let y = 177;
    drawText(g, `체력 ${pv.hp}`, 192, y, { font: 'md', color: C.orange_3, shadow: true });
    if (s.pitch) drawText(g, s.pitch, 262, y + 2, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 356 });
    y += 18;
    for (const f of pv.facts) {
      drawText(g, '·', 192, y, { font: 'sm', color: C.lime_3, shadow: true });
      y += drawKeywordText(g, f.text, 202, y, { font: 'sm', color: C.white, shadow: true, maxWidth: 416, lineHeight: 11 }) + 3;
    }
    drawText(g, pv.common, 192, y + 4, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 424 });
  }

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      list = cont().listSpecies();
      cardW.length = 0;
      dose = 0;
      cardActors = list.map((s, i) => new AlienActor({ id: s.sprite, x: cardRect(i).x + 50, y: cardRect(i).y + 66, scale: 1, seed: 3 + i, shadow: false }));
      ui.button({ x: 12, y: 6, w: 64, h: 22, label: '뒤로', font: 'sm', hotkey: 'Escape', onClick: () => ctx.scenes.go('hub') });
      list.forEach((s, i) => {
        const r = cardRect(i);
        const w = ui.add({ type: 'card', x: r.x, y: r.y, w: r.w, h: r.h, label: s.name, activate: () => { ctx.audio.playSfx('sfx_ui_click'); pickSpecies(i); }, silent: true, render: () => {} });
        cardW.push(w);
      });
      goBtn = ui.button({ x: 468, y: 318, w: 160, h: 34, label: '출발', font: 'lg', variant: 'primary', hotkey: 'Enter', onClick: go });
      doseMinus = ui.button({ x: 186, y: 296 + SH(), w: 24, h: 24, label: '−', onClick: () => { dose = Math.max(0, dose - 1); rebuildTips(); updateControls(); } });
      dosePlus = ui.button({ x: 252, y: 296 + SH(), w: 24, h: 24, label: '+', onClick: () => { dose = Math.min(save().unlocks.doseMax, dose + 1); rebuildTips(); updateControls(); } });
      moreBtn = ui.button({ x: MORE.x, y: MORE.y, w: MORE.w, h: MORE.h, label: '자세히', font: 'sm', onClick: () => { detail = !detail; moreBtn.label = detail ? '접기' : '자세히'; } });
      moreBtn.hit = { x: MORE.x - 6, y: MORE.y - 6, w: MORE.w + 12, h: 40 }; // 터치 40px
      pickSpecies(0);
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
        drawKeywordText(g, unlockHint(cont(), s), 192, 130, { font: 'md', color: C.orange_3, shadow: true, maxWidth: 424 });
      } else {
        // JA-14: 용어 벽 앞에 한 줄 요약(pitch)을 먼저 — 수치 설명은 그 아래 작게
        if (isV2Select() && s.desc) {
          // v2: 패시브 한 줄(desc)을 크게, 종족 소개(pitch)는 그 아래 작게
          const ic = PASSIVE_ICON[s.id];
          if (ic) drawIcon(g, ic, 188, 128);
          drawKeywordText(g, s.desc, ic ? 208 : 192, 130, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: ic ? 344 : 360 });
          const pv = passives(s);
          drawText(g, pv.short || s.pitch || '', 192, 150, { font: 'sm', color: pv.short ? C.lime_3 : C.mauve_2, shadow: true, maxWidth: 424 });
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
      drawKeywordText(g, relic.text, 218, 201, { font: 'sm', color: C.white, shadow: true, maxWidth: 400 });
      drawText(g, `체력 ${s.maxHp}`, 628, 172, { font: 'md', align: 'right', color: C.orange_3, shadow: true });
      // D4: 이 종족의 직업(전략 태그 아이콘 + 직업군 이름 — 한 줄)
      if (isV2Select() && !lock) {
        (s.jobClasses ?? []).forEach((jc, k) => {
          const jy = 214 + k * 12;
          drawTagIcon(g, jc.tag, 184, jy + 1);
          drawText(g, jc.name, 197, jy, { font: 'sm', color: col(STRAT_META[jc.tag].ci), shadow: true });
          drawText(g, `— ${jc.line}`, 197 + measureText(jc.name, 'sm') + 5, jy, { font: 'sm', color: C.cream, shadow: true, maxWidth: 628 - (197 + measureText(jc.name, 'sm') + 5) });
        });
      }
      // 주머니
      const sh = SH();
      drawKeywordText(g, '시작 주머니 · 코인 10 (가리키거나 길게 누르면 앞/뒷면)', 184, 228 + sh, { maxWidth: 440, font: 'sm', color: C.mauve_2, shadow: true });
      coinViews.forEach((v, k) => {
        const hovering = hoverCoin === k;
        const bob = hovering ? -2 : 0;
        drawCoin(g, v, { x: 185 + k * 38, y: 246 + sh + bob, frame: 0, scale: 1, clock: ctx.cycle.clock, selected: false, shadow: hovering ? 6 : 0 });
      });
      // 도즈
      if (doseVisible(save().unlocks)) {
        drawKeywordText(g, '난이도(도즈)', 184, 282 + sh, { font: 'sm', color: C.mauve_2, shadow: true });
        drawText(g, String(dose), 231, 301 + sh, { font: 'lg', align: 'center', color: dose ? C.orange_3 : C.white, shadow: true });
        const d = dose ? cont().getDose(dose) : null;
        const doseText = d ? `${d.name} — ${d.text}` : '기본 난이도.';
        drawKeywordText(g, doseText, 290, 296 + sh, { font: 'sm', color: dose ? C.orange_3 : C.mauve_2, shadow: true, maxWidth: 170 });
      }
      if (detail && isV2Select() && !lock) drawPassiveDetail(g, s);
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
