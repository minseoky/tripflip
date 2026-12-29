import { readFileSync } from 'node:fs';
import * as V from '../src/shared/v2/index.js';
import { loadRawV2 } from '../test/helpers/c1_v2.js';
import { simulate } from '../src/client/tutorial/v2/scenario.js';
const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../data/v2/tuning.json', import.meta.url), 'utf8'));
for (const tuned of [false, true]) {
  const r = simulate(V.createContent(tuned ? raw : { ...raw, tuning: undefined }));
  console.log(tuned, r.ok, r.why, JSON.stringify(r.log.heats), r.log.damage, r.log.events.find((e) => e.t === 'cashoutStart')?.mult);
}
