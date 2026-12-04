const mongoose = require('mongoose');

// Each record holds the owner, the exercise, and the two check-in ratings.
const breathingSessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  activity: { type: String, required: true },
  durationSeconds: { type: Number, required: true, min: 1 },
  tensionBefore: { type: Number, required: true, min: 1, max: 5 },
  tensionAfter: { type: Number, required: true, min: 1, max: 5 },
  completedAt: { type: Date, required: true }
});

// Help MongoDB find the newest sessions for one user quickly.
breathingSessionSchema.index({ user: 1, completedAt: -1 });

module.exports = mongoose.model('BreathingSession', breathingSessionSchema);
