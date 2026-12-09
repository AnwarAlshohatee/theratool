// Database queries that combine every activity's sessions for one user.
const mongoose = require('mongoose');
const BreathingSession = require('../models/BreathingSession');
const ReframeSession = require('../models/ReframeSession');
const { byKind } = require('../config/activities');
const { computeStreaks, averageChanges } = require('./progress');
const { measures } = require('../config/checkin');

const sources = [
  { kind: 'breathing', Model: BreathingSession },
  { kind: 'reframe', Model: ReframeSession }
];

// Matches every record that counts as finished: new 'completed' ones, plus older
// records and reframe sessions, which have no status field at all.
// ($ne also matches documents where the field is missing.)
const countsAsCompleted = { status: { $ne: 'incomplete' } };

// The fields every session list needs, in one shape regardless of activity.
function summarize(kind, doc) {
  const activity = byKind[kind];
  return {
    kind,
    id: doc._id.toString(),
    title: activity.title,
    icon: activity.icon,
    completedAt: doc.completedAt,
    durationSeconds: doc.durationSeconds,
    incomplete: doc.status === 'incomplete',
    reviewUrl: `/sessions/${kind}/${doc._id}`
  };
}

async function allSummaries(userId) {
  const lists = await Promise.all(sources.map(({ kind, Model }) =>
    Model.find({ user: userId }, { completedAt: 1, durationSeconds: 1, status: 1 }).sort({ completedAt: -1 }).lean()
      .then((docs) => docs.map((doc) => summarize(kind, doc)))
  ));
  return lists.flat().sort((a, b) => b.completedAt - a.completedAt);
}

// Streaks, totals and recent activity: what the home page and dashboard both show.
// - sessions / totalSessions: everything saved, so incomplete practice still shows in history.
// - completedSessions and streaks: only finished sessions.
// - totalSeconds: all real practice time, incomplete included (that time was still practiced).
async function progressOverview(userId, timeZone) {
  const sessions = await allSummaries(userId);
  const completed = sessions.filter((session) => !session.incomplete);
  return {
    sessions,
    totalSessions: sessions.length,
    completedSessions: completed.length,
    totalSeconds: sessions.reduce((sum, session) => sum + session.durationSeconds, 0),
    streaks: computeStreaks(completed.map((session) => session.completedAt), timeZone)
  };
}

// Only sessions whose check-ins have a number for every measure, before and after.
const completeCheckInFilter = Object.fromEntries(measures.flatMap((measure) => [
  [`before.${measure.key}`, { $type: 'number' }],
  [`after.${measure.key}`, { $type: 'number' }]
]));

// Breathing check-in results, oldest first, for averages and charts.
async function breathingCheckIns(userId) {
  const sessions = await BreathingSession.find(
    { user: userId, ...completeCheckInFilter },
    { before: 1, after: 1, completedAt: 1 }
  ).sort({ completedAt: 1 }).lean();
  return { sessions, averages: averageChanges(sessions) };
}

async function reframeResults(userId) {
  return ReframeSession.find({ user: userId }, { intensityBefore: 1, intensityAfter: 1, emotion: 1, completedAt: 1 })
    .sort({ completedAt: 1 }).lean();
}

// One session, only if it belongs to this user.
async function findSession(userId, kind, id) {
  const source = sources.find((item) => item.kind === kind);
  if (!source || !mongoose.isValidObjectId(id)) return null;
  return source.Model.findOne({ _id: id, user: userId }).lean();
}

// How many times the user has completed each activity, keyed by kind (incomplete ones left out).
async function countsByKind(userId) {
  const counts = await Promise.all(sources.map(({ kind, Model }) =>
    Model.countDocuments({ user: userId, ...countsAsCompleted }).then((count) => [kind, count])));
  return Object.fromEntries(counts);
}

// Permanently remove one of the user's own sessions. Returns false if there was nothing to delete.
async function deleteSession(userId, kind, id) {
  const source = sources.find((item) => item.kind === kind);
  if (!source || !mongoose.isValidObjectId(id)) return false;
  const result = await source.Model.deleteOne({ _id: id, user: userId });
  return result.deletedCount === 1;
}

module.exports = { deleteSession, countsByKind, progressOverview, breathingCheckIns, reframeResults, findSession };
