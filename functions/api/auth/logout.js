// POST /api/auth/logout — clear the session cookie.
import { jsonResponse } from '../_lib/config.js';

export function onRequest(context) {
  return jsonResponse({ ok: true }, 200, {
    'set-cookie': 'rf_session=; Path=/; HttpOnly; Secure; Max-Age=0',
  });
}
