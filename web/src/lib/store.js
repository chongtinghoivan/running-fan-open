// Persistence layer. TODAY: browser localStorage (so the whole v0.1 habit
// graph is visible & testable with no backend). SHAPE: a small async
// interface so this file is the ONLY thing that changes when we wire the
// Cloudflare Worker + D1 in a later milestone — the UI never knows the
// difference.
//
// The stored record:
//   {
//     dailyTarget: 10000,                       // user-set target
//     runs: { "2026-12-06": { steps: 500, target: 10000 }, ... }
//   }
// `runs` is keyed by HKT date string. Each entry holds the cumulative steps
// for that day and the target that was in force (kept for history).

const STORAGE_KEY = 'runningfan.habit.v1';

export function getInitialTarget() {
  return 10000;
}

// Load the whole record. Safe on empty first run.
export async function loadRecord() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { dailyTarget: getInitialTarget(), runs: {} };
    const parsed = JSON.parse(raw);
    return {
      dailyTarget: parsed.dailyTarget ?? getInitialTarget(),
      runs: parsed.runs ?? {},
    };
  } catch {
    return { dailyTarget: getInitialTarget(), runs: {} };
  }
}

export async function setDailyTarget(steps) {
  const rec = await loadRecord();
  rec.dailyTarget = Math.max(0, Math.floor(Number(steps) || 0));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  return rec.dailyTarget;
}

// Add `n` steps (default 10) to today's HKT total. Returns the new total.
export async function addSteps(n = 10) {
  const rec = await loadRecord();
  const today = hktTodayLocal();
  const entry = rec.runs[today] || { steps: 0, target: rec.dailyTarget };
  entry.steps = Math.max(0, Math.floor(entry.steps) + Math.floor(n));
  entry.target = rec.dailyTarget;
  rec.runs[today] = entry;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  return entry.steps;
}

// "Set Zero": clear today's total only. Other days untouched.
export async function resetToday() {
  const rec = await loadRecord();
  const today = hktTodayLocal();
  rec.runs[today] = { steps: 0, target: rec.dailyTarget };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  return 0;
}

// Re-derive target_met for a given day (denormalised but fast to read).
export function dayState(run, fallbackTarget) {
  if (!run || (run.steps ?? 0) <= 0) return 'none';      // grey
  const target = run.target ?? fallbackTarget;
  if (target > 0 && run.steps >= target) return 'met';    // lighter green
  return 'started';                                       // darker green
}

// Local import of the HKT "today" string without re-exporting from dates.js
// into every consumer — single source stays in dates.js.
import { hktToday as hktTodayLocal } from './dates.js';
