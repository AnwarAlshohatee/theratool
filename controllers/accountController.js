const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { passwordProblem } = require('./authController');
const { saveSession } = require('../services/attempts');
const { countsByKind } = require('../services/sessions');

const notices = {
  profile: 'Your name was updated.',
  password: 'Your password was changed.'
};

// Account details come from the database, so "member since" and the session count are real.
async function accountPage(req, res, status = 200, { error = '', section = '', notice = '', nameValue } = {}) {
  const [account, counts] = await Promise.all([
    User.findById(req.session.user.id, { createdAt: 1 }).lean(),
    countsByKind(req.session.user.id)
  ]);
  res.status(status).render('account', {
    title: 'Account', error, section, notice,
    nameValue: nameValue ?? req.session.user.name,
    memberSince: account?.createdAt || null,
    totalSessions: Object.values(counts).reduce((sum, count) => sum + count, 0)
  });
}

exports.show = (req, res) => accountPage(req, res, 200, { notice: notices[req.query.updated] || '' });

exports.updateProfile = async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 60) {
    return accountPage(req, res, 400, { section: 'profile', error: 'Enter a name of up to 60 characters.', nameValue: name });
  }
  await User.updateOne({ _id: req.session.user.id }, { name }, { runValidators: true });
  req.session.user = { ...req.session.user, name };
  await saveSession(req);
  res.redirect(303, '/account?updated=profile');
};

exports.changePassword = async (req, res) => {
  const current = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  const next = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
  const user = await User.findById(req.session.user.id).select('+passwordHash');

  if (!user || Buffer.byteLength(current, 'utf8') > 72 || !await bcrypt.compare(current, user.passwordHash)) {
    return accountPage(req, res, 400, { section: 'password', error: 'Your current password is not correct.' });
  }
  const problem = passwordProblem(next);
  if (problem) return accountPage(req, res, 400, { section: 'password', error: problem });

  user.passwordHash = await bcrypt.hash(next, 12);
  await user.save();
  res.redirect(303, '/account?updated=password');
};
