# TheraTool

TheraTool lets someone create an account, practice short therapeutic activities, and review their progress.
Activities: Deep Breathing and Cognitive Reframing. Add more in `config/activities.js`.

## Run

Create `.env` with `MONGODB_URI` and a `SESSION_SECRET` of at least 32 characters, then `npm start` (or `npm run dev`).
`npm test` runs the unit tests for progress calculations and input validation.

## Structure (MVC)

- `models/` – Mongoose schemas (`User`, `BreathingSession`, `ReframeSession`)
- `views/` – EJS pages; shared pieces in `views/partials/`, session reviews in `views/sessions/`
- `controllers/` – one per area: auth, account, home, toolkit, breathing, reframe, dashboard, session review
- `routes/` – `auth.js` (public) and `app.js` (everything behind login)
- `middleware/` – login checks, CSRF and page locals, error pages
- `services/` – progress maths (streaks, changes), validation, database queries, display formatting
- `config/` – activity registry, breathing timing, check-in measures, reframe options
- `public/js/` – browser scripts for the activities

Streaks count calendar days in the user's time zone, which the browser sends at login.
Breathing sessions saved before the four-measure check-in (1–5 tension only) are still shown, but left out of the averages.
