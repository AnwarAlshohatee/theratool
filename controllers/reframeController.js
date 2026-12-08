const ReframeSession = require('../models/ReframeSession');
const reframe = require('../config/reframe');
const { parseReframe } = require('../services/validation');
const { beginAttempt, findAttempt, saveOnce } = require('../services/attempts');

const basePath = '/toolkit/' + reframe.slug;

exports.show = (req, res) => res.render('reframe', { title: reframe.title, reframe, basePath });

// Note when the worksheet was opened so the time spent can be saved with it.
exports.start = async (req, res) => {
  const attempt = await beginAttempt(req, reframe.slug);
  res.json({ id: attempt.id });
};

exports.complete = async (req, res) => {
  const answers = parseReframe(req.body);
  const attempt = findAttempt(req, reframe.slug, req.body.id);
  if (!attempt) return res.status(409).json({ error: 'This attempt ended. Reload the page to start again.' });

  const elapsed = Math.round((Date.now() - attempt.startedAt) / 1000);
  await saveOnce(ReframeSession, {
    _id: attempt.id,
    user: req.session.user.id,
    durationSeconds: Math.min(Math.max(elapsed, 1), reframe.maxDurationSeconds),
    ...answers,
    completedAt: new Date()
  });
  res.json({ id: attempt.id, reviewUrl: `/sessions/reframe/${attempt.id}` });
};
