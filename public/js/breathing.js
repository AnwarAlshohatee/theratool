// Deep Breathing: check in, breathe along with the timer, check in again, then see results.
// The practice is flexible: 3 rounds minimum, then the client may continue or finish.
const { checkFormValid, limitEmotionChoices, readCheckIn, postJson } = window.CheckIn;

const practice = document.querySelector('#practice');
const stepList = document.querySelector('#steps');
const sections = {
  before: document.querySelector('#before-step'),
  timer: document.querySelector('#timer-step'),
  after: document.querySelector('#after-step'),
  results: document.querySelector('#results-step')
};
const beforeForm = document.querySelector('#before-form');
const afterForm = document.querySelector('#after-form');
const beginButton = document.querySelector('#begin-button');
const saveButton = document.querySelector('#save-button');
const stopButton = document.querySelector('#stop-button');
const startButton = document.querySelector('#start-button');
const secondsCaption = document.querySelector('#seconds-caption');
const pauseButton = document.querySelector('#pause-button');
const pauseText = document.querySelector('#pause-text');
const pauseIcon = document.querySelector('#pause-icon');
const resumeIcon = document.querySelector('#resume-icon');
const controls = document.querySelector('#practice-controls');
const checkpoint = document.querySelector('#checkpoint');
const checkpointTitle = document.querySelector('#checkpoint-title');
const continueButton = document.querySelector('#continue-button');
const finishButton = document.querySelector('#finish-button');
const breathingOrb = document.querySelector('#breathing-orb');
const roundLabel = document.querySelector('#round-label');
const phaseLabel = document.querySelector('#phase-label');
const phaseCue = document.querySelector('#phase-cue');
const phaseSeconds = document.querySelector('#phase-seconds');
const activeTime = document.querySelector('#active-time');
const audioStatus = document.querySelector('#audio-status');
const soundToggle = document.querySelector('#sound-toggle');
const soundControls = document.querySelector('#sound-controls');
const volumeSlider = document.querySelector('#volume-slider');
const muteButton = document.querySelector('#mute-button');
const muteText = document.querySelector('#mute-text');
const muteIcon = document.querySelector('#mute-icon');
const unmuteIcon = document.querySelector('#unmute-icon');
const afterTitle = document.querySelector('#after-title');
const practiceSummary = document.querySelector('#practice-summary');
const errorText = document.querySelector('#practice-error');
const statusText = document.querySelector('#practice-status');
const roundDots = [...document.querySelectorAll('#round-dots li')];
const stepOrder = ['before', 'timer', 'after', 'results'];

// EJS put these settings on the page so they match the server's (config/breathing.js).
// dataset values are always strings, so numbers go through Number().
const phases = JSON.parse(practice.dataset.phases);
const measures = JSON.parse(practice.dataset.measures);
const emotionLabels = Object.fromEntries(JSON.parse(practice.dataset.emotions).map((e) => [e.value, e.label]));
const minRounds = Number(practice.dataset.minRounds);
const maxSeconds = Number(practice.dataset.maxSeconds);
const secondsPerRound = Number(practice.dataset.secondsPerRound);
const minSeconds = minRounds * secondsPerRound;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let attemptId;
let beforeValues;
let timerId;
let reachedMinimum = false; // true once the 3-round checkpoint has been shown
let userPaused = false;     // true while the client has pressed Pause
let practiceResult;         // { activeSeconds, completedRounds } once the practice ends
let trackingSummary = null; // the coach's counts, if the camera tracked during practice

// ---------------------------------------------------------------------------
// Practice clock
// Counts ACTIVE seconds only. While paused, nothing is added.
//   savedMs      = time banked from earlier running stretches
//   runningSince = performance.now() when the current stretch began (null = paused)
// performance.now() is used instead of Date.now() because it never jumps
// if the computer's clock changes.
// ---------------------------------------------------------------------------
const clock = {
  savedMs: 0,
  runningSince: null,

  start() {
    this.savedMs = 0;
    this.runningSince = performance.now();
  },
  isRunning() {
    return this.runningSince !== null;
  },
  pause() {
    if (!this.isRunning()) return;
    this.savedMs += performance.now() - this.runningSince;
    this.runningSince = null;
  },
  resume() {
    if (!this.isRunning()) this.runningSince = performance.now();
  },
  // Stop exactly on a given second (used at the 3-round checkpoint so no time spills over).
  pauseAt(seconds) {
    this.savedMs = seconds * 1000;
    this.runningSince = null;
  },
  seconds() {
    const current = this.isRunning() ? performance.now() - this.runningSince : 0;
    return (this.savedMs + current) / 1000;
  }
};

