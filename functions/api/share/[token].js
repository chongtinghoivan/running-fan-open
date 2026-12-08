// GET /api/share/[token] — read-only view of a user's graph by share token.
// No authentication: this is the link Ivan hands to connections. Returns a
// bounded snapshot (last 12 months) + the owner's display name so the
// viewer sees the streak without an account.
import { jsonResponse, hktTodayServer } from '../_lib/config.js';
import { resolveShareToken, yearGraph, getDailyTarget } from '../_lib/db.js';

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  // token = last path segment after /api/share/
  const token = url.pathname.split('/').filter(Boolean).pop() || '';

  const owner = await resolveShareToken(env.DB, token);
  if (!owner) return jsonResponse({ error: 'not_found' }, 404);

  const currentYear = new Date().getFullYear();
  const target = await getDailyTarget(env.DB, owner.id);

  // Fetch the current year so far + the previous full year (two graphs'
  // worth), which is plenty for a "watch the streak" share view.
  const runs = {};
  for (const y of [currentYear, currentYear - 1]) {
    const rows = await yearGraph(env.DB, owner.id, y);
    for (const r of rows) runs[r.run_date] = { steps: r.steps, target: r.target, target_met: r.target_met };
  }

  return jsonResponse({
    owner: { name: owner.display_name },
    target,
    today: hktTodayServer(),
    years: [currentYear, currentYear - 1],
    runs,
  });
}
