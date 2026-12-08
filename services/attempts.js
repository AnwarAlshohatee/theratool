// Track an activity attempt in the login session, from "start" until it is saved.
// The attempt ID becomes the saved record's ID, so a retried save cannot create a duplicate.
const mongoose = require('mongoose');

function saveSession(req) {
  return new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
}

async function beginAttempt(req, slug, data = {}) {
  const attempt = { id: new mongoose.Types.ObjectId().toString(), startedAt: Date.now(), ...data };
  req.session.attempts = { ...req.session.attempts, [slug]: attempt };
  await saveSession(req);
  return attempt;
}

// Returns the attempt only if the browser sent the ID of the latest one.
function findAttempt(req, slug, id) {
  const attempt = req.session.attempts?.[slug];
  return attempt && typeof id === 'string' && attempt.id === id ? attempt : null;
}

// Insert once; a repeated save of the same attempt leaves the first record in place.
async function saveOnce(Model, doc) {
  try {
    await Model.create(doc);
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}

module.exports = { beginAttempt, findAttempt, saveOnce, saveSession };
