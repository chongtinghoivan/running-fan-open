// Google OIDC helpers. The OAuth flow itself is orchestrated by the Pages
// Functions in /api/auth/google and /api/auth/google/callback; this module
// provides the two reusable pieces: code→token exchange and id_token
// signature verification against Google's JWKS.
//
// Secrets required in wrangler vars:
//   GOOGLE_CLIENT_ID      – Google Cloud → APIs & Services → Credentials
//   GOOGLE_CLIENT_SECRET  – same place
//   SESSION_SECRET        – a random string, e.g. `openssl rand -hex 32`

// base64url -> Uint8Array, without Node's Buffer (Workers doesn't have it).
function b64ToBytes(b64urlStr) {
  let s = b64urlStr.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

// Cache JWKS for 1 hour.
let jwksCache = { at: 0, keys: null };
async function fetchJWKS() {
  if (jwksCache.keys && Date.now() - jwksCache.at < 3600_000) return jwksCache.keys;
  const res = await fetch(GOOGLE_JWKS_URL);
  const data = await res.json();
  jwksCache = { at: Date.now(), keys: data.keys };
  return jwksCache.keys;
}

// --- Pure-JS RSA (PKCS#1 v1.5 / RS256) verification for Workers ---------
// Cloudflare Workers' WebCrypto does NOT support importing/verifying
// RSASSA-PKCS1-v15 keys ("Unrecognized key import algorithm"). So we verify
// the JWS signature by hand: SHA-256 (WebCrypto, which IS supported) +
// EMSA-PKCS1-v1_5 unpadding + s^e mod n with BigInt + byte compare.

function b64urlToBigInt(b64urlStr) {
  const bytes = b64ToBytes(b64urlStr);
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return n;
}
function bigIntToBytes(big, len) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) { out[i] = Number(big & 0xffn); big >>= 8n; }
  return out;
}
function modPow(base, exp, mod) {
  let result = 1n;
  base = base % mod;
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod;
    exp >>= 1n;
    base = (base * base) % mod;
  }
  return result;
}

// Returns true if `b64urlSig` is a valid RSASSA-PKCS1-v1_5 / RS256 signature
// over `signingInput` under the public key in `jwk` ({ n, e } base64url).
async function verifyRsaPcks1v15(signingInput, b64urlSig, jwk) {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(signingInput))
  );
  // NIST/RFC 3379 DigestInfo prefix for SHA-256:
  //   SEQUENCE { AlgorithmIdentifier { id-sha256 (2.16.840.1.101.3.4.2.1), NULL }, OCTET STRING }
  // 19-byte prefix; tLen = 19 + 32 (SHA-256 digest) = 51 for a 2048-bit key.
  const SHA256_DIGEST_INFO = new Uint8Array([
    0x30, 0x31,
    0x30, 0x0d,
    0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01, 0x05, 0x00,
    0x04, 0x20,
  ]);
  const tLen = SHA256_DIGEST_INFO.length + digest.length; // 19 + 32 = 51
  const k = b64ToBytes(jwk.n).length; // modulus byte length (e.g. 256 for 2048-bit)
  // EM = 00 || 01 || PS || 00 || T  →  total = 3 + psLen + tLen = k
  if (tLen + 3 > k) return false;
  const psLen = k - tLen - 3;
  const expected = new Uint8Array(k);
  expected[0] = 0x00;
  expected[1] = 0x01;
  for (let i = 0; i < psLen; i++) expected[2 + i] = 0xff;
  expected[2 + psLen] = 0x00;
  expected.set(SHA256_DIGEST_INFO, 2 + psLen + 1);
  expected.set(digest, 2 + psLen + 1 + SHA256_DIGEST_INFO.length);

  const n = b64urlToBigInt(jwk.n);
  const e = b64urlToBigInt(jwk.e);
  const s = b64urlToBigInt(b64urlSig);
  if (s < 0n || s >= n) return false;
  const recovered = bigIntToBytes(modPow(s, e, n), k);
  for (let i = 0; i < k; i++) if (recovered[i] !== expected[i]) return false;
  return true;
}

async function verifyIdToken(idToken) {
  const [b64header, b64payload, b64sig] = idToken.split('.');
  const pad = (s) => s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const header = JSON.parse(new TextDecoder().decode(b64ToBytes(pad(b64header))));
  const payload = JSON.parse(new TextDecoder().decode(b64ToBytes(pad(b64payload))));

  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Invalid issuer');
  }
  if (payload.exp * 1000 < Date.now()) {
    throw new Error('Token expired');
  }

  const keys = await fetchJWKS();
  const key = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!key) throw new Error('JWKS: no matching key');

  const ok = await verifyRsaPcks1v15(`${b64header}.${b64payload}`, b64sig, key);
  if (!ok) throw new Error('Signature verification failed');
  return payload;
}

export { verifyRsaPcks1v15 };

// Exchange the authorization code for an id_token and verify it.
export async function exchangeCode(code, env, redirectUri) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const data = await res.json();
  if (!data.id_token) throw new Error('No id_token in token response: ' + JSON.stringify(data));
  return verifyIdToken(data.id_token);
}

export { verifyIdToken };
