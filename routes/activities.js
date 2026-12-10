const express = require('express');
const mongoose = require('mongoose');
const BreathingSession = require('../models/BreathingSession');
const { exercise, maxTension } = require('../config/breathing');

const router = express.Router();
const practiceUrl = '/activities/' + exercise.urlPath;


const activities = [
  {
    title: exercise.title,
    description: 'Follow a breathing timer and rate your tension before and after.',
    url: practiceUrl,
    image: '/imgs/breathingactivity.jpg',
    imageAlt: 'Drawing of a person sitting cross-legged with eyes closed, breathing calmly'
  }
];

function requireLogin(req, res, next) {
  if (req.session.user) return next();
  if (req.is('application/json')) {
    return res.status(401).json({ error: 'Please log in again to continue.' });
  }
  res.redirect('/login');
}

function validRating(value) {
  return Number.isInteger(value) && value >= 1 && value <= maxTension;
}

// a camera score has to be a whole number from 0 to 100
function validPercent(value) {
  return Number.isInteger(value) && value >= 0 && value <= 100;
}


router.get('/', requireLogin, (req, res) => res.render('home', { title: 'Home' }));
router.get('/activities', requireLogin, (req, res) => res.render('activities', { title: 'Toolbox', activities }));
router.get(practiceUrl, requireLogin, (req, res) => {
  res.render('breathing', { title: exercise.title, exercise, maxTension, practiceUrl });
});

// Start the timer on the server and remember the first rating for this login.
router.post(practiceUrl + '/start', requireLogin, async (req, res) => {
  const tensionBefore = req.body?.tension;
  if (!validRating(tensionBefore)) return res.status(400).json({ error: 'Choose a tension rating first.' });

  req.session.practice = {
    id: new mongoose.Types.ObjectId().toString(),
    startedAt: Date.now(),
    tensionBefore
  };
  await new Promise((resolve, reject) => {
    req.session.save((error) => error ? reject(error) : resolve());
  });
  res.json({ id: req.session.practice.id });
});

// Confirm the timer finished before saving both ratings as a completed activity.
router.post(practiceUrl + '/complete', requireLogin, async (req, res) => {
  const attempt = req.session.practice;
  const tensionAfter = req.body?.tension;
  if (!validRating(tensionAfter)) return res.status(400).json({ error: 'Choose a tension rating first.' });
  if (!attempt || req.body.id !== attempt.id) {
    return res.status(409).json({ error: 'This attempt ended. Reload the page to start again.' });
  }
  // how many rounds they did: 3 minimum, more if they picked "keep going"
  // the 200 cap is just so nobody can send a silly number
  const roundsDone = req.body.rounds;
  if (!Number.isInteger(roundsDone) || roundsDone < exercise.rounds || roundsDone > 200) {
    return res.status(400).json({ error: 'Finish the breathing timer before saving.' });
  }

  // double check with the server's own clock that enough time really passed for those rounds
  const durationSeconds = roundsDone * exercise.secondsPerRound;
  if (Date.now() - attempt.startedAt < durationSeconds * 1000) {
    return res.status(409).json({ error: 'Finish the breathing timer before saving.' });
  } 

  // camera scores are optional. only keep them if both look right, otherwise just skip them
  const metrics = req.body.metrics;
  let bodyMetrics;
  if (metrics && validPercent(metrics.pucker) && validPercent(metrics.relaxedShoulders)) {
    bodyMetrics = {
      pucker: metrics.pucker,
      relaxedShoulders: metrics.relaxedShoulders
    };
  }

  // Use the attempt ID when saving so a double-click or retry cannot add it twice.
  await BreathingSession.updateOne(
    { _id: attempt.id, user: req.session.user.id },
    { $setOnInsert: {
      activity: exercise.title,
      durationSeconds,
      tensionBefore: attempt.tensionBefore,
      tensionAfter,
      bodyMetrics,
      completedAt: new Date()
    } },
    { upsert: true, runValidators: true }
  );

  res.json({ redirect: '/dashboard?saved=1' });
});

// Use the signed-in user's ID so the dashboard only loads their own results.
router.get('/dashboard', requireLogin, async (req, res) => {
  const filter = { user: req.session.user.id };
  const [total, sessions] = await Promise.all([
    BreathingSession.countDocuments(filter),
    BreathingSession.find(filter).sort({ completedAt: -1 }).limit(10).lean()
  ]);
  res.render('dashboard', {
    title: 'Dashboard', total, sessions, maxTension, saved: req.query.saved === '1'
  });
});

module.exports = router;
