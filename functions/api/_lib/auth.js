// Auth resolution shared by the API routes.
import { sessionIdFromReq, verifySession } from './config.js';

// Returns the authenticated user's { id } or null (no valid session).
export async function currentUser(req, env) {
  const token = sessionIdFromReq(req);
  if (!token) return null;
  const sess = await verifySession(token, env.SESSION_SECRET);
  if (!sess) return null;
  // Confirm the user still exists (cheap; keeps deleted accounts honest).
  const row = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(sess.userId).first();
  return row ? { id: row.id, sub: sess.sub } : null;
}

export function requireUser(req, env) {
  // Called synchronously before awaiting currentUser in each route.
  return currentUser(req, env);
}
