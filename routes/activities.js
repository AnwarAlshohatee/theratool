const express = require('express');
const mongoose = require('mongoose');
const BreathingSession = require('../models/BreathingSession');
const { exercise, tensionLabels } = require('../config/breathing');

const router = express.Router();
const practiceUrl = '/activities/' + exercise.slug;


const activities = [
  {
    title: exercise.title,
    description: 'Follow a breathing timer and rate your tension before and after.',
    url: practiceUrl
  },
  {
    title: 'Reframe',
    description: 'Explore difficult thoughts and develop a more balanced perspective.',
    url: '/activities/reframe'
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
  return Number.isInteger(value) && value >= 1 && value <= tensionLabels.length;
}


router.get('/', requireLogin, (req, res) => res.render('home', { title: 'Home' }));
router.get('/activities', requireLogin, (req, res) => res.render('activities', { title: 'Activities', activities }));
router.get(practiceUrl, requireLogin, (req, res) => {
  res.render('breathing', { title: exercise.title, exercise, tensionLabels, practiceUrl });
});
router.get('/activities/reframe', requireLogin, (req, res) => {
  res.render('reframe', { title: 'Reframe' });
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
  if (Date.now() - attempt.startedAt < exercise.totalSeconds * 1000) {
    return res.status(409).json({ error: 'Finish the breathing timer before saving.' });
  }

  // Use the attempt ID when saving so a double-click or retry cannot add it twice.
  await BreathingSession.updateOne(
    { _id: attempt.id, user: req.session.user.id },
    { $setOnInsert: {
      activity: exercise.title,
      durationSeconds: exercise.totalSeconds,
      tensionBefore: attempt.tensionBefore,
      tensionAfter,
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
    title: 'Dashboard', total, sessions, tensionLabels, saved: req.query.saved === '1'
  });
});

module.exports = router;
