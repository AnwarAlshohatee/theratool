const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { validTimeZone } = require('../services/format');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function authPage(res, mode, status = 200, values = {}, error = '') {
  res.status(status).render('auth', { title: mode === 'signup' ? 'Sign up' : 'Log in', mode, values, error });
}

function field(body, name) {
  return typeof body[name] === 'string' ? body[name] : '';
}

// The login form sends the browser's time zone; fall back to UTC if it's missing or unknown.
function timeZoneFrom(body) {
  const timeZone = field(body, 'timeZone');
  return validTimeZone(timeZone) ? timeZone : 'UTC';
}

// Replace the old session ID after login so the guest session can't be reused.
function signIn(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.user = { id: user.id, name: user.name, email: user.email, timeZone: user.timeZone };
      req.session.save((saveError) => saveError ? reject(saveError) : resolve());
    });
  });
}

function passwordProblem(password) {
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return 'Use at least 8 characters and keep your password within 72 bytes.';
  }
  return '';
}

exports.showSignup = (req, res) => authPage(res, 'signup');
exports.showLogin = (req, res) => authPage(res, 'login');

exports.signup = async (req, res) => {
  const name = field(req.body, 'name').trim();
  const email = field(req.body, 'email').trim().toLowerCase();
  const password = field(req.body, 'password');
  const values = { name, email };

  if (!name || name.length > 60 || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return authPage(res, 'signup', 400, values, 'Enter a name and a valid email address.');
  }
  const problem = passwordProblem(password);
  if (problem) return authPage(res, 'signup', 400, values, problem);

  try {
    // Save a password hash, which can be checked later without saving the password itself.
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, passwordHash, timeZone: timeZoneFrom(req.body) });
    await signIn(req, user);
    res.redirect(303, '/');
  } catch (error) {
    if (error.code !== 11000) throw error;
    authPage(res, 'signup', 409, values, 'An account already uses that email. Try logging in.');
  }
};

exports.login = async (req, res) => {
  const email = field(req.body, 'email').trim().toLowerCase();
  const password = field(req.body, 'password');
  const user = email.length <= 254 ? await User.findOne({ email }).select('+passwordHash') : null;

  if (!user || Buffer.byteLength(password, 'utf8') > 72 || !await bcrypt.compare(password, user.passwordHash)) {
    return authPage(res, 'login', 401, { email }, 'Check your email and password and try again.');
  }

  // Keep the stored time zone current, e.g. after the user travels or moves.
  const timeZone = timeZoneFrom(req.body);
  if (timeZone !== 'UTC' && timeZone !== user.timeZone) {
    user.timeZone = timeZone;
    await User.updateOne({ _id: user._id }, { timeZone });
  }

  await signIn(req, user);
  res.redirect(303, '/');
};

// Remove the saved login and clear the cookie in the browser.
exports.logout = (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('theratool.sid');
    res.redirect(303, '/login');
  });
};

exports.passwordProblem = passwordProblem;
