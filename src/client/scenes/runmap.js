// 노드 맵(SCR_run_map): 막 배경(사이클링) · 층 노드 그래프(흐르는 점선·펄스·호버) · 말 이동 연출 · 선택지 목록 · 막 도입 배너.
import { plainVibe } from '../plain_v2.js';
import { drawBackground, drawAsset, drawPanel, drawIcon } from '../gfx/sprites.js';
import { createUi } from '../gfx/widgets.js';
import { drawText, drawTextScaled, measureText, wrapText, clampText, C, PAL } from '../text.js';
import { enemyDisplayHp, hasDoseHpAdjust } from '../enemyhp.js';
import { reachable } from '../../shared/runmap.js';
import { actNote, actIntroLines, wrapWords } from '../story.js';
import { createRunHud, HUD_H } from '../runscreens/hud.js';
import { runAct, routeRun, guardScreen } from '../runscreens/flow.js';
import { dimRect } from '../runscreens/cards.js';
import { installDebugHooks } from '../runscreens/debug.js';
import { startCoach } from '../tutorial/run_coach.js';
import { drawKeywordText, keywordPanelTip, hasKeywords } from '../keywords/draw.js';
import { frameFor, mapBgFor } from '../gfx/actpalette.js';
import { ladderModel, drawLadder } from '../runscreens/progress.js';
import { NODE_INFO, nodeState, nodeIconId, placeMap, edgeList, lineDots, hopPoint, nodeLines, previewRoute, reachPreview } from '../runscreens/model.js';

const MOVE_TICKS = 26;
const INTRO_TICKS = 300; // 막 전환 문구 2줄 + 하우스 쪽지(탭으로 건너뜀)
const LEGEND = ['combat', 'elite', 'event', 'shop', 'rest', 'boss'];

const TOKEN_DX = -30; // 말은 현재 노드 옆에 선다(위에 서면 다음 노드를 가려 어느 쪽이 다음 길인지 안 보였다 — DY-03)

