const mongoose = require('mongoose');
const { scale, measures, emotions, maxEmotions, reflectionMaxLength } = require('../config/checkin');

const emotionValues = emotions.map((emotion) => emotion.value);

// One check-in: a 0–10 rating for each measure, any emotions chosen, and an optional note.
const checkInFields = Object.fromEntries(measures.map((measure) => [
  measure.key,
  { type: Number, required: true, min: scale.min, max: scale.max, validate: Number.isInteger }
]));
const checkInSchema = new mongoose.Schema({
  ...checkInFields,
  emotions: {
    type: [{ type: String, enum: emotionValues }],
    validate: (list) => list.length <= maxEmotions
  },
  reflection: { type: String, trim: true, maxlength: reflectionMaxLength }
}, { _id: false });

// Each record holds the owner, the exercise, and the check-ins.
// Older records only have tensionBefore and tensionAfter (1–5), so both shapes stay valid.
const breathingSessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  activity: { type: String, required: true },
  durationSeconds: { type: Number, required: true, min: 1 },
  before: checkInSchema,
  after: checkInSchema,
  tensionBefore: { type: Number, min: 1, max: 5 },
  tensionAfter: { type: Number, min: 1, max: 5 },
  completedAt: { type: Date, required: true }
});

// Help MongoDB find the newest sessions for one user quickly.
breathingSessionSchema.index({ user: 1, completedAt: -1 });

module.exports = mongoose.model('BreathingSession', breathingSessionSchema);
