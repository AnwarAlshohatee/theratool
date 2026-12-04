// Show the calendar date in the user's own time zone.
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

document.querySelectorAll('.session-row time').forEach((time) => {
  time.textContent = dateFormat.format(new Date(time.dateTime));
});
