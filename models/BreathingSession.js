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

// Camera tracking summary: counts only, worked out in the browser. No video or images are ever saved.
const count = { type: Number, min: 0, validate: Number.isInteger };
const percent = { type: Number, min: 0, max: 100, validate: Number.isInteger };
const trackingSchema = new mongoose.Schema({
  bodyTrackedPercent: percent,   // share of practice frames where the shoulders were tracked
  faceTrackedPercent: percent,   // ...and where the face was tracked
  shoulderLiftEvents: count,     // times the shoulders stayed lifted toward the ears
  positionEvents: count,         // times the head/shoulders shifted well away from the start position
  remindersShown: count,         // tips and encouragements shown on screen
  roundsObserved: count,         // rounds with enough face data to judge the mouth
  pursedExhaleRounds: count,     // of those, rounds breathed out through pursed lips
  noseInhaleRounds: count        // of those, rounds breathed in with the mouth closed
}, { _id: false });

// Each record holds the owner, the exercise, and the check-ins.
// Older records only have tensionBefore and tensionAfter (1–5), so both shapes stay valid.
const breathingSessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  activity: { type: String, required: true },
  // Active practice time only: no setup, loading, or paused time.
  durationSeconds: { type: Number, required: true, min: 1 },
  // Full 4-4-6 rounds finished. Not required, because older records don't have it.
  completedRounds: { type: Number, min: 0, validate: Number.isInteger },
  // 'completed' = reached the minimum rounds; 'incomplete' = stopped earlier.
  // Older records have no status; they were all full sessions, so treat them as completed.
  status: { type: String, enum: ['completed', 'incomplete'] },
  // Which optional features were used. Older records don't have these (read as "not used").
  ambientSound: Boolean,         // the soothing background sound played
  cameraUsed: Boolean,
  tracking: trackingSchema,      // only when cameraUsed is true
  before: checkInSchema,
  after: checkInSchema,
  tensionBefore: { type: Number, min: 1, max: 5 },
  tensionAfter: { type: Number, min: 1, max: 5 },
  completedAt: { type: Date, required: true }
});

// Help MongoDB find the newest sessions for one user quickly.
breathingSessionSchema.index({ user: 1, completedAt: -1 });

module.exports = mongoose.model('BreathingSession', breathingSessionSchema);
