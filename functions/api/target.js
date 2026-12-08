// POST /api/target — set the daily target. Body: { target: 10000 }.
import { jsonResponse } from './_lib/config.js';
import { currentUser } from './_lib/auth.js';
import { setDailyTarget } from './_lib/db.js';

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405);
  const user = await currentUser(request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  let target = 10000;
  try {
    const body = await request.json();
    target = Math.max(0, Math.floor(Number(body.target) || 0));
  } catch {
    /* keep default */
  }

  await setDailyTarget(env.DB, user.id, target);
  return jsonResponse({ daily_target: target });
}
