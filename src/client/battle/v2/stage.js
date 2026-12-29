// 전장(Rules v2): 플레이어·적·보스 위성 배우, 적 머리 위 의도/체력/방어, 상태 아이콘 줄, 오라. 정렬은 layout.js(enemyLayout·PLAYER)를 따른다.
import { AlienActor } from '../../gfx/aliens.js';
import { drawAsset, drawIcon, assetInfo } from '../../gfx/sprites.js';
import { drawText, measureText, PAL, C } from '../../text.js';
import { enemyLayout, PLAYER, PLAYER_HP } from '../../layout.js';
import { statusListV2, isTimedStatusV2, statusIconV2, intentIconsV2, intentNumberV2, intentWordV2, intentChipParts, foldIntentChip } from './model.js';
import { fillEllipse } from '../draw.js';
import { hpFill, blockBand, blockFrac, stepBand, hpBeatStep, HP_GHOST, BLOCK_BAND, BLOCK_CAP } from './hpbar_model.js';

const FLOOR = 236;
const DEFAULT_BBOX = { x: 8, y: 6, w: 48, h: 52 };

export function createStage({ ctx, content, species, reduceFx }) {
  const sprite = species ? species.sprite : 'species_glim';
  const player = new AlienActor({ id: sprite, x: PLAYER.cx, y: FLOOR, scale: 2, seed: 5, reduceFx: reduceFx() });
  const units = new Map(); // instId → unit
  let t = 0;
  let playerBlockShown = 0; // FX60: 방어도 띠 트윈(비율)

  function bboxOf(a) {
    const an = a.analysis;
    return an && an.bbox ? an.bbox : DEFAULT_BBOX;
  }

  function addUnit(e, { appear = false } = {}) {
    if (units.has(e.instId)) return units.get(e.instId);
    const def = content.getEnemy(e.id);
    const actor = new AlienActor({ id: def.art, x: 500, y: FLOOR, scale: 2, seed: e.slot * 3 + 2 + (e.instId.length), reduceFx: reduceFx() });
    const sats = [];
    if (def.size === 'boss' && def.satellites && !(def.party && def.party.length)) {
      def.satellites.forEach((s, i) => sats.push(new AlienActor({ id: s.art, x: i ? 596 : 404, y: 152, scale: 1, seed: 40 + i, floating: true, shadow: false, reduceFx: reduceFx(), sway: true })));
    }
    const u = { instId: e.instId, id: e.id, slot: e.slot, def, actor, sats, tx: 500, dying: false, gone: false, intentPop: 99, hpGhost: e.hp / e.maxHp, hpShown: e.hp, blockShown: blockFrac(e.block, e.maxHp), phaseFlash: 0, hot: [] };
    units.set(e.instId, u);
    if (appear) { actor.summon({}); u.appearing = true; }
    return u;
  }

  function sync(disp, { appear = false } = {}) {
    for (const e of disp.enemies) if (e.alive || units.has(e.instId)) addUnit(e, { appear });
    relayout(disp, true);
  }

  /** 살아 있는(죽는 중 제외) 적을 slot 순으로 enemyLayout 에 맞춰 목표 x 를 정한다. snap = 즉시 이동. */
  function relayout(disp, snap = false) {
    const live = disp.enemies.filter((e) => units.has(e.instId) && !units.get(e.instId).dying && !units.get(e.instId).gone).sort((a, b) => a.slot - b.slot);
    const lay = enemyLayout(live.map((e) => ({ slot: e.slot, size: units.get(e.instId).def.size })));
    live.forEach((e, i) => {
      const u = units.get(e.instId);
      u.tx = lay[i].cx;
      u.n = live.length;
      u.layout = lay[i];
      if (snap) { u.actor.setPos(u.tx, FLOOR); }
      if (u.sats.length && lay[i].sats.length) u.sats.forEach((s, k) => s.setPos(lay[i].sats[k].cx, lay[i].sats[k].cy + 32));
    });
  }

  function update(disp) {
    t++;
    player.setReduceFx(reduceFx());
    player.update();
    if (disp && disp.player) playerBlockShown = stepBand(playerBlockShown, blockFrac(disp.player.block, disp.player.maxHp), reduceFx());
    for (const u of units.values()) {
      const a = u.actor;
      a.setReduceFx(reduceFx());
      a.update();
      u.sats.forEach((s) => { s.setReduceFx(reduceFx()); s.update(); });
      if (!u.dying && a.x !== u.tx) {
        const d = u.tx - a.x;
        a.setPos(a.x + Math.sign(d) * Math.min(Math.abs(d), 5), FLOOR);
      }
      u.intentPop++;
      if (u.phaseFlash > 0) u.phaseFlash--;
      const e = disp.enemies.find((x) => x.instId === u.instId);
      if (e) {
        const f = e.hp / Math.max(1, e.maxHp);
        u.blockShown = stepBand(u.blockShown, blockFrac(e.block, e.maxHp), reduceFx());
        if (u.hpAnim) { // FX63: 전체 피해 묶음 — 같은 길이로 같이 줄어든다
          const r = hpBeatStep(u.hpAnim, e.hp, f);
          u.hpShown = r.shown; u.hpGhost = r.ghost;
          if (r.done) u.hpAnim = null;
        } else {
        if (u.hpGhost > f) u.hpGhost = Math.max(f, u.hpGhost - 0.012);
        else u.hpGhost = f;
        if (u.hpShown > e.hp) u.hpShown = Math.max(e.hp, u.hpShown - Math.max(1, Math.ceil((u.hpShown - e.hp) / 5)));
        else if (u.hpShown < e.hp) u.hpShown = Math.min(e.hp, u.hpShown + Math.max(1, Math.ceil((e.hp - u.hpShown) / 5)));
        }
      }
      if (u.gone) units.delete(u.instId);
    }
  }

  // ── 위치 질의 ──
  function top(u) {
    const bb = bboxOf(u.actor);
    return FLOOR - 128 + bb.y * 2;
  }
  function center(id) {
    if (id === 'player') return { x: PLAYER.cx, y: FLOOR - 64 };
    const u = units.get(id);
    if (!u) return { x: 500, y: FLOOR - 64 };
    const bb = bboxOf(u.actor);
    const pz = u.actor.pose; // 돌진·도약 중이면 효과(방어막·피격 링)가 몸을 따라간다
    return { x: Math.round(u.actor.x) + (pz ? pz.dx : 0), y: FLOOR - 128 + Math.round((bb.y + bb.h / 2) * 2) + (pz ? pz.dy : 0) };
  }
  function head(id) {
    if (id === 'player') {
      const bb = bboxOf(player);
      return { x: PLAYER.cx, y: FLOOR - 128 + bb.y * 2 };
    }
    const u = units.get(id);
    return u ? { x: Math.round(u.actor.x), y: top(u) } : { x: 500, y: 100 };
  }
  const feet = (id) => (id === 'player' ? { x: PLAYER.cx, y: FLOOR } : { x: Math.round((units.get(id) || { actor: { x: 500 } }).actor.x), y: FLOOR });

  // ── 그리기 ──
  // 열기 오라(UIQ1): 몸 전체를 덮으면 체력 막대·얼굴이 가려지므로 허리 아래(발밑 띠)만, 단계색 발밑 고리는 열기 1 이상에서.
  function drawAura(g, stage, cx, cy, { flip = false, low = false } = {}) {
    if (stage < 1 || reduceFx()) return;
    const id = `fx_aura_trip${Math.min(3, stage)}`;
    if (low) { g.save(); g.beginPath(); g.rect(cx - 70, FLOOR - 36, 140, 44); g.clip(); }
    drawAsset(g, id, cx, cy, { frame: Math.floor(t / 4) % 6, scale: 2, anchor: 'center', alpha: low ? 0.7 : 0.85, flipH: flip });
    if (low) g.restore();
  }

  const RING = [PAL[29], PAL[13], PAL[27], PAL[9]]; // 열기 단계 0~3 → 발밑 고리 색
  function drawFeetRing(g, stage, cx) {
    if (stage < 1) return;
    g.fillStyle = RING[Math.min(3, stage)];
    g.globalAlpha = 0.9;
    const rx = 30;
    const ry = 6;
    const edge = (j) => Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / ((ry + 0.5) * (ry + 0.5)))));
    for (let j = -ry; j <= ry; j++) {
      const half = edge(j);
      const inner = j === -ry || j === ry ? -1 : edge(Math.abs(j) + 1);
      const w = inner < 0 ? half * 2 + 1 : Math.max(1, half - inner + 1);
      if (inner < 0) g.fillRect(cx - half, FLOOR + 1 + j, w, 1);
      else { g.fillRect(cx - half, FLOOR + 1 + j, w, 1); g.fillRect(cx + half - w + 1, FLOOR + 1 + j, w, 1); }
    }
    g.globalAlpha = 1;
  }

  function drawActors(g, disp, gaugeStage) {
    // 플레이어(오라는 열기 단계에 따라, 발밑 고리는 단계색)
    drawFeetRing(g, gaugeStage, PLAYER.cx);
    drawAura(g, gaugeStage >= 2 ? gaugeStage : 0, PLAYER.cx, FLOOR - 64, { low: true });
    player.draw(g);
    const list = [...units.values()].sort((a, b) => a.actor.x - b.actor.x);
    for (const u of list) {
      const e = disp.enemies.find((x) => x.instId === u.instId);
      if (u.def.size === 'boss' && e && e.phase >= 1 && !u.dying) drawAura(g, Math.min(3, e.phase), Math.round(u.actor.x), FLOOR - 64);
      u.sats.forEach((s) => s.draw(g));
      u.actor.draw(g);
      if (u.phaseFlash > 0 && !reduceFx()) {
        g.globalAlpha = u.phaseFlash / 20 * 0.5;
        fillEllipse(g, Math.round(u.actor.x), FLOOR - 64, 40, 56, PAL[19]);
        g.globalAlpha = 1;
      }
    }
  }

  /** 둥근(모서리 1px 깎은) 불투명 바탕. */
  function roundBox(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x + 1, y, w - 2, h);
    g.fillRect(x, y + 1, w, h - 2);
  }

  /** HUD 뒤판(불투명 void 0.9). */
  function plate(g, x, y, w, h) {
    g.globalAlpha = 0.9;
    g.fillStyle = PAL[0];
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
  }

  /** 체력 막대: void 외곽 1px + indigo 바닥 + 채움 + 잔상(ghost) + 채움 끝 밝은 눈금(색에 기대지 않는 끝 표시). */
  function hpBar(g, x, y, w, h, frac, ghost, fill, danger = false) {
    g.fillStyle = PAL[0];
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle = PAL[2];
    g.fillRect(x, y, w, h);
    const f = Math.max(0, Math.min(1, frac));
    const gf = ghost == null ? 0 : Math.max(0, Math.min(1, ghost));
    const fw = Math.round(w * f);
    const gw = Math.round(w * gf);
    if (gw > fw) { g.fillStyle = PAL[HP_GHOST]; g.fillRect(x + fw, y, gw - fw, h); }
    if (fw > 0) {
      g.fillStyle = fill;
      g.fillRect(x, y, fw, h);
      g.fillStyle = PAL[31];
      g.globalAlpha = 0.28;
      g.fillRect(x, y, fw, 1);
      g.globalAlpha = 1;
      if (f < 1) { g.fillStyle = PAL[31]; const tw = danger && fw > 1 ? 2 : 1; g.fillRect(x + fw - tw, y, tw, h); } // 위험(≤30%)은 끝 눈금을 굵게 — 색에 기대지 않는 표시
    }
  }

  /** FX60: 방어도 띠 — 막대 바로 아래 2px, 길이 = 체력 대비 비율(shown 은 트윈 중인 비율). 최대 체력 이상이면 꽉 차고 끝에 밝은 넘침 눈금. */
  function blockBandDraw(g, x, y, w, h, shownFrac, block, maxHp) {
    const { over } = blockBand(block, maxHp, w);
    const len = Math.round(w * Math.max(0, Math.min(1, shownFrac)));
    if (len <= 0) return;
    g.fillStyle = PAL[0];
    g.fillRect(x - 1, y + h, len + 2, 4);
    g.fillStyle = PAL[BLOCK_BAND];
    g.fillRect(x, y + h + 1, len, 2);
    if (over && len >= w) { g.fillStyle = PAL[BLOCK_CAP]; g.fillRect(x + w - 3, y + h + 1, 3, 2); }
  }

  const INTENT_COLOR = (icon) => (/attack/.test(icon) ? C.orange_3 : /defend/.test(icon) ? C.cyan_3 : /buff|heal/.test(icon) ? C.lime_3 : /summon/.test(icon) ? C.yellow_3 : /debuff|hex|jinx|tilt|heat|stun|vibe/.test(icon) ? C.orange_4 : C.yellow_4);
  const WORDLESS = /attack|defend/; // 아이콘만으로 뜻이 서는 의도는 한 단어를 붙이지 않는다

  /** 적 머리 위 의도·체력·방어, 발 아래 이름(2마리 이상이거나 가리킬 때만)·상태. hot[] 에 툴팁 영역을 쌓는다. */
  function drawOverhead(g, disp, hot, { dim = false, hoverId = null } = {}) {
    const aliveN = disp.enemies.filter((x) => x.alive).length;
    for (const u of units.values()) {
      if (u.dying || u.gone || u.actor.dead) continue;
      const e = disp.enemies.find((x) => x.instId === u.instId);
      if (!e || !e.alive) continue;
      const cx = Math.round(u.actor.x);
      const ty = Math.max(54, top(u));
      const boss = u.def.size === 'boss';
      // 체력 막대(적: 짧고 낮게, 채움 orange_3 · 30% 이하 orange_2 + 굵은 끝 눈금) + 숫자 + 방어도 띠
      const solo = aliveN === 1;
      const bw = boss && solo ? 96 : aliveN >= 3 ? 48 : 56; // 셋이 나란히 서면(보스 합창단) 이웃 막대와 안 닿게 좁힌다
      const bh = boss && solo ? 6 : 5;
      const by = ty - (boss ? 14 : 10); // 보스는 모자·뿔 끝과 닿지 않게 4px 더 띄운다
      const frac = e.hp / Math.max(1, e.maxHp);
      const hpTxt = `${Math.max(0, Math.round(u.hpShown))}/${e.maxHp}`;
      // UIQ7: 오른쪽 끝 적(합창단 셋째 등)은 숫자가 화면 밖으로 잘린다 → 막대·숫자를 넘친 만큼 통째로 왼쪽으로 민다
      const sx = Math.max(0, cx + (bw >> 1) + 3 + measureText(hpTxt, 'sm') - 636);
      const fillE = hpFill('enemy', frac);
      hpBar(g, cx - (bw >> 1) - sx, by, bw, bh, frac, u.hpGhost, PAL[fillE.idx], fillE.danger);
      blockBandDraw(g, cx - (bw >> 1) - sx, by, bw, bh, u.blockShown, e.block, e.maxHp);
      if (boss && solo) for (const q of [0.25, 0.5, 0.75]) { g.fillStyle = PAL[0]; g.fillRect(cx - (bw >> 1) - sx + Math.round(bw * q), by, 1, bh); } // 보스 눈금
      drawText(g, hpTxt, cx + (bw >> 1) + 3 - sx, by - 2, { font: 'sm', color: C.white, outline: PAL[0] });
      if (e.block > 0) {
        // FX60: 숫자는 막대 왼쪽 끝에서 2px 띄워 오른쪽 맞춤(두 자리 이상이 막대·방어도 띠를 덮지 않게), 색은 띠와 같은 cyan_3
        const bnw = measureText(`${e.block}`, 'sm');
        const ico = aliveN < 3; // 셋이 나란히 서면(48폭) 이웃 체력 숫자와 닿지 않게 방패 아이콘은 빼고 숫자만(색·띠가 방어도임을 말한다)
        const bx = cx - (bw >> 1) - sx - (ico ? 3 : 2) - bnw - (ico ? 17 : 0);
        if (ico) drawIcon(g, 'icon_intent_defend', bx, by - 6);
        drawText(g, `${e.block}`, bx + (ico ? 17 : 0), by - 2, { font: 'sm', color: C.cyan_3, outline: PAL[0] });
      }
      hot.push({ x: cx - (bw >> 1) - 2, y: by - 6, w: bw + 4, h: 18, kind: 'enemy', id: e.instId });
      // 의도(둥근 indigo 바탕 + 아이콘 16 + lg 숫자)
      const view = e.view;
      const move = e.move ? u.def.moves[e.move] : null;
      const chip = intentChipParts(view);
      const bob = Math.round(Math.sin((t + u.actor.x) / 14));
      const pop = u.intentPop < 10 ? [-5, -3, -1, 1, 0, -1, 0, 0, 0, 0][u.intentPop] : 0;
      const iy = by - 26 + bob + pop;
      if (view && chip.length) {
        // FX24-5: 복합 행동은 구성요소마다 아이콘+숫자. 상시 표시 — 호버 없이도 모두 보인다
        const solo = chip.length === 1;
        const cellW = (c) => 16 + 3 + measureText(c.num, 'lg');
        const shown = foldIntentChip(chip, (c) => (c.fold ? measureText(c.num, 'sm') : cellW(c)), 90);
        const cells = shown.map((c) => { if (c.fold) { const fw = measureText(c.num, 'sm'); return { c, word: '', nw: fw, ww: 0, w: fw }; } const word = solo && !WORDLESS.test(c.icon) ? c.word : ''; const nw = measureText(c.num, 'lg'); const ww = word ? measureText(word, 'sm') : 0; return { c, word, nw, ww, w: 16 + (word ? 3 + ww : 0) + 3 + nw }; });
        const tw = cells.reduce((n, c) => n + c.w, 0) + (cells.length - 1) * 8;
        let nx = cx - (tw >> 1);
        const ix = nx;
        roundBox(g, ix - 4, iy - 3, tw + 8, 22, PAL[2]);
        cells.forEach(({ c, word, ww, w }) => {
          if (c.fold) { drawText(g, c.num, nx, iy + 5, { font: 'sm', color: C.mauve_2 }); nx += w + 8; return; }
          drawIcon(g, c.icon, nx, iy);
          let x = nx + 19;
          if (word) { drawText(g, word, x, iy + 5, { font: 'sm', color: C.mauve_2 }); x += ww + 3; }
          drawText(g, c.num, x, iy, { font: 'lg', color: INTENT_COLOR(c.icon) });
          nx += w + 8;
        });
        hot.push({ x: ix - 4, y: iy - 4, w: tw + 8, h: 24, kind: 'intent', id: e.instId });
      } else if (view) {
        const ic = intentIconsV2(view, move);
        const num = intentNumberV2(view);
        const word = intentWordV2(view);
        const nw = num ? measureText(num, 'lg') : 0;
        const ww = word ? measureText(word, 'sm') : 0;
        const tw = 16 + (word ? 3 + ww : 0) + (num ? 3 + nw : 0);
        const ix = cx - (tw >> 1);
        roundBox(g, ix - 4, iy - 3, tw + 8, 22, PAL[2]);
        drawIcon(g, ic.main, ix, iy);
        if (ic.badge) drawIcon(g, ic.badge, ix + 9, iy - 5, { scale: 1 });
        let nx = ix + 19;
        if (word) { drawText(g, word, nx, iy + 5, { font: 'sm', color: C.mauve_2 }); nx += ww + 3; }
        if (num) drawText(g, num, nx, iy, { font: 'lg', color: view.hidden ? C.mauve_2 : INTENT_COLOR(ic.main) });
        hot.push({ x: ix - 4, y: iy - 4, w: tw + 8, h: 24, kind: 'intent', id: e.instId });
      }
      // FX28: 단계 전환 표식 — 이미 전환(이번 턴 행동 없음)이거나 이번 정산으로 전환이 예상될 때. 깜박여서 눈에 띄되 칩은 가리지 않는다.
      if (view && (view.phaseSkip || e.shift)) {
        drawText(g, view.phaseSkip ? '전환! 이번 턴 쉬어요' : '전환 임박! 행동 건너뜀', cx, iy - 11, { font: 'sm', align: 'center', color: C.magenta_3, outline: PAL[0] });
      }
      // 이름: 2마리 이상이거나 가리킬 때만(보스는 입장 타이틀로 충분)
      if (aliveN >= 2 || hoverId === e.instId) drawText(g, e.name, cx, FLOOR + 4, { font: 'sm', align: 'center', color: boss ? C.yellow_3 : C.mauve_1, outline: PAL[0] });
      hot.push({ x: cx - 40, y: FLOOR + 2, w: 80, h: 13, kind: 'enemy', id: e.instId });
      drawStatusRow(g, e.statuses, cx, FLOOR + 17, `e:${e.instId}`, hot);
    }
    void dim;
  }

  /** 상태 알약(UIQ1 §8): indigo 바탕 + 아이콘 12 + 수치(지속형은 "n턴"). 버프 = 위쪽 ▲ 눈금 + 라임, 디버프 = 아래쪽 ▼ 눈금 + 주황 — 모양으로도 구분. left 면 cx 가 왼쪽 시작점. */
  function drawStatusRow(g, statuses, cx, y, owner, hot, { left = false } = {}) {
    const list = statusListV2(statuses);
    if (!list.length) return;
    const label = (s) => (isTimedStatusV2(s.key) ? `${s.n}턴` : `${s.n}`);
    const widths = list.map((s) => 16 + measureText(label(s), 'sm') + 5);
    const total = widths.reduce((a, b) => a + b + 3, 0) - 3;
    let x = left ? cx : cx - (total >> 1);
    list.forEach((s, i) => {
      const w = widths[i];
      const buff = s.kind === 'buff';
      roundBox(g, x, y, w, 14, PAL[2]);
      drawIcon(g, statusIconV2(s.key), x + 2, y + 1);
      drawText(g, label(s), x + 16, y + 2, { font: 'sm', color: buff ? C.lime_3 : C.orange_4 });
      g.fillStyle = buff ? PAL[17] : PAL[25]; // ▲ / ▼ 눈금
      const mx = x + (w >> 1);
      if (buff) { g.fillRect(mx - 1, y - 1, 3, 1); g.fillRect(mx, y - 2, 1, 1); } else { g.fillRect(mx - 1, y + 14, 3, 1); g.fillRect(mx, y + 15, 1, 1); }
      hot.push({ x: x - 1, y: y - 2, w: w + 2, h: 18, kind: 'status', status: s.key, n: s.n, owner });
      x += w + 3;
    });
  }

  /** 플레이어 체력 막대(머리 위, 폭 112)·숫자(막대 위 줄)·방어도(숫자 줄 오른쪽) 위치 — 팝업·튜토리얼 하이라이트가 같은 값을 쓴다. */
  function playerHpAnchor() {
    const ty = Math.max(PLAYER_HP.minTop, head('player').y);
    return { cx: PLAYER.cx, by: ty - 10, w: PLAYER_HP.w };
  }

  function drawPlayerOverhead(g, disp, hot, hp = null) {
    const cx = PLAYER.cx;
    const p = disp.player;
    drawStatusRow(g, p.statuses, 8, FLOOR + 20, 'player', hot, { left: true });
    hot.push({ x: cx - 40, y: 120, w: 80, h: 116, kind: 'player' });
    const { cx: hx, by, w } = playerHpAnchor();
    const shown = hp ? hp.shown : p.hp;
    const ghost = hp ? hp.ghost : p.hp / Math.max(1, p.maxHp);
    const frac = shown / Math.max(1, p.maxHp);
    const x0 = hx - (w >> 1);
    // 숫자 줄(막대 위): 흰 lg 수치 + 라벨, 오른쪽에 방어도. 뒤판은 불투명이라 오라·배경에 안 묻힌다.
    const num = `${Math.max(0, Math.round(shown))}/${p.maxHp}`;
    const nw = measureText(num, 'lg');
    plate(g, x0 - 3, by - 21, w + 6, 32);
    drawText(g, num, x0, by - 19, { font: 'lg', color: C.white });
    drawText(g, '체력', x0 + nw + 5, by - 12, { font: 'sm', color: C.mauve_2 });
    const fillP = hpFill('player', frac);
    hpBar(g, x0, by, w, 8, frac, ghost, PAL[fillP.idx], fillP.danger);
    blockBandDraw(g, x0, by, w, 8, playerBlockShown, p.block, p.maxHp);
    hot.push({ x: x0 - 2, y: by - 21, w: w + 4, h: 32, kind: 'hp' });
    if (p.block > 0) {
      const bw = 16 + 3 + measureText(`${p.block}`, 'lg');
      const bx = x0 + w - bw;
      drawIcon(g, 'icon_intent_defend', bx, by - 20);
      drawText(g, `${p.block}`, bx + 19, by - 19, { font: 'lg', color: C.cyan_3 });
      hot.push({ x: bx - 2, y: by - 22, w: bw + 4, h: 20, kind: 'block' });
    }
  }

  /** FX63: 묶음 비트 — ids 의 체력 막대(숫자·잔상)를 같은 틱에 출발·같은 dur 틱에 도착시킨다. dur 0 이면 즉시(disp = 목표 체력의 출처). */
  function hpBeat(ids, dur, disp) {
    for (const id of ids) {
      const u = units.get(id);
      const e = disp.enemies.find((x) => x.instId === id);
      if (!u || !e) continue;
      if (dur <= 0) { u.hpAnim = null; u.hpShown = e.hp; u.hpGhost = e.hp / Math.max(1, e.maxHp); continue; }
      u.hpAnim = { t: 0, dur, shown: u.hpShown, ghost: u.hpGhost };
    }
  }

  return {
    player, units, sync, hpBeat, relayout, update, addUnit,
    center, head, feet, playerHpAnchor, drawActors, drawOverhead, drawPlayerOverhead,
    unit: (id) => units.get(id) || null,
    assetOk: (id) => assetInfo(id).loaded,
  };
}
