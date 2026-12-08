// GET /api/graph?year=2026 — the user's runs for that year + the list of
// years to offer in the selector. Auth required.
// Response:
//   { year, target, runs: [{date, steps, target, target_met}], years: [2027,2026] }
import { jsonResponse } from './_lib/config.js';
import { currentUser } from './_lib/auth.js';
import { yearGraph, yearsForUser, getDailyTarget } from './_lib/db.js';

export async function onRequest(context) {
  const { request, env } = context;
  const user = await currentUser(request, env);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  const url = new URL(request.url);
  const year = Number(url.searchParams.get('year')) || new Date().getFullYear();

  const target = await getDailyTarget(env.DB, user.id);
  const rows = await yearGraph(env.DB, user.id, year);
  const years = await yearsForUser(env.DB, user.id);

  // Normalise the shape the front-end expects: runs keyed by date string.
  const runs = {};
  for (const r of rows) {
    runs[r.run_date] = { steps: r.steps, target: r.target, target_met: r.target_met };
  }
  // Make sure the current year is always offered in the menu.
  const currentYear = new Date().getFullYear();
  const allYears = years.includes(currentYear) ? years : [currentYear, ...years];

  return jsonResponse({ year, target, runs, years: allYears });
}