// ---------------------------------------------------------------------------
// Background sound (optional, breathing-ambience.js)
// Starts quietly and fades in. The client can change the volume or mute it at any time,
// and the choice is remembered in this browser (localStorage) for next time.
// The breathing timer never depends on it.
// ---------------------------------------------------------------------------
const SOUND_KEY = 'theratool.breathingSound';
const defaultVolume = Number(practice.dataset.ambienceVolume);

// Read the saved volume/mute, ignoring anything missing or broken.
function savedSound() {
  try {
    const saved = JSON.parse(localStorage.getItem(SOUND_KEY));
    const volume = Number.isFinite(saved?.volume) && saved.volume >= 0 && saved.volume <= 1 ? saved.volume : defaultVolume;
    return { volume, muted: saved?.muted === true };
  } catch {
    return { volume: defaultVolume, muted: false }; // storage blocked (e.g. private mode)
  }
}
function saveSound() {
  try {
    localStorage.setItem(SOUND_KEY, JSON.stringify({ volume: Number(volumeSlider.value) / 100, muted: ambience.isMuted() }));
  } catch { /* not important enough to bother the client */ }
}

function showAudioStatus(message) {
  audioStatus.textContent = message;
  audioStatus.hidden = !message;
}

function setMutedLook(muted) {
  muteButton.setAttribute('aria-pressed', String(muted));
  muteText.textContent = muted ? 'Unmute' : 'Mute';
  muteIcon.hidden = muted;
  unmuteIcon.hidden = !muted;
}

const ambienceAudio = document.querySelector('#ambience-audio');
const startingSound = savedSound();
const ambience = window.BreathingAmbience.createAmbience(ambienceAudio, startingSound.volume);
ambience.setMuted(startingSound.muted);
volumeSlider.value = String(Math.round(startingSound.volume * 100));
setMutedLook(startingSound.muted);
let soundOn = false; // the client chose sound for this practice and it started

// Start (or restart after a pause). Called from a click, which browsers require for sound.
async function playSound() {
  if (!soundOn) return;
  const ok = await ambience.play();
  if (!ok) stopSoundWithMessage('The background sound couldn’t start. The exercise works the same without it.');
}
function stopSoundWithMessage(message) {
  soundOn = false;
  ambience.stop();
  soundControls.hidden = true;
  showAudioStatus(message);
}

// Dragging the slider changes the volume; turning it up from muted also unmutes.
volumeSlider.addEventListener('input', () => {
  ambience.setVolume(Number(volumeSlider.value) / 100);
  if (ambience.isMuted() && Number(volumeSlider.value) > 0) {
    ambience.setMuted(false);
    setMutedLook(false);
  }
  saveSound();
});
ambienceAudio.addEventListener('error', () => {
  if (soundOn) stopSoundWithMessage('The background sound couldn’t load. The exercise works the same without it.');
});

// ---------------------------------------------------------------------------
// Camera (optional, breathing-camera.js)
// The client turns it on during setup (or any time). The timer never waits for it,
// so a denied permission or a missing camera can't interrupt the practice.
// ---------------------------------------------------------------------------
const cameraButton = document.querySelector('#camera-button');
const cameraButtonText = document.querySelector('#camera-button-text');
const cameraOnIcon = document.querySelector('#camera-on-icon');
const cameraOffIcon = document.querySelector('#camera-off-icon');
const cameraStatus = document.querySelector('#camera-status');
const cameraStatusText = document.querySelector('#camera-status-text');
const cameraFrame = document.querySelector('#camera-frame');
const cameraPreview = document.querySelector('#camera-preview');
const cameraGuide = document.querySelector('#camera-guide');
const cameraPlaceholder = document.querySelector('#camera-placeholder');
const cameraVideo = document.querySelector('#camera-video');
const setupPanel = document.querySelector('#setup');

