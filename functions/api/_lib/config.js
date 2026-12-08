// Shared configuration + helpers for the Running Fan Pages Functions.

// App base URL. In dev (wrangler pages dev) this is http://localhost:8788.
// For production it's the origin the app is served from — set it via the
// APP_BASE_URL Pages var (e.g. https://your-project.pages.dev or your own
// custom domain). The Google OAuth redirect_uri MUST match a value you
// registered in your Google Cloud OAuth client.
export function baseUrl(req, env) {
  const h = new URL(req.url).hostname;
  const proto = h === 'localhost' ? 'http' : 'https';
  // Prefer an explicitly configured origin so the OAuth redirect is stable.
  if (env.APP_BASE_URL) return env.APP_BASE_URL.replace(/\/$/, '');
  return `${proto}://${h}`;
}

// Today's HKT date string, computed server-side (single source of truth so
// every device agrees on the day boundary).
export function hktTodayServer() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function jsonResponse(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

// --- Session (stateless, HMAC-signed token; secret from vars) --------
// Cloudflare Workers has NO Node Buffer; base64url helpers are browser-native.

function b64urlEncode(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function signHMAC(secret, data) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,   // extractable
    ['sign', 'verify']
  );
  const sig = await crypto.subtle.sign({ name: 'HMAC' }, key, new TextEncoder().encode(data));
  return b64urlEncode(new Uint8Array(sig));
}

function enc(str) {
  return b64urlEncode(new TextEncoder().encode(str));
}
function dec(s) {
  return new TextDecoder().decode(b64urlDecode(s));
}

export async function signSession(userId, sub, secret) {
  const payload = enc(JSON.stringify({ userId, sub, exp: Date.now() + 30 * 86400000 }));
  const sig = await signHMAC(secret, payload);
  return `${payload}.${sig}`;
}

export async function verifySession(token, secret) {
  try {
    if (typeof token !== 'string') return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = await signHMAC(secret, payload);
    // Constant-time-ish compare (good enough here).
    if (expected.length !== sig.length) return null;
    let ok = 0;
    for (let i = 0; i < expected.length; i++) ok |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
    if (ok !== 0) return null;
    const data = JSON.parse(dec(payload));
    if (data.exp && Date.now() > data.exp) return null;
    return data; // { userId, sub }
  } catch {
    return null;
  }
}

export function sessionIdFromReq(req) {
  const c = req.headers.get('cookie') || '';
  const m = c.match(/(?:^|;\s*)rf_session=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}
