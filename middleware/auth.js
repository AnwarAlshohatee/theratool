// Pages that need a login send visitors to the login page; JSON requests get a 401 instead.
function requireLogin(req, res, next) {
  if (req.session.user) return next();
  if (req.is('application/json')) return res.status(401).json({ error: 'Please log in again to continue.' });
  res.redirect('/login');
}

// Login and sign-up pages send signed-in users home.
function redirectIfLoggedIn(req, res, next) {
  if (req.session.user) return res.redirect(303, '/');
  next();
}

module.exports = { requireLogin, redirectIfLoggedIn };
