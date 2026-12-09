const BreathingSession = require('../models/BreathingSession');
const { exercise } = require('../config/breathing');
const checkin = require('../config/checkin');
const { parseCheckIn, parseBreathingPractice, parseSessionExtras } = require('../services/validation');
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

// Save the session with the time and rounds the client actually practiced.
// Stopping early is allowed: it's saved as 'incomplete' and doesn't count toward streaks.
exports.complete = async (req, res) => {
  const after = parseCheckIn(req.body);
  const attempt = findAttempt(req, exercise.slug, req.body.id);
  if (!attempt) return res.status(409).json({ error: 'This attempt ended. Reload the page to start again.' });

  // Real time since /start: the reported active time must fit inside it.
  const secondsSinceStart = (Date.now() - attempt.startedAt) / 1000;
  const practice = parseBreathingPractice(req.body, exercise, secondsSinceStart);
  const extras = parseSessionExtras(req.body, exercise, practice); // ambientSound, cameraUsed, tracking

  await saveOnce(BreathingSession, {
    _id: attempt.id,
    user: req.session.user.id,
    activity: exercise.title,
    ...practice, // durationSeconds, completedRounds, status
    ambientSound: extras.ambientSound,
    cameraUsed: extras.cameraUsed,
    ...(extras.tracking && { tracking: extras.tracking }), // left out entirely without the camera
    before: attempt.before,
    after,
    completedAt: new Date()
  });
  res.json({ id: attempt.id, status: practice.status, reviewUrl: `/sessions/breathing/${attempt.id}` });
};
