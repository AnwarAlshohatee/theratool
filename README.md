# TheraTool

TheraTool is a web app for practising short therapeutic activities and seeing how they help over time.
Users create an account, check in on how they feel, complete an activity, check in again, and track their progress on a dashboard.

**Activities**

- **Deep Breathing**: a guided 4-4-6 breathing exercise (breathe in 4 s, hold 4 s, breathe out 6 s) with optional background sound and optional camera-based posture and breathing tips.
- **Cognitive Reframing**: a worksheet for working through a difficult thought, looking at the evidence, and writing a more balanced one.

![TheraTool home page with a greeting, a "Start deep breathing" button and the current streak](docs/screenshots/homepage.PNG)

## Features

### Deep Breathing

![A Deep Breathing session: the breathing orb counting down "Breathe out" on the left, and the camera preview with shoulder and lip tracking lines on the right](docs/screenshots/breathingPhoto.PNG)

- **Check in before and after.** Rate stress, calmness, tension and troubling thoughts from 0 to 10, pick up to five emotions, and add an optional note.
- **Flexible session length.** Three rounds of 4-4-6 (42 seconds) count as a completed session. After round 3 the user chooses to keep breathing or finish. Extra rounds are counted, and the user can pause or stop at any time.
- **Accurate timing.** Only active practice time is counted; time spent setting up or paused is not. The timer works out its position from a clock rather than counting ticks, so it doesn't drift.
- **Short sessions still count as practice.** A session stopped before three rounds is saved as a "short practice". It appears in the user's history and total time but not in their streak, and the wording stays encouraging.
- **Background sound (optional).** A soothing ambient track fades in at a low volume. The user can change the volume or mute it at any time, and the choice is remembered in their browser.
- **Camera tips (optional).** With the user's permission, the browser runs two Google MediaPipe models on the camera feed:
  - **Pose Landmarker (Lite)** follows the shoulders and head: whether the shoulders lift toward the ears or relax, and whether the user shifts far from their starting position.
  - **Face Landmarker** reads mouth shape: a closed mouth while breathing in and holding, and pursed lips ("like blowing through a straw") while breathing out.
  - Occasional, gentle tips and encouragement appear on screen, for example "Let your shoulders drop and soften" or "Good, slow exhale through pursed lips".
- **Results page.** Each session has its own page with practice time, rounds, before-and-after ratings, emotions, reflections, a camera summary, what was noticed, and suggestions for next time. The suggestions come from simple rules over the saved numbers; no AI service is called.

### Dashboard and progress

![Dashboard showing current and longest streak, sessions completed, total practice time, and average before-and-after ratings for Deep Breathing](docs/screenshots/dashboard.PNG)

- Current and longest streak, sessions completed, and total practice time.
- Average before-and-after ratings and charts of each measure over time.
- Streaks count calendar days in the user's own time zone, which the browser sends at login.
- Every session can be reviewed or deleted.

### Privacy and safety

- **No video or images are ever recorded, uploaded or saved.** The camera feed and the models stay in the user's browser. Only summary counts are saved, such as "shoulders lifted 1 time" or "pursed-lip exhales in 3 of 4 rounds".
- The camera is optional, off by default, and never needed to finish the exercise. If permission is denied or no camera is found, the exercise works the same.
- The feedback describes posture and mouth shape only. It does not guess emotions, health, or breathing speed.

## Tech stack

| Part | Technology |
|---|---|
| Server | Node.js 24, Express 5 |
| Views | EJS templates, Tailwind CSS 4 |
| Database | MongoDB with Mongoose (sessions stored with connect-mongo) |
| Auth and security | bcrypt password hashing, CSRF tokens, Helmet security headers, rate-limited login and signup |
| Pose and face tracking | `@mediapipe/tasks-vision` 1.3.0 (pinned), Pose Landmarker Lite and Face Landmarker models |
| Audio | HTML audio element and the Web Audio API (smooth fades and volume that also works on iPhone) |
| Tests | Node's built-in test runner (`node --test`) |

## Getting started

**Requirements:** Node.js 24 and a MongoDB database (local, or a free MongoDB Atlas cluster).

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env` file in the project folder:
   ```bash
   MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/theratool
   SESSION_SECRET=<a random string of at least 32 characters>
   PORT=3000   # optional, defaults to 3000
   ```
3. Start the app:
   ```bash
   npm run dev     # restarts automatically when files change
   # or
   npm start
   ```
4. Open http://localhost:3000 and create an account.

The camera only works on a secure page. `http://localhost` counts as secure; on another device, use the deployed `https` site.

### Scripts

