(async () => {
  const tf = window.__tf; const ctx = tf.ctx;
  tf.state.patchSettings({ tutorialHints: false, tutorialDone: true, reduceFx: false, animSpeed: 1 });
  const rules = await import('/src/client/rules.js');
  const v2 = await import('/src/shared/v2/index.js');
  const c2 = ctx.contentV2;
  const { run } = v2.createRun(c2, { seed: 7, speciesId: 'SP_glim', dose: 0 });
  const n = run.map.nodes.filter((x) => x.type === 'combat').sort((a, b) => Math.abs(a.row - 2) - Math.abs(b.row - 2))[0];
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  const b = r.run.battle;
  b.player.statuses = { ...(b.player.statuses || {}), strength: 2, spikes: 3, blessed: 2, weak: 2, vulnerable: 1, melt: 2, jinx: 1, ember: 2 };
  b.enemies.forEach((e) => { e.statuses = { ...(e.statuses || {}), weak: 1, vulnerable: 2, melt: 1, strength: 1, jinx: 0 }; });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return Object.keys(b.player);
})()
