// 타이틀: 살아 있는 해안 야경(등대 불빛·별·구름·떠다니는 은박 모자·새·별똥별) + 로고 + 메뉴.
// createBackdrop 은 로그인·설정·크레딧 씬이 배경으로 재사용한다.
import { drawText, drawTextScaled, measureText, C } from '../text.js';
import { createButtonSet } from '../ui.js';

export const GUEST_KEY = 'dsr.guest';
export const ACCOUNT_HINT = 'dsr.account'; // 계정이 있었던 기기 표시(없으면 /api/me 를 부르지 않는다)
const VERSION = 'v0.1.0';

// ───────── 작은 픽셀 스프라이트 ─────────
const GULL = [['X.......X', 'XX.....XX', '.XXXXXXX.', '..XXXXX..', '....X....'], ['....X....', '..XXXXX..', '.XXXXXXX.', 'XX.....XX', 'X.......X']];
const PIGEON = [
  ['.X.....X..', 'XXX...XXX.', '.XXXXXXXXo', '..XXXXXXX.', '...XXXX...', '....X.....'],
  ['..........', '..XXXXXXXo', '.XXXXXXXX.', 'XXX.XXXXX.', 'X....XXX..', '.....X....'],
];

function stamp(g, rows, x, y, color, flip = false, extra = {}) {
  const w = rows[0].length;
  for (let j = 0; j < rows.length; j++) {
    for (let i = 0; i < w; i++) {
      const ch = rows[j][i];
      if (ch === '.') continue;
      g.fillStyle = extra[ch] || color;
      g.fillRect(x + (flip ? w - 1 - i : i), y + j, 1, 1);
    }
  }
}

function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

const SKY = [[0, C.ink], [58, C.deep], [104, C.navy], [152, C.sea], [214, C.sky]];
const HORIZON = 238;

function drawFoilHat(g, cx, by, t) {
  // 원뿔 + 챙. by = 챙 기준선(y).
  const H = 30;
  for (let r = 0; r < H; r++) {
    const y = by - H + r;
    const half = 1 + Math.round(r * 0.42);
    for (let x = -half; x <= half; x++) {
      const edge = x === -half || x === half;
      let col;
      if (edge) col = C.slate;
      else {
        const k = (x + half) / (2 * half + 0.001); // 0 좌 → 1 우
        const crinkle = ((r * 7 + x * 13) & 7) < 2;
        col = k < 0.28 ? C.paper : k < 0.55 ? C.foil : k < 0.8 ? C.fog : C.gray;
        if (crinkle && k > 0.2) col = k < 0.55 ? C.fog : C.gray;
        if (((r * 5 + x * 3) & 15) === 0 && k < 0.7) col = C.paper;
      }
      g.fillStyle = col;
      g.fillRect(cx + x, y, 1, 1);
    }
  }
  const bh = Math.round(1 + (H - 1) * 0.42) + 3;
  g.fillStyle = C.slate;
  g.fillRect(cx - bh, by, bh * 2 + 1, 3);
  g.fillStyle = C.gray;
  g.fillRect(cx - bh + 1, by, bh * 2 - 1, 2);
  g.fillStyle = C.fog;
  g.fillRect(cx - bh + 2, by, bh - 3, 1);
  // 꼭대기 반짝임
  const k = Math.floor(t / 10) % 8;
  if (k < 3) {
    g.fillStyle = C.paper;
    g.fillRect(cx - 1, by - H - 3, 3, 1);
    g.fillRect(cx, by - H - 4, 1, 3);
    if (k === 1) { g.fillRect(cx - 3, by - H - 3, 7, 1); g.fillRect(cx, by - H - 6, 1, 7); }
  }
}

