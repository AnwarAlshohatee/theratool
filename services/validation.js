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

module.exports = { InputError, parseCheckIn, parseReframe };
