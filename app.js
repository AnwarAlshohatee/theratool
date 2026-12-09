const path = require('node:path');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const mongoose = require('mongoose');
const helmet = require('helmet');
const { router: authRoutes } = require('./routes/auth');
const appRoutes = require('./routes/app');
const { pageLocals } = require('./middleware/locals');
const { notFound, errorHandler } = require('./middleware/errors');
const format = require('./services/format');
const { icon } = require('./services/icons');
const User = require('./models/User');
const BreathingSession = require('./models/BreathingSession');
const ReframeSession = require('./models/ReframeSession');

const app = express();
const production = process.env.NODE_ENV === 'production';
const port = process.env.PORT || 3000;

if (production) app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
// Date, duration and change formatting, and Lucide icons, for every view.
Object.assign(app.locals, format, { icon });

// scriptSrc adds 'wasm-unsafe-eval' so the browser may compile MediaPipe's WebAssembly.
// It allows WebAssembly only: JavaScript eval() is still blocked.
app.use(helmet({ strictTransportSecurity: production, contentSecurityPolicy: {
  directives: { upgradeInsecureRequests: production ? [] : null, scriptSrc: ["'self'", "'wasm-unsafe-eval'"] }
} }));
app.use(express.static(path.join(__dirname, 'public')));

// MediaPipe's browser files, served from this app instead of a CDN, so they're always the
// pinned version in package.json and work offline and on Render. The version is in the URL,
// so browsers can cache the large .wasm file for a long time and still pick up an upgrade.
const mediapipeDir = path.dirname(require.resolve('@mediapipe/tasks-vision'));
const mediapipeVersion = require('./package.json').dependencies['@mediapipe/tasks-vision'];
app.locals.mediapipePath = `/vendor/mediapipe-${mediapipeVersion}`;
app.use(app.locals.mediapipePath, express.static(mediapipeDir, { maxAge: '30d', immutable: true }));
app.use(express.urlencoded({ extended: false, limit: '8kb' }));
app.use(express.json({ limit: '16kb' }));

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
  await Promise.all([User.init(), BreathingSession.init(), ReframeSession.init()]);

  // Store logins in MongoDB so restarting the app doesn't sign everyone out.
  app.use(session({
    name: 'theratool.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ client: mongoose.connection.getClient() }),
    cookie: { httpOnly: true, sameSite: 'lax', secure: production, maxAge: 1000 * 60 * 60 * 24 * 7 }
  }));

  app.use(pageLocals);
  app.use(authRoutes);
  app.use(appRoutes);
  app.use(notFound);
  app.use(errorHandler);

  app.listen(port, '0.0.0.0', () => console.log(`TheraTool is running on port ${port}`));
}

// If startup fails, print a short message in the terminal and stop.
start().catch((error) => {
  console.error('TheraTool could not start.', error.name === 'Error' ? error.message : error.name);
  process.exit(1);
});
