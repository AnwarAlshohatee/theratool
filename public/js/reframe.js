// Cognitive Reframing: a six-step worksheet, saved to the server when the user finishes.
const { checkFormValid, postJson } = window.CheckIn;

const root = document.getElementById('reframe');
const intro = document.getElementById('reframe-intro');
const form = document.getElementById('reframe-form');
const summary = document.getElementById('reframe-summary');
const beginButton = document.getElementById('begin-button');
const nextButton = document.getElementById('next-button');
const backButton = document.getElementById('back-button');
const errorText = document.getElementById('reframe-error');
const steps = Array.from(form.querySelectorAll('[data-step]'));
const progressBars = Array.from(document.querySelectorAll('#reframe-steps li'));
const progressText = document.getElementById('progress-text');
const nextLabel = nextButton.querySelector('[data-label]');

let currentStep = 0;
let attemptId;

function showError(error) {
  errorText.textContent = error.message;
  errorText.hidden = false;
}

function checkedValue(name) {
  return form.querySelector(`input[name="${name}"]:checked`)?.value;
}

function showStep(stepNumber) {
  currentStep = stepNumber;
  steps.forEach((step, index) => { step.hidden = index !== currentStep; });
  progressBars.forEach((bar, index) => {
    bar.toggleAttribute('data-done', index < currentStep);
    bar.toggleAttribute('data-current', index === currentStep);
  });
  progressText.textContent = `Step ${currentStep + 1} of ${steps.length} · ${steps[currentStep].dataset.title}`;
  backButton.hidden = currentStep === 0;
  nextLabel.textContent = currentStep === steps.length - 1 ? 'Finish reflection' : 'Continue';
  errorText.hidden = true;

  // Show earlier answers where later steps refer to them.
  if (currentStep === 3) document.getElementById('thought-display').textContent = form.originalThought.value.trim();
  if (currentStep === 5) document.getElementById('original-rating').textContent = `${checkedValue('intensityBefore')}/10`;

  // Move keyboard focus to the step's heading.
  steps[currentStep].querySelector('h2').focus();
}

function answers() {
  const data = new FormData(form);
  const text = (name) => String(data.get(name) || '').trim();
  return {
    id: attemptId,
    emotion: text('emotion'),
    intensityBefore: Number(data.get('intensityBefore')),
    intensityAfter: Number(data.get('intensityAfter')),
    situation: text('situation'),
    originalThought: text('originalThought'),
    patterns: data.getAll('patterns'),
    evidenceFor: text('evidenceFor'),
    evidenceAgainst: text('evidenceAgainst'),
    reframedThought: text('reframedThought')
  };
}

function showSummary(values, reviewUrl) {
  document.getElementById('summary-original').textContent = values.originalThought;
  document.getElementById('summary-reframe').textContent = values.reframedThought;
  document.getElementById('summary-before').textContent = values.intensityBefore;
  document.getElementById('summary-after').textContent = values.intensityAfter;
  document.getElementById('summary-before-bar').style.width = `${values.intensityBefore * 10}%`;
  document.getElementById('summary-after-bar').style.width = `${values.intensityAfter * 10}%`;
  const change = values.intensityAfter - values.intensityBefore;
  const badge = document.getElementById('summary-badge');
  badge.textContent = change === 0 ? 'No change' : `${change > 0 ? '+' : ''}${change} · ${change < 0 ? 'eased' : 'increased'}`;
  badge.classList.add(...(change === 0 ? ['bg-ivory', 'text-moss'] : change < 0 ? ['bg-lime', 'text-forest'] : ['bg-sand', 'text-clay']));
  document.getElementById('summary-change').textContent =
    change < 0 ? `The intensity eased by ${-change} point${change === -1 ? '' : 's'}.`
    : change > 0 ? `The intensity rose by ${change} point${change === 1 ? '' : 's'}. That's okay — noticing it is part of the work.`
    : 'The intensity stayed the same. That\'s okay too.';
  document.getElementById('review-link').href = reviewUrl;
  form.hidden = true;
  summary.hidden = false;
  document.getElementById('summary-heading').focus();
}

// Tell the server the worksheet started, then show the first step.
beginButton.disabled = false;
beginButton.addEventListener('click', async () => {
  beginButton.disabled = true;
  errorText.hidden = true;
  try {
    const result = await postJson(root.dataset.url + '/start', root.dataset.csrf, {});
    attemptId = result.id;
    intro.hidden = true;
    form.hidden = false;
    showStep(0);
  } catch (error) {
    showError(error);
    beginButton.disabled = false;
  }
});

backButton.addEventListener('click', () => {
  if (currentStep > 0) showStep(currentStep - 1);
});

// Continue checks the current step; on the last step it saves the worksheet.
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!checkFormValid(steps[currentStep])) return;
  if (currentStep < steps.length - 1) return showStep(currentStep + 1);

  nextButton.disabled = true;
  backButton.disabled = true;
  try {
    const values = answers();
    const result = await postJson(root.dataset.url + '/complete', root.dataset.csrf, values);
    showSummary(values, result.reviewUrl);
  } catch (error) {
    showError(error);
  } finally {
    nextButton.disabled = false;
    backButton.disabled = false;
  }
});
