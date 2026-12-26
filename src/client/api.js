// 계약 §16.6 — fetch 주입형 API 래퍼. 모든 메서드는 throw 하지 않고 결과 객체를 반환한다.

async function readBody(res) {
  try {
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  } catch {
    return null; // JSON 이 아니거나 본문이 깨짐
  }
}

function toResult(res, data) {
  if (res.ok) return { ok: true, status: res.status, data };
  const err = data && typeof data === 'object' ? data.error : null;
  return {
    ok: false,
    status: res.status,
    code: err && typeof err.code === 'string' ? err.code : `HTTP_${res.status}`,
    message: err && typeof err.message === 'string' ? err.message : '',
    data,
  };
}

export function createApi({ fetch, base = '' }) {
  async function call(method, path, body) {
    const init = { method, credentials: 'same-origin' };
    // 서버는 변경 요청에 JSON Content-Type 을 요구(§15.5) → 본문이 없어도 {} 를 보낸다
    if (method !== 'GET') {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body ?? {});
    }
    try {
      const res = await fetch(base + path, init);
      return toResult(res, await readBody(res));
    } catch {
      return { ok: false, status: 0, code: 'NETWORK', message: '네트워크에 연결할 수 없어요.', data: null };
    }
  }

  return {
    register: ({ nick, password, ageConfirmed }) => call('POST', '/api/auth/register', { nick, password, ageConfirmed }),
    login: ({ nick, password }) => call('POST', '/api/auth/login', { nick, password }),
    logout: () => call('POST', '/api/auth/logout', {}),
    recover: ({ nick, recoveryCode, newPassword }) =>
      call('POST', '/api/auth/recover', { nick, recoveryCode, newPassword }),
    me: () => call('GET', '/api/me'),
    getSave: () => call('GET', '/api/save'),
    putSave: (save) => call('PUT', '/api/save', { save }),
    deleteSave: (confirm) => call('DELETE', '/api/save', { confirm }),
    deleteAccount: ({ password, confirm }) => call('DELETE', '/api/account', { password, confirm }),
    health: () => call('GET', '/api/health'),
  };
}
