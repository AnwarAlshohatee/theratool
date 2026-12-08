// Shared helpers for the check-in forms (partials/checkin.ejs and partials/rating.ejs).
// Wrapped so its names don't clash with the activity scripts, which share the page's global scope.
(() => {

  // Let the browser explain the first unanswered required field. Returns true when the form is complete.
  function checkFormValid(form) {
    for (const field of form.querySelectorAll('input, select, textarea')) {
      if (!field.checkValidity()) {
        field.reportValidity();
        field.focus();
        return false;
      }
    }
    return true;
  }

  // Stop extra emotion choices once the maximum is reached.
  function limitEmotionChoices(form) {
    const group = form.querySelector('.emotion-options');
    if (!group) return;
    const max = Number(group.dataset.max);
    const boxes = [...group.querySelectorAll('input[type="checkbox"]')];
    const update = () => {
      const full = boxes.filter((box) => box.checked).length >= max;
      boxes.forEach((box) => { box.disabled = full && !box.checked; });
    };
    group.addEventListener('change', update);
    update();
  }

  // Read a check-in form into the shape the server expects.
  function readCheckIn(form, measures) {
    const data = new FormData(form);
    const result = {};
    for (const measure of measures) result[measure.key] = Number(data.get(measure.key));
    result.emotions = data.getAll('emotions');
    result.reflection = String(data.get('reflection') || '').trim();
    return result;
  }

  // Send JSON to the server with the form token; throws with the server's message on failure.
  async function postJson(url, csrf, values) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, Accept: 'application/json' },
      body: JSON.stringify(values)
    });
    let result = {};
    try { result = await response.json(); } catch { /* keep the default message */ }
    if (!response.ok) throw new Error(result.error || 'Please try again.');
    return result;
  }

  window.CheckIn = { checkFormValid, limitEmotionChoices, readCheckIn, postJson };
})();