// Called by the camera every time its state changes: update the dot, text, button and preview.
function showCameraState(name, { tone, text }) {
  cameraStatus.dataset.tone = tone;
  cameraStatusText.textContent = text;
  const on = name === 'on';
  cameraPreview.hidden = !on;
  cameraPlaceholder.hidden = on;
  cameraGuide.hidden = !(on && !setupPanel.hidden); // framing guide only while getting set up
  cameraButtonText.textContent = on ? 'Turn off camera' : 'Turn on camera';
  cameraOnIcon.hidden = on;
  cameraOffIcon.hidden = !on;
  cameraButton.disabled = name === 'requesting';
  cameraSelect.disabled = name === 'requesting';
  if (on) {
    // Mirror selfie cameras only; a phone's back camera should look the way it really is.
    cameraPreview.classList.toggle('-scale-x-100', camera.facesUser());
    fillCameraChoices();
    pose.start(); // track only while there's a camera picture to track
  } else {
    pose.stop();
    showPoseMessage('');
  }
}

const cameraChoice = document.querySelector('#camera-choice');
const cameraSelect = document.querySelector('#camera-select');
const camera = window.BreathingCamera.createCamera(cameraVideo, showCameraState);

// List the cameras in the picker and select the one in use. Hidden when there's only one.
async function fillCameraChoices() {
  const cameras = await camera.listCameras();
  cameraSelect.replaceChildren(...cameras.map((item) => new Option(item.label, item.deviceId)));
  cameraSelect.value = camera.currentDeviceId() || '';
  cameraChoice.hidden = cameras.length < 2;
}
cameraSelect.addEventListener('change', () => camera.switchTo(cameraSelect.value));

// Give the frame the camera's real shape, so object-cover has nothing to crop.
// Phones held upright give a tall (portrait) picture, so the frame is also capped at 70% of
// the screen height and narrowed to match; otherwise it would be taller than the phone screen.
function fitCameraFrame() {
  const { videoWidth: width, videoHeight: height } = cameraVideo;
  if (!width || !height) return;
  cameraFrame.style.aspectRatio = `${width} / ${height}`;
  cameraFrame.style.width = `min(100%, calc(70dvh * ${width / height}))`;
  cameraFrame.style.marginInline = 'auto';
}
// 'loadedmetadata' fires when the video first knows its size. 'resize' fires if the size
// changes later, e.g. the phone is turned sideways or a different camera is picked.
cameraVideo.addEventListener('loadedmetadata', fitCameraFrame);
cameraVideo.addEventListener('resize', fitCameraFrame);

// ---------------------------------------------------------------------------
// Pose tracking (optional, breathing-pose.js)
// Runs only while the camera is on. If the model can't load, the camera preview
// and the breathing guide carry on without it.
// ---------------------------------------------------------------------------
const poseStatus = document.querySelector('#pose-status');
const { POINT, isVisible } = window.BreathingPose;

function showPoseMessage(text) {
  poseStatus.textContent = text;
  poseStatus.hidden = !text;
}

// "In view" means the face and both shoulders can be seen. The camera is often close up,
// so hands aren't required (the tips still suggest resting a hand on the belly).
function framingMessage({ pose, face }) {
  const shoulders = Boolean(pose) && isVisible(pose.landmarks[POINT.leftShoulder]) && isVisible(pose.landmarks[POINT.rightShoulder]);
  const head = Boolean(face) || (Boolean(pose) && isVisible(pose.landmarks[POINT.nose]));
  if (!pose && !face) return 'Looking for you… make sure your face and shoulders are in the picture.';
  if (head && shoulders) return 'You’re in view: face and shoulders.';
  if (!shoulders && head) return 'Move back a little, or lower the camera, so both shoulders are in view.';
  return 'Adjust the camera so your face is in view.';
}

// The models give fresh answers ~15 times a second, and a point can flicker in and out.
// Only change the message once the same one has come up several times in a row,
// so the text doesn't jump around.
const SAME_MESSAGE_RUNS = 8;
let pendingMessage = '';
let pendingCount = 0;
function showFraming(result) {
  const message = framingMessage(result);
  pendingCount = message === pendingMessage ? pendingCount + 1 : 1;
  pendingMessage = message;
  if (pendingCount === SAME_MESSAGE_RUNS) showPoseMessage(message);
}

// ---------------------------------------------------------------------------
// Posture and breathing tips (breathing-feedback.js)
// The coach compares each tracking result with the client's own starting posture and
// returns an occasional gentle tip or encouragement. Its counts are kept in the browser
// until the session is saved; no video or images are kept.
// ---------------------------------------------------------------------------
const coachMessage = document.querySelector('#coach-message');
const coach = window.BreathingFeedback.createFeedback();
let coachTimer;

