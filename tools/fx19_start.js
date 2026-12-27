async () => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const v2 = await import('/src/shared/v2/index.js');
  const v2run = await import('/src/shared/v2/run.js');
  const v1 = await import('/src/shared/run.js');
  const c = (window.__fx19v === 1) ? ctx.content : ctx.contentV2;
  const mod = (window.__fx19v === 1) ? v1 : v2;
  const gain = (window.__fx19v === 1) ? v1.gainRelic : v2run.gainRelic;
  let { run } = mod.createRun(c, { seed: 7, speciesId: 'SP_glim', dose: 0 });
  for (const r of (window.__fx19relics || [])) { const g = gain(c, run, r); run = g.run; }
  const n = run.map.nodes.find((x) => x.type === 'combat');
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c, run, { type: 'selectNode', node: n.id });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return 'ok ' + r.run.screen + ' ' + r.run.relics.length;
}
