// Small display helpers shared by every view (registered on app.locals).

function validTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone || timeZone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

function formatDate(date, timeZone = 'UTC') {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone }).format(date);
}

function formatDateTime(date, timeZone = 'UTC') {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(date);
}

// 126 -> "2 min 6 sec", 3720 -> "1 hr 2 min".
function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours) return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`;
  if (minutes) return rest ? `${minutes} min ${rest} sec` : `${minutes} min`;
  return `${rest} sec`;
}

// +1.5 / -2 / 0, for showing changes between ratings.
function formatChange(value) {
  if (value === null || value === undefined) return '—';
  const rounded = Math.round(value * 10) / 10;
  return rounded > 0 ? `+${rounded}` : String(rounded);
}

function plural(count, word, pluralWord = word + 's') {
  return `${count} ${count === 1 ? word : pluralWord}`;
}

module.exports = { validTimeZone, formatDate, formatDateTime, formatDuration, formatChange, plural };

// "Tuesday, December 8" in the user's time zone.
function formatLongDate(date, timeZone = 'UTC') {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone }).format(date);
}

// "morning", "afternoon" or "evening" for a greeting.
function partOfDay(date, timeZone = 'UTC') {
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(date));
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  return 'evening';
}

module.exports.formatLongDate = formatLongDate;
module.exports.partOfDay = partOfDay;