// Show one tip for 6 seconds. data-tone picks the colour: lime for praise, sand for a tip.
function showCoachMessage(message) {
  clearTimeout(coachTimer);
  coachMessage.textContent = message.text;
  coachMessage.dataset.tone = message.positive ? 'positive' : 'tip';
  coachMessage.hidden = false;
  coachTimer = setTimeout(hideCoachMessage, 6000);
}
function hideCoachMessage() {
  clearTimeout(coachTimer);
  coachMessage.hidden = true;
}

// Where the breathing guide is right now, in the shape the coach expects.
// active is false in setup, while paused and at the checkpoint, so nothing is counted or shown then.
function practiceState() {
  if (!setupPanel.hidden || practiceResult) return { active: false, round: -1, phase: null, secondsIntoPhase: 0 };
  const { phase, round, secondsIntoPhase } = phaseAt(clock.seconds());
  const active = clock.isRunning() && checkpoint.hidden && !userPaused;
  return { active, round, phase: phase.key, secondsIntoPhase };
}

// Every tracking result: update the framing line, and (during practice) ask the coach.
function handleTracking(result) {
  showFraming(result);
  const input = {
    time: performance.now() / 1000,
    pose: result.pose,
    face: result.face,
    aspect: cameraVideo.videoWidth / cameraVideo.videoHeight || 4 / 3,
    models: pose.models()
  };
  if (!setupPanel.hidden) {
    coach.observeSetup(input); // builds the comfortable-posture baseline while settling in
    return;
  }
  if (sections.timer.hidden) return; // practice is over
  const message = coach.addFrame({ ...input, practice: practiceState() });
  if (message) showCoachMessage(message);
}

const pose = window.BreathingPose.createPoseTracker({
  video: cameraVideo,
  canvas: document.querySelector('#pose-canvas'),
  assets: JSON.parse(practice.dataset.poseAssets),
  onStatus(name) {
    if (name === 'loading') showPoseMessage('Loading posture tracking… the first time can take a few seconds.');
    if (name === 'error') showPoseMessage('Posture tracking isn’t available on this device. The camera preview still works.');
    pendingMessage = '';
  },
  onResult: handleTracking
});

cameraButton.addEventListener('click', () => {
  if (camera.isOn()) camera.stop();
  else camera.start();
});
// Leaving or reloading the page releases the camera (turns the camera light off).
window.addEventListener('pagehide', () => camera.stop());

// ---------------------------------------------------------------------------
// Page helpers
// ---------------------------------------------------------------------------

// Show one step, mark it (and the finished ones) in the progress list, and move focus to its heading.
function showStep(name, focusTarget) {
  const position = stepOrder.indexOf(name);
  for (const [key, section] of Object.entries(sections)) section.hidden = key !== name;
  for (const item of stepList.children) {
    const index = stepOrder.indexOf(item.dataset.step);
    if (index === position) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
    item.toggleAttribute('data-done', index < position);
  }
  errorText.hidden = true;
  statusText.hidden = true;
  (focusTarget || sections[name].querySelector('h2')).focus();
}

function showError(error) {
  errorText.textContent = error.message;
  errorText.hidden = false;
}

