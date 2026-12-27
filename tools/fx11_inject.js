async () => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  let { run } = rr.createRun(ctx.content, { seed: Number(window.__seed || 7), speciesId: 'SP_glim', dose: 0 });
  run = { ...run, act: 2, gold: 200, screen: 'event', event: { id: 'EV_mirage_market', chosen: null, result: null, success: null, toss: null } };
  ctx.state.commitRun(run);
  tf.scenes.go('event');
  return 'ok';
}
