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

// The HTML hidden attribute keeps the other two steps out of view.
function showStep(step) {
  beforeStep.hidden = step !== beforeStep;
  timerStep.hidden = step !== timerStep;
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

  const round = Math.floor(elapsed / secondsPerRound);

  // End the activity after all rounds are completed.
  if (round >= rounds) {
    clearInterval(timerId);
    showStep(afterStep);
    document.querySelector('#after-title').focus();
    return;
  }

  // Calculate where we are within the current round.
  let secondsIntoPhase = elapsed % secondsPerRound;

  for (const phase of phases) {

    if (secondsIntoPhase < phase.seconds) {

      roundLabel.textContent =
        'Round ' + (round + 1) + ' of ' + rounds;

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
    startedAt = performance.now();
    showStep(timerStep);
    updateTimer();
    phaseLabel.focus();
    timerId = setInterval(updateTimer, 100);
  } catch (error) {
    showError(error);
  } finally {
    beginButton.disabled = false;
  }
});

// Stopping returns to the first step without saving a completed session.
stopButton.addEventListener('click', () => {
  clearInterval(timerId);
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
    const result = await sendCheckIn('complete', { id: attemptId, tension });
    window.location.assign(result.redirect);
  } catch (error) {
    showError(error);
    saveButton.disabled = false;
  }
});
