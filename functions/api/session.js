// GET /api/session — who am I? Returns the signed-in user, or { user: null }.
// The SPA calls this on load to decide whether to show sign-in or the app.
import { jsonResponse } from './_lib/config.js';
import { currentUser } from './_lib/auth.js';

export async function onRequest(context) {
  const { request, env } = context;
  const user = await currentUser(request, env);
  if (!user) return jsonResponse({ user: null });

  const row = await env.DB
    .prepare('SELECT id, display_name, email, avatar_url, daily_target FROM users WHERE id = ?')
    .bind(user.id)
    .first();
  if (!row) return jsonResponse({ user: null });

  return jsonResponse({
    user: {
      name: row.display_name,
      email: row.email,
      avatar: row.avatar_url,
      daily_target: row.daily_target,
    },
  });
}
