const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/User');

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

function authPage(res, mode, status = 200, values = {}, error = '') {
  res.status(status).render('auth', { title: mode === 'signup' ? 'Sign up' : 'Log in', mode, values, error });
}

// Replace the old session ID after login so the guest session can't be reused.
function signIn(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.user = { id: user.id, name: user.name, email: user.email };
      req.session.save((saveError) => saveError ? reject(saveError) : resolve());
    });
  });
}

router.get('/signup', (req, res) => {
  if (req.session.user) return res.redirect('/');
  authPage(res, 'signup');
});

router.post('/signup', authLimit, async (req, res) => {
  if (req.session.user) return res.redirect(303, '/');
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const values = { name, email };

  if (!name || name.length > 60 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return authPage(res, 'signup', 400, values, 'Enter a name and a valid email address.');
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return authPage(res, 'signup', 400, values, 'Use at least 8 characters and keep your password within 72 bytes.');
  }

  try {
    // Save a password hash, which can be checked later without saving the password itself.
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, passwordHash });
    await signIn(req, user);
    res.redirect(303, '/');
  } catch (error) {
    if (error.code !== 11000) throw error;
    authPage(res, 'signup', 409, values, 'An account already uses that email. Try logging in.');
  }
});


router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  authPage(res, 'login');
});

router.post('/login', authLimit, async (req, res) => {
  if (req.session.user) return res.redirect(303, '/');
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const user = email.length <= 254 ? await User.findOne({ email }).select('+passwordHash') : null;

  if (!user || Buffer.byteLength(password, 'utf8') > 72 || !await bcrypt.compare(password, user.passwordHash)) {
    return authPage(res, 'login', 401, { email }, 'Check your email and password and try again.');
  }

  await signIn(req, user);
  res.redirect(303, '/');
});

// Remove the saved login and clear the cookie in the browser.
router.post('/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('theratool.sid');
    res.redirect(303, '/login');
  });
});

module.exports = router;