// 75 -> "1:15" for the live practice timer.
function formatClock(totalSeconds) {
  const seconds = Math.floor(totalSeconds);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// 75 -> "1 min 15 sec", the same wording as services/format.js on the server.
function formatDuration(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (!minutes) return `${seconds} sec`;
  return seconds ? `${minutes} min ${seconds} sec` : `${minutes} min`;
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Drawing the breathing guide
// ---------------------------------------------------------------------------

// Grow the orb while breathing in, keep it full while holding, shrink it while breathing out.
function updateOrb(phase, secondsIntoPhase) {
  if (reduceMotion) return;
  const min = 0.75;
  const max = 1.25;
  const progress = secondsIntoPhase / phase.seconds;
  let scale = min;
  if (phase.key === 'inhale') scale = min + (max - min) * progress;
  else if (phase.key === 'hold') scale = max;
  else if (phase.key === 'exhale') scale = max - (max - min) * progress;
  breathingOrb.style.transform = `scale(${scale})`;
}

// Round dots fill in for the first 3 rounds. After that the label counts extra rounds.
function updateRound(round) {
  roundLabel.textContent = round < minRounds
    ? `Round ${round + 1} of ${minRounds}`
    : `Extra round ${round - minRounds + 1}`;
  roundDots.forEach((dot, index) => {
    dot.toggleAttribute('data-done', index < round);
    dot.toggleAttribute('data-current', index === round);
  });
}

// Draw everything for one moment in the practice.
// Everything is CALCULATED from elapsed seconds (never "add 1 each tick"), so it can't drift.
// Which round and phase a moment in the practice falls in, e.g. 20 s -> round 1, hold, 2 s in.
// Shared by the drawing below and the posture coach, so they always agree.
function phaseAt(elapsed) {
  const round = Math.floor(elapsed / secondsPerRound); // 0-based round we're in
  let secondsIntoPhase = elapsed % secondsPerRound;     // how far into this round
  // Walk through inhale → hold → exhale until we find the phase we're in.
  for (const phase of phases) {
    if (secondsIntoPhase < phase.seconds) return { round, phase, secondsIntoPhase };
    secondsIntoPhase -= phase.seconds;
  }
  return { round, phase: phases[phases.length - 1], secondsIntoPhase: 0 }; // only reached by rounding
}

function render(elapsed) {
  const { round, phase, secondsIntoPhase } = phaseAt(elapsed);
  updateRound(round);
  phaseSeconds.textContent = Math.ceil(phase.seconds - secondsIntoPhase);
  secondsCaption.hidden = false;
  // Only change the text when the phase changes, so screen readers announce it once.
  if (phaseLabel.textContent !== phase.label) {
    phaseLabel.textContent = phase.label;
    phaseCue.textContent = phase.cue;
    breathingOrb.dataset.phase = phase.key;
  }
  updateOrb(phase, secondsIntoPhase);
  activeTime.textContent = formatClock(elapsed);
}

// Runs every 100 ms while the guide is on screen.
function tick() {
  if (!clock.isRunning()) return; // paused or at the checkpoint: leave the screen as it is
  const elapsed = clock.seconds();

  // The 3-round checkpoint: stop exactly at 42 s and ask what to do next (once only).
  if (!reachedMinimum && elapsed >= minSeconds) {
    clock.pauseAt(minSeconds);
    showCheckpoint();
    return;
  }
  // Safety cap: very long sessions finish on their own.
  if (elapsed >= maxSeconds) {
    finishPractice();
    return;
  }
  render(elapsed);
}

// ---------------------------------------------------------------------------
// Practice controls: begin, pause/resume, checkpoint, finish
// ---------------------------------------------------------------------------

// Keep a phone's screen from dimming or locking during the practice (Screen Wake Lock API).
// Browsers without it just skip this. The browser drops the lock when the tab is hidden,
// so it's asked for again when the client comes back, while the practice is still going.
let wakeLock = null;
async function keepScreenOn() {
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
  } catch {
    wakeLock = null; // e.g. low battery mode: not important enough to bother the client
  }
}
function allowScreenOff() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wakeLock?.released) keepScreenOn();
});

function beginPractice() {
  keepScreenOn();
  reachedMinimum = false;
  practiceResult = null;
  checkpoint.hidden = true;
  controls.hidden = false;
  setPausedLook(false);
  showAudioStatus('');
  phaseLabel.textContent = '';
  clock.start();
  render(0);
  setupPanel.hidden = true;
  cameraGuide.hidden = true; // framing guide is only for setup
  phaseLabel.focus();
  clearInterval(timerId);
  timerId = setInterval(tick, 100);
}

// After the first check-in: open the breathing screen in setup mode.
// Nothing is timed yet. The client gets comfortable, can turn the camera on and check
// they're in view, then presses Start breathing when ready.
function showSetup() {
  roundLabel.textContent = 'Getting ready';
  phaseLabel.textContent = 'Get comfortable';
  phaseCue.textContent = 'Sit back or lie down and rest a hand on your belly. Turn on the camera if you’d like posture tips, then start when you’re ready.';
  phaseSeconds.textContent = '';
  secondsCaption.hidden = true; // no number, so hide the "seconds" caption too
  breathingOrb.dataset.phase = '';
  breathingOrb.style.transform = '';
  activeTime.textContent = formatClock(0);
  setupPanel.hidden = false;
  checkpoint.hidden = true;
  controls.hidden = true; // nothing to pause or stop yet
  cameraGuide.hidden = !camera.isOn();
  practiceResult = null;
  coach.reset(); // fresh baseline and counts for this session
  hideCoachMessage();
  showStep('timer', phaseLabel);
}

