// 이펙트: 파티클(점·별·하트·스파크·먼지)과 떠오르는 텍스트 팝업. update() 는 고정 스텝, render(g) 는 정수 좌표.
import { drawText, C } from './text.js';
import { ease } from './tween.js';

const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
const STAR = ['..X..', '..X..', 'XXXXX', '..X..', '..X..'];

const KIND = {
  dot: { life: [18, 30], speed: [0.6, 1.8], grav: 0.04, colors: [C.paper, C.cyan, C.foam] },
  star: { life: [24, 40], speed: [0.4, 1.4], grav: 0.01, colors: [C.gold, C.cream, C.paper] },
  heart: { life: [30, 46], speed: [0.3, 0.9], grav: -0.02, colors: [C.pink, C.red, C.coral] },
  spark: { life: [8, 16], speed: [1.5, 3.5], grav: 0, colors: [C.gold, C.paper, C.lamp] },
  dust: { life: [16, 28], speed: [0.4, 1.2], grav: -0.01, colors: [C.fog, C.gray, C.slate] },
};

function stamp(g, rows, x, y, color) {
  g.fillStyle = color;
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === 'X') g.fillRect(x + i, y + j, 1, 1);
}

export function createFx({ rand = Math.random } = {}) {
  let parts = [];
  let pops = [];
  const r = (a, b) => a + (b - a) * rand();

  function burst(kind, x, y, { count = 8, color, speed = 1 } = {}) {
    const k = KIND[kind] || KIND.dot;
    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const sp = r(k.speed[0], k.speed[1]) * speed;
      const life = Math.round(r(k.life[0], k.life[1]));
      parts.push({
        kind, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - (kind === 'heart' ? 0.4 : 0),
        grav: k.grav, life, max: life, color: color || k.colors[Math.floor(rand() * k.colors.length)],
      });
    }
    if (parts.length > 600) parts = parts.slice(-600);
  }

  function popText(text, x, y, { color = C.paper, font = 'md', frames = 24, rise = 14, shadow = true } = {}) {
    pops.push({ text: String(text), x, y, color, font, frames, rise, shadow, t: 0 });
  }

  function update() {
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.grav;
      p.vx *= 0.97;
      p.life--;
    }
    parts = parts.filter((p) => p.life > 0);
    for (const q of pops) q.t++;
    pops = pops.filter((q) => q.t < q.frames);
  }

  function render(g) {
    for (const p of parts) {
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const k = p.life / p.max;
      if (p.kind === 'heart') stamp(g, HEART, x - 3, y - 3, p.color);
      else if (p.kind === 'star') { if (k > 0.3 || p.life % 2) stamp(g, STAR, x - 2, y - 2, p.color); }
      else if (p.kind === 'spark') { g.fillStyle = p.color; g.fillRect(x, y, 2, 1); g.fillRect(x, y + 1, 1, 1); }
      else if (p.kind === 'dust') { g.fillStyle = p.color; const s = k > 0.5 ? 3 : 2; g.fillRect(x, y, s, s); }
      else { g.fillStyle = p.color; g.fillRect(x, y, k > 0.4 ? 2 : 1, k > 0.4 ? 2 : 1); }
    }
    for (const q of pops) {
      const p = q.t / q.frames;
      const dy = Math.round(q.rise * ease.outCubic(Math.min(1, p / 0.6)));
      const a = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
      drawText(g, q.text, q.x, q.y - dy, { font: q.font, color: q.color, align: 'center', shadow: q.shadow, alpha: a });
    }
  }

  return { burst, popText, update, render, clear() { parts = []; pops = []; }, count: () => parts.length + pops.length };
}
