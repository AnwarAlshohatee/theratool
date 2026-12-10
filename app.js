const { randomBytes } = require('node:crypto');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const mongoose = require('mongoose');
const helmet = require('helmet');
const authRoutes = require('./routes/auth');
const activityRoutes = require('./routes/activities');
const User = require('./models/User');
const BreathingSession = require('./models/BreathingSession');

const app = express();
const production = process.env.NODE_ENV === 'production';
const port = process.env.PORT || 3000;


if (production) app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(helmet({ strictTransportSecurity: production, contentSecurityPolicy: {
  directives: { upgradeInsecureRequests: production ? [] : null, 
    // let MediaPipe run its WebAssembly code (that's how the face/body models run fast in the browser)
    scriptSrc: ["'self'", "'wasm-unsafe-eval'"]
  }
} }));
app.use(express.static(path.join(__dirname, 'public')));
// the MediaPipe library lives in node_modules, so this makes it reachable at /vendor/mediapipe
app.use('/vendor/mediapipe', express.static(path.join(__dirname, 'node_modules/@mediapipe/tasks-vision')));
app.use(express.urlencoded({ extended: false, limit: '8kb' }));
app.use(express.json({ limit: '8kb' }));


app.get('/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).send(connected ? 'ok' : 'database unavailable');
});

// Connect to the database before opening the app to visitors.
async function start() {
  const { MONGODB_URI, SESSION_SECRET } = process.env;
  if (!MONGODB_URI || !SESSION_SECRET || SESSION_SECRET.length < 32) {
    throw new Error('Set MONGODB_URI and a SESSION_SECRET of at least 32 characters.');
  }

  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await Promise.all([User.init(), BreathingSession.init()]);

  // Store logins in MongoDB so restarting the app doesn't sign everyone out.
  app.use(session({
    name: 'theratool.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ client: mongoose.connection.getClient() }),
    cookie: { httpOnly: true, sameSite: 'lax', secure: production, maxAge: 1000 * 60 * 60 * 24 * 7 }
  }));

  // Check the same form token on regular forms and the breathing activity's fetch calls.
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.locals.user = req.session.user;
    res.locals.currentPath = req.path;

    if (req.method === 'POST') {
      const token = req.get('X-CSRF-Token') || req.body?._csrf;
      if (!req.session.csrfToken || token !== req.session.csrfToken) {
        const message = 'Your session expired. Refresh the page and try again.';
        if (req.is('application/json')) return res.status(403).json({ error: message });
        return res.status(403).render('message', { title: 'Refresh and try again', message });
      }
    }

    req.session.csrfToken ||= randomBytes(32).toString('hex');
    res.locals.csrfToken = req.session.csrfToken;
    next();
  });

  // The route files decide which pages to show and what to do with form submissions.
  app.use(authRoutes);
  app.use(activityRoutes);

  // Show a readable page for a missing URL or a failed request.
  app.use((req, res) => res.status(404).render('message', {
    title: 'Page not found', message: 'This page may have moved.'
  }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error(error.name, error.code || error.status || '');
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    const message = status === 500 ? 'Please try again in a moment.' : 'Please check your input and try again.';
    if (req.is('application/json')) return res.status(status).json({ error: message });
    res.status(status).render('message', {
      user: req.session?.user, currentPath: req.path, csrfToken: req.session?.csrfToken,
      title: 'Something went wrong', message
    });
  });

  app.listen(port, '0.0.0.0', () => console.log(`TheraTool is running on port ${port}`));
}

// If startup fails, print a short message in the terminal and stop.
start().catch((error) => {
  console.error('TheraTool could not start.', error.name === 'Error' ? error.message : error.name);
  process.exit(1);
});