// "Start breathing" is a real click, so the browser allows the sound to start here.
function startFromSetup() {
  soundOn = soundToggle.checked;
  soundControls.hidden = !soundOn;
  playSound(); // not awaited: breathing starts straight away, the sound fades in
  // The client has settled in, so the last couple of seconds of camera data become their
  // comfortable starting posture. (If the camera is off, there's no data and nothing happens.)
  coach.takeBaseline();
  beginPractice();
}

// Swap the Pause button between "Pause" and "Resume".
function setPausedLook(paused) {
  userPaused = paused;
  pauseText.textContent = paused ? 'Resume' : 'Pause';
  pauseIcon.hidden = paused;
  resumeIcon.hidden = !paused;
}

function togglePause() {
  if (clock.isRunning()) {
    clock.pause();
    ambience.pause(); // quiet while paused
    setPausedLook(true);
    hideCoachMessage();
    phaseCue.textContent = 'Paused. Resume whenever you’re ready.';
  } else {
    clock.resume();
    playSound();
    setPausedLook(false);
    phaseLabel.textContent = ''; // forces render() to rewrite the label and cue
  }
}

// Mute fades the sound out (and back in on unmute) without losing the chosen volume.
function toggleMute() {
  const muted = !ambience.isMuted();
  ambience.setMuted(muted);
  setMutedLook(muted);
  saveSound();
}

// After round 3: the orb rests and the client chooses to continue or finish.
function showCheckpoint() {
  reachedMinimum = true;
  hideCoachMessage();
  updateRound(minRounds);
  phaseLabel.textContent = 'Rest';
  phaseCue.textContent = 'Breathe naturally for a moment.';
  phaseSeconds.textContent = '';
  secondsCaption.hidden = true; // no number, so hide the "seconds" caption too
  breathingOrb.dataset.phase = '';
  breathingOrb.style.transform = '';
  activeTime.textContent = formatClock(minSeconds);
  controls.hidden = true;
  checkpoint.hidden = false;
  checkpointTitle.focus();
}

function continueBreathing() {
  checkpoint.hidden = true;
  controls.hidden = false;
  phaseLabel.textContent = '';
  clock.resume(); // picks up at 42 s, which is the start of round 4
}

