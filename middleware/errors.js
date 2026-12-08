const production = process.env.NODE_ENV === 'production';

function wantsJson(req) {
  return req.is('application/json') || req.accepts(['html', 'json']) === 'json';
}

// Show a readable page for a missing URL.
function notFound(req, res) {
  if (wantsJson(req)) return res.status(404).json({ error: 'Not found.' });
  res.status(404).render('message', { title: 'Page not found', message: 'This page may have moved, or the link may be mistyped.', notFound: true });
}

// Show a readable page or JSON message for a failed request.
function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  // Print detailed errors in the terminal during development.
  if (!production) console.error(error.stack);
  else console.error(error.name, error.code || error.status || '');

  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  let message = 'Please try again in a moment.';
  if (status < 500) message = error.expose ? error.message : 'Please check your input and try again.';

  if (wantsJson(req)) return res.status(status).json({ error: message });
  res.status(status).render('message', {
    user: req.session?.user, currentPath: req.path, csrfToken: req.session?.csrfToken,
    timeZone: req.session?.user?.timeZone || 'UTC',
    title: 'Something went wrong', message
  });
}

module.exports = { notFound, errorHandler };
