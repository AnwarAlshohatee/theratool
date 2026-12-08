const mongoose = require('mongoose');
const reframe = require('../config/reframe');

const text = (required) => ({ type: String, trim: true, maxlength: reframe.textMaxLength, required });
const intensity = { type: Number, required: true, min: reframe.intensity.min, max: reframe.intensity.max, validate: Number.isInteger };

// One completed Cognitive Reframing worksheet.
const reframeSessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  durationSeconds: { type: Number, required: true, min: 1 },
  emotion: { type: String, required: true, enum: reframe.emotions.map((emotion) => emotion.value) },
  intensityBefore: intensity,
  intensityAfter: intensity,
  situation: text(true),
  originalThought: text(true),
  patterns: [{ type: String, enum: reframe.patterns.map((pattern) => pattern.value) }],
  evidenceFor: text(false),
  evidenceAgainst: text(false),
  reframedThought: text(true),
  completedAt: { type: Date, required: true }
});

reframeSessionSchema.index({ user: 1, completedAt: -1 });

module.exports = mongoose.model('ReframeSession', reframeSessionSchema);