export function createBackdrop(ctx) {
  const rnd = lcg(20261224);
  const stars = [];
  for (let i = 0; i < 110; i++) {
    const y = Math.floor(Math.pow(rnd(), 1.5) * 200);
    stars.push({ x: Math.floor(rnd() * 640), y, ph: Math.floor(rnd() * 120), big: rnd() < 0.08, c: rnd() < 0.2 ? C.foam : C.paper });
  }
  const clouds = [];
  for (let i = 0; i < 6; i++) clouds.push({ x: rnd() * 700 - 30, y: 28 + rnd() * 150, w: 70 + rnd() * 90, v: 0.04 + rnd() * 0.12, layer: i % 2 });
  let t = 0;
  let bird = null;
  let birdIn = 240;
  let comet = null;
  let cometIn = 360;
  let sparkIn = 90;
  const brng = lcg(777);

  function update() {
    t++;
    for (const c of clouds) { c.x -= c.v; if (c.x + c.w < -10) { c.x = 650; c.y = 28 + brng() * 150; } }
    if (--birdIn <= 0 && !bird) {
      const dir = brng() < 0.5 ? 1 : -1;
      bird = { x: dir > 0 ? -16 : 656, y: 50 + brng() * 100, v: dir * (0.7 + brng() * 0.5), kind: brng() < 0.5 ? 'gull' : 'pigeon', ph: 0 };
      birdIn = 700 + Math.floor(brng() * 600);
    }
    if (bird) {
      bird.x += bird.v;
      bird.ph++;
      if (bird.x < -30 || bird.x > 670) bird = null;
    }
    if (--cometIn <= 0 && !comet) {
      comet = { x: 220 + brng() * 400, y: brng() * 50, n: 0 };
      cometIn = 480 + Math.floor(brng() * 500);
    }
    if (comet) { comet.x -= 4.2; comet.y += 2.3; comet.n++; if (comet.n > 34) comet = null; }
    if (--sparkIn <= 0 && ctx.fx) {
      const h = hatPos();
      ctx.fx.burst('star', h.x + (brng() * 30 - 15), h.y - 10 + brng() * 24, { count: 1, color: C.paper, speed: 0.4 });
      sparkIn = 40 + Math.floor(brng() * 50);
    }
  }

  function hatPos() {
    return { x: 98 + Math.round(Math.sin(t / 55) * 10), y: 168 + Math.round(Math.sin(t / 38) * 5 + Math.sin(t / 91) * 3) };
  }

  function cloud(g, c) {
    const x = Math.round(c.x);
    const y = Math.round(c.y);
    const body = c.layer ? C.navy : C.deep;
    const top = c.layer ? C.sea : C.navy;
    const rows = [[0.35, 0.3], [0.65, 0.12], [1, 0], [0.8, 0.1]];
    rows.forEach(([f, off], j) => {
      const w = Math.round(c.w * f);
      const ox = Math.round(c.w * off);
      g.fillStyle = body;
      g.fillRect(x + ox, y + j * 4, w, 4);
      if (j < 3) { g.fillStyle = top; g.fillRect(x + ox + 1, y + j * 4, Math.max(1, w - 2), 1); }
    });
  }

  function lighthouse(g) {
    const cx = 586;
    // 절벽
    g.fillStyle = C.plum;
    for (let x = 430; x < 640; x++) {
      const top = Math.round(266 - (x - 430) * 0.14 + Math.sin(x / 9) * 1.5);
      g.fillRect(x, top, 1, 360 - top);
    }
    g.fillStyle = C.ink;
    for (let x = 430; x < 640; x++) {
      const top = Math.round(266 - (x - 430) * 0.14 + Math.sin(x / 9) * 1.5);
      g.fillRect(x, top + 10 + ((x * 7) % 5), 1, 360);
    }
    // 탑
    for (let y = 168; y < 244; y++) {
      const half = 6 + Math.round((y - 168) * 0.1);
      const stripe = Math.floor((y - 168) / 11) % 2 === 0;
      g.fillStyle = stripe ? C.paper : C.red;
      g.fillRect(cx - half, y, half * 2 + 1, 1);
      g.fillStyle = stripe ? C.fog : C.rust;
      g.fillRect(cx + half - 3, y, 4, 1);
      g.fillStyle = C.ink;
      g.fillRect(cx - half - 1, y, 1, 1);
      g.fillRect(cx + half + 1, y, 1, 1);
    }
    g.fillStyle = C.slate;
    g.fillRect(cx - 12, 165, 25, 3);
    g.fillStyle = C.ink;
    g.fillRect(cx - 12, 168, 25, 1);
    // 등불 방
    g.fillStyle = C.gold;
    g.fillRect(cx - 6, 154, 13, 11);
    g.fillStyle = C.cream;
    g.fillRect(cx - 3, 156, 7, 7);
    g.fillStyle = C.slate;
    g.fillRect(cx - 7, 154, 1, 11);
    g.fillRect(cx + 7, 154, 1, 11);
    g.fillRect(cx - 1, 154, 1, 11);
    g.fillStyle = C.rust;
    for (let j = 0; j < 9; j++) g.fillRect(cx - 8 + Math.floor(j * 0.9), 153 - j, 17 - Math.floor(j * 1.8), 1);
    g.fillStyle = C.red;
    g.fillRect(cx, 142, 1, 3);
  }

  function beam(g) {
    const lx = 586;
    const ly = 160;
    const th = t * 0.022;
    const c = Math.cos(th);
    const ac = Math.abs(c);
    const sgn = c >= 0 ? -1 : 1; // 화면 왼쪽(바다) 쪽을 주로 비춘다
    const L = 30 + 440 * ac;
    const hw = 3 + 26 * ac; // 먼 끝의 반폭
    g.save();
    const grad = g.createLinearGradient(lx, 0, lx + sgn * L, 0);
    grad.addColorStop(0, 'rgba(255,233,176,0.55)');
    grad.addColorStop(1, 'rgba(255,233,176,0)');
    g.fillStyle = grad;
    g.globalAlpha = 0.25 + 0.55 * ac * ac;
    g.beginPath();
    g.moveTo(lx, ly + 3);
    g.lineTo(lx + sgn * L, ly + 3 - hw);
    g.lineTo(lx + sgn * L, ly + 3 + hw);
    g.closePath();
    g.fill();
    // 정면 글로우
    const r = 8 + 22 * (1 - ac);
    g.globalAlpha = 0.1 + 0.28 * (1 - ac) * (1 - ac);
    g.fillStyle = C.gold;
    g.beginPath();
    g.arc(lx, ly + 4, r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function sea(g) {
    g.fillStyle = C.navy;
    g.fillRect(0, HORIZON, 640, 360 - HORIZON);
    g.fillStyle = C.sea;
    g.fillRect(0, HORIZON, 640, 1);
    g.fillStyle = C.cyan;
    g.fillRect(0, HORIZON - 1, 640, 1);
    for (let row = 0; row < 14; row++) {
      const y = HORIZON + 4 + Math.round(row * row * 0.45 + row * 3);
      if (y > 358) break;
      const len = 8 + row * 2;
      const gap = 36 + row * 6;
      const off = Math.floor(t * (0.12 + row * 0.04) * (row % 2 ? 1 : -1)) % gap;
      g.fillStyle = row % 3 === 0 ? C.sky : C.sea;
      for (let x = -gap + ((row * 29) % gap); x < 680; x += gap) g.fillRect(x + off, y, len, 1 + (row > 8 ? 1 : 0));
    }
    // 달빛 길
    const mx = 70;
    for (let i = 0; i < 18; i++) {
      const y = HORIZON + 3 + i * 6;
      const w = 6 + i * 3 + ((t >> 3) + i * 5) % 7;
      const dx = Math.round(Math.sin(t / 20 + i) * (2 + i * 0.3));
      g.fillStyle = i % 2 ? C.foil : C.paper;
      g.fillRect(mx - (w >> 1) + dx, y, w, 1);
    }
  }

  function moon(g) {
    const cx = 70;
    const cy = 56;
    g.fillStyle = C.sea;
    for (let j = -26; j <= 26; j++) {
      const w = Math.floor(Math.sqrt(26 * 26 - j * j));
      g.fillRect(cx - w, cy + j, w * 2, 1);
    }
    g.fillStyle = C.foam;
    for (let j = -20; j <= 20; j++) {
      const w = Math.floor(Math.sqrt(20 * 20 - j * j));
      g.fillRect(cx - w, cy + j, w * 2, 1);
    }
    g.fillStyle = C.paper;
    for (let j = -18; j <= 17; j++) {
      const w = Math.floor(Math.sqrt(18 * 18 - j * j));
      g.fillRect(cx - w - 1, cy + j - 1, w * 2 - 2, 1);
    }
    g.fillStyle = C.foil;
    g.fillRect(cx + 4, cy - 6, 6, 4);
    g.fillRect(cx - 9, cy + 5, 5, 3);
    g.fillRect(cx + 6, cy + 8, 3, 3);
  }

  function bgSky(g) {
    for (let i = 0; i < SKY.length; i++) {
      const [y0, col] = SKY[i];
      const y1 = i + 1 < SKY.length ? SKY[i + 1][0] : HORIZON;
      g.fillStyle = col;
      g.fillRect(0, y0, 640, y1 - y0);
      if (i > 0) { // 경계 2줄 체커 디더(배경 그라데이션만 허용)
        g.fillStyle = col;
        for (let x = 0; x < 640; x += 2) g.fillRect(x, y0 - 2, 1, 1);
        for (let x = 1; x < 640; x += 2) g.fillRect(x, y0 - 1, 1, 1);
        g.fillStyle = SKY[i - 1][1];
        for (let x = 1; x < 640; x += 2) g.fillRect(x, y0, 1, 1);
        for (let x = 0; x < 640; x += 2) g.fillRect(x, y0 + 1, 1, 1);
      }
    }
    g.fillStyle = C.cyan;
    for (let x = 0; x < 640; x += 2) g.fillRect(x, 232, 1, 1);
    for (let x = 1; x < 640; x += 2) g.fillRect(x, 233, 1, 1);
  }

  function starfield(g) {
    for (const s of stars) {
      const k = (Math.floor((t + s.ph) / 14)) % 6;
      if (s.big) {
        if (k === 5) continue;
        g.fillStyle = k === 0 || k === 4 ? C.gray : s.c;
        g.fillRect(s.x - 1, s.y, 3, 1);
        g.fillRect(s.x, s.y - 1, 1, 3);
      } else {
        g.fillStyle = k === 5 ? C.gray : k === 4 ? C.fog : s.c;
        g.fillRect(s.x, s.y, 1, 1);
      }
    }
  }

  function birds(g) {
    if (!bird) return;
    const frame = Math.floor(bird.ph / 7) % 2;
    const y = Math.round(bird.y + Math.sin(bird.ph / 18) * 4);
    const x = Math.round(bird.x);
    if (bird.kind === 'gull') stamp(g, GULL[frame], x, y, C.paper);
    else stamp(g, PIGEON[frame], x, y, C.fog, bird.v < 0, { o: C.pink });
  }

  function cometDraw(g) {
    if (!comet) return;
    const cols = [C.paper, C.foam, C.cyan, C.sky, C.sea, C.navy];
    for (let i = 0; i < 18; i++) {
      const x = Math.round(comet.x + i * 1.9);
      const y = Math.round(comet.y - i * 1.05);
      if (y < 0) continue;
      g.fillStyle = cols[Math.min(cols.length - 1, i >> 2)];
      g.fillRect(x, y, i < 6 ? 2 : 1, i < 6 ? 2 : 1);
    }
  }

  function render(g) {
    const art = ctx.assets.status('bg_title') === 'loaded';
    if (art) g.drawImage(ctx.assets.get('bg_title'), 0, 0);
    else bgSky(g);
    starfield(g);
    if (!art) moon(g);
    cometDraw(g);
    for (const c of clouds) if (c.layer === 0) cloud(g, c);
    for (const c of clouds) if (c.layer === 1) cloud(g, c);
    if (!art) { sea(g); beam(g); lighthouse(g); }
    birds(g);
    const h = hatPos();
    drawFoilHat(g, h.x, h.y, t);
  }

  return { update, render, get t() { return t; } };
}

/** 허브 진입(씬이 없으면 안내). */
export function enterGame(ctx) {
  if (ctx.scenes.has('hub')) ctx.scenes.go('hub');
  else ctx.ui.toast('허브는 아직 준비 중이에요');
}

export function hasProgress(save) {
  return !!(save && (save.run || (save.flags && save.flags.some((f) => f !== 'seen_credits')) || (save.records && Object.keys(save.records).length)));
}

export function createTitleScene(ctx) {
  const backdrop = createBackdrop(ctx);
  const buttons = createButtonSet(ctx);
  let t = 0;
  let phase = 'press';
  let menuT = 0;
  let confirmUntil = 0;

  function items() {
    const st = ctx.state;
    const progress = hasProgress(st.save);
    const confirming = t < confirmUntil;
    return [
      { id: 'continue', x: 244, y: 170, w: 152, h: 22, label: '이어하기', disabled: !progress, hotkey: 'c' },
      { id: 'new', x: 244, y: 198, w: 152, h: 22, label: confirming ? '정말요? 한 번 더!' : '새로 시작', hotkey: 'n' },
      { id: 'settings', x: 244, y: 226, w: 152, h: 22, label: '설정', hotkey: 's' },
      { id: 'credits', x: 244, y: 254, w: 152, h: 22, label: '크레딧' },
      { id: 'account', x: 544, y: 8, w: 88, h: 20, label: st.user ? '계정' : '로그인', font: 'sm', hotkey: 'l' },
    ];
  }

  async function resetAndStart() {
    const { resetProgress } = await import('./settings.js');
    const r = await resetProgress(ctx);
    if (!r.ok) { ctx.ui.toast(r.message || '초기화하지 못했어요'); return; }
    startNew();
  }

  function startNew() {
    const st = ctx.state;
    let chosen = false;
    try { chosen = !!window.localStorage.getItem(GUEST_KEY); } catch { chosen = false; }
    if (!st.user && !chosen) ctx.scenes.go('login', { next: 'hub' });
    else enterGame(ctx);
  }

  function act(id) {
    switch (id) {
      case 'continue': enterGame(ctx); break;
      case 'new':
        if (hasProgress(ctx.state.save)) {
          if (t < confirmUntil) { confirmUntil = 0; resetAndStart(); } else { confirmUntil = t + 180; ctx.audio.playSfx('sfx_status_debuff'); }
        } else startNew();
        break;
      case 'settings': ctx.scenes.go('settings', { returnTo: 'title' }); break;
      case 'credits': ctx.scenes.go('credits', { returnTo: 'title' }); break;
      case 'account': ctx.scenes.go('login', { next: 'title' }); break;
      default: break;
    }
  }

  function syncBadge() {
    const st = ctx.state;
    if (st.user) {
      const s = ctx.saveSync.status();
      if (s === 'offline') return [C.red, `${st.user.nick} 님 · 오프라인(이 기기에 저장 중)`];
      if (s === 'pending') return [C.gold, `${st.user.nick} 님 · 저장 중`];
      return [C.glow, `${st.user.nick} 님 · 서버에 저장됨`];
    }
    return [C.fog, '게스트 · 이 기기에만 저장돼요'];
  }

  return {
    enter() {
      t = 0;
      menuT = 0;
      phase = ctx.audio.isUnlocked() ? 'menu' : 'press';
      ctx.audio.playBgm('bgm_title');
      buttons.set(items());
    },
    update() {
      t++;
      backdrop.update();
      if (phase === 'menu') {
        menuT++;
        if (t % 10 === 0 || t === confirmUntil) buttons.set(items());
      }
    },
    render(g) {
      backdrop.render(g);
      const bob = Math.round(Math.sin(t / 36) * 2);
      // 로고
      if (ctx.assets.status('logo_main') === 'loaded') {
        ctx.renderer.drawSprite(g, 'logo_main', 160, 22 + bob);
      } else {
        drawTextScaled(g, 'DEEP STATE', 320, 26 + bob, 3, { font: 'lg', color: C.paper, align: 'center', shadow: C.red, outline: C.ink });
        drawTextScaled(g, "OF R'LYEH", 320, 66 + bob, 3, { font: 'lg', color: C.gold, align: 'center', shadow: C.red, outline: C.ink });
        drawText(g, '딥 스테이트 오브 르뤼에', 320, 118 + bob, { font: 'md', align: 'center', color: C.cyan, shadow: true });
      }
      // 빨간 실(출렁)
      for (let x = 190; x <= 450; x++) {
        const k = (x - 190) / 260;
        const y = 138 + bob + Math.round(5 * Math.sin(k * Math.PI) + Math.sin(t / 24 + x / 17) * 1.2);
        g.fillStyle = C.wine;
        g.fillRect(x, y + 1, 1, 1);
        g.fillStyle = C.red;
        g.fillRect(x, y, 1, 1);
      }
      if (phase === 'press') {
        if (Math.floor(t / 32) % 2 === 0) drawText(g, '— 눌러서 시작 —', 320, 196, { font: 'md', align: 'center', color: C.paper, shadow: true });
      } else {
        const a = Math.min(1, menuT / 14);
        g.globalAlpha = a;
        buttons.render(g);
        g.globalAlpha = 1;
      }
      // 하단
      const [col, label] = syncBadge();
      g.fillStyle = 'rgba(11,10,26,0.88)';
      g.fillRect(0, 326, 14 + measureText(label, 'sm') + 8, 16);
      g.fillStyle = C.ink;
      g.fillRect(6, 332, 4, 4);
      g.fillStyle = col;
      g.fillRect(7, 333, 2, 2);
      drawText(g, label, 14, 331, { font: 'sm', color: col, shadow: true });
      drawText(g, '은박 모자 착용 권장', 320, 343, { font: 'sm', align: 'center', color: C.fog, shadow: true });
      drawText(g, VERSION, 634, 346, { font: 'sm', align: 'right', color: C.gray, shadow: true });
    },
    onInput(ev) {
      if (phase === 'press') {
        if (ev.type === 'pointerup' || (ev.type === 'keydown' && ev.key !== 'Shift')) {
          if (ev.type === 'pointerup' && ev.afterLongPress) return;
          phase = 'menu';
          menuT = 0;
          ctx.audio.unlock();
          ctx.audio.playSfx('sfx_ui_click');
          ctx.audio.playBgm('bgm_title');
          buttons.set(items());
        }
        return;
      }
      const id = buttons.onInput(ev);
      if (id) act(id);
    },
    exit() {},
    get __test() { return { phase, t, menuT }; },
  };
}
