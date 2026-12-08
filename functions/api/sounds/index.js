// /api/sounds — the user's tap-sound library.
//
//   GET  /api/sounds → { active, files: [{ id, filename, mime, size, created_at }] }
//   POST /api/sounds → upload a new file: { filename, mime, data(base64) }
//                        → { id, filename, mime, size }   (max 5 MB, audio/*)
//
// Other operations live on sibling routes:
//   GET/DELETE /api/sounds/:id  (download bytes / remove a file)
//   POST       /api/sounds/active  (switch which sound plays: 'default' or a file id)
//
// Switching never deletes your uploads — 'default' just points at the built-in
// 660 Hz beep, and the file bytes stay in the library for later.
import { jsonResponse } from '../_lib/config.js';
import { currentUser } from '../_lib/auth.js';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export async function onRequestGet(context) {
  const { env } = context;
  const user = await currentUser(context.request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  const files = await env.DB
    .prepare('SELECT id, filename, mime, length(data) AS size, created_at ' +
            'FROM user_sound_files WHERE user_id = ? ORDER BY id ASC')
    .bind(user.id)
    .all();
  const active = await env.DB
    .prepare('SELECT active_sound FROM users WHERE id = ?')
    .bind(user.id)
    .first();

  return jsonResponse({
    active: active?.active_sound || 'default',
    files: files.results.map((f) => ({ ...f, id: String(f.id) })),
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const user = await currentUser(request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: 'bad json' }, 400); }

  const mime = typeof body.mime === 'string' ? body.mime : 'audio/mpeg';
  if (!/^audio\//.test(mime)) return jsonResponse({ error: 'mime must be audio/*' }, 400);

  const b64 = typeof body.data === 'string' ? body.data : '';
  if (!b64) return jsonResponse({ error: 'data (base64) required' }, 400);
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  if (bytes.length === 0 || bytes.length > MAX_BYTES)
    return jsonResponse({ error: 'file must be 1 byte – 5 MB' }, 400);

  // A safe display name (fall back to something sensible if not provided).
  const filename = /^[\w.\-() ]{1,120}$/.test(body.filename || '') ? body.filename : `Sound ${(user.id ?? 0)}`;

  const res = await env.DB
    .prepare('INSERT INTO user_sound_files (user_id, filename, mime, data) VALUES (?, ?, ?, ?) ' +
            'RETURNING id')
    .bind(user.id, filename, mime, bytes)
    .run();
  const id = res.meta ? Number(res.meta.last_row_id) : Number(res.success && res.last_row_id) || 0;

  // Auto-activate the freshly uploaded file so the tap immediately uses it.
  if (id) {
    await env.DB.prepare('UPDATE users SET active_sound = ? WHERE id = ?').bind(String(id), user.id).run();
  }

  return jsonResponse({ ok: true, id: id ? String(id) : null, filename, mime, size: bytes.length });
}
