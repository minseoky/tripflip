// 휴식(SCR_rest): 녹아내리는 네온 촛불(3프레임) · 회복 / 면 강화 / 합성 택1 · 결과 연출 후 맵으로.
import { isTouchLike } from '../tapgate.js';
import { idleSpinFrame } from '../coinrender.js';
import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';
import { startCoach } from '../tutorial/run_coach.js';
import { createUi } from '../gfx/widgets.js';
import { drawText, measureText, C, PAL } from '../text.js';
import { drawCoinTip } from '../gfx/coins.js';
import { diffParts } from '../coininfo.js';
import { toneRuns } from '../gfx/facetone.js';
import { upgradableFaces, mergeCandidates } from '../../shared/pouch.js';
import { doseEffects } from '../../shared/run.js';
import { createRunHud } from '../runscreens/hud.js';
import { runAct, routeRun, guardScreen } from '../runscreens/flow.js';
import { drawCoinCard, dimRect } from '../runscreens/cards.js';
import { coinNameText } from '../coinname.js';
import { upgradePreview, mergedKeepInst, restHealState } from '../runscreens/model.js';
import { mulberry32 } from '../gfx/dissolve.js';
import { dlog, runSummary } from '../diag.js';
import { drawKeywordText, keywordPanelTip } from '../keywords/draw.js';

const CARD = { y: 250, w: 232, h: 82, xs: [72, 336] }; // S1: 선택지 2장(회복·강화) — 합성 옵션은 비노출(엔진 op 는 그대로)

