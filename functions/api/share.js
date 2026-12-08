// POST /api/share — create (or return the existing) read-only share token
// for the signed-in user. Auth required.
// Response: { share_url: 'https://.../share/<token>' }
import { jsonResponse, baseUrl } from './_lib/config.js';
import { currentUser } from './_lib/auth.js';
import { createShareToken } from './_lib/db.js';

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405);
  const user = await currentUser(request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  const token = await createShareToken(env.DB, user.id);
  const base = baseUrl(request, env);
  return jsonResponse({
    token,
    share_url: `${base}/share/${token}`,
  });
}
