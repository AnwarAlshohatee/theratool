// Pure calculations for streaks and check-in changes. No database access, so they are easy to test.
const { measures } = require('../config/checkin');

// The calendar day ("2026-12-08") a moment falls on in the user's time zone.
function dayKey(date, timeZone = 'UTC') {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function dayNumber(key) {
  const [year, month, day] = key.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86400000;
}

// A streak is a run of calendar days with at least one completed session.
// The current streak stays alive until the end of the day after the last practice.
function computeStreaks(dates, timeZone = 'UTC', now = new Date()) {
  const days = [...new Set(dates.map((date) => dayNumber(dayKey(date, timeZone))))].sort((a, b) => a - b);
  if (!days.length) return { current: 0, longest: 0, practicedToday: false };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = days[i] === days[i - 1] + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }

  const today = dayNumber(dayKey(now, timeZone));
  const last = days[days.length - 1];
  const current = last === today || last === today - 1 ? run : 0;
  return { current, longest, practicedToday: last === today };
}

// Change for each measure in one session, and whether it moved in the helpful direction.
function measureChanges(before, after) {
  return measures.map((measure) => {
    const change = after[measure.key] - before[measure.key];
    const improved = change !== 0 && (change > 0) === measure.higherIsBetter;
    return { ...measure, before: before[measure.key], after: after[measure.key], change, improved, worsened: change !== 0 && !improved };
  });
}

// True when both check-ins hold a 0–10 number for every measure. Records written by other
// versions of the app (or older ones) may not, and are left out of averages and charts.
function hasCompleteCheckIns(session) {
  return Boolean(session?.before && session?.after) && measures.every((measure) =>
    Number.isFinite(session.before[measure.key]) && Number.isFinite(session.after[measure.key]));
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

// Average before, after, and change for each measure across sessions that have both check-ins.
function averageChanges(sessions) {
  const complete = sessions.filter(hasCompleteCheckIns);
  return {
    count: complete.length,
    measures: measures.map((measure) => {
      const before = average(complete.map((session) => session.before[measure.key]));
      const after = average(complete.map((session) => session.after[measure.key]));
      return { ...measure, before, after, change: before === null ? null : after - before };
    })
  };
}

// Emotions added and no longer present between check-ins.
function emotionChanges(before, after) {
  before = Array.isArray(before) ? before : [];
  after = Array.isArray(after) ? after : [];
  return {
    added: after.filter((emotion) => !before.includes(emotion)),
    eased: before.filter((emotion) => !after.includes(emotion)),
    kept: before.filter((emotion) => after.includes(emotion))
  };
}

module.exports = { dayKey, computeStreaks, measureChanges, averageChanges, emotionChanges, average, hasCompleteCheckIns };
