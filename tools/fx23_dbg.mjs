import { auraPixels, auraParams } from '../src/client/gfx/aura.js';
const p = auraParams(2, { compact: true });
const shape = { k: 'r', w: 49, h: 49, rad: 2 };
const { ring } = auraPixels(shape, p, 0, 0, { x: -30, y: -20, w: 60, h: 48 });
const side = (f) => ring.filter(([x, y]) => f(x, y)).length;
console.log('total', ring.length, 'left', side((x) => x < -20), 'right', side((x) => x > 20), 'bottom', side((x, y) => y > 20), 'top', side((x, y) => y < -20));
console.log(p.rings, p.amp);
