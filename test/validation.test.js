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
