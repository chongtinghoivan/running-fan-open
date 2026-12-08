// GET /api/auth/google/callback — Google's post-consent redirect.
// Exchanges the code, verifies the id_token, upserts the user, sets a
// session cookie, and redirects the browser back to the SPA (state carries
// the return path).
import { baseUrl, jsonResponse } from '../../_lib/config.js';
import { exchangeCode } from '../../_lib/google.js';
import { upsertGoogleUser } from '../../_lib/db.js';
import { signSession } from '../../_lib/config.js';

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state') || '/';
  const base = baseUrl(request, env);

  if (url.searchParams.get('error')) {
    // NOTE: use new Response (not Response.redirect) — in this Pages Functions
    // runtime Response.redirect() silently drops the headers you pass it.
    return new Response(null, {
      status: 302,
      headers: { location: `${base}/#/auth-error?${encodeURIComponent(url.searchParams.get('error') || '')}` },
    });
  }
  if (!code) return jsonResponse({ error: 'missing code' }, 400);

  try {
    const payload = await exchangeCode(code, env, `${base}/api/auth/google/callback`);
    const user = await upsertGoogleUser(env.DB, payload);
    const session = await signSession(user.id, payload.sub, env.SESSION_SECRET);

    // Build the 302 with an explicit Response so the Set-Cookie header is
    // actually sent. (Response.redirect() in this runtime drops passed-in
    // headers, including Set-Cookie — which is why sign-in never stuck.)
    return new Response(null, {
      status: 302,
      headers: {
        location: `${base}/${state.replace(/^\/+/, '')}`,
        'set-cookie': `rf_session=${session}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}`,
      },
    });
  } catch (e) {
    return jsonResponse({ error: 'google_callback_failed', detail: e.message }, 502);
  }
}