export function createRunMapScene(ctx) {
  let ui = null;
  let hud = null;
  let t = 0;
  let place = null;
  let reach = [];
  let move = null;
  let hoverId = null;
  let lastPtr = null; // FX52: 막 소개(입력 차단) 중 마지막 포인터 위치
  let introT = -1;
  let params = {};
  let listButtons = [];
  let lastIntro = null;
  let coach = null;

  const run = () => ctx.state.run;
  const r0act = () => run().act;
  /** 길 표시 범례는 첫 방문(1막 두 번째 층까지)에만 펼친다. */
  const legendOpen = () => run().act === 1 && run().visitedNodes.length < 2;
  const species = () => ctx.content.getSpecies(run().speciesId);
  const act = () => ctx.content.getAct(run().act);
  const nodeById = (id) => run().map.nodes.find((n) => n.id === id);

  function rebuild() {
    const r = run();
    place = placeMap(r.map);
    reach = reachable(r.map, r.nodeId);
    ladderKey = '';
    for (const b of listButtons) b.hidden = true;
    reach.forEach((id, i) => {
      const n = nodeById(id);
      let b = listButtons[i];
      if (!b) { b = ui.button({ x: 448, y: 66 + i * 40, w: 184, h: 34, label: '', font: 'md', onClick: (w) => startMove(w.nodeId) }); listButtons[i] = b; }
      b.nodeId = id;
      b.hidden = false;
      b.label = NODE_INFO[n.type].label;
      b.icon = nodeIconId(n.type, 'available');
      b.y = 66 + i * 40;
      b.hit = { x: b.x, y: b.y - 2, w: b.w, h: 40 };
    });
    hud.refresh((u) => {
      const boss = ctx.content.getEnemy(run().map.bossId);
      if (boss.vibe && hasKeywords([plainVibe(boss.vibe.text)])) u.tipRegion({ x: 8, y: 110, w: 184, h: 104 }, keywordPanelTip([plainVibe(boss.vibe.text)]), 'boss_vibe');
      if (!legendOpen()) LEGEND.forEach((k, i) => u.tipRegion({ x: 12 + i * 28, y: 238, w: 28, h: 26 }, NODE_INFO[k].label, `legend_${k}`));
      reach.forEach((id) => {
        const p = place.pos[id];
        u.tipRegion({ x: p.x - 20, y: p.y - 20, w: 40, h: 40 }, nodeLines(ctx.content, nodeById(id)), `node_${id}`);
      });
    });
  }

  function giveUp() {
    if (move || introT >= 0 || ui.hasModal()) return;
    ui.modal({
      title: '런을 포기할까요?',
      body: '이번 런이 여기서 끝나고 결과 화면으로 가요. 점수는 보이지만 최고 기록에는 들어가지 않아요.',
      buttons: [
        { label: '포기', variant: 'danger', onClick: () => { const res = runAct(ctx, { type: 'abandon' }); if (res) routeRun(ctx, res.run); } },
        { label: '취소' },
      ],
    });
  }

  function startMove(id) {
    if (move || introT >= 0) return;
    if (!reach.includes(id)) return;
    const r = run();
    const from = r.nodeId ? place.pos[r.nodeId] : place.start;
    move = { id, from: { ...from }, to: { ...place.pos[id] }, t: 0 };
    ctx.audio.playSfx('sfx_node_select');
    for (const b of listButtons) b.disabled = true;
  }

  function arrive() {
    const m = move;
    ctx.fx.burst('spark', m.to.x, m.to.y, { count: 8 });
    const res = runAct(ctx, { type: 'selectNode', node: m.id });
    move = null;
    for (const b of listButtons) b.disabled = false;
    if (!res) { rebuild(); return; }
    routeRun(ctx, res.run);
  }

  function nodeAt(x, y) {
    let best = null;
    let bd = 22 * 22;
    for (const n of run().map.nodes) {
      const p = place.pos[n.id];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = n.id; }
    }
    return best;
  }

  /** 지도 진행 모델(층 사다리). 장면 상태가 바뀔 때만 다시 만든다. */
  let ladderKey = '';
  let ladderCache = null;
  function ladder() {
    const r = run();
    const key = `${r.act}|${r.nodeId}|${r.visitedNodes.length}`;
    if (key !== ladderKey) { ladderKey = key; ladderCache = ladderModel(r.map, place.pos, r.nodeId, r.visitedNodes); }
    return ladderCache;
  }

  /** 지금 층 띠(옅은 노란 띠) + 오른쪽 층 사다리: 올라온 층·남은 층이 한눈에 보인다. */
  function drawProgress(g) {
    const m = ladder();
    const cur = m.rows.find((q) => q.state === 'current');
    if (cur) {
      g.fillStyle = C.yellow_3;
      g.globalAlpha = 0.07;
      g.fillRect(200, cur.y - 14, 236, 28);
      g.globalAlpha = 0.22;
      g.fillRect(200, cur.y - 14, 236, 1);
      g.fillRect(200, cur.y + 13, 236, 1);
      g.globalAlpha = 1;
    }
    drawLadder(g, m, { t, reduceFx: ctx.cycle.reduceFx, startY: Math.round(place.start.y) });
  }

  /** FX29b: 가리키는 노드의 경로 미리보기(지금 자리 → 그 노드 → 보스). 호버가 없으면 null. */
  let routeKey = '';
  let routeCache = null;
  function focusRoute() {
    const r = run();
    if (!hoverId || move || !nodeById(hoverId)) return null;
    const key = `${r.nodeId}|${hoverId}`;
    if (key !== routeKey) { routeKey = key; routeCache = previewRoute(r.map, r.nodeId, hoverId); }
    return routeCache;
  }

  function drawEdges(g) {
    const r = run();
    const phase = ctx.cycle.reduceFx ? 0 : Math.floor(t / 3);
    const route = focusRoute();
    for (const e of edgeList(r.map)) {
      const a = e.a ? place.pos[e.a] : place.start;
      const b = place.pos[e.b];
      const aDone = e.a ? (r.visitedNodes.includes(e.a)) : r.visitedNodes.length > 0;
      const bDone = r.visitedNodes.includes(e.b);
      const live = reach.includes(e.b) && (e.a ? r.nodeId === e.a : r.nodeId === null);
      const taken = aDone && bDone;
      if (route) {
        if (route.edges.has(`${e.a ?? 'start'}>${e.b}`)) { // 미리보기 길: 굵고 밝은 점(보스까지)
          g.fillStyle = C.cyan_3;
          for (const d of lineDots(a, b, phase, 4)) g.fillRect(d.x - 1, d.y - 1, 3, 3);
          g.fillStyle = C.white;
          for (const d of lineDots(a, b, phase + 2, 8)) g.fillRect(d.x, d.y, 1, 1);
          continue;
        }
        g.globalAlpha = live ? 0.55 : 0.3; // 나머지 연결선은 흐리게(지금 갈 수 있는 길은 덜 흐리게)
      }
      if (taken) {
        g.fillStyle = C.lime_3;
        g.globalAlpha = 0.5; // 지나온 길은 흐리게(지금 갈 길이 더 눈에 띈다)
        for (const d of lineDots(a, b, 0, 3)) g.fillRect(d.x - 1, d.y - 1, 2, 2);
        g.globalAlpha = 1;
      } else if (live) {
        for (const d of lineDots(a, b, phase, 6)) {
          g.fillStyle = (Math.floor(d.u * 10) + phase) % 3 === 0 ? C.yellow_4 : C.yellow_3;
          g.fillRect(d.x - 1, d.y - 1, 2, 2);
        }
      } else {
        g.fillStyle = C.mauve_2; // UIQ4: 가지 않은 길은 mauve_2(선택 경로만 cyan_3)
        g.globalAlpha = route ? 0.3 : 0.7;
        for (const d of lineDots(a, b, 0, 5)) g.fillRect(d.x, d.y, 1, 1);
        g.globalAlpha = 1;
      }
      g.globalAlpha = 1;
    }
  }

  function drawNodes(g) {
    const r = run();
    const route = focusRoute();
    for (const n of r.map.nodes) {
      const p = place.pos[n.id];
      const st = nodeState(r, n, reach);
      const boss = n.type === 'boss';
      const hot = hoverId === n.id;
      const dimNode = route && !route.nodes.has(n.id) && st !== 'available' && st !== 'current'; // 미리보기 길 밖의 노드는 흐리게
      const dm = dimNode ? 0.4 : 1;
      if (st === 'available') {
        const pulse = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 7) * 1.5);
        const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 11 + p.x) * 1);
        drawAsset(g, 'ui_slot_node', p.x - 12 - (boss ? 12 : 0), p.y - 12 - (boss ? 12 : 0) + bob, { frame: hot ? 1 : 0, scale: boss ? 2 : 1 });
        const sc = boss || hot ? 2 : 1;
        drawAsset(g, nodeIconId(n.type, 'available'), p.x, p.y + bob, { anchor: 'center', scale: sc });
        if (pulse) {
          g.fillStyle = C.yellow_3;
          const rr = 14 + pulse + (hot ? 4 : 0);
          g.globalAlpha = 0.5;
          g.fillRect(p.x - rr, p.y - 1 + bob, 2, 2);
          g.fillRect(p.x + rr - 1, p.y - 1 + bob, 2, 2);
          g.fillRect(p.x - 1, p.y - rr + bob, 2, 2);
          g.fillRect(p.x - 1, p.y + rr - 1 + bob, 2, 2);
          g.globalAlpha = 1;
        }
      } else if (st === 'current') {
        drawAsset(g, nodeIconId(n.type, 'current'), p.x, p.y, { anchor: 'center', scale: 2 });
      } else if (st === 'locked') {
        // HW-06: 앞으로 3층까지는 종류를 알아볼 수 있게 제 색으로, 더 먼 층은 흐리게(회색 실루엣 X)
        const near = n.row - (r.nodeId ? nodeById(r.nodeId).row : 0) <= 3;
        drawAsset(g, nodeIconId(n.type, 'available'), p.x, p.y, { anchor: 'center', scale: boss ? 2 : 1, alpha: (near ? 0.95 : 0.5) * dm });
      } else {
        drawAsset(g, nodeIconId(n.type, st), p.x, p.y, { anchor: 'center', scale: boss ? 2 : 1, alpha: (st === 'done' ? 0.6 : 1) * dm });
      }
    }
  }

  function drawToken(g) {
    const r = run();
    let p;
    let hopY = 0;
    if (move) {
      const u = Math.min(1, move.t / MOVE_TICKS);
      p = hopPoint(r.nodeId ? { x: move.from.x + TOKEN_DX, y: move.from.y } : move.from, move.to, u, 14);
    } else {
      const base = r.nodeId ? place.pos[r.nodeId] : place.start;
      p = { x: base.x + (r.nodeId ? TOKEN_DX : 0), y: base.y };
      hopY = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 20) * 1.5);
    }
    const sp = species();
    const x = p.x;
    const tokenY = p.y;
    // 그림자
    g.fillStyle = PAL[0];
    g.globalAlpha = 0.5;
    g.fillRect(x - 8, p.y + 12, 16, 2);
    g.globalAlpha = 1;
    drawAsset(g, sp.sprite, x, tokenY + 12 + hopY, { anchor: 'bottom', w: 32, h: 32, rim: true, flipH: move ? move.to.x < move.from.x : false });
  }

  function drawLeftPanel(g) {
    const r = run();
    const a = act();
    const fr = frameFor(r.act, 'normal'); // UIQ4: 막 프레임(1막 보라 유지·2막 금·3막 시안·최종 금테)
    drawPanel(g, fr, 8, 38, 184, 66, { alpha: 0.92 });
    drawText(g, r.act === 4 ? '최종막' : `${r.act}막`, 18, 46, { font: 'lg', color: C.yellow_3, shadow: true });
    const ld = ladder();
    drawText(g, `${ld.current}/${ld.total}층${ld.remaining ? ` · 남은 ${ld.remaining}층` : ''}`, 184, 50, { font: 'sm', align: 'right', color: C.yellow_3, shadow: true });
    drawText(g, a.title, 18, 66, { font: 'md', color: C.white, shadow: true });
    if (a.subtitle) drawText(g, clampText(a.subtitle, 168, 'sm', 2), 18, 82, { font: 'sm', color: C.mauve_2, shadow: true, lineHeight: 10 }); // TXT3: 부제는 선택 필드(1막은 삭제)
    // 보스
    drawPanel(g, fr, 8, 110, 184, 118, { alpha: 0.92 }); // UIQ7: 최종막 보스 규칙 글이 5줄을 넘어 잘렸다 → 패널 +14, 6줄
    drawText(g, '이 막의 보스', 18, 117, { font: 'sm', color: C.orange_3, shadow: true });
    const boss = ctx.content.getEnemy(r.map.bossId);
    const pid = `portrait_${boss.id.replace(/^BOSS_/, '').toLowerCase()}`;
    const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 30));
    drawPanel(g, 'ui_frame_act_mauve', 14, 130, 72, 72);
    drawAsset(g, pid, 18, 134 + bob, {});
    drawText(g, boss.name, 92, 134, { font: 'md', color: C.white, shadow: true, maxWidth: 96 });
    // FX24-4: 전투가 실제로 쓰는 enemyMaxHp(막·도즈 보정 포함)를 그대로 보여 준다
    const bossHp = enemyDisplayHp(ctx.content, boss.id, r.dose);
    drawText(g, `체력 ${bossHp}`, 92, 150, { font: 'sm', color: C.orange_3, shadow: true });
    if (hasDoseHpAdjust(ctx.content, boss.id, r.dose)) drawText(g, measureText(`체력 ${bossHp} (난이도 보정)`, 'sm') > 96 ? '(보정)' : '(난이도 보정)', 92 + measureText(`체력 ${bossHp}`, 'sm') + 6, 150, { font: 'sm', color: C.mauve_2, shadow: true });
    drawKeywordText(g, boss.vibe ? plainVibe(boss.vibe.text) : '', 92, 162, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 96, maxLines: 6 });
    // 범례
    if (legendOpen()) {
      drawPanel(g, fr, 8, 234, 184, 112, { alpha: 0.92 });
      drawText(g, '길 표시', 18, 241, { font: 'sm', color: C.mauve_2 });
      LEGEND.forEach((k, i) => {
        const x = 18 + (i % 2) * 90;
        const y = 256 + Math.floor(i / 2) * 28;
        drawAsset(g, nodeIconId(k, 'available'), x, y, {});
        drawText(g, NODE_INFO[k].label, x + 22, y + 3, { font: 'md', color: C.white, shadow: true });
      });
    } else {
      // 접은 범례: 첫 방문(1막 앞 두 층) 뒤에는 아이콘 한 줄 — 이름은 가리키면 툴팁
      drawPanel(g, fr, 8, 234, 184, 34, { alpha: 0.92 });
      LEGEND.forEach((k, i) => drawAsset(g, nodeIconId(k, 'available'), 16 + i * 28, 243, {}));
    }
  }

  function drawRightPanel(g) {
    drawPanel(g, frameFor(r0act(), 'normal'), 440, 38, 192, 294, { alpha: 0.92 });
    const r = run();
    drawText(g, r.nodeId ? '다음 길을 골라요' : '출발점을 골라요', 536, 47, { font: 'md', align: 'center', color: C.yellow_3, shadow: true });
    const focus = hoverId && nodeById(hoverId) ? nodeById(hoverId) : null;
    const py = 66 + Math.max(1, reach.length) * 40 + 8;
    g.fillStyle = C.mauve_1;
    g.fillRect(450, py - 5, 172, 1);
    if (!focus) {
      // FX52: 가리키는 노드가 없으면 첫 길만 '예시'로 보이지 않고, 길마다 상대를 모두 보여 준다
      reachPreview(ctx.content, reach.map(nodeById)).forEach((q, i) => {
        const y = py + 2 + i * 30;
        drawText(g, `${i + 1}. ${q.label}`, 452, y, { font: 'md', color: C.yellow_3, shadow: true });
        if (q.opponent) drawText(g, `상대: ${q.opponent}`, 458, y + 14, { font: 'sm', color: C.white, shadow: true, maxWidth: 164 });
      });
      return;
    }
    const n = focus;
    const info = NODE_INFO[n.type];
    drawAsset(g, nodeIconId(n.type, 'available'), 452, py + 2, { scale: 1 });
    drawText(g, `${info.label}${focus ? '' : ' (예시)'}`.replace(' (예시)', ''), 474, py + 3, { font: 'md', color: C.yellow_3, shadow: true });
    const lines = nodeLines(ctx.content, n);
    drawText(g, lines.slice(1).join('\n'), 452, py + 24, { font: 'sm', color: C.white, shadow: true, maxWidth: 170, lineHeight: 12 });
    void wrapText;
  }

  function drawIntro(g) {
    const a = act();
    const u = introT / INTRO_TICKS;
    const alpha = u < 0.1 ? u / 0.1 : u > 0.85 ? (1 - u) / 0.15 : 1;
    g.globalAlpha = 0.98 * alpha; // UIQ4: 뒤 지도 패널이 비쳐 글자와 겹치지 않게 사실상 불투명
    g.fillStyle = PAL[0];
    g.fillRect(0, 0, 640, 360);
    g.globalAlpha = alpha;
    const rise = Math.round((1 - Math.min(1, introT / 14)) * 10);
    drawTextScaled(g, run().act === 4 ? '최종막' : `${run().act}막`, 320, 96 + rise, 3, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
    drawText(g, a.title, 320, 150 + rise, { font: 'lg', align: 'center', color: C.white, shadow: true });
    const cyc = [9, 24, 27, 17, 13, 20];
    const k = ctx.cycle.reduceFx ? 0 : Math.floor(t / 6);
    for (let i = 0; i < 160; i += 4) { g.fillStyle = PAL[cyc[((i >> 2) + k) % 6]]; g.fillRect(240 + i, 174, 4, 2); }
    const fl = ctx.raw && ctx.raw.flavor;
    const intro = actIntroLines(fl, a.id, { bossId: run().map && run().map.bossId });
    let y = 192;
    for (const ln of [...intro.lines, intro.bossLine].filter(Boolean)) {
      const wrapped = wrapWords(ln, 540, 'md');
      drawText(g, wrapped.join('\n'), 320, y, { font: 'md', align: 'center', color: C.mauve_2, shadow: true, lineHeight: 14 });
      y += wrapped.length * 14 + 6;
    }
    const note = actNote(fl, a.id, run().lastBossId); // 직전 막에서 쓰러뜨린 보스 별 하우스 쪽지(DY-06·FX46)
    if (note) {
      const nl = wrapWords(note, 540, 'sm');
      const ny = Math.max(y + 10, 244);
      drawText(g, nl.join('\n'), 320, ny, { font: 'sm', align: 'center', color: C.yellow_3, shadow: true, lineHeight: 11 });
    }
    drawText(g, `${ctx.touch ? '탭' : '클릭'}하면 시작해요`, 320, 300, { font: 'sm', align: 'center', color: C.mauve_2 });
    g.globalAlpha = 1;
  }

  return {
    enter(_c, p) {
      params = p || {};
      t = 0;
      move = null;
      hoverId = null;
      lastPtr = null;
      routeKey = '';
      routeCache = null;
      listButtons = [];
      if (!guardScreen(ctx, 'map')) return;
      ui = createUi(ctx);
      hud = createRunHud(ctx, ui);
      if (ctx.debug) installDebugHooks(ctx);
      rebuild();
      // HW-14: 지도에서도 런을 포기할 수 있다(결과 화면은 '포기'로 표시, 최고 기록 제외)
      ui.button({ x: 448, y: 336, w: 184, h: 20, label: '런 포기', font: 'sm', variant: 'danger', onClick: giveUp });
      hud.snap();
      const r = run();
      const key = `${r.seed}:${r.act}`;
      introT = r.nodeId === null && r.visitedNodes.length === 0 && lastIntro !== key && !params.noIntro ? 0 : -1;
      lastIntro = key;
      const bgm = act().bgm;
      if (bgm) ctx.audio.playBgm(bgm, { loop: true });
      // 처음 들어온 맵이면 코치마크(도입 연출·이동 중에는 숨김)
      const pos = (id) => place.pos[id];
      coach = startCoach(ctx, 'map', {
        legend: { x: 8, y: 220, w: 184, h: 112 },
        boss: { x: 8, y: 110, w: 184, h: 104 },
        hud: { x: 0, y: 0, w: 640, h: HUD_H },
        token: () => { const b = r.nodeId ? pos(r.nodeId) : place.start; return { x: b.x + (r.nodeId ? TOKEN_DX : 0) - 16, y: b.y - 20, w: 32, h: 32 }; },
        next: () => [...reach.map((id) => ({ x: pos(id).x - 18, y: pos(id).y - 18, w: 36, h: 36 })), { x: 446, y: 62, w: 188, h: Math.max(1, reach.length) * 40 }],
      }, { gate: () => introT < 0 && !move });
    },
    onResume() { if (run() && run().screen === 'map') { rebuild(); hud.snap(); } else routeRun(ctx); },
    update() {
      if (!ui) return;
      t++;
      if (coach) coach.update();
      hud.update();
      ui.update();
      if (introT >= 0) {
        introT++;
        if (introT >= INTRO_TICKS) {
          introT = -1;
          // FX52: 소개 동안 삼킨 포인터 위치를 이어받는다(안 그러면 커서가 놓인 노드의 예고가 안 뜨고 다른 길의 예고만 보인다)
          if (lastPtr && lastPtr.pointerType !== 'touch') { hoverId = nodeAt(lastPtr.x, lastPtr.y); ui.onInput({ ...lastPtr, type: 'pointermove' }); }
          lastPtr = null;
        }
      }
      if (move) { move.t++; if (move.t >= MOVE_TICKS) arrive(); }
      if (!ui) return;
      const w = ui.hovered();
      if (w && w.nodeId) hoverId = w.nodeId;
    },
    render(g) {
      if (!ui) return;
      const r = run();
      drawBackground(g, mapBgFor(r.act), ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, scrollY: ctx.cycle.reduceFx ? 0 : Math.floor(t / 6), dim: 0.25 });
      dimRect(g, 0, 0, 640, 360, 0.22);
      drawLeftPanel(g);
      drawRightPanel(g);
      drawProgress(g);
      drawEdges(g);
      if (!move) drawToken(g); // 서 있는 말은 노드 아래(다음 노드가 항상 위), 이동 중에는 노드 위
      drawNodes(g);
      if (move) drawToken(g);
      hud.render(g);
      ui.render(g);
      hud.renderTray(g);
      if (introT >= 0) drawIntro(g);
      if (coach) coach.render(g);
      void HUD_H;
      void drawIcon;
    },
    onInput(ev) {
      if (!ui) return;
      if (coach && coach.onInput(ev)) return;
      if (introT >= 0) { if (ev.type === 'pointermove' || ev.type === 'pointerdown') lastPtr = ev; if (ev.type === 'pointerup' || (ev.type === 'keydown' && (ev.key === 'Enter' || ev.key === ' '))) introT = Math.max(introT, INTRO_TICKS - 14); return; }
      if (move) return;
      if (ev.type === 'pointermove') {
        const id = ev.pointerType === 'touch' ? null : nodeAt(ev.x, ev.y);
        const w = ui.hovered();
        hoverId = id || (w && w.nodeId) || null;
      }
      if (hud.onPointer(ev)) return;
      if (ui.onInput(ev)) return;
      if (ev.type === 'pointerup' && !ev.afterLongPress && !ev.dragged) {
        const id = nodeAt(ev.x, ev.y);
        if (id && reach.includes(id)) startMove(id);
      }
      if (ev.type === 'keydown' && /^[1-3]$/.test(ev.key) && reach[Number(ev.key) - 1]) startMove(reach[Number(ev.key) - 1]);
    },
    exit() { if (ui) ctx.tweens.clear(); ui = null; coach = null; },
  };
}
