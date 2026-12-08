const mongoose = require('mongoose');

// Describe what MongoDB stores for an account. Keep email addresses unique.
const userSchema = new mongoose.Schema({
  name: { type: String, trim: true, required: true, maxlength: 60 },
  email: { type: String, trim: true, lowercase: true, required: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  // The browser's time zone, so streaks count the user's own calendar days.
  timeZone: { type: String, default: 'UTC', maxlength: 64 }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
