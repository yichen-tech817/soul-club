// 兑换码客户端：只有配置了 window.SOUL_API 才会走服务端核销
const API = String(window.SOUL_API || '').replace(/\/$/, '');

export function configured() {
  return !!API;
}

function device() {
  let d = null;
  try { d = localStorage.getItem('sl.device'); } catch (e) {}
  if (!d) {
    d = (crypto && crypto.randomUUID) ? crypto.randomUUID() : 'd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem('sl.device', d); } catch (e) {}
  }
  return d;
}

const MESSAGES = {
  invalid_code: '这个码不存在，检查一下有没有输错',
  code_used: '这个码已经被用过了',
  bad_input: '码的格式不对',
  bad_json: '请求格式不对',
  server_not_configured: '服务端还没配好密钥',
  not_found: '接口地址不对'
};

function msg(e) {
  return MESSAGES[e] || '出了点问题，稍后再试';
}

export async function redeem(code) {
  if (!API) return { ok: false, message: '还没有配置服务端' };
  try {
    const res = await fetch(API + '/api/redeem', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: String(code || '').trim(), device: device() })
    });
    const data = await res.json().catch(() => ({}));
    if (data.ok && data.token) {
      try { localStorage.setItem('sl.token', data.token); } catch (e) {}
      return { ok: true };
    }
    return { ok: false, message: msg(data.error) };
  } catch (e) {
    return { ok: false, message: '网络不通，检查一下再试' };
  }
}

export async function verify() {
  if (!API) return null;
  let token = null;
  try { token = localStorage.getItem('sl.token'); } catch (e) {}
  if (!token) return false;
  try {
    const res = await fetch(`${API}/api/entitlement?device=${encodeURIComponent(device())}&token=${encodeURIComponent(token)}`);
    const data = await res.json().catch(() => ({}));
    return !!data.ok;
  } catch (e) {
    return null; // 网络问题：不否定已有权益
  }
}

export function clearToken() {
  try { localStorage.removeItem('sl.token'); } catch (e) {}
}
