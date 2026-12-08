const { activities } = require('../config/activities');
const { countsByKind } = require('../services/sessions');

// Every activity in config/activities.js, with how often this user has completed it.
exports.index = async (req, res) => {
  const counts = await countsByKind(req.session.user.id);
  res.render('toolkit', { title: 'Toolkit', activities, counts });
};
