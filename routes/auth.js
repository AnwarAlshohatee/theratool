const express = require('express');
const { rateLimit } = require('express-rate-limit');
const auth = require('../controllers/authController');
const { redirectIfLoggedIn } = require('../middleware/auth');

const router = express.Router();

// Slow down repeated login and sign-up attempts from the same address.
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).render('message', {
    title: 'Too many attempts', message: 'Wait a few minutes before trying again.'
  })
});

router.get('/signup', redirectIfLoggedIn, auth.showSignup);
router.post('/signup', authLimit, redirectIfLoggedIn, auth.signup);
router.get('/login', redirectIfLoggedIn, auth.showLogin);
router.post('/login', authLimit, redirectIfLoggedIn, auth.login);
router.post('/logout', auth.logout);

module.exports = { router, authLimit };
