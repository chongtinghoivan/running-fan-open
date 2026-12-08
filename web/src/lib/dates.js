// HKT (Asia/Hong_Kong, UTC+8, no DST) calendar-date helpers.
// Day boundaries for the habit graph are ALWAYS HKT.

const HKT_TZ = 'Asia/Hong_Kong';

// 'YYYY-MM-DD' for the given moment in HKT. Uses a zero-padded regional
// locale so the result is a stable, string-comparable date.
export function hktDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HKT_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function hktToday() {
  return hktDateString(new Date());
}

export function hktCurrentYear() {
  return Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: HKT_TZ,
    year: 'numeric',
  }).format(new Date()));
}

// One HKT calendar date (zero-padded string) plus a numeric day-of-week
// index where 0 = Monday … 6 = Sunday. HKT is fixed UTC+8, so stepping a
// UTC midnight by 24h maps 1:1 onto an HKT calendar date — no DST drift.
export function buildHktDateList(year, upToHktDate) {
  const pad2 = (n) => String(n).padStart(2, '0');
  const out = [];
  let ts = Date.UTC(year, 0, 1); // Jan 1 00:00 UTC -> Jan 08:00 HKT
  while (true) {
    const y = Number(new Date(ts).getUTCFullYear());
    const dateStr = `${y}-${pad2(new Date(ts).getUTCMonth() + 1)}-${pad2(new Date(ts).getUTCDate())}`;
    // The HKT date for a UTC-midnight moment equals the UTC calendar date
    // here because HKT is strictly ahead of UTC.
    if (dateStr > upToHktDate) break;
    const dow = new Date(ts).getUTCDay(); // 0=Sun
    out.push({ date: dateStr, mono: (dow + 6) % 7 }); // 0=Mon
    ts += 86400000;
  }
  return out;
}

// Map a flat list of {date, mono, ...} day objects into GitHub-style weeks:
// an array of rows (7) x columns (weeks). Rows are Mon..Sun.
export function toGrid(days) {
  if (days.length === 0) return { cells: [], rows: 7 };
  const firstMono = days[0].mono; // 0..6, how many blanks before Jan 1
  const cells = [
    ...Array(firstMono).fill(null), // leading blanks
    ...days.map((d) => d),
  ];
  return { cells, rows: 7 };
}
