// 로그인·가입·복구·계정 화면. 캔버스 위에 DOM 오버레이 폼(접근성: label·role=alert·키보드, 입력 16px 이상).
import { createBackdrop, enterGame, GUEST_KEY, ACCOUNT_HINT } from './title.js';
import { createSave } from '../../shared/save.js';

const ERRORS = {
  BAD_CREDENTIALS: '닉네임 또는 비밀번호가 맞지 않아요.',
  LOCKED: '시도가 너무 많아서 잠겼어요. 15분 뒤에 다시 해 주세요.',
  RATE_LIMITED: '요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.',
  NICKNAME_TAKEN: '이미 있는 닉네임이에요.',
  BAD_NICKNAME: '닉네임은 한글·영문·숫자·_- 로 2~12자여야 해요.',
  WEAK_PASSWORD: '비밀번호는 8~64자여야 해요.',
  UNDER14: '만 14세 이상만 가입할 수 있어요.',
  BAD_RECOVERY: '복구 코드가 맞지 않아요.',
  BAD_CONFIRM: '확인 문구가 맞지 않아요.',
  BAD_PASSWORD: '비밀번호가 맞지 않아요.',
  NETWORK: '서버에 연결할 수 없어요. 게스트로 먼저 즐길 수 있어요.',
  BAD_ORIGIN: '요청이 거부됐어요. 페이지를 새로 고침해 주세요.',
};
const DELETE_PHRASE = '모든 데이터를 지울게요';

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
  return e;
}

function errText(res) {
  return ERRORS[res.code] || res.message || '문제가 생겼어요. 잠시 뒤에 다시 해 주세요.';
}

