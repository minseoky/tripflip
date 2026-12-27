// @ts-check
// PX3: 장면 에셋(타이틀·맵·부스·라운지) — plan(scenes/*.js)을 pixelcore 로 굽는다.
//   ?scene=<이름>            scenes/index.js 의 키
//   ?only=sky,bg3,bg2        그 평면(레이어)만 보인다(게임 레이어 far/mid/near 별 캡처용)
//   ?ph=<0..1>               루프 위상(plan 이 위상을 받는 장면: 타이틀)
//   ?loop=1                  time(t) 마다 위상 (t mod T)/T 로 다시 굽는다(record.mjs 용; T = plan.loop)
import * as PX from './engine/pixelcore.js';
import { SCENES } from './scenes/index.js';
import { mergeEnv, createApp, setFrame, withUrlEnv, bakeScene, blockoutScene, buildPalette, registerPalette, hexToLinear,
  planShapeBox, shapeOf, formOf, materialOf, paintSurface } from './engine/pixelcore.js';

const QS = new URLSearchParams(globalThis.location?.search ?? '');
const NAME = QS.get('scene') || 'title';
const ONLY = QS.get('only') ? new Set(/** @type {string} */ (QS.get('only')).split(',')) : null;
const LOOP = QS.get('loop') === '1';
const planAt = (/** @type {number} */ ph) => SCENES[NAME]({ ph });
const plan = planAt(Number(QS.get('ph') || 0));
const T = plan.loop || 8;

const [W, H] = plan.size;
setFrame(W, H);
const PAINT = { shapeOf, formOf, materialOf, paintSurface };
const B = blockoutScene(plan, { view: [W, H], paint: PAINT });
registerPalette('plan', buildPalette({ colors: B.colors }));   // 루프에서도 첫 위상의 팔레트로 고정(프레임 간 색 깜빡임 방지)

const ENV = withUrlEnv(mergeEnv(B.stack.apply({ ...B.env, palette: 'plan', ...(LOOP ? { loop: T } : {}), bloom: { halo: 0 }, lights: { dither: 0.02 } }), plan.envPatch));
const LIGHTS = B.lamps.map((l, i) => {
  const [w, h] = B.layerBox[l.layer], on = [0, 0];
  for (const s of /** @type {any[]} */ (plan.shapes)) {
    const b = B.layerOf[s.plane] === l.layer && !s.figure && planShapeBox(s.shape), u = b && l.x / w - b[0], v = b && l.y / h - b[1];
    if (b && u >= 0 && u <= b[2] && v >= 0 && v <= b[3]) on[/light|opening/.test(s.role) ? 0 : 1]++;
  }
  const gain = plan.light.lamps[i] && plan.light.lamps[i].intensity;   // plan 의 램프 intensity(선택)
  return { name: `lamp${i + 1}`, ...l, color: hexToLinear(l.color), kind: 'point', ...(on[0] && on[1] ? { soft: true, intensity: 0.3 } : {}), ...(gain ? { intensity: gain } : {}) };
});

function bakeAt(/** @type {number} */ ph) {
  const p = ph === Number(QS.get('ph') || 0) ? plan : planAt(ph);
  const b = p === plan ? B : blockoutScene(p, { view: [W, H], paint: PAINT });
  return bakeScene({ layers: b.stack.layers, stages: [...b.stages, ...(p.extra ? p.extra(PX) : [])], view: [W, H], size: b.size, seed: b.seed });
}

/** @param {any} app */
const scene = (app) => {
  const show = (/** @type {any} */ baked) => app.setLayers(ONLY ? baked.layers.filter((/** @type {any} */ l) => ONLY.has(l.name)) : baked);
  return {
    camera: { x: B.first[0], y: B.first[1] },
    enter() {
      app.renderer.setEnvironment(ENV);
      app.renderer.preloadPalette('plan');
      show(bakeAt(Number(QS.get('ph') || 0)));
    },
    /** @param {number} t */
    time(t) { if (LOOP) show(bakeAt((((t % T) + T) % T) / T)); },
    /** @param {any} r */
    render(r) { for (const l of LIGHTS) r.addLight(l); },
    inspect: () => ({ warnings: B.warnings, lamps: LIGHTS.length, loop: LOOP ? T : 0 }),
    boxes: () => [],
  };
};

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H,
  seed: B.seed, rendererOptions: { depth: B.stack.depth }, scenes: { main: scene }, initial: 'main' });
const px = /** @type {any} */ (globalThis).__px;
if (px) px.lights = () => LIGHTS;
app.start();
