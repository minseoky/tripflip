// UI 감사용 페이지 헬퍼(window.__ua). tools/ui_audit.py 가 ?debug=1 페이지에 주입한다.
window.__ua = (() => {
  const tf = () => window.__tf;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function mods() {
    return { rr: await import('/src/shared/run.js'), rm: await import('/src/shared/runmap.js'), nav: await import('/src/client/nav.js'), rules: await import('/src/client/rules.js') };
  }
  /** 새 런(맵 화면). o = { species, act, seed, gold, hp, relics[], items[], pouch[] } */
  async function newRun(o = {}) {
    const { rr, rm, rules } = await mods();
    const ctx = tf().ctx;
    const v2 = o.rules === 2 || (o.rules === undefined && window.__ua.rules === 2); // Rules v2: rules 옵션 > 페이지 기본(window.__ua.rules; ui_audit.py 가 --v1 이면 1, 아니면 2)
    const C = v2 ? ctx.contentV2 : ctx.contentV1;
    let { run } = v2 ? rules.createRun(null, { seed: o.seed || 7, speciesId: o.species || 'SP_glim', dose: 0, rulesVersion: 2 }, ctx) : rr.createRun(ctx.content, { seed: o.seed || 7, speciesId: o.species || 'SP_glim', dose: 0 });
    if ((o.act || 1) > 1) { const gm = rm.generateMap(C, { act: o.act, rngState: run.rng.map }); run = { ...run, act: o.act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
    if (o.pouch) run.pouch = { ...run.pouch, cards: o.pouch.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })), nextInst: o.pouch.length + 1 };
    if (o.slots) run.items = Array.from({ length: o.slots }, (_, i) => run.items[i] === undefined ? null : run.items[i]); // 소모품 칸 수(유물 「여분 주머니」 itemSlots+1 상태 재현, FX14)
    if (o.items) run.items = run.items.map((x, i) => (o.items[i] === undefined ? x : o.items[i]));
    if (o.hp) run.hp = o.hp;
    if (o.gold !== undefined) run.gold = o.gold;
    const rr2 = v2 ? await import('/src/shared/v2/run.js') : rr;
    for (const r of o.relics || []) run = rr2.gainRelic(C, run, r).run;
    ctx.state.commitRun(run);
    return run;
  }
  async function toMap(o) { await newRun(o); tf().scenes.go('runMap'); await sleep(300); }
  /** 맵에서 kind 노드를 연다(전투면 battleEvents 와 함께 씬 이동). */
  async function node(kind, o = {}) {
    const { rules, nav } = await mods();
    const ctx = tf().ctx;
    const run = o.keep ? ctx.state.run : await newRun(o);
    const n = run.map.nodes.find((x) => x.type === kind);
    if (!n) return { ok: false, why: 'no node ' + kind };
    run.map.start.push(n.id);
    const r = rules.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
    ctx.state.commitRun(r.run);
    tf().scenes.go(nav.sceneForRunScreen(r.run.screen), r.battleEvents && r.battleEvents.length ? { events: r.battleEvents } : undefined);
    await sleep(500);
    if (!tf().autoWin && tf().autoWinV2) tf().autoWin = tf().autoWinV2; // v2 전투만 연 새 페이지(v1 전투 훅이 없을 때)에서도 states 의 autoWin() 이 돈다
    return { ok: true, screen: r.run.screen };
  }
  /** 이벤트를 열고 choice 를 고른다(choice 가 null 이면 선택 전). */
  async function event(id, choice, o = {}) {
    await toMap(o);
    tf().openEvent(id);
    await sleep(400);
    if (choice !== null && choice !== undefined) { tf().act({ type: 'eventChoice', index: choice }); await sleep(700); }
    return tf().ctx.state.run.screen;
  }
  const raw = () => tf().rawWidgets();
  async function clickLabel(label) { const ok = tf().click(label); await sleep(250); return ok; }
  /** 탭 위젯의 i 번째 탭으로 전환. */
  async function tab(i, k = 0) {
    const t = raw().filter((w) => w.type === 'tabs')[k];
    if (!t || !t.items[i]) return false;
    t.active = i;
    if (t.onChange) t.onChange(t.items[i].id, i, t);
    await sleep(250);
    return true;
  }
  function tabCount() { const t = raw().find((w) => w.type === 'tabs'); return t ? t.items.length : 0; }
  function sceneInfo() {
    const s = tf().scenes;
    return { scene: tf().scene(), screen: tf().ctx.state.run ? tf().ctx.state.run.screen : null, stack: s.stack ? s.stack().map((x) => (x && x.id) || x) : [] };
  }
  function canvasRect() { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }; }
  return { sleep, newRun, toMap, node, event, raw, clickLabel, tab, tabCount, sceneInfo, canvasRect, tf };
})();
