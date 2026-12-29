async ({act, kind, row, seed, hp, pouch, species}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const rm = await import('/src/shared/runmap.js');
  const c2 = ctx.contentV2; const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed, speciesId: species || 'SP_glim', dose: 0 });
  if (act > 1) { const gm = rm.generateMap(c2, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
  if (pouch) run.pouch = { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })), nextInst: pouch.length + 1 };
  if (hp) run.hp = hp;
  const want = kind;
  const cands = run.map.nodes.filter((x) => x.type === want).sort((a, b) => Math.abs(a.row - row) - Math.abs(b.row - row));
  const n = cands[0];
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  if (r.run.screen !== 'battle') return { ok: false, why: 'screen ' + r.run.screen };
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true, row: n.row, enemies: r.run.battle.enemies.map((e) => e.id) };
}
