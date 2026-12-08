// POST /api/sounds/active → switch which sound plays. Body: { id }
//   id = 'default'           → the built-in 660 Hz beep
//   id = "<user_sound_files.id>" → that uploaded file (must belong to this user)
// Never deletes uploads. Returns { active }.
import { jsonResponse } from '../_lib/config.js';
import { currentUser } from '../_lib/auth.js';

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405);
  const user = await currentUser(request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: 'bad json' }, 400); }
  const id = body.id;

  if (id === 'default') {
    await env.DB.prepare("UPDATE users SET active_sound = 'default' WHERE id = ?").bind(user.id).run();
    return jsonResponse({ active: 'default' });
  }

  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) return jsonResponse({ error: 'bad id' }, 400);
  const row = await env.DB
    .prepare('SELECT id FROM user_sound_files WHERE id = ? AND user_id = ?')
    .bind(numId, user.id)
    .first();
  if (!row) return jsonResponse({ error: 'not found' }, 404);

  await env.DB.prepare('UPDATE users SET active_sound = ? WHERE id = ?').bind(String(numId), user.id).run();
  return jsonResponse({ active: String(numId) });
}
