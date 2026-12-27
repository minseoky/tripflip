(async () => {
  const kind = window.__fx1kind || 'shop';
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  const nav = await import('/src/client/nav.js');
  let { run } = rr.createRun(ctx.content, { seed: 11, speciesId: 'SP_glim', dose: 0 });
  run.gold = 300;
  run.items = ['ITM_trip_candy', 'ITM_luck_drop', null];
  if (kind === 'map') { ctx.state.commitRun(run); tf.scenes.go('runMap'); return 'map'; }
  const n = run.map.nodes.find((x) => x.type === kind);
  if (!n) return 'no node ' + kind;
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  run = r.run;
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen), r.battleEvents ? { events: r.battleEvents } : undefined);
  return run.screen;
})()
