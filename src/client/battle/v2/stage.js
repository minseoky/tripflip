// 전장(Rules v2): 플레이어·적·보스 위성 배우, 적 머리 위 의도/체력/방어, 상태 아이콘 줄, 오라. 정렬은 layout.js(enemyLayout·PLAYER)를 따른다.
import { AlienActor } from '../../gfx/aliens.js';
import { drawAsset, drawIcon, assetInfo } from '../../gfx/sprites.js';
import { drawText, measureText, PAL, C } from '../../text.js';
import { enemyLayout, PLAYER, PLAYER_HP } from '../../layout.js';
import { statusListV2, isTimedStatusV2, statusIconV2, intentIconsV2, intentNumberV2, intentWordV2, intentChipParts } from './model.js';
import { drawBar, fillEllipse } from '../draw.js';

const FLOOR = 236;
const DEFAULT_BBOX = { x: 8, y: 6, w: 48, h: 52 };

export function createStage({ ctx, content, species, reduceFx }) {
  const sprite = species ? species.sprite : 'species_glim';
  const player = new AlienActor({ id: sprite, x: PLAYER.cx, y: FLOOR, scale: 2, seed: 5, reduceFx: reduceFx() });
  const units = new Map(); // instId → unit
  let t = 0;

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
    const u = { instId: e.instId, id: e.id, slot: e.slot, def, actor, sats, tx: 500, dying: false, gone: false, intentPop: 99, hpGhost: e.hp / e.maxHp, hpShown: e.hp, phaseFlash: 0, hot: [] };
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
        if (u.hpGhost > f) u.hpGhost = Math.max(f, u.hpGhost - 0.012);
        else u.hpGhost = f;
        if (u.hpShown > e.hp) u.hpShown = Math.max(e.hp, u.hpShown - Math.max(1, Math.ceil((u.hpShown - e.hp) / 5)));
        else if (u.hpShown < e.hp) u.hpShown = Math.min(e.hp, u.hpShown + Math.max(1, Math.ceil((e.hp - u.hpShown) / 5)));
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
  function drawAura(g, stage, cx, cy, flip = false) {
    if (stage < 1 || reduceFx()) return;
    const id = `fx_aura_trip${Math.min(3, stage)}`;
    drawAsset(g, id, cx, cy, { frame: Math.floor(t / 4) % 6, scale: 2, anchor: 'center', alpha: 0.85, flipH: flip });
  }

  function drawActors(g, disp, gaugeStage) {
    // 플레이어(오라는 트립 단계에 따라)
    drawAura(g, gaugeStage, PLAYER.cx, FLOOR - 64);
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

  /** 적 머리 위 의도·체력·방어, 발 아래 이름·상태. hot[] 에 툴팁 영역을 쌓는다. */
  function drawOverhead(g, disp, hot, { dim = false } = {}) {
    for (const u of units.values()) {
      if (u.dying || u.gone || u.actor.dead) continue;
      const e = disp.enemies.find((x) => x.instId === u.instId);
      if (!e || !e.alive) continue;
      const cx = Math.round(u.actor.x);
      const ty = Math.max(54, top(u));
      // 체력바 + 숫자
      const bw = 60;
      const by = ty - (u.def.size === 'boss' ? 14 : 10); // 보스는 모자·뿔 끝과 닿지 않게 4px 더 띄운다
      drawBar(g, 'hp', cx - (bw >> 1), by, bw, 9, e.hp / Math.max(1, e.maxHp), { ghost: u.hpGhost });
      drawText(g, `${Math.max(0, Math.round(u.hpShown))}/${e.maxHp}`, cx, by, { font: 'sm', align: 'center', color: C.white, outline: PAL[6] });
      if (e.block > 0) {
        const bx = cx - (bw >> 1) - 17;
        drawIcon(g, 'icon_intent_defend', bx, by - 4);
        drawText(g, `${e.block}`, bx + 8, by + 2, { font: 'sm', align: 'center', color: C.cyan_4, outline: PAL[6] });
      }
      hot.push({ x: cx - (bw >> 1) - 2, y: by - 6, w: bw + 4, h: 20, kind: 'enemy', id: e.instId });
      // 의도
      const view = e.view;
      const move = e.move ? u.def.moves[e.move] : null;
      const chip = intentChipParts(view);
      const bob = Math.round(Math.sin((t + u.actor.x) / 14));
      const pop = u.intentPop < 10 ? [-5, -3, -1, 1, 0, -1, 0, 0, 0, 0][u.intentPop] : 0;
      const iy = by - 22 + bob + pop;
      if (view && chip.length) {
        // FX24-5: 복합 행동은 구성요소마다 아이콘+숫자(요소가 하나면 한 단어 곁들임). 상시 표시 — 호버 없이도 모두 보인다
        const solo = chip.length === 1;
        const cells = chip.map((c) => { const nw = measureText(c.num, 'md'); const ww = solo ? measureText(c.word, 'sm') : 0; return { c, nw, ww, w: 16 + (solo ? 3 + ww : 0) + 2 + nw }; });
        const tw = cells.reduce((n, c) => n + c.w, 0) + (cells.length - 1) * 6;
        let nx = cx - (tw >> 1);
        const ix = nx;
        cells.forEach(({ c, nw, ww, w }, i) => {
          drawIcon(g, c.icon, nx, iy);
          let x = nx + 19;
          if (solo) { drawText(g, c.word, x, iy + 5, { font: 'sm', color: C.white, outline: PAL[0] }); x += ww + 3; }
          const heavy = c.icon === 'icon_intent_attack_heavy';
          drawText(g, c.num, x, iy + 2, { font: 'md', color: heavy ? C.orange_3 : C.yellow_4, outline: PAL[0] });
          nx += w + 6;
          void nw; void i;
        });
        hot.push({ x: ix - 3, y: iy - 4, w: tw + 6, h: 24, kind: 'intent', id: e.instId });
      } else if (view) {
        const ic = intentIconsV2(view, move);
        const num = intentNumberV2(view);
        const word = intentWordV2(view);
        const nw = num ? measureText(num, 'md') : 0;
        const ww = word ? measureText(word, 'sm') : 0;
        const tw = 16 + (word ? 3 + ww : 0) + (num ? 3 + nw : 0);
        const ix = cx - (tw >> 1);
        drawIcon(g, ic.main, ix, iy);
        if (ic.badge) drawIcon(g, ic.badge, ix + 9, iy - 5, { scale: 1 });
        let nx = ix + 19;
        if (word) { drawText(g, word, nx, iy + 5, { font: 'sm', color: C.white, outline: PAL[0] }); nx += ww + 3; }
        if (num) drawText(g, num, nx, iy + 2, { font: 'md', color: view.hidden ? C.mauve_2 : C.yellow_4, outline: PAL[0] });
        hot.push({ x: ix - 3, y: iy - 4, w: tw + 6, h: 24, kind: 'intent', id: e.instId });
      }
      // FX28: 단계 전환 표식 — 이미 전환(이번 턴 행동 없음)이거나 이번 정산으로 전환이 예상될 때. 깜박여서 눈에 띄되 칩은 가리지 않는다.
      if (view && (view.phaseSkip || e.shift)) {
        drawText(g, view.phaseSkip ? '전환! 이번 턴 쉬어요' : '전환 임박! 행동 건너뜀', cx, iy - 9, { font: 'sm', align: 'center', color: C.magenta_3, outline: PAL[0] });
      }
      // 이름·상태
      drawText(g, e.name, cx, FLOOR + 4, { font: 'sm', align: 'center', color: u.def.size === 'boss' ? C.yellow_3 : C.mauve_2, outline: PAL[0] });
      hot.push({ x: cx - 40, y: FLOOR + 2, w: 80, h: 13, kind: 'enemy', id: e.instId });
      drawStatusRow(g, e.statuses, cx, FLOOR + 17, `e:${e.instId}`, hot);
    }
    void dim;
  }

  function drawStatusRow(g, statuses, cx, y, owner, hot) {
    const list = statusListV2(statuses);
    if (!list.length) return;
    // FX29a: 아이콘 옆에 수치(지속형은 "n턴")를 상시 표시 — 강화는 연두, 약화는 마젠타 글자. 호버하면 효과·남은 턴 한 줄.
    const label = (s) => (isTimedStatusV2(s.key) ? `${s.n}턴` : `${s.n}`);
    const widths = list.map((s) => Math.max(21, 15 + measureText(label(s), 'sm') + 3));
    const total = widths.reduce((a, b) => a + b, 0) - 3;
    let x = cx - (total >> 1);
    list.forEach((s, i) => {
      drawIcon(g, statusIconV2(s.key), x, y);
      drawText(g, label(s), x + 15, y + 4, { font: 'sm', color: s.kind === 'buff' ? C.lime_3 : C.magenta_3, outline: PAL[0] });
      hot.push({ x: x - 1, y: y - 1, w: widths[i] - 2, h: 16, kind: 'status', status: s.key, n: s.n, owner });
      x += widths[i];
    });
  }

  /** 플레이어 체력바·방어도(머리 위: 적과 같은 규칙) 위치 — 팝업·튜토리얼 하이라이트가 같은 값을 쓴다. */
  function playerHpAnchor() {
    const ty = Math.max(PLAYER_HP.minTop, head('player').y);
    return { cx: PLAYER.cx + 4, by: ty - 10, w: 92 }; // v2: 왼쪽 열기 게이지 라벨(x<56)과 겹치지 않게 좁혀 오른쪽으로
  }

  function drawPlayerOverhead(g, disp, hot, hp = null) {
    const cx = PLAYER.cx;
    const p = disp.player;
    drawStatusRow(g, p.statuses, cx, FLOOR + 17, 'player', hot);
    hot.push({ x: cx - 40, y: 120, w: 80, h: 116, kind: 'player' });
    const { cx: hx, by, w } = playerHpAnchor();
    const shown = hp ? hp.shown : p.hp;
    const ghost = hp ? hp.ghost : p.hp / Math.max(1, p.maxHp);
    drawBar(g, 'hp', hx - (w >> 1), by, w, 9, shown / Math.max(1, p.maxHp), { ghost });
    drawText(g, `체력 ${Math.max(0, Math.round(shown))}/${p.maxHp}`, hx, by, { font: 'sm', align: 'center', color: C.white, outline: PAL[6] });
    hot.push({ x: hx - (w >> 1) - 2, y: by - 3, w: w + 4, h: 15, kind: 'hp' });
    if (p.block > 0) {
      const bx = hx + (w >> 1) + 3;
      drawIcon(g, 'icon_intent_defend', bx, by - 4);
      drawText(g, `${p.block}`, bx + 18, by - 1, { font: 'md', color: C.cyan_4, outline: PAL[0] });
      hot.push({ x: bx - 2, y: by - 6, w: 36, h: 20, kind: 'block' });
    }
  }

  return {
    player, units, sync, relayout, update, addUnit,
    center, head, feet, playerHpAnchor, drawActors, drawOverhead, drawPlayerOverhead,
    unit: (id) => units.get(id) || null,
    assetOk: (id) => assetInfo(id).loaded,
  };
}
