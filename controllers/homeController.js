const { activities } = require('../config/activities');
const { progressOverview } = require('../services/sessions');
const { partOfDay, formatLongDate } = require('../services/format');

// The closing reminder changes with the user's streak. Nothing here is invented: it only reflects their records.
function reminderFor(streaks, totalSessions) {
  if (streaks.practicedToday) {
    return {
      title: 'You made time for yourself today.',
      body: `Come back tomorrow to keep your ${streaks.current}-day streak going.`
    };
  }
  if (streaks.current > 0) {
    return {
      title: `Keep your ${streaks.current}-day streak going.`,
      body: 'A short session today keeps it alive. Even one round of slow breathing counts.'
    };
  }
  if (totalSessions > 0) {
    return {
      title: 'Pick up where you left off.',
      body: 'Every session counts, whenever you return. Choose whichever activity fits how you feel right now.'
    };
  }
  return {
    title: 'Start with one small step.',
    body: 'Your first session takes about five minutes. There’s no wrong way to begin.'
  };
}

exports.show = async (req, res) => {
  const { id, timeZone } = req.session.user;
  const overview = await progressOverview(id, timeZone);
  const now = new Date();
  const [featured] = activities;

  res.render('home', {
    title: 'Home',
    greeting: `Good ${partOfDay(now, timeZone)}`,
    today: formatLongDate(now, timeZone),
    returning: overview.totalSessions > 0,
    primaryActivity: featured,
    featured: activities,
    streaks: overview.streaks,
    totalSessions: overview.totalSessions,
    completedSessions: overview.completedSessions,
    totalSeconds: overview.totalSeconds,
    lastSession: overview.sessions[0] || null,
    recent: overview.sessions.slice(0, 4),
    reminder: reminderFor(overview.streaks, overview.totalSessions)
  });
};
