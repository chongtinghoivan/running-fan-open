// GET /api/auth/google — start the OAuth flow: build the Google consent URL
// and redirect the browser there. Front-end calls it via a full-page redirect.
import { baseUrl } from '../_lib/config.js';

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const base = baseUrl(request, env);
  const redirectUri = `${base}/api/auth/google/callback`;

  const consent = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  consent.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
  consent.searchParams.set('redirect_uri', redirectUri);
  consent.searchParams.set('response_type', 'code');
  consent.searchParams.set('scope', 'openid email profile');
  // `state` = where to return after a successful login.
  const back = url.searchParams.get('back') || '/';
  consent.searchParams.set('state', back);
  consent.searchParams.set('access_type', 'online');
  consent.searchParams.set('prompt', 'select_account');

  return Response.redirect(consent.toString(), 302);
}
