const { findSession, deleteSession } = require('../services/sessions');
const { measureChanges, emotionChanges, hasCompleteCheckIns } = require('../services/progress');
const { byKind } = require('../config/activities');
const checkin = require('../config/checkin');
const reframe = require('../config/reframe');
const { legacyTensionLabels } = require('../config/breathing');
const { breathingInsights } = require('../services/insights');

const labelOf = (options) => (value) => options.find((option) => option.value === value)?.label || value;

// Review one saved session. Other users' sessions look the same as missing ones.
exports.show = async (req, res, next) => {
  const { kind, id } = req.params;
  const session = await findSession(req.session.user.id, kind, id);
  if (!session) return next();

  const activity = byKind[kind];
  if (kind === 'breathing') {
    const hasCheckIns = hasCompleteCheckIns(session);
    const changes = hasCheckIns ? measureChanges(session.before, session.after) : [];
    // Sessions from before the four-measure check-in have a single 1–5 tension rating instead.
    const legacy = !hasCheckIns && legacyTensionLabels[session.tensionBefore - 1] && legacyTensionLabels[session.tensionAfter - 1]
      ? { before: legacyTensionLabels[session.tensionBefore - 1], after: legacyTensionLabels[session.tensionAfter - 1], change: session.tensionAfter - session.tensionBefore }
      : null;
    return res.render('sessions/breathing', {
      title: `${activity.title} session`,
      activity, session, hasCheckIns, legacy, changes,
      tally: {
        eased: changes.filter((item) => item.improved).length,
        increased: changes.filter((item) => item.worsened).length,
        unchanged: changes.filter((item) => item.change === 0).length
      },
      emotions: hasCheckIns ? emotionChanges(session.before.emotions, session.after.emotions) : null,
      emotionLabel: labelOf(checkin.emotions),
      // Practice facts, camera summary, what was noticed, and suggestions for next time.
      insights: breathingInsights(session, changes)
    });
  }

  res.render('sessions/reframe', {
    title: `${activity.title} session`,
    activity, session,
    change: session.intensityAfter - session.intensityBefore,
    emotionLabel: labelOf(reframe.emotions),
    pattern: (value) => reframe.patterns.find((pattern) => pattern.value === value)
  });
};

// Ask before deleting, on its own page, so it works without JavaScript and can't happen by a stray click.
exports.confirmDelete = async (req, res, next) => {
  const { kind, id } = req.params;
  const session = await findSession(req.session.user.id, kind, id);
  if (!session) return next();
  res.render('sessions/delete', {
    title: 'Delete session',
    activity: byKind[kind],
    session,
    reviewUrl: `/sessions/${kind}/${id}`,
    deleteUrl: `/sessions/${kind}/${id}/delete`
  });
};

exports.destroy = async (req, res, next) => {
  const { kind, id } = req.params;
  const deleted = await deleteSession(req.session.user.id, kind, id);
  if (!deleted) return next();
  res.redirect(303, '/dashboard?deleted=1');
};
