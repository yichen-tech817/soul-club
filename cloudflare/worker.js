// SOUL LAB 兑换码核销 API（Cloudflare Worker）
// 路由：
//   POST /api/redeem      { code, device }        → { ok, token }
//   GET  /api/entitlement?device=&token=          → { ok, exp }
// 绑定：KV 命名空间 CODES（兑换码）、ENTITLEMENTS（设备权益），环境变量 SECRET
const enc = new TextEncoder();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'content-type'
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS }
  });
}

function b64u(buf) {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sign(secret, msg) {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

const YEAR3 = 1000 * 60 * 60 * 24 * 365 * 3;

async function redeem(req, env) {
  if (!env.SECRET) return json({ error: 'server_not_configured' }, 500);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const code = String(body.code || '').trim().toUpperCase();
  const device = String(body.device || '').trim().slice(0, 64);
  if (!/^[A-Z0-9-]{6,32}$/.test(code) || !device) return json({ error: 'bad_input' }, 400);

  const raw = await env.CODES.get(code);
  if (!raw) return json({ error: 'invalid_code' }, 404);

  const rec = JSON.parse(raw);
  if (rec.used) return json({ error: 'code_used' }, 409);

  rec.used = true;
  rec.device = device;
  rec.usedAt = new Date().toISOString();
  await env.CODES.put(code, JSON.stringify(rec));
  await env.ENTITLEMENTS.put(device, JSON.stringify({ code, at: rec.usedAt }));

  const exp = Date.now() + YEAR3;
  const sig = await sign(env.SECRET, `${device}.${exp}`);
  return json({ ok: true, token: `${exp}.${sig}` });
}

async function check(url, env) {
  if (!env.SECRET) return json({ error: 'server_not_configured' }, 500);
  const device = url.searchParams.get('device') || '';
  const token = url.searchParams.get('token') || '';
  const [expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!device || !sig || !exp || Date.now() > exp) return json({ ok: false }, 401);
  const want = await sign(env.SECRET, `${device}.${exp}`);
  if (want !== sig) return json({ ok: false }, 401);
  const saved = await env.ENTITLEMENTS.get(device);
  if (!saved) return json({ ok: false }, 401);
  return json({ ok: true, exp });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (url.pathname === '/api/redeem' && req.method === 'POST') return redeem(req, env);
    if (url.pathname === '/api/entitlement' && req.method === 'GET') return check(url, env);
    if (url.pathname === '/api/health') return json({ ok: true, service: 'soul-lab-api' });
    return json({ error: 'not_found' }, 404);
  }
};
