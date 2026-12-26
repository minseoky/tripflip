// 설정: 볼륨 2개·음소거·전체화면·빠른 연출·화면 배율·계정·진행 초기화(2단계 확인).
import { drawText, C } from '../text.js';
import { createBackdrop } from './title.js';
import { createSave } from '../../shared/save.js';
import { normalizePadMode } from '../stick.js';

export const RESET_PHRASE = '진행을 초기화할게요';

/** 진행 초기화: 로그인 상태면 서버 DELETE /api/save, 게스트면 로컬 새 세이브. 설정(볼륨 등)은 유지한다. */
export async function resetProgress(ctx) {
  const st = ctx.state;
  const keep = st.save.settings;
  if (st.user) {
    const res = await ctx.api.deleteSave(RESET_PHRASE);
    if (!res.ok) return { ok: false, message: res.message || '서버에서 초기화하지 못했어요.' };
    st.setSave({ ...res.data.save, settings: keep });
  } else {
    st.setSave({ ...createSave({ now: Date.now() }), settings: keep });
  }
  if (ctx.saveSync.flush) await ctx.saveSync.flush();
  st.run = null;
  st.explore = null;
  return { ok: true };
}

const ROWS = ['bgm', 'sfx', 'mute', 'fullscreen', 'fast', 'scale', 'pad', 'account', 'reset', 'back'];
const LABEL = { bgm: '배경음악', sfx: '효과음', mute: '음소거', fullscreen: '전체 화면', fast: '빠른 연출', scale: '화면 배율', pad: '이동 패드 방식', account: '계정', reset: '진행 초기화', back: '돌아가기' };
const PX = 124;
const PW = 392;
const Y0 = 70;
const RH = 24;
const TRACK_X = 330;
const TRACK_W = 130;
const SCALES = ['auto', 2, 3];
const PAD_MODES = ['buttons', 'stick'];
const PAD_LABEL = { buttons: '방향 버튼', stick: '조이스틱' };