| Command | What it does |
|---|---|
| `npm start` | Start the server |
| `npm run dev` | Start the server and restart it when files change |
| `npm test` | Run the unit tests |
| `npm run build:css` | Rebuild `public/css/app.css` from `styles/app.css` |
| `npm run watch:css` | Rebuild the CSS whenever a view or script changes |

The built CSS file is committed, so the server doesn't need to build it on startup. Run `npm run build:css` after adding new Tailwind classes.

## Project structure (MVC)

```
models/         Mongoose schemas: User, BreathingSession, ReframeSession
views/          EJS pages; shared pieces in views/partials/, session results in views/sessions/
controllers/    One per area: auth, account, home, toolkit, breathing, reframe, dashboard, session review
routes/         auth.js (public pages) and app.js (everything behind login)
middleware/     Login checks, CSRF and page locals, error pages
services/       Validation, database queries, streaks and progress maths, results-page insights, formatting
config/         Activity list, breathing timing and sound, check-in measures, reframe options
public/js/      Browser scripts (see below)
public/models/  MediaPipe model files (pose_landmarker_lite.task, face_landmarker.task)
public/audio/   Background sound for Deep Breathing
test/           Unit tests
```

### Deep Breathing browser scripts

| File | Role |
|---|---|
| `breathing.js` | Runs the activity: steps, practice clock, 3-round checkpoint, pause and stop, saving, results |
| `breathing-ambience.js` | Background sound: fade in and out, volume, mute |
| `breathing-camera.js` | Camera access with `getUserMedia()`: permission, choosing a camera, releasing it |
| `breathing-pose.js` | Loads the MediaPipe models, runs them on the video, and draws the tracking lines |
| `breathing-feedback.js` | Turns tracking results into measurements, a baseline, tips and a summary (pure logic, unit tested) |

Each optional feature runs separately from the breathing timer. If the sound, camera or models fail, the exercise carries on without them.

## How a breathing session is saved

1. **Check-in:** the "before" ratings are sent to `POST /toolkit/deep-breathing/start`. The server checks them and remembers the attempt in the user's login session.
2. **Practice:** the browser times the active practice and, if the camera is on, counts what it notices.
3. **Check-in again:** the "after" ratings, practice time, rounds, sound and camera flags, and tracking summary go to `POST /toolkit/deep-breathing/complete`.
4. **Server checks:** the server treats every value as untrusted. For example:
   - the rounds must fit the time
   - the active time can't be longer than the session has been open
   - percentages must be 0–100
   - no unexpected fields are accepted
   
   The server decides whether the session is completed or a short practice.
5. **Saved once:** the attempt ID becomes the record's ID, so sending the same save twice can't create a duplicate.

Older breathing records, from before flexible sessions and the camera, are still valid and still shown. Records with the original single 1–5 tension rating are shown but left out of averages and charts.

## Testing

```bash
npm test
```

50 unit tests cover:

- **Validation:** check-ins, the reframe worksheet, practice time and rounds, and the camera summary.
- **The breathing session model:** older records still pass alongside new ones.
- **Streaks and progress maths:** including time zones and month and year boundaries.
- **The feedback logic:** baseline, smoothing, sustained changes, cooldowns, mouth-shape rounds, and the camera-visibility check.
- **The results-page suggestions.**
- **Chart helpers.**

To try the full flow by hand, run `npm run dev`, then:
- Complete 3 rounds and continue into extra rounds.
- Stop before round 3.
- Pause and resume.
- Try the camera both allowed and blocked.
- Change the volume and mute.

Check the dashboard and streak after each one.

## Deployment (Render)

- **Build command:** `npm install`
- **Start command:** `npm start`
- **Environment variables:** `MONGODB_URI`, `SESSION_SECRET` and `NODE_ENV=production`. Render sets `PORT` itself.
- **Health check:** `/health` returns `ok` when the database is connected.
- **MediaPipe files** come from the installed package at `/vendor/mediapipe-1.3.0/` and are cached by browsers for 30 days. The model files come from `public/models/`. Nothing is loaded from a CDN.
- **Security policy:** it allows `'wasm-unsafe-eval'` so the browser can run MediaPipe's WebAssembly. JavaScript `eval()` stays blocked.
- **Download size:** the camera features download about 25 MB the first time they are turned on. They are cached after that.

## Credits

- Deep Breathing is based on the [Deep Breathing worksheet from Therapist Aid](https://www.therapistaid.com/therapy-worksheet/deep-breathing-worksheet).
- Pose and face tracking use [Google MediaPipe](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) (Apache 2.0).
- Icons from [Lucide](https://lucide.dev) (ISC). Font: Manrope (SIL Open Font License, see `public/fonts/OFL.txt`).
