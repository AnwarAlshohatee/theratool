const { randomBytes, timingSafeEqual } = require('node:crypto');

function sameToken(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

// Share the user and current path with every view, and check the form token on every POST.
// Regular forms send it as _csrf; the activities' fetch calls send it as X-CSRF-Token.
function pageLocals(req, res, next) {
  res.set('Cache-Control', 'no-store');
  // The token is created before the check so the error page can still render the nav's logout form.
  const hadToken = Boolean(req.session.csrfToken);
  req.session.csrfToken ||= randomBytes(32).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;
  res.locals.user = req.session.user;
  res.locals.currentPath = req.path;
  res.locals.timeZone = req.session.user?.timeZone || 'UTC';

  if (req.method === 'POST') {
    const token = req.get('X-CSRF-Token') || req.body?._csrf;
    if (!hadToken || !sameToken(token, req.session.csrfToken)) {
      const message = 'Your session expired. Refresh the page and try again.';
      if (req.is('application/json')) return res.status(403).json({ error: message });
      return res.status(403).render('message', { title: 'Refresh and try again', message });
    }
  }
  next();
}

module.exports = { pageLocals };
