// Send the browser's time zone with the login form, so streaks count the user's own days.
const timeZoneField = document.querySelector('#time-zone');
if (timeZoneField) timeZoneField.value = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
