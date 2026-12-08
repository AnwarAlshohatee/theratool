// Deep Breathing: check in, breathe along with the timer, check in again, then see results.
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
const breathingOrb = document.querySelector('#breathing-orb');
const roundLabel = document.querySelector('#round-label');
const phaseLabel = document.querySelector('#phase-label');
const phaseCue = document.querySelector('#phase-cue');
const phaseSeconds = document.querySelector('#phase-seconds');
const errorText = document.querySelector('#practice-error');
const statusText = document.querySelector('#practice-status');
const roundDots = [...document.querySelectorAll('#round-dots li')];
const stepOrder = ['before', 'timer', 'after', 'results'];

// EJS put these settings on the page so they match the server's.
const phases = JSON.parse(practice.dataset.phases);
const measures = JSON.parse(practice.dataset.measures);
const emotionLabels = Object.fromEntries(JSON.parse(practice.dataset.emotions).map((e) => [e.value, e.label]));
const rounds = Number(practice.dataset.rounds);
const secondsPerRound = Number(practice.dataset.secondsPerRound);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let attemptId;
let beforeValues;
let startedAt;
let timerId;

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

function updateTimer() {
  const elapsed = (performance.now() - startedAt) / 1000;
  const round = Math.floor(elapsed / secondsPerRound);

  if (round >= rounds) {
    clearInterval(timerId);
    showStep('after');
    return;
  }

  let secondsIntoPhase = elapsed % secondsPerRound;
  for (const phase of phases) {
    if (secondsIntoPhase < phase.seconds) {
      roundLabel.textContent = `Round ${round + 1} of ${rounds}`;
      roundDots.forEach((dot, index) => {
        dot.toggleAttribute('data-done', index < round);
        dot.toggleAttribute('data-current', index === round);
      });
      phaseSeconds.textContent = Math.ceil(phase.seconds - secondsIntoPhase);
      if (phaseLabel.textContent !== phase.label) {
        phaseLabel.textContent = phase.label;
        phaseCue.textContent = phase.cue;
        breathingOrb.dataset.phase = phase.key;
      }
      updateOrb(phase, secondsIntoPhase);
      return;
    }
    secondsIntoPhase -= phase.seconds;
  }
}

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
    startedAt = performance.now();
    phaseLabel.textContent = '';
    updateTimer();
    showStep('timer', phaseLabel);
    timerId = setInterval(updateTimer, 100);
  } catch (error) {
    showError(error);
  } finally {
    beginButton.disabled = false;
  }
});

// Stopping returns to the first step without saving a session.
stopButton.addEventListener('click', () => {
  clearInterval(timerId);
  breathingOrb.style.transform = '';
  showStep('before', beginButton);
  statusText.textContent = 'Activity stopped. Nothing was saved. You can start again whenever you’re ready.';
  statusText.hidden = false;
});

afterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!checkFormValid(afterForm)) return;
  saveButton.disabled = true;
  errorText.hidden = true;
  try {
    const after = readCheckIn(afterForm, measures);
    const result = await postJson(practice.dataset.url + '/complete', practice.dataset.csrf, { ...after, id: attemptId });
    showResults(after, result.reviewUrl);
  } catch (error) {
    showError(error);
    saveButton.disabled = false;
  }
});
