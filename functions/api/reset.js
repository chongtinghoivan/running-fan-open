// POST /api/reset — set today's steps to 0. Auth required.
import { jsonResponse, hktTodayServer } from './_lib/config.js';
import { currentUser } from './_lib/auth.js';
import { resetToday, getDailyTarget } from './_lib/db.js';

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405);
  const user = await currentUser(request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  const date = hktTodayServer();
  const target = await getDailyTarget(env.DB, user.id);
  const row = await resetToday(env.DB, user.id, date, target);
  return jsonResponse({ date, steps: 0, target, target_met: 0 });
}
