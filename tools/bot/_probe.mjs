import { buildContent } from './depth_audit_v2.mjs';
import * as V from '../../src/shared/v2/index.js';
const c = buildContent();
const { run } = V.createRun(c, { seed: 1, speciesId: 'SP_moog', dose: 0 });
console.log(JSON.stringify(run.pouch).slice(0, 700));
console.log(run.relics, Object.keys(run));
