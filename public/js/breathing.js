// Find the three steps and the forms on the breathing page.
const practice = document.querySelector('#practice');
const beforeStep = document.querySelector('#before-step');
const timerStep = document.querySelector('#timer-step');
const afterStep = document.querySelector('#after-step');
const beforeForm = document.querySelector('#before-form');
const afterForm = document.querySelector('#after-form');
const beginButton = document.querySelector('#begin-button');
const stopButton = document.querySelector('#stop-button');
const saveButton = afterForm.querySelector('button');
const breathingOrb = document.querySelector('#breathing-orb');

// the "stop or keep going?" screen and its two buttons
const choiceStep = document.querySelector('#choice-step');
const choiceText = document.querySelector('#choice-text');
const continueButton = document.querySelector('#continue-button');
const finishButton = document.querySelector('#finish-button');

// Find the text the timer updates and the spaces for messages.
const roundLabel = document.querySelector('#round-label');
const phaseLabel = document.querySelector('#phase-label');
const phaseCue = document.querySelector('#phase-cue');
const phaseSeconds = document.querySelector('#phase-seconds');
const errorText = document.querySelector('#practice-error');
const statusText = document.querySelector('#practice-status');

// EJS put these settings on the page so they match the server's timing.
const phases = JSON.parse(practice.dataset.phases);
const rounds = Number(practice.dataset.rounds);
const secondsPerRound = Number(practice.dataset.secondsPerRound);
let attemptId;
let startedAt;
let timerId;

// roundsDone = rounds finished before this set started (goes 0, 3, 6...)
// roundGoal = when this set ends. "keep going" adds 3 more to it
let roundsDone = 0;
let roundGoal = rounds;

// Background sound that plays while the user is breathing.
const music = new Audio('/audio/soothing-ambiance-sound.mp3');
music.loop = true;   
music.volume = 0.5;  

function stopMusic() {
  music.pause();
  music.currentTime = 0; 
}

// The HTML hidden attribute keeps the other two steps out of view.
function showStep(step) {
  beforeStep.hidden = step !== beforeStep;
  timerStep.hidden = step !== timerStep;
  choiceStep.hidden = step !== choiceStep;
  afterStep.hidden = step !== afterStep;
  errorText.hidden = true;
  statusText.hidden = true;
}

// Send a rating to the server without leaving the page.
async function sendCheckIn(action, values) {
  const response = await fetch(practice.dataset.url + '/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': practice.dataset.csrf },
    body: JSON.stringify(values)
  });

  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Please try again.');
  return result;
}

// Show a readable message if a check-in could not be sent or saved.
function showError(error) {
  console.error('Breathing activity error:', error);

  errorText.textContent = error.message;
  errorText.hidden = false;
}

function updateOrb(phase, secondsIntoPhase) {
  const minScale = 0.75;
  const maxScale = 1.25;

  // Calculate how far we are into the current phase.
  const progress = secondsIntoPhase / phase.seconds;

  let scale = minScale;

  if (phase.label === 'Breathe in') {
    // Gradually expand the orb.
    scale = minScale + (maxScale - minScale) * progress;

  } else if (phase.label === 'Hold') {
    // Keep the orb fully expanded.
    scale = maxScale;

  } else if (phase.label === 'Breathe out') {
    // Gradually shrink the orb.
    scale = maxScale - (maxScale - minScale) * progress;
  }

  breathingOrb.style.transform = `scale(${scale})`;
}

function updateTimer() {
  // Keep decimal precision for smooth animation.
  const elapsed = (performance.now() - startedAt) / 1000;

  // add the rounds from earlier sets so the count keeps going up (4, 5, 6...)
  const round = roundsDone + Math.floor(elapsed / secondsPerRound);

  // set is over -> pause the timer and ask: stop or keep going?
  // (music keeps playing while they decide)
  if (round >= roundGoal) {
    clearInterval(timerId);
    choiceText.textContent = 'You finished ' + roundGoal + ' rounds. Want to stop here or keep going?';
    showStep(choiceStep);
    document.querySelector('#choice-title').focus();
    return;
  }

  // Calculate where we are within the current round.
  let secondsIntoPhase = elapsed % secondsPerRound;

  for (const phase of phases) {

    if (secondsIntoPhase < phase.seconds) {

      roundLabel.textContent =
        'Round ' + (round + 1) + ' of ' + roundGoal;

      phaseSeconds.textContent =
        Math.ceil(phase.seconds - secondsIntoPhase);

      if (phaseLabel.textContent !== phase.label) {
        phaseLabel.textContent = phase.label;
        phaseCue.textContent = phase.cue;
      }

      // Synchronize the orb with the breathing timer.
      updateOrb(phase, secondsIntoPhase);

      return;
    }

    secondsIntoPhase -= phase.seconds;
  }
}

// Start only after the server has accepted the first rating.
beginButton.disabled = false;
beforeForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  beginButton.disabled = true;
  errorText.hidden = true;
  statusText.hidden = true;
  try {
    const tension = Number(new FormData(beforeForm).get('tension'));
    const result = await sendCheckIn('start', { tension });
    attemptId = result.id;
    roundsDone = 0;        // fresh start, reset the counters
    roundGoal = rounds;
    startedAt = performance.now();
    showStep(timerStep);
    music.play();
    updateTimer();
    phaseLabel.focus();
    timerId = setInterval(updateTimer, 100);
  } catch (error) {
    showError(error);
  } finally {
    beginButton.disabled = false;
  }
});

// done breathing -> turn off music and go to the final rating
function finishPractice() {
  stopMusic();
  showStep(afterStep);
  document.querySelector('#after-title').focus();
}

// "keep going": count the set as done, add 3 more rounds, restart the timer
continueButton.addEventListener('click', () => {
  roundsDone = roundGoal;
  roundGoal = roundGoal + rounds;
  startedAt = performance.now();
  showStep(timerStep);
  updateTimer();
  phaseLabel.focus();
  timerId = setInterval(updateTimer, 100);
});

// "I'm done": count the set as done and go rate tension
finishButton.addEventListener('click', () => {
  roundsDone = roundGoal;
  finishPractice();
});

// Stop button during the timer.
// if they already did the first 3 rounds, keep those and go to the rating.
// if not, nothing gets saved and they go back to the start.
stopButton.addEventListener('click', () => {
  clearInterval(timerId);
  if (roundsDone > 0) {
    finishPractice();
    return;
  }
  stopMusic();
  showStep(beforeStep);
  statusText.textContent = 'Practice stopped. You can start again whenever you’re ready.';
  statusText.hidden = false;
  beginButton.focus();
});

// Save the final rating and open the dashboard when the server confirms it.
afterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  saveButton.disabled = true;
  errorText.hidden = true;
  try {
    const tension = Number(new FormData(afterForm).get('tension'));
    const result = await sendCheckIn('complete', { id: attemptId, tension, rounds: roundsDone });
    window.location.assign(result.redirect);
  } catch (error) {
    showError(error);
    saveButton.disabled = false;
  }
});
