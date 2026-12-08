// Get main elements from reframe page
const intro = document.getElementById('reframe-intro');
const form = document.getElementById('reframe-form');
const summary = document.getElementById('reframe-summary');

const beginButton = document.getElementById('begin-button');
const nextButton = document.getElementById('next-button');
const backButton = document.getElementById('back-button');

// Find all steps with data-step attribute
const steps = Array.from(document.querySelectorAll('[data-step]'));

const progress = document.getElementById('activity-progress');
const progressText = document.getElementById('progress-text');

// Get both intensity sliders and their displayed values.
const beforeSlider = document.getElementById('intensity-before');
const afterSlider = document.getElementById('intensity-after');

const beforeValue = document.getElementById('before-value');
const afterValue = document.getElementById('after-value');

// Keep track of the current step
let currentStep = 0;

function showStep(stepNumber) {
    currentStep = stepNumber;

    steps.forEach((step, index) => {
        step.hidden = index !== currentStep;
    });

    // Update progress text
    progress.value = currentStep + 1;
    progress.max = steps.length;

    progressText.textContent = `Step ${currentStep + 1} of ${steps.length}`;

    // Hide the back button on the first step
    backButton.hidden = currentStep === 0;

    // Change the button text when client reaches last step
    if (currentStep === steps.length - 1) {
        nextButton.textContent = 'Finish reflection';
    } else {
        nextButton.textContent = 'Continue';
    }

    //Move keyboard focus to the current step's heading for accessibility
    steps[currentStep].querySelector('h2').focus();

}

//Start the activity
beginButton.addEventListener('click', () => {
    intro.hidden = true;
    form.hidden = false;
    showStep(0);
});

// Update the displayed number whenever a slider moves.
beforeSlider.addEventListener('input', () => {
  beforeValue.textContent = beforeSlider.value;
});

afterSlider.addEventListener('input', () => {
  afterValue.textContent = afterSlider.value;
});


// Check the required fields on the current step.
function validateStep() {

  const fields = steps[currentStep].querySelectorAll(
    'input, select, textarea'
  );

  // Check each field before moving forward.
  for (const field of fields) {

    if (!field.checkValidity()) {

      // Display the browser's built-in validation message.
      field.reportValidity();

      return false;
    }

  }

  return true;
}


//Prevent the browser from submitting the form and reloading the page.