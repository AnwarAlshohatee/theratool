// Options and limits for the Cognitive Reframing activity, shared by the page and the server.
const emotions = [
  { value: 'anxious', label: 'Anxious' },
  { value: 'sad', label: 'Sad' },
  { value: 'angry', label: 'Angry' },
  { value: 'overwhelmed', label: 'Overwhelmed' },
  { value: 'disappointed', label: 'Disappointed' },
  { value: 'frustrated', label: 'Frustrated' },
  { value: 'other', label: 'Other' }
];

const patterns = [
  { value: 'all-or-nothing', label: 'All-or-nothing thinking', description: 'Seeing things as complete success or complete failure.' },
  { value: 'catastrophizing', label: 'Catastrophizing', description: 'Expecting the worst possible outcome.' },
  { value: 'mind-reading', label: 'Mind reading', description: 'Assuming you know what others are thinking.' },
  { value: 'overgeneralization', label: 'Overgeneralization', description: 'Thinking one experience will always happen again.' },
  { value: 'fortune-telling', label: 'Fortune telling', description: 'Assuming you already know what will happen.' }
];

module.exports = {
  slug: 'reframe',
  title: 'Cognitive Reframing',
  emotions,
  patterns,
  intensity: { min: 0, max: 10 },
  textMaxLength: 300,
  // Time spent writing is saved, up to one hour, so an abandoned tab doesn't inflate practice time.
  maxDurationSeconds: 60 * 60
};
