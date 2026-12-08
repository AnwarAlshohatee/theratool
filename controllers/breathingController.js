const BreathingSession = require('../models/BreathingSession');
const { exercise } = require('../config/breathing');
const checkin = require('../config/checkin');
const { parseCheckIn } = require('../services/validation');
const { beginAttempt, findAttempt, saveOnce } = require('../services/attempts');

const basePath = '/toolkit/' + exercise.slug;

exports.show = (req, res) => {
  res.render('breathing', { title: exercise.title, exercise, checkin, basePath });
};

// Start the timer on the server and remember the first check-in for this login.
exports.start = async (req, res) => {
  const before = parseCheckIn(req.body);
  const attempt = await beginAttempt(req, exercise.slug, { before });
  res.json({ id: attempt.id });
};

// Confirm the timer finished before saving both check-ins as a completed session.
exports.complete = async (req, res) => {
  const after = parseCheckIn(req.body);
  const attempt = findAttempt(req, exercise.slug, req.body.id);
  if (!attempt) return res.status(409).json({ error: 'This attempt ended. Reload the page to start again.' });
  if (Date.now() - attempt.startedAt < exercise.totalSeconds * 1000) {
    return res.status(409).json({ error: 'Finish the breathing timer before saving.' });
  }

  await saveOnce(BreathingSession, {
    _id: attempt.id,
    user: req.session.user.id,
    activity: exercise.title,
    durationSeconds: exercise.totalSeconds,
    before: attempt.before,
    after,
    completedAt: new Date()
  });
  res.json({ id: attempt.id, reviewUrl: `/sessions/breathing/${attempt.id}` });
};
