const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { authLimit } = require('./auth');
const home = require('../controllers/homeController');
const toolkit = require('../controllers/toolkitController');
const breathing = require('../controllers/breathingController');
const reframe = require('../controllers/reframeController');
const dashboard = require('../controllers/dashboardController');
const sessions = require('../controllers/sessionController');
const account = require('../controllers/accountController');

// Every page here needs a login.
const router = express.Router();
router.use(requireLogin);

router.get('/', home.show);

router.get('/toolkit', toolkit.index);
router.get('/toolkit/deep-breathing', breathing.show);
router.post('/toolkit/deep-breathing/start', breathing.start);
router.post('/toolkit/deep-breathing/complete', breathing.complete);
router.get('/toolkit/reframe', reframe.show);
router.post('/toolkit/reframe/start', reframe.start);
router.post('/toolkit/reframe/complete', reframe.complete);

// Old addresses from before the toolkit was renamed.
router.get('/activities', (req, res) => res.redirect(301, '/toolkit'));
router.get('/activities/:slug', (req, res) => res.redirect(301, '/toolkit/' + encodeURIComponent(req.params.slug)));

router.get('/dashboard', dashboard.show);
router.get('/sessions/:kind/:id', sessions.show);
router.get('/sessions/:kind/:id/delete', sessions.confirmDelete);
router.post('/sessions/:kind/:id/delete', sessions.destroy);

router.get('/account', account.show);
router.post('/account/profile', account.updateProfile);
router.post('/account/password', authLimit, account.changePassword);

module.exports = router;