export function createLoginScene(ctx) {
  const backdrop = createBackdrop(ctx);
  let root = null;
  let params = {};
  let tab = 'login';
  let busy = false;
  let onResize = null;
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); back(); } };

  const st = ctx.state;
  const sfx = (n) => ctx.audio.playSfx(n);

  function setScaleVar() {
    const sc = ctx.renderer.viewport.scale;
    root.style.setProperty('--k', String(Math.min(1.6, Math.max(1, sc / 2.2))));
  }

  function finish() {
    const next = params.next || 'title';
    if (next === 'hub' && ctx.scenes.has('hub')) { enterGame(ctx); return; }
    if (next === 'hub') ctx.ui.toast('허브는 아직 준비 중이에요');
    ctx.scenes.go(next === 'hub' ? 'title' : next);
  }

  function back() {
    sfx('sfx_ui_cancel');
    ctx.scenes.go(params.back || 'title');
  }

  function render(view, data) {
    root.replaceChildren();
    const card = h('div', { class: 'card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title' });
    root.append(card);
    const focusEl = view === 'auth' ? buildAuth(card) : view === 'code' ? buildCode(card, data) : view === 'recover' ? buildRecover(card) : view === 'delete' ? buildDelete(card) : buildAccount(card);
    setScaleVar();
    if (focusEl) focusEl.focus();
  }

  const alertBox = () => h('div', { class: 'alert', role: 'alert', 'aria-live': 'assertive' });
  function setBusy(card, b, alertEl, msg) {
    busy = b;
    for (const el of card.querySelectorAll('button, input')) el.disabled = b || el.dataset.lock === '1';
    if (alertEl) alertEl.textContent = msg || '';
  }

  async function afterAuth(nick) {
    st.user = { nick };
    st.guest = false;
    try { window.localStorage.removeItem(GUEST_KEY); window.localStorage.setItem(ACCOUNT_HINT, '1'); } catch { /* 저장 불가 */ }
    ctx.saveSync.setGuest(false);
    await ctx.saveSync.onLogin();
    st.save = ctx.saveSync.load();
    st.story = { flags: [...st.save.flags] };
    const s = st.save.settings || {};
    ctx.audio.setVolume({ bgm: s.bgm, sfx: s.sfx });
  }

  // ───────── 로그인/가입 ─────────
  function buildAuth(card) {
    const reg = tab === 'register';
    const msg = alertBox();
    const nick = h('input', { type: 'text', id: 'f-nick', name: 'nick', autocomplete: 'username', maxlength: '12', required: true, autocapitalize: 'off', spellcheck: 'false' });
    const pw = h('input', { type: 'password', id: 'f-pw', name: 'password', autocomplete: reg ? 'new-password' : 'current-password', maxlength: '64', required: true });
    const age = h('input', { type: 'checkbox', id: 'f-age' });
    const form = h('form', { novalidate: true, onsubmit: onSubmit },
      h('label', { class: 'field', for: 'f-nick' }, h('span', {}, '닉네임'), nick),
      h('label', { class: 'field', for: 'f-pw' }, h('span', {}, '비밀번호'), pw),
      reg ? h('label', { class: 'check' }, age, h('span', {}, '만 14세 이상이에요.')) : null,
      reg ? h('p', { class: 'muted' }, '닉네임 2~12자(한글·영문·숫자·_-), 비밀번호 8자 이상. 가입하면 복구 코드를 한 번만 보여 드려요.') : null,
      msg,
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'submit' }, reg ? '가입하기' : '로그인'),
        h('button', { class: 'btn ghost', type: 'button', onclick: guest }, '게스트로 시작')),
      h('div', { class: 'row' },
        !reg ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { sfx('sfx_ui_click'); render('recover'); } }, '비밀번호를 잊었어요') : null,
        h('button', { class: 'btn ghost', type: 'button', onclick: back }, '뒤로')));
    const tabBtn = (id, label) => h('button', { class: 'tab', type: 'button', role: 'tab', 'aria-selected': String(tab === id), onclick: () => { if (tab !== id) { sfx('sfx_ui_click'); tab = id; render('auth'); } } }, label);
    card.append(h('h1', { id: 'dlg-title' }, '딥 스테이트 접속'), h('div', { class: 'tabs', role: 'tablist' }, tabBtn('login', '로그인'), tabBtn('register', '가입')), form);

    async function onSubmit(e) {
      e.preventDefault();
      if (busy) return;
      const nickV = nick.value.trim();
      const pwV = pw.value;
      if (!nickV || !pwV) { msg.textContent = '닉네임과 비밀번호를 입력해 주세요.'; (nickV ? pw : nick).focus(); sfx('sfx_ui_cancel'); return; }
      if (reg && !age.checked) { msg.textContent = '만 14세 이상만 가입할 수 있어요. 체크해 주세요.'; age.focus(); sfx('sfx_ui_cancel'); return; }
      setBusy(card, true, msg, reg ? '가입 중…' : '접속 중…');
      const res = reg ? await ctx.api.register({ nick: nickV, password: pwV, ageConfirmed: true }) : await ctx.api.login({ nick: nickV, password: pwV });
      if (!res.ok) { setBusy(card, false, msg, errText(res)); sfx('sfx_ui_cancel'); (res.code === 'BAD_NICKNAME' || res.code === 'NICKNAME_TAKEN' ? nick : pw).focus(); return; }
      const name = (res.data && res.data.user && res.data.user.nick) || nickV;
      await afterAuth(name);
      sfx('sfx_relic_get');
      if (reg && res.data.recoveryCode) render('code', { code: res.data.recoveryCode, title: '가입 완료!', after: finish });
      else { ctx.ui.toast(`${name} 님, 어서 오세요`); finish(); }
    }
    return nick;
  }

  function guest() {
    try { window.localStorage.setItem(GUEST_KEY, '1'); } catch { /* 저장 불가 */ }
    st.user = null;
    st.guest = true;
    ctx.saveSync.setGuest(true);
    sfx('sfx_ui_click');
    ctx.ui.toast('게스트로 시작해요. 이 기기에만 저장돼요.');
    finish();
  }

  // ───────── 복구 코드 표시(1회) ─────────
  function buildCode(card, { code, title, after }) {
    const ok = h('input', { type: 'checkbox', id: 'f-ok' });
    const cont = h('button', { class: 'btn', type: 'button', disabled: true, 'data-lock': '1', onclick: () => { sfx('sfx_ui_click'); after(); } }, '계속');
    ok.addEventListener('change', () => { cont.disabled = !ok.checked; cont.dataset.lock = ok.checked ? '0' : '1'; });
    const status = h('div', { class: 'alert', role: 'status', 'aria-live': 'polite' });
    const copy = h('button', {
      class: 'btn ghost',
      type: 'button',
      onclick: async () => {
        try { await navigator.clipboard.writeText(code); status.style.color = '#8dffc9'; status.textContent = '복사했어요.'; } catch { status.style.color = '#ff4d5e'; status.textContent = '복사하지 못했어요. 직접 적어 두세요.'; }
      },
    }, '복사');
    card.append(
      h('h1', { id: 'dlg-title' }, title),
      h('p', {}, '비밀번호를 잊었을 때 쓰는 복구 코드예요. ', h('strong', {}, '지금 한 번만'), ' 보여 드려요. 꼭 적어 두세요!'),
      h('code', { class: 'recovery', 'aria-label': '복구 코드' }, code),
      status,
      h('div', { class: 'row' }, copy),
      h('label', { class: 'check' }, ok, h('span', {}, '복구 코드를 안전한 곳에 적어 두었어요.')),
      h('div', { class: 'row' }, cont));
    return copy;
  }

  // ───────── 비밀번호 복구 ─────────
  function buildRecover(card) {
    const msg = alertBox();
    const nick = h('input', { type: 'text', id: 'r-nick', autocomplete: 'username', maxlength: '12', required: true, autocapitalize: 'off' });
    const code = h('input', { type: 'text', id: 'r-code', autocomplete: 'off', maxlength: '24', required: true, autocapitalize: 'characters', spellcheck: 'false', placeholder: 'XXXX-XXXX-XXXX-XXXX' });
    const pw = h('input', { type: 'password', id: 'r-pw', autocomplete: 'new-password', maxlength: '64', required: true });
    const form = h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      if (busy) return;
      if (!nick.value.trim() || !code.value.trim() || !pw.value) { msg.textContent = '모든 칸을 채워 주세요.'; sfx('sfx_ui_cancel'); return; }
      setBusy(card, true, msg, '확인 중…');
      const res = await ctx.api.recover({ nick: nick.value.trim(), recoveryCode: code.value.trim(), newPassword: pw.value });
      if (!res.ok) { setBusy(card, false, msg, errText(res)); sfx('sfx_ui_cancel'); return; }
      sfx('sfx_relic_get');
      tab = 'login';
      render('code', { code: res.data.recoveryCode, title: '비밀번호를 바꿨어요', after: () => render('auth') });
    } },
    h('label', { class: 'field', for: 'r-nick' }, h('span', {}, '닉네임'), nick),
    h('label', { class: 'field', for: 'r-code' }, h('span', {}, '복구 코드'), code),
    h('label', { class: 'field', for: 'r-pw' }, h('span', {}, '새 비밀번호'), pw),
    msg,
    h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'submit' }, '비밀번호 바꾸기'),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { sfx('sfx_ui_cancel'); render('auth'); } }, '뒤로')));
    card.append(h('h1', { id: 'dlg-title' }, '비밀번호 복구'), h('p', { class: 'muted' }, '가입할 때 받은 복구 코드가 필요해요. 바꾸고 나면 새 복구 코드를 드려요.'), form);
    return nick;
  }

  // ───────── 계정(로그인 상태) ─────────
  function buildAccount(card) {
    const msg = alertBox();
    card.append(
      h('h1', { id: 'dlg-title' }, '내 계정'),
      h('p', {}, `${st.user.nick} 님으로 접속 중이에요.`),
      h('p', { class: 'muted' }, '진행 상황은 이 계정에 자동으로 저장돼요.'),
      msg,
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', onclick: async () => {
          if (busy) return;
          setBusy(card, true, msg, '로그아웃 중…');
          await ctx.api.logout();
          try { window.localStorage.removeItem(ACCOUNT_HINT); } catch { /* 저장 불가 */ }
          st.user = null;
          st.guest = true;
          ctx.saveSync.setGuest(true);
          st.setSave(createSave({ now: Date.now() })); // 공용 기기 보호: 이 기기의 로컬 진행도 비운다(서버에는 그대로 있다)
          sfx('sfx_ui_cancel');
          ctx.ui.toast('로그아웃했어요');
          ctx.scenes.go('title');
        } }, '로그아웃'),
        h('button', { class: 'btn danger', type: 'button', onclick: () => { sfx('sfx_ui_click'); render('delete'); } }, '계정 삭제')),
      h('div', { class: 'row' }, h('button', { class: 'btn ghost', type: 'button', onclick: back }, '뒤로')));
    return card.querySelector('.btn');
  }

  function buildDelete(card) {
    const msg = alertBox();
    const pw = h('input', { type: 'password', id: 'd-pw', autocomplete: 'current-password', maxlength: '64', required: true });
    const phrase = h('input', { type: 'text', id: 'd-phrase', autocomplete: 'off', required: true, autocapitalize: 'off', spellcheck: 'false' });
    const form = h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      if (busy) return;
      if (phrase.value.trim() !== DELETE_PHRASE) { msg.textContent = `확인 문구를 정확히 입력해 주세요: ${DELETE_PHRASE}`; phrase.focus(); sfx('sfx_ui_cancel'); return; }
      setBusy(card, true, msg, '삭제 중…');
      const res = await ctx.api.deleteAccount({ password: pw.value, confirm: DELETE_PHRASE });
      if (!res.ok) { setBusy(card, false, msg, errText(res)); sfx('sfx_ui_cancel'); return; }
      st.user = null;
      st.guest = true;
      ctx.saveSync.setGuest(true);
      st.setSave(createSave({ now: Date.now() }));
      try { window.localStorage.removeItem(GUEST_KEY); window.localStorage.removeItem(ACCOUNT_HINT); } catch { /* 저장 불가 */ }
      ctx.ui.toast('계정과 데이터를 모두 지웠어요');
      ctx.scenes.go('title');
    } },
    h('p', { class: 'muted' }, '계정, 비밀번호, 저장된 진행 상황이 서버에서 모두 지워져요. 되돌릴 수 없어요.'),
    h('label', { class: 'field', for: 'd-pw' }, h('span', {}, '비밀번호'), pw),
    h('label', { class: 'field', for: 'd-phrase' }, h('span', {}, `확인 문구 입력: ${DELETE_PHRASE}`), phrase),
    msg,
    h('div', { class: 'row' },
      h('button', { class: 'btn danger', type: 'submit' }, '영구 삭제'),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { sfx('sfx_ui_cancel'); render('account'); } }, '취소')));
    card.append(h('h1', { id: 'dlg-title' }, '계정 삭제'), form);
    return pw;
  }

  return {
    enter(_c, p) {
      params = p || {};
      tab = params.tab || 'login';
      root = document.getElementById('overlay');
      root.hidden = false;
      onResize = () => setScaleVar();
      window.addEventListener('resize', onResize);
      root.addEventListener('keydown', onKey);
      ctx.audio.playBgm('bgm_title');
      render(st.user ? 'account' : 'auth');
    },
    update() { backdrop.update(); },
    render(g) { backdrop.render(g); },
    onInput(ev) {
      if (ev.type === 'keydown' && ev.key === 'Escape') back();
    },
    exit() {
      if (root) { root.hidden = true; root.replaceChildren(); root.removeEventListener('keydown', onKey); }
      if (onResize) window.removeEventListener('resize', onResize);
      onResize = null;
    },
  };
}