export function createRestScene(ctx) {
  let coach = null;
  let ui = null;
  let hud = null;
  let t = 0;
  let embers = [];
  let rnd = null;
  let svc = null;
  let result = null;
  let flavor = '';
  let typed = 0;
  let cards = [];
  let enters = 0; // 한 씬 인스턴스에서 enter 가 불린 횟수(2 이상이면 재진입 경고)
  let visit = null; // 이 방문의 진행 표식: 다음 방문이 결과 표시 없이 열리는지 감시
  let mismatchFrames = 0;
  let resultLogged = false;
  let safetyLogged = false;
  const rl = (tag, data, urgent) => dlog(ctx, `rest:${tag}`, data, urgent);
  const warn = (kind, data) => rl('warn', { kind, ...data }, true);
  const kinds = (events) => [...new Set(events.map((e) => e.t))];
  let cardHot = false;
  function leave(why) {
    const r = run();
    rl('route', { why, screen: r ? r.screen : null }, true);
    routeRun(ctx, r || undefined);
  }

  const run = () => ctx.state.run;

  function healAmount() {
    const r = run();
    const de = doseEffects(ctx.content, r.dose);
    return Math.floor((r.maxHp * de.restHealPct + 99) / 100) + r.modifiers.restHealBonus;
  }

  function options() {
    const r = run();
    const ups = upgradableFaces(ctx.content, r.pouch);
    const heal = Math.min(healAmount(), r.maxHp - r.hp);
    const hs = restHealState(heal, ups.length);
    // FX29b: 체력이 가득이면 회복은 회색(눌러도 안내만). 강화할 면도 없으면 막다른 길이 되니 회복(=그냥 쉬기)만 열어 둔다.
    return [
      { id: 'heal', title: '회복', icon: 'icon_status_regen', line: hs.line, ok: hs.ok, color: C.lime_3 },
      { id: 'upgrade', title: '면 강화', icon: 'ui_coin_plus', line: ups.length ? '코인 한 면을 강화해요 · 이름 뒤에 +' : '강화할 수 있는 면이 없어요', ok: ups.length > 0, color: C.yellow_3 },
    ];
  }

  /** 선택 카드(제목+설명)·결과 문구의 키워드 패널을 HUD 툴팁과 함께 다시 건다. */
  function restTips(u) {
    if (!result) options().forEach((o, i) => u.tipRegion({ x: CARD.xs[i], y: CARD.y, w: CARD.w, h: CARD.h }, keywordPanelTip([o.title, o.line]), `rest_opt${i}`));
    else {
      if (result.text) u.tipRegion({ x: 160, y: 236, w: 320, h: 96 }, keywordPanelTip([result.text]), 'rest_result');
      // FX30: 결과 코인 카드를 가리키면(터치는 길게 누르면) 코인 전체 정보 — 강화 전 ▸ 후 포함
      if (result.view) u.tipRegion({ x: 170, y: 216, w: 58, h: 84 }, (g, anchor) => drawCoinTip(g, result.view, anchor, { prefer: ctx.touch ? 'above' : 'right', diff: result.diff }), 'rest_coin', { coin: true });
    }
  }
  const refreshHud = () => hud.refresh(restTips);

  function choose(id) {
    if (result) return;
    const r = run();
    rl('choose', { id });
    if (visit) visit.chose = id;
    if (id === 'heal') {
      const res = runAct(ctx, { type: 'restHeal' });
      rl('act', { type: 'restHeal', ok: !!res, ev: res ? kinds(res.events) : null });
      if (res) finishRest(res, { kind: 'heal', amount: (res.events.find((e) => e.t === 'restDone') || {}).amount || 0 });
      return;
    }
    let spec;
    if (id === 'upgrade') {
      const by = new Map();
      for (const o of upgradableFaces(ctx.content, r.pouch)) { if (!by.has(o.inst)) by.set(o.inst, []); by.get(o.inst).push(o.face); }
      spec = { mode: 'face', kind: 'upgrade', title: '강화할 코인과 면을 골라요', entries: [...by].map(([inst, faces]) => ({ inst, faces })), required: false };
    } else spec = { mode: 'merge', kind: 'merge', title: '합성할 같은 코인 두 장', groups: mergeCandidates(ctx.content, r.pouch), required: false };
    svc = id;
    rl('pouch', { kind: spec.kind, n: (spec.entries || spec.groups).length });
    ctx.scenes.push('pouchView', { mode: 'pick', pick: spec });
  }

  function finishRest(res, info) {
    result = { ...info, t: 0, run: res.run };
    if (visit) visit.resultShown = true;
    rl('done', { kind: info.kind, screen: res.run.screen, hp: res.run.hp }, true);
    for (const w of cards) w.hidden = true;
    ctx.audio.playSfx(info.kind === 'heal' ? 'sfx_heal' : info.kind === 'merge' ? 'sfx_merge' : 'sfx_upgrade');
    ctx.fx.play('fx_heal', 320, 150, { scale: 2, ticksPer: 3 });
    ctx.fx.burst('star', 320, 150, { count: 12 });
    if (info.kind === 'heal') ctx.fx.popup(info.amount, 320, 120, { kind: 'heal', scale: 2 });
    refreshHud();
  }

  function drawFire(g) {
    const flick = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 5) + Math.sin(t / 9));
    const cx = 320;
    const gy = 218;
    for (let i = 4; i >= 1; i--) {
      g.globalAlpha = 0.07 + (4 - i) * 0.03;
      g.fillStyle = i > 2 ? PAL[24] : PAL[27];
      const rx = 34 + i * 20 + flick * 2;
      const ry = 16 + i * 8 + flick;
      for (let j = -ry; j <= ry; j += 2) {
        const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / (ry * ry))));
        g.fillRect(cx - half, gy - 70 + j, half * 2, 2);
      }
    }
    g.globalAlpha = 1;
    const frame = ctx.cycle.reduceFx ? 0 : Math.floor(t / 10) % 3;
    drawAsset(g, 'ui_campfire', cx - 48, 84, { frame, scale: 3 });
    for (const e of embers) {
      g.fillStyle = e.c;
      g.fillRect(Math.round(e.x), Math.round(e.y), e.s, e.s);
    }
  }

  function drawResult(g) {
    const rs = result;
    const a = Math.min(1, rs.t / 10);
    g.globalAlpha = a;
    drawPanel(g, 'ui_frame_act_mauve', 160, 236, 320, 96);
    if (rs.kind === 'heal') {
      drawText(g, `체력 +${rs.amount}`, 320, 252, { font: 'lg', align: 'center', color: C.lime_3, shadow: true });
      drawText(g, `${rs.run.hp} / ${rs.run.maxHp}`, 320, 278, { font: 'md', align: 'center', color: C.white, shadow: true });
    } else {
      drawCoinCard(g, rs.view, 176, 244 - 24, { scale: 1, frame: ctx.cycle.reduceFx ? 0 : idleSpinFrame(rs.t), clock: ctx.cycle.clock, cycles: ctx.cycle.cycles });
      drawText(g, rs.kind === 'merge' ? `「${coinNameText(rs.view)}」 합성` : `「${coinNameText(rs.view)}」 ${rs.face === 'H' ? '앞면' : '뒷면'} 강화`, 236, 252, { font: 'md', color: C.lime_3, shadow: true, maxWidth: 236 });
      if (rs.parts) { // 강화: 바뀐 수치만 강조한 전 ▸ 후(길면 두 줄)
        const lab = `${rs.face === 'H' ? '앞' : '뒤'} `;
        const two = measureText(`${lab}${rs.from} ▸ ${rs.parts.map((x) => x.text).join('')}`, 'sm') > 236;
        drawText(g, `${lab}${rs.from}${two ? '' : ' ▸'}`, 236, 272, { font: 'sm', color: C.mauve_2, shadow: true });
        let dx = two ? 236 : 236 + measureText(`${lab}${rs.from} ▸ `, 'sm');
        const dy = two ? 284 : 272;
        if (two) { drawText(g, '▸', 236, dy, { font: 'sm', color: C.mauve_2, shadow: true }); dx += measureText('▸ ', 'sm'); }
        for (const pt of toneRuns(rs.parts, C.lime_3, C.white)) { drawText(g, pt.text, dx, dy, { font: 'sm', color: pt.color, shadow: true }); dx += measureText(pt.text, 'sm'); }
      } else drawKeywordText(g, rs.text, 236, 272, { font: 'sm', color: C.white, shadow: true, maxWidth: 236 });
      // TXT3: 강화·합성 결과는 코인과 효과 변화(rs.text)만 — 반복 행동마다 뜨던 분위기 문구(flavor.rest.upgrade/merge)는 삭제
    }
    drawText(g, `${ctx.touch ? '탭' : '클릭'}하면 계속해요`, 320, 340, { font: 'sm', align: 'center', color: C.mauve_2 });
    g.globalAlpha = 1;
  }

  function pickLine(kind) {
    const arr = (ctx.raw.flavor && ctx.raw.flavor.rest && ctx.raw.flavor.rest[kind]) || [];
    return arr.length ? arr[(run() ? run().stats.floors : 0) % arr.length] : '';
  }

  return {
    enter() {
      t = 0;
      result = null;
      typed = 0;
      svc = null;
      mismatchFrames = 0;
      resultLogged = false;
      safetyLogged = false;
      enters++;
      const prev = ctx.restVisit;
      if (enters > 1) warn('reenter', { enters });
      if (prev && prev.chose && prev.chose !== 'heal' && !prev.resultShown && !prev.canceled) warn('reopen-no-result', { chose: prev.chose, resumed: !!prev.resumed });
      visit = { chose: null, resultShown: false, canceled: false, resumed: false };
      ctx.restVisit = visit;
      rl('enter', { run: runSummary(run()), enters });
      if (!guardScreen(ctx, 'rest')) { rl('guard', { screen: run() ? run().screen : null }); return; }
      ui = createUi(ctx);
      hud = createRunHud(ctx, ui);
      rnd = mulberry32(run().stats.floors * 7 + 3);
      embers = [];
      flavor = pickLine('enter');
      const opts = options();
      rl('options', { heal: opts[0].ok, upgrade: opts[1].ok });
      cards = opts.map((o, i) => ui.add({
        x: CARD.xs[i], y: CARD.y, w: CARD.w, h: CARD.h, opt: o,
        activate: () => { if (o.ok) choose(o.id); else { ctx.audio.playSfx('sfx_ui_cancel'); ctx.ui.toast(o.line, { tone: 'warn' }); } },
        render: (g, st) => {
          const lift = st.hover && o.ok ? -2 : 0;
          const rec = o.id === 'upgrade' && o.ok && !opts[0].ok; // 회복이 막혔으면 강화를 권장(깜빡이는 테두리)
          if (rec) { g.fillStyle = C.yellow_3; g.globalAlpha = ctx.cycle.reduceFx ? 0.4 : 0.3 + 0.2 * Math.sin(t / 10); g.fillRect(CARD.xs[i] - 3, CARD.y + lift - 3, CARD.w + 6, CARD.h + 6); g.globalAlpha = 1; }
          drawPanel(g, o.id === 'heal' ? 'ui_frame_warm' : 'ui_frame_cool', CARD.xs[i], CARD.y + lift, CARD.w, CARD.h, { alpha: o.ok ? 1 : 0.6 });
          const sc = o.id === 'upgrade' ? 3 : 2;
          drawIcon(g, o.icon, CARD.xs[i] + 14, CARD.y + lift + 14 + (o.id === 'upgrade' ? 6 : 0), { scale: sc, recolor: o.ok ? undefined : 'mauve' });
          drawText(g, o.title, CARD.xs[i] + 56, CARD.y + lift + 12, { font: 'lg', color: o.ok ? o.color : C.mauve_1, shadow: true });
          drawKeywordText(g, o.line, CARD.xs[i] + 12, CARD.y + lift + 48, { font: 'md', color: o.ok ? C.white : C.mauve_1, shadow: true, maxWidth: CARD.w - 24 });
          if (rec) drawText(g, '추천', CARD.xs[i] + CARD.w - 12, CARD.y + lift + 12, { font: 'sm', align: 'right', color: C.yellow_4, shadow: true });
          if (st.focus || st.hover) { g.fillStyle = C.yellow_3; g.fillRect(CARD.xs[i] + 8, CARD.y + lift + CARD.h - 6, CARD.w - 16, 1); }
        },
      }));
      refreshHud();
      ctx.audio.playBgm('bgm_hub', { loop: true });
      coach = startCoach(ctx, 'rest', {
        cards: { x: CARD.xs[0], y: CARD.y, w: CARD.xs[1] + CARD.w - CARD.xs[0], h: CARD.h },
        hp: { x: 4, y: 0, w: 160, h: 18 },
      }, { gate: () => !result && !ui.hasModal() });
    },
    onResume(res) {
      refreshHud();
      const action = svc;
      svc = null;
      rl('resume', { svc: action, cancel: !res, hasInst: !!(res && res.inst), a: !!(res && res.a), b: !!(res && res.b), face: res && res.face ? res.face : null, result: !!result, screen: run() ? run().screen : null }, true);
      if (visit) { visit.resumed = true; if (!res) visit.canceled = true; }
      if (!action && res) warn('resume-no-svc', { result: !!result });
      if (!action || !res || result) return;
      const r = run();
      const card = r.pouch.cards.find((c) => c.inst === (res.inst || res.a));
      let out = null;
      if (action === 'upgrade') {
        const pv = upgradePreview(ctx.content, card, res.face);
        out = runAct(ctx, { type: 'restUpgrade', inst: res.inst, face: res.face });
        rl('act', { type: 'restUpgrade', ok: !!out, ev: out ? kinds(out.events) : null });
        if (out) finishRest(out, { kind: 'upgrade', face: res.face, view: pv.after, text: `${pv.from} ▸ ${pv.to}`, from: pv.from, parts: diffParts(pv.from, pv.to), diff: { [res.face]: { from: pv.from, to: pv.to, parts: diffParts(pv.from, pv.to) } } });
      } else {
        out = runAct(ctx, { type: 'restMerge', a: res.a, b: res.b });
        rl('act', { type: 'restMerge', ok: !!out, ev: out ? kinds(out.events) : null });
        if (out) {
          // 합성은 주머니에서 앞 순서 코인을 남기고 뒤 순서를 제거한다(a/b 의 순서와 무관) → 남은 코인은 coinMerged 이벤트의 inst.
          const keepInst = mergedKeepInst(out.events, out.run.pouch.cards, res.a, res.b);
          const merged = out.run.pouch.cards.find((c) => c.inst === keepInst);
          const view = merged ? ctx.content.coinView(merged) : (card ? ctx.content.coinView(card) : null);
          finishRest(out, { kind: 'merge', face: null, view, text: '양면 강화 · 앞면 +5%p · 잭팟 +3%p' });
        }
      }
    },
    update() {
      if (!ui) return;
      t++;
      if (coach) coach.update();
      hud.update();
      ui.update();
      if (flavor && typed < flavor.length) typed += 1.5;
      if (!ctx.cycle.reduceFx && t % 4 === 0 && embers.length < 16) embers.push({ x: 308 + rnd() * 24, y: 150 + rnd() * 20, vx: (rnd() - 0.5) * 0.5, vy: -0.4 - rnd() * 0.6, life: 40 + Math.floor(rnd() * 40), s: rnd() < 0.3 ? 2 : 1, c: [PAL[24], PAL[27], PAL[28]][Math.floor(rnd() * 3)] });
      for (const e of embers) { e.x += e.vx + Math.sin((t + e.life) / 9) * 0.2; e.y += e.vy; e.life--; }
      embers = embers.filter((e) => e.life > 0);
      if (result && !resultLogged && result.t === 0) { resultLogged = true; rl('result', { kind: result.kind }); }
      if (!result && cards.length && run() && run().screen !== 'rest') {
        if (++mismatchFrames === 30) warn('screen-mismatch', { screen: run().screen });
      } else mismatchFrames = 0;
      if (result) { if (!(cardHot && result.t >= 20)) result.t++; if (result.t >= 150) leave('timeout'); } // FX30: 결과 코인을 가리키는 동안은 자동으로 넘기지 않는다
      else if (run() && run().screen !== 'rest') { if (!safetyLogged) { safetyLogged = true; leave('safety'); } else routeRun(ctx, run()); }   // 안전망: 엔진은 이미 휴식을 끝냈는데 씬이 결과를 못 만든 경우 갇히지 않게
    },
    render(g) {
      if (!ui) return;
      drawBackground(g, 'bg_lounge', ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, dim: 0.35 });
      dimRect(g, 0, 0, 640, 360, 0.3);
      drawText(g, '휴식', 320, 42, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
      drawFire(g);
      if (!result) {
        drawText(g, flavor.slice(0, Math.floor(typed)), 320, 64, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true, maxWidth: 440 });
        drawText(g, '둘 중 하나만 고를 수 있어요', 320, 228, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      } else drawResult(g);
      hud.render(g);
      ui.render(g);
      hud.renderTray(g);
      if (coach) coach.render(g);
    },
    onInput(ev) {
      if (!ui) return;
      if (coach && coach.onInput(ev)) return;
      if (ev.type === 'pointermove' || ev.type === 'pointerdown') cardHot = !!(result && result.view && ev.pointerType !== 'touch' && ev.x >= 170 && ev.x < 228 && ev.y >= 216 && ev.y < 300);
      if (result && ev.type === 'pointerup' && isTouchLike(ev.pointerType) && !ev.afterLongPress && result.view && ev.x >= 170 && ev.x < 228 && ev.y >= 216 && ev.y < 300) { ui.onInput(ev); return; } // FX41: 결과 코인 카드를 탭하면 기본 툴팁(넘어가지 않는다)
      if (result && (ev.type === 'pointermove' || ev.type === 'pointerdown' || ev.type === 'longpress')) ui.onInput(ev); // FX30: 결과 코인 카드 툴팁(호버·길게 누르기)
      if (result) { if ((ev.type === 'pointerup' && !ev.afterLongPress) || (ev.type === 'keydown' && (ev.key === 'Enter' || ev.key === ' '))) { if (result.t > 20) leave('tap'); } return; }
      if (hud.onPointer(ev)) return;
      if (ev.type === 'keydown' && /^[1-3]$/.test(ev.key)) { const o = cards[Number(ev.key) - 1]; if (o && o.opt.ok) choose(o.opt.id); return; }
      ui.onInput(ev);
    },
    exit() { rl('exit', { result: !!result }); ui = null; coach = null; },
  };
}
