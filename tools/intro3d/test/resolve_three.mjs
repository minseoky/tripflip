// 'three' → tools/intro3d/vendor/node_modules/three/build/three.module.js (브라우저 importmap 과 같은 대상)
const THREE_URL = new URL('../vendor/node_modules/three/build/three.module.js', import.meta.url).href;
const ADDONS = new URL('../vendor/node_modules/three/examples/jsm/', import.meta.url).href;
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: THREE_URL, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: ADDONS + spec.slice('three/addons/'.length), shortCircuit: true };
  return next(spec, ctx);
}