// Ends the practice at any point and keeps the real numbers.
// completedRounds only counts FULL rounds, so stopping mid-round doesn't round up.
function finishPractice() {
  clearInterval(timerId);
  clock.pause();
  const elapsed = Math.min(clock.seconds(), maxSeconds);
  ambience.stop();                     // fade out the background sound
  camera.stop();                       // the exercise is over, so release the camera
  allowScreenOff();
  hideCoachMessage();
  // Tracking counts stay in the browser until the session is saved. No images, ever.
  // Only kept if the camera actually tracked during practice (not just during setup).
  const summary = coach.summary();
  trackingSummary = summary.bodyTrackedPercent !== null ? summary : null;
  soundControls.hidden = true;
  showAudioStatus('');
  practiceResult = {
    activeSeconds: Math.max(1, Math.round(elapsed)), // the server needs at least 1 second
    completedRounds: Math.floor(elapsed / secondsPerRound)
  };
  breathingOrb.style.transform = '';

  // Same check-in either way. The wording stays encouraging, even for a short practice.
  const { activeSeconds, completedRounds } = practiceResult;
  const time = formatDuration(activeSeconds);
  if (completedRounds >= minRounds) {
    afterTitle.textContent = 'Well done. How do you feel now?';
    practiceSummary.textContent = `You practiced for ${time} and completed ${plural(completedRounds, 'round')}.`;
  } else {
    afterTitle.textContent = 'Thanks for taking this time. How do you feel now?';
    practiceSummary.textContent = `You practiced for ${time}. Any time spent breathing slowly is worthwhile.`;
  }
  showStep('after');
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

function formatChange(value) {
  return value > 0 ? `+${value}` : String(value);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// One labelled bar on the 0–10 scale.
function bar(label, value, colorClass) {
  const row = element('div', 'flex items-center gap-3');
  row.append(element('span', 'w-12 shrink-0 text-xs font-semibold text-moss', label));
  const track = element('span', 'h-2.5 flex-1 overflow-hidden rounded-full bg-ivory-deep');
  const fill = element('span', `block h-full rounded-full ${colorClass}`);
  fill.style.width = `${(value / 10) * 100}%`;
  track.append(fill);
  row.append(track, element('span', 'w-6 shrink-0 text-right text-sm font-bold tabular-nums', String(value)));
  return row;
}

function emotionChips(list, values) {
  list.replaceChildren();
  if (!values.length) {
    list.append(element('li', 'text-sm text-moss', 'None selected'));
    return;
  }
  for (const value of values) {
    list.append(element('li', 'rounded-full bg-ivory px-3 py-1 text-sm font-semibold', emotionLabels[value]));
  }
}

// Fill in the results from the two check-ins the user just completed.
function showResults(after, reviewUrl) {
  const { activeSeconds, completedRounds } = practiceResult;
  document.querySelector('#results-practice').textContent =
    `${formatDuration(activeSeconds)} of practice · ${plural(completedRounds, 'round')} completed`;

  const list = document.querySelector('#results-list');
  list.replaceChildren();
  for (const measure of measures) {
    const before = beforeValues[measure.key];
    const change = after[measure.key] - before;
    const improved = change !== 0 && (change > 0) === measure.higherIsBetter;
    const item = element('li');
    const head = element('div', 'flex flex-wrap items-baseline justify-between gap-2');
    const title = element('h3', 'text-base font-bold', measure.label);
    const note = element('span', 'ml-2 text-xs font-medium text-moss', measure.higherIsBetter ? 'higher is calmer' : 'lower is calmer');
    title.append(note);
    const badgeTone = change === 0 ? 'bg-ivory text-moss' : improved ? 'bg-lime text-forest' : 'bg-sand text-clay';
    const badgeText = change === 0 ? 'No change' : `${formatChange(change)} · ${improved ? 'eased' : 'increased'}`;
    head.append(title, element('span', `rounded-full px-3 py-1 text-sm font-semibold ${badgeTone}`, badgeText));
    const bars = element('div', 'mt-3 space-y-1.5');
    bars.append(bar('Before', before, 'bg-chart-before'), bar('After', after[measure.key], 'bg-chart-after'));
    item.append(head, bars);
    list.append(item);
  }

  emotionChips(document.querySelector('#emotions-before'), beforeValues.emotions);
  emotionChips(document.querySelector('#emotions-after'), after.emotions);
  document.querySelector('#review-link').href = reviewUrl;
  showStep('results');
}

// ---------------------------------------------------------------------------
// Wiring: connect buttons and forms to the functions above
// ---------------------------------------------------------------------------

limitEmotionChoices(beforeForm);
limitEmotionChoices(afterForm);

// Start only after the server has accepted the first check-in.
beginButton.disabled = false;
beforeForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!checkFormValid(beforeForm)) return;
  beginButton.disabled = true;
  errorText.hidden = true;
  try {
    beforeValues = readCheckIn(beforeForm, measures);
    const result = await postJson(practice.dataset.url + '/start', practice.dataset.csrf, beforeValues);
    attemptId = result.id;
    showSetup(); // breathing doesn't start until the client presses Start breathing
  } catch (error) {
    showError(error);
  } finally {
    beginButton.disabled = false;
  }
});

startButton.addEventListener('click', startFromSetup);
pauseButton.addEventListener('click', togglePause);
muteButton.addEventListener('click', toggleMute);
continueButton.addEventListener('click', continueBreathing);
finishButton.addEventListener('click', finishPractice);
// Stopping at any time goes to the check-in with the real time and rounds so far.
stopButton.addEventListener('click', finishPractice);

// Send the second check-in together with the practice numbers. The server double-checks them.
afterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!checkFormValid(afterForm)) return;
  saveButton.disabled = true;
  errorText.hidden = true;
  try {
    const after = readCheckIn(afterForm, measures);
    const result = await postJson(practice.dataset.url + '/complete', practice.dataset.csrf, {
      ...after,
      ...practiceResult, // activeSeconds, completedRounds
      ambientSound: ambience.wasPlayed(),
      cameraUsed: Boolean(trackingSummary),
      tracking: trackingSummary,
      id: attemptId
    });
    showResults(after, result.reviewUrl);
  } catch (error) {
    showError(error);
    saveButton.disabled = false;
  }
});
