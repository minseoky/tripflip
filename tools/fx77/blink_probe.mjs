// FX77: UNC_blink 가 잽(앞면) 뒤에서 H/T/J 로 던져질 때의 이벤트 — 가드 영향 확인
import { makeEnv, runFace, scenarios } from '../fx76/jackpot_sim.mjs';

const env = makeEnv();
const sc = scenarios({ full: true }).find((x) => x.prev && x.prev.id === 'BAS_jab' && x.prev.face === 'H' && x.heat === 0 && !x.curses);
for (const f of ['H', 'T', 'J']) {
  const r = runFace(env, 'UNC_blink', f, sc, { H: 0, T: 0 });
  console.log(f, r.v, JSON.stringify(r.parts));
  console.log(r.events.slice(r.from).map((e) => `${e.t}${e.inst ? `:${e.inst}` : ''}${e.from ? `${e.from}>${e.to}` : ''}${e.kind ? `(${e.kind})` : ''}`).join(' '));
}
