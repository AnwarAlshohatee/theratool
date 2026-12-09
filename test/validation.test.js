const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCheckIn, parseReframe, InputError } = require('../services/validation');

const checkIn = { stress: 5, calmness: 0, tension: 10, troublingThoughts: 3, emotions: ['calm', 'sad'], reflection: '  note  ' };

test('accepts a complete check-in and trims the reflection', () => {
  assert.deepEqual(parseCheckIn(checkIn), { ...checkIn, reflection: 'note' });
});

test('emotions and reflection are optional', () => {
  const { emotions, reflection, ...ratings } = checkIn;
  assert.deepEqual(parseCheckIn(ratings), { ...ratings, emotions: [], reflection: '' });
});

test('rejects missing, fractional, out-of-range and string ratings', () => {
  for (const stress of [undefined, 5.5, -1, 11, '5']) {
    assert.throws(() => parseCheckIn({ ...checkIn, stress }), InputError);
  }
});

test('rejects unknown or too many emotions and long reflections', () => {
  assert.throws(() => parseCheckIn({ ...checkIn, emotions: ['joyous'] }), InputError);
  assert.throws(() => parseCheckIn({ ...checkIn, emotions: ['calm', 'sad', 'tired', 'angry', 'anxious', 'hopeful'] }), InputError);
  assert.throws(() => parseCheckIn({ ...checkIn, emotions: 'calm' }), InputError);
  assert.throws(() => parseCheckIn({ ...checkIn, reflection: 'x'.repeat(501) }), InputError);
});

const worksheet = {
  emotion: 'anxious', intensityBefore: 8, intensityAfter: 5,
  situation: 'A meeting', originalThought: 'I will fail', patterns: ['catastrophizing'],
  evidenceFor: '', evidenceAgainst: 'I prepared', reframedThought: 'I prepared and can handle it'
};

test('accepts a complete reframe worksheet', () => {
  assert.deepEqual(parseReframe(worksheet), worksheet);
});

test('rejects a reframe worksheet missing required answers', () => {
  assert.throws(() => parseReframe({ ...worksheet, reframedThought: '   ' }), InputError);
  assert.throws(() => parseReframe({ ...worksheet, emotion: 'bored' }), InputError);
  assert.throws(() => parseReframe({ ...worksheet, intensityAfter: 12 }), InputError);
  assert.throws(() => parseReframe({ ...worksheet, patterns: ['nope'] }), InputError);
  assert.throws(() => parseReframe({ ...worksheet, situation: { $gt: '' } }), InputError);
});

// Flexible breathing sessions: 3 rounds of 14 s minimum, then optional extra rounds.
const { parseBreathingPractice } = require('../services/validation');
const { exercise } = require('../config/breathing');

test('three full rounds is a completed session', () => {
  assert.deepEqual(parseBreathingPractice({ activeSeconds: 42, completedRounds: 3 }, exercise, 60),
    { durationSeconds: 42, completedRounds: 3, status: 'completed' });
});

test('stopping partway through an extra round keeps the real time and full rounds', () => {
  assert.deepEqual(parseBreathingPractice({ activeSeconds: 50, completedRounds: 3 }, exercise, 80),
    { durationSeconds: 50, completedRounds: 3, status: 'completed' });
});

test('stopping before three rounds is saved as incomplete', () => {
  assert.equal(parseBreathingPractice({ activeSeconds: 20, completedRounds: 1 }, exercise, 30).status, 'incomplete');
  assert.equal(parseBreathingPractice({ activeSeconds: 1, completedRounds: 0 }, exercise, 5).status, 'incomplete');
});

test('rejects practice numbers that do not add up', () => {
  const bad = [
    { activeSeconds: 42, completedRounds: 5 },   // more rounds than the time allows
    { activeSeconds: 100, completedRounds: 1 },  // time holds several more full rounds
    { activeSeconds: 0, completedRounds: 0 },    // no practice time
    { activeSeconds: 42.5, completedRounds: 3 }, // not whole seconds
    { activeSeconds: '42', completedRounds: 3 }, // wrong type
    { activeSeconds: 42, completedRounds: -1 },
    { activeSeconds: exercise.maxSeconds + 1, completedRounds: 257 }
  ];
  for (const body of bad) assert.throws(() => parseBreathingPractice(body, exercise, 100000), InputError);
});

test('rejects more active time than the session has been open', () => {
  assert.throws(() => parseBreathingPractice({ activeSeconds: 42, completedRounds: 3 }, exercise, 30), InputError);
});

// Optional features and the camera tracking summary.
const { parseSessionExtras } = require('../services/validation');
const practiced = { durationSeconds: 60, completedRounds: 4, status: 'completed' };
const tracking = {
  bodyTrackedPercent: 92, faceTrackedPercent: 88, shoulderLiftEvents: 1, positionEvents: 0,
  remindersShown: 2, roundsObserved: 4, pursedExhaleRounds: 3, noseInhaleRounds: 4
};

test('no camera and no audio is the default', () => {
  assert.deepEqual(parseSessionExtras({}, exercise, practiced), { ambientSound: false, cameraUsed: false, tracking: null });
});

test('accepts a sensible camera summary', () => {
  assert.deepEqual(parseSessionExtras({ cameraUsed: true, tracking }, exercise, practiced),
    { ambientSound: false, cameraUsed: true, tracking });
});

test('rejects camera summaries that do not add up', () => {
  const bad = [
    { ...tracking, roundsObserved: 5 },            // more than the 4 rounds completed
    { ...tracking, pursedExhaleRounds: 5 },        // more than rounds observed
    { ...tracking, bodyTrackedPercent: 101 },
    { ...tracking, remindersShown: 1.5 },
    { ...tracking, remindersShown: 999 },          // more than one per second
    { ...tracking, faceImage: 'data:image/png' },  // unknown fields (never store images)
    []
  ];
  for (const summary of bad) {
    assert.throws(() => parseSessionExtras({ cameraUsed: true, tracking: summary }, exercise, practiced), InputError);
  }
  assert.throws(() => parseSessionExtras({ cameraUsed: false, tracking }, exercise, practiced), InputError);
  assert.throws(() => parseSessionExtras({ cameraUsed: 'yes' }, exercise, practiced), InputError);
});

test('background sound is a simple yes/no', () => {
  assert.equal(parseSessionExtras({ ambientSound: true }, exercise, practiced).ambientSound, true);
  assert.throws(() => parseSessionExtras({ ambientSound: 'loud' }, exercise, practiced), InputError);
});

// The model must accept old records (no new fields) and new ones, without a database.
const BreathingSession = require('../models/BreathingSession');
const ratings = { stress: 5, calmness: 4, tension: 6, troublingThoughts: 3, emotions: [], reflection: '' };
const base = { user: '507f1f77bcf86cd799439011', activity: 'Deep Breathing', durationSeconds: 126, before: ratings, after: ratings, completedAt: new Date() };

test('older breathing records without rounds, status or tracking are still valid', () => {
  assert.equal(new BreathingSession(base).validateSync(), undefined);
});

test('new breathing records with tracking are valid, and bad counts are caught', () => {
  const record = { ...base, durationSeconds: 60, completedRounds: 4, status: 'completed', ambientSound: true, cameraUsed: true, tracking };
  assert.equal(new BreathingSession(record).validateSync(), undefined);
  assert.ok(new BreathingSession({ ...record, tracking: { ...tracking, faceTrackedPercent: 120 } }).validateSync());
});
