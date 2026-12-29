import { ringRects, discRects, lineRuns } from '../../src/client/battle/v2/hitfx/anim.js';
const draw = (rects, W = 30, H = 30, ox = 15, oy = 15) => {
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  for (const [x, y, w, h] of rects) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const gx = x + i + ox; const gy = y + j + oy; if (gx >= 0 && gx < W && gy >= 0 && gy < H) g[gy][gx] = '#'; }
  console.log(g.map((r) => r.join('')).join('\n'));
  console.log(rects.length);
};
draw(ringRects(12, 10));
draw(discRects(6, 4));
draw(lineRuns([[2, 25], [8, 15], [25, 4]], 2), 30, 30, 0, 0);
