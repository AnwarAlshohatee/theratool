// Turn untrusted request bodies into clean values, or explain what is missing.
const checkin = require('../config/checkin');
const reframe = require('../config/reframe');

class InputError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
    this.expose = true;
  }
}

function rating(value, { min, max }) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function optionalText(value, maxLength, name) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw new InputError(`Check the ${name} field.`);
  const trimmed = value.trim();
  if (trimmed.length > maxLength) throw new InputError(`Keep the ${name} within ${maxLength} characters.`);
  return trimmed;
}

function requiredText(value, maxLength, name) {
  const text = optionalText(value, maxLength, name);
  if (!text) throw new InputError(`Fill in the ${name} field.`);
  return text;
}

function choiceList(value, allowed, max, name) {
  const list = value === undefined ? [] : value;
  if (!Array.isArray(list) || list.length > max || !list.every((item) => allowed.includes(item))) {
    throw new InputError(`Check your ${name} choices.`);
  }
  return [...new Set(list)];
}

// A Deep Breathing check-in: four ratings, up to five emotions, and an optional reflection.
function parseCheckIn(body) {
  if (!body || typeof body !== 'object') throw new InputError('Answer the check-in questions first.');
  const result = {};
  for (const measure of checkin.measures) {
    if (!rating(body[measure.key], checkin.scale)) {
      throw new InputError(`Choose a ${measure.label.toLowerCase()} rating from ${checkin.scale.min} to ${checkin.scale.max}.`);
    }
    result[measure.key] = body[measure.key];
  }
  result.emotions = choiceList(body.emotions, checkin.emotions.map((emotion) => emotion.value), checkin.maxEmotions, 'emotion');
  result.reflection = optionalText(body.reflection, checkin.reflectionMaxLength, 'reflection');
  return result;
}

// The practice numbers the browser reports when a breathing session ends.
// The server can't watch the timer (pauses and intro audio happen in the browser),
// so it checks that the numbers are believable instead of trusting them:
//   1. both are whole numbers in range,
//   2. the rounds fit inside the seconds (a round is exercise.secondsPerRound long),
//   3. the active time isn't longer than the real time since /start.
// The status is decided here, never taken from the browser.
const TOLERANCE_SECONDS = 2; // room for rounding and small clock differences

function parseBreathingPractice(body, exercise, secondsSinceStart) {
  const seconds = body?.activeSeconds;
  const rounds = body?.completedRounds;
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > exercise.maxSeconds) {
    throw new InputError('The practice time looks wrong. Reload the page and try again.');
  }
  const maxRounds = Math.floor(exercise.maxSeconds / exercise.secondsPerRound);
  if (!Number.isInteger(rounds) || rounds < 0 || rounds > maxRounds) {
    throw new InputError('The round count looks wrong. Reload the page and try again.');
  }

  // Rounds can't need more time than was practiced, and the time can't hold a whole extra round.
  const roundsTooMany = rounds * exercise.secondsPerRound > seconds + TOLERANCE_SECONDS;
  const roundsTooFew = seconds >= (rounds + 1) * exercise.secondsPerRound + TOLERANCE_SECONDS;
  if (roundsTooMany || roundsTooFew) {
    throw new InputError('The round count doesn’t match the practice time. Reload the page and try again.');
  }
  if (seconds > secondsSinceStart + TOLERANCE_SECONDS) {
    throw new InputError('The practice time is longer than this session has been open.');
  }

  return {
    durationSeconds: seconds,
    completedRounds: rounds,
    status: rounds >= exercise.minRounds ? 'completed' : 'incomplete'
  };
}

// Which optional features were used, and the camera tracking counts (if the camera was used).
// Like the practice numbers, these come from the browser, so check each one is a sensible
// whole number and that they fit together, e.g. you can't have more pursed-lip rounds
// than rounds observed, or more observed rounds than rounds completed.
// practice = the already-checked result of parseBreathingPractice.
const TRACKING_COUNTS = ['shoulderLiftEvents', 'positionEvents', 'remindersShown', 'roundsObserved', 'pursedExhaleRounds', 'noseInhaleRounds'];
const TRACKING_PERCENTS = ['bodyTrackedPercent', 'faceTrackedPercent'];

function parseSessionExtras(body, exercise, practice) {
  const ambientSound = body?.ambientSound ?? false;
  const cameraUsed = body?.cameraUsed ?? false;
  if (typeof ambientSound !== 'boolean' || typeof cameraUsed !== 'boolean') {
    throw new InputError('Check the session settings and try again.');
  }

  const tracking = body?.tracking ?? null;
  if (!cameraUsed) {
    if (tracking !== null) throw new InputError('Tracking data was sent without the camera.');
    return { ambientSound, cameraUsed, tracking: null };
  }
  const allowed = [...TRACKING_COUNTS, ...TRACKING_PERCENTS];
  if (!tracking || typeof tracking !== 'object' || Array.isArray(tracking)
      || !Object.keys(tracking).every((key) => allowed.includes(key))) {
    throw new InputError('The camera summary looks wrong.');
  }

  const clean = {};
  const seconds = practice.durationSeconds;
  for (const key of TRACKING_PERCENTS) {
    const value = tracking[key];
    if (!Number.isInteger(value) || value < 0 || value > 100) throw new InputError('The camera summary looks wrong.');
    clean[key] = value;
  }
  for (const key of TRACKING_COUNTS) {
    const value = tracking[key];
    // Nothing can happen more than once a second (tips are 10 s apart, events need 2 s).
    if (!Number.isInteger(value) || value < 0 || value > seconds) throw new InputError('The camera summary looks wrong.');
    clean[key] = value;
  }
  const fits = clean.roundsObserved <= practice.completedRounds
    && clean.pursedExhaleRounds <= clean.roundsObserved
    && clean.noseInhaleRounds <= clean.roundsObserved;
  if (!fits) throw new InputError('The camera summary doesn’t match the rounds practiced.');
  return { ambientSound, cameraUsed, tracking: clean };
}

// A finished Cognitive Reframing worksheet.
function parseReframe(body) {
  if (!body || typeof body !== 'object') throw new InputError('Complete the activity first.');
  const emotionValues = reframe.emotions.map((emotion) => emotion.value);
  if (!emotionValues.includes(body.emotion)) throw new InputError('Choose an emotion.');
  if (!rating(body.intensityBefore, reframe.intensity) || !rating(body.intensityAfter, reframe.intensity)) {
    throw new InputError('Choose an intensity rating from 0 to 10.');
  }
  const max = reframe.textMaxLength;
  return {
    emotion: body.emotion,
    intensityBefore: body.intensityBefore,
    intensityAfter: body.intensityAfter,
    situation: requiredText(body.situation, max, 'situation'),
    originalThought: requiredText(body.originalThought, max, 'original thought'),
    patterns: choiceList(body.patterns, reframe.patterns.map((pattern) => pattern.value), reframe.patterns.length, 'thinking pattern'),
    evidenceFor: optionalText(body.evidenceFor, max, 'supporting evidence'),
    evidenceAgainst: optionalText(body.evidenceAgainst, max, 'challenging evidence'),
    reframedThought: requiredText(body.reframedThought, max, 'balanced thought')
  };
}

module.exports = { InputError, parseCheckIn, parseBreathingPractice, parseSessionExtras, parseReframe };
