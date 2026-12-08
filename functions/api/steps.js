// POST /api/steps — log N steps for today (HKT). Body: { steps: 10 }.
// Auth required. Returns the day's total + target + target_met.
import { jsonResponse, hktTodayServer } from './_lib/config.js';
import { currentUser } from './_lib/auth.js';
import { addSteps, getDailyTarget } from './_lib/db.js';

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405);
  const user = await currentUser(request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  let n = 10;
  try {
    const body = await request.json();
    n = Math.max(0, Math.floor(Number(body.steps) || 0));
  } catch {
    /* keep default */
  }

  const date = hktTodayServer();
  const target = await getDailyTarget(env.DB, user.id);
  const row = await addSteps(env.DB, user.id, date, n, target);
  return jsonResponse({ date, steps: row.steps, target: row.target, target_met: row.target_met });
}