export function createSettingsScene(ctx) {
  const backdrop = createBackdrop(ctx);
  let params = {};
  let focus = 0;
  let drag = null;
  let t = 0;
  let confirmUntil = 0;
  let vals = { bgm: 0.6, sfx: 0.8, fast: false, fullscreen: false, scale: 'auto', pad: 'buttons' };
  let dirty = false;

  const sfx = (n) => ctx.audio.playSfx(n);
  const rowY = (i) => Y0 + i * RH;
  const rowAt = (x, y) => {
    if (x < PX + 8 || x >= PX + PW - 8) return -1;
    const i = Math.floor((y - Y0) / RH);
    return i >= 0 && i < ROWS.length ? i : -1;
  };

  function commit() {
    if (!dirty) return;
    dirty = false;
    const st = ctx.state;
    st.setSave({ ...st.save, settings: { ...st.save.settings, bgm: round(vals.bgm), sfx: round(vals.sfx), fastAnim: !!vals.fast, fullscreen: !!vals.fullscreen, scale: vals.scale, padMode: vals.pad } });
  }
  const round = (v) => Math.round(v * 100) / 100;

  function setSlider(key, v) {
    v = Math.max(0, Math.min(1, Math.round(v * 20) / 20));
    if (v === vals[key]) return;
    vals[key] = v;
    ctx.audio.setVolume({ [key]: v });
    dirty = true;
  }

  function leave() {
    commit();
    sfx('sfx_ui_cancel');
    if (ctx.scenes.depth() > 1) ctx.scenes.pop();
    else ctx.scenes.go(params.returnTo || 'title');
  }

  function activate(id) {
    switch (id) {
      case 'mute': ctx.audio.mute(!ctx.audio.isMuted()); sfx('sfx_ui_click'); break;
      case 'fullscreen': ctx.renderer.toggleFullscreen().then(() => { vals.fullscreen = ctx.renderer.isFullscreen(); dirty = true; commit(); }); sfx('sfx_ui_click'); break;
      case 'fast': vals.fast = !vals.fast; dirty = true; sfx('sfx_ui_click'); commit(); break;
      case 'scale': cycleScale(1); break;
      case 'pad': cyclePad(1); break;
      case 'account': commit(); ctx.scenes.go('login', { next: 'title', back: 'settings' }); break;
      case 'reset':
        if (t < confirmUntil) {
          confirmUntil = 0;
          sfx('sfx_stamp');
          resetProgress(ctx).then((r) => {
            if (r.ok) { ctx.ui.toast('진행 상황을 초기화했어요'); loadVals(); } else ctx.ui.toast(r.message);
          });
        } else {
          confirmUntil = t + 240;
          sfx('sfx_status_debuff');
        }
        break;
      case 'back': leave(); break;
      default: break;
    }
  }

  function cycleScale(dir) {
    const i = SCALES.indexOf(vals.scale);
    vals.scale = SCALES[(i + dir + SCALES.length) % SCALES.length];
    ctx.renderer.setScale(vals.scale === 'auto' ? null : vals.scale);
    dirty = true;
    sfx('sfx_ui_click');
    commit();
  }

  function cyclePad(dir) {
    const i = PAD_MODES.indexOf(vals.pad);
    vals.pad = PAD_MODES[(i + dir + PAD_MODES.length) % PAD_MODES.length];
    if (ctx.input && ctx.input.setPadMode) ctx.input.setPadMode(vals.pad);
    dirty = true;
    sfx('sfx_ui_click');
    commit();
  }

  function adjust(id, dir) {
    if (id === 'bgm' || id === 'sfx') { setSlider(id, vals[id] + dir * 0.1); if (id === 'sfx') sfx('sfx_gold'); } else if (id === 'scale') cycleScale(dir);
    else if (id === 'pad') cyclePad(dir);
    else if (id === 'mute' || id === 'fullscreen' || id === 'fast') activate(id);
  }

  function loadVals() {
    const s = ctx.state.save.settings || {};
    vals = { bgm: s.bgm ?? 0.6, sfx: s.sfx ?? 0.8, fast: !!s.fastAnim, fullscreen: ctx.renderer.isFullscreen(), scale: s.scale ?? 'auto', pad: normalizePadMode(s.padMode) };
  }

  function sliderFromX(x) { return (x - TRACK_X) / TRACK_W; }

  return {
    enter(_c, p) {
      params = p || {};
      t = 0;
      focus = 0;
      dirty = false;
      loadVals();
    },
    update() { t++; backdrop.update(); },
    render(g) {
      backdrop.render(g);
      g.fillStyle = 'rgba(11,10,26,0.55)';
      g.fillRect(0, 0, 640, 360);
      ctx.renderer.drawNine(g, 'ui_frame_9', PX, 22, PW, 316);
      drawText(g, '설정', 320, 34, { font: 'lg', align: 'center', color: C.gold, shadow: true });
      ROWS.forEach((id, i) => {
        const y = rowY(i);
        const sel = i === focus;
        if (sel) {
          g.fillStyle = C.sea;
          g.fillRect(PX + 8, y, PW - 16, RH - 2);
          g.fillStyle = C.cyan;
          g.fillRect(PX + 8, y, 2, RH - 2);
          drawText(g, '▶', PX + 14, y + 7, { font: 'sm', color: C.gold });
        }
        const col = id === 'reset' ? (t < confirmUntil ? C.red : C.coral) : C.paper;
        drawText(g, id === 'reset' && t < confirmUntil ? '정말 지울까요? 한 번 더 누르세요' : LABEL[id], PX + 28, y + 6, { font: 'md', color: col, shadow: true });
        if (id === 'bgm' || id === 'sfx') {
          const v = vals[id];
          g.fillStyle = C.ink;
          g.fillRect(TRACK_X - 1, y + 9, TRACK_W + 2, 6);
          g.fillStyle = C.slate;
          g.fillRect(TRACK_X, y + 10, TRACK_W, 4);
          g.fillStyle = ctx.audio.isMuted() ? C.gray : C.cyan;
          g.fillRect(TRACK_X, y + 10, Math.round(TRACK_W * v), 4);
          const kx = TRACK_X + Math.round(TRACK_W * v);
          g.fillStyle = C.ink;
          g.fillRect(kx - 3, y + 5, 7, 14);
          g.fillStyle = sel ? C.gold : C.paper;
          g.fillRect(kx - 2, y + 6, 5, 12);
          drawText(g, `${Math.round(v * 100)}`, PX + PW - 20, y + 8, { font: 'sm', align: 'right', color: C.fog });
        } else if (id === 'mute' || id === 'fullscreen' || id === 'fast') {
          const on = id === 'mute' ? ctx.audio.isMuted() : id === 'fullscreen' ? vals.fullscreen : vals.fast;
          g.fillStyle = C.ink;
          g.fillRect(TRACK_X, y + 5, 36, 14);
          g.fillStyle = on ? C.teal : C.slate;
          g.fillRect(TRACK_X + 1, y + 6, 34, 12);
          g.fillStyle = on ? C.glow : C.fog;
          g.fillRect(TRACK_X + (on ? 21 : 2), y + 7, 12, 10);
          drawText(g, on ? '켜짐' : '꺼짐', TRACK_X + 44, y + 8, { font: 'sm', color: on ? C.glow : C.fog });
        } else if (id === 'scale') {
          drawText(g, `◀ ${vals.scale === 'auto' ? '자동' : `${vals.scale}배`} ▶`, TRACK_X, y + 7, { font: 'md', color: C.gold, shadow: true });
        } else if (id === 'pad') {
          drawText(g, `◀ ${PAD_LABEL[vals.pad]} ▶`, TRACK_X, y + 7, { font: 'md', color: C.gold, shadow: true });
          if (!(ctx.input && ctx.input.virtualPad && ctx.input.virtualPad.enabled)) drawText(g, '터치용', PX + PW - 16, y + 8, { font: 'sm', align: 'right', color: sel ? C.paper : C.fog });
        } else if (id === 'account') {
          const u = ctx.state.user;
          drawText(g, u ? `${u.nick} 님 (관리)` : '게스트 (로그인·가입)', TRACK_X, y + 7, { font: 'sm', color: C.cyan, shadow: true });
        }
      });
      const touchPad = ctx.input && ctx.input.virtualPad && ctx.input.virtualPad.enabled;
      const hint = ROWS[focus] === 'pad' && !touchPad ? '이동 패드는 터치 기기에서 사용해요 (PC 에서는 나타나지 않아요)' : '↑↓ 이동 · ←→ 조절 · Enter 선택 · Esc 닫기';
      drawText(g, hint, 320, 320, { font: 'sm', align: 'center', color: ROWS[focus] === 'pad' && !touchPad ? C.fog : C.gray });
    },
    onInput(ev) {
      if (ev.type === 'pointermove') {
        if (drag) { setSlider(drag, sliderFromX(ev.x)); return; }
        const i = rowAt(ev.x, ev.y);
        if (i >= 0 && i !== focus) { focus = i; sfx('sfx_card_hover'); }
      } else if (ev.type === 'pointerdown' && ev.button === 0) {
        const i = rowAt(ev.x, ev.y);
        if (i < 0) return;
        focus = i;
        const id = ROWS[i];
        if ((id === 'bgm' || id === 'sfx') && ev.x >= TRACK_X - 8 && ev.x <= TRACK_X + TRACK_W + 8) { drag = id; setSlider(id, sliderFromX(ev.x)); }
      } else if (ev.type === 'pointerup') {
        if (drag) { if (drag === 'sfx') sfx('sfx_gold'); drag = null; commit(); return; }
        const i = rowAt(ev.x, ev.y);
        if (i >= 0 && !ev.afterLongPress && i === focus) {
          const id = ROWS[i];
          if (id !== 'bgm' && id !== 'sfx') activate(id);
        }
      } else if (ev.type === 'keydown') {
        const id = ROWS[focus];
        if (ev.key === 'Escape') leave();
        else if (ev.key === 'ArrowDown') { focus = (focus + 1) % ROWS.length; sfx('sfx_card_hover'); } else if (ev.key === 'ArrowUp') { focus = (focus + ROWS.length - 1) % ROWS.length; sfx('sfx_card_hover'); } else if (ev.key === 'ArrowLeft') adjust(id, -1);
        else if (ev.key === 'ArrowRight') adjust(id, 1);
        else if (ev.key === 'Enter' || ev.key === ' ') { if (id !== 'bgm' && id !== 'sfx') activate(id); }
      } else if (ev.type === 'keyup') {
        commit();
      }
    },
    exit() { commit(); },
  };
}
