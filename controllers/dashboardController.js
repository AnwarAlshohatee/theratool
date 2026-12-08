const { progressOverview, breathingCheckIns, reframeResults } = require('../services/sessions');
const { average } = require('../services/progress');
const { lineChart } = require('../services/charts');
const { formatDate } = require('../services/format');
const reframeConfig = require('../config/reframe');

// How many recent sessions the progress-over-time charts show.
const TREND_LENGTH = 20;

// Every number on the dashboard comes from the signed-in user's saved sessions.
exports.show = async (req, res) => {
  const { id, timeZone } = req.session.user;
  const [overview, breathing, reframe] = await Promise.all([
    progressOverview(id, timeZone),
    breathingCheckIns(id),
    reframeResults(id)
  ]);

  // Deep Breathing: one small chart per measure, oldest session first.
  const breathingTrend = breathing.sessions.slice(-TREND_LENGTH);
  const breathingLabels = breathingTrend.map((session) => formatDate(session.completedAt, timeZone));
  const breathingCharts = !breathingTrend.length ? [] : breathing.averages.measures.map((measure) => ({
    ...measure,
    chart: lineChart([
      { key: 'before', values: breathingTrend.map((session) => session.before[measure.key]) },
      { key: 'after', values: breathingTrend.map((session) => session.after[measure.key]) }
    ], breathingLabels),
    points: breathingTrend.map((session, index) => ({
      label: breathingLabels[index],
      before: session.before[measure.key],
      after: session.after[measure.key],
      url: `/sessions/breathing/${session._id}`
    }))
  }));

  // Cognitive Reframing: emotional intensity before and after.
  const reframeTrend = reframe.slice(-TREND_LENGTH);
  const reframeLabels = reframeTrend.map((session) => formatDate(session.completedAt, timeZone));
  const reframeSummary = reframe.length ? {
    count: reframe.length,
    before: average(reframe.map((session) => session.intensityBefore)),
    after: average(reframe.map((session) => session.intensityAfter)),
    chart: lineChart([
      { key: 'before', values: reframeTrend.map((session) => session.intensityBefore) },
      { key: 'after', values: reframeTrend.map((session) => session.intensityAfter) }
    ], reframeLabels),
    points: reframeTrend.map((session, index) => ({
      label: reframeLabels[index],
      before: session.intensityBefore,
      after: session.intensityAfter,
      emotion: reframeConfig.emotions.find((emotion) => emotion.value === session.emotion)?.label || session.emotion,
      url: `/sessions/reframe/${session._id}`
    }))
  } : null;

  res.render('dashboard', {
    title: 'Dashboard',
    deleted: req.query.deleted === '1',
    ...overview,
    recent: overview.sessions.slice(0, 10),
    averages: breathing.averages,
    breathingCharts,
    trendCount: breathingTrend.length,
    reframeSummary
  });
};
