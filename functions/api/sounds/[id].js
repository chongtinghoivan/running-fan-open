// /api/sounds/:id — one uploaded file's bytes (GET) or removal (DELETE).
//   GET    → raw audio bytes + stored Content-Type (404 if not this user's)
//   DELETE → remove the file; if it was the active one, fall back to 'default'.
// Both are owned by the user who uploaded them.
import { jsonResponse } from '../_lib/config.js';
import { currentUser } from '../_lib/auth.js';

async function ownedFile(context, id) {
  const { env } = context;
  const user = await currentUser(context.request, env);
  if (!user) return null;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) return null;
  return await env.DB
    .prepare('SELECT mime, data FROM user_sound_files WHERE id = ? AND user_id = ?')
    .bind(numId, user.id)
    .first();
}

export async function onRequestGet(context) {
  const { env, params } = context;
  const row = await ownedFile(context, params.id);
  if (!row) return jsonResponse({ error: 'not found' }, 404);
  const bytes = row.data instanceof Uint8Array ? row.data : Uint8Array.from(row.data);
  return new Response(bytes, {
    headers: { 'content-type': row.mime || 'application/octet-stream', 'cache-control': 'no-store' },
  });
}

export async function onRequestDelete(context) {
  const { env, params } = context;
  const user = await currentUser(context.request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);
  const numId = Number(params.id);
  if (!Number.isInteger(numId) || numId <= 0) return jsonResponse({ error: 'bad id' }, 400);

  await env.DB.prepare('DELETE FROM user_sound_files WHERE id = ? AND user_id = ?').bind(numId, user.id).run();
  // If the deleted file was the active one, fall back to the built-in beep.
  await env.DB
    .prepare("UPDATE users SET active_sound = 'default' WHERE id = ? AND active_sound = ?")
    .bind(user.id, String(numId))
    .run();
  return jsonResponse({ ok: true });
}
