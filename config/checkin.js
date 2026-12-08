// The before-and-after check-in used by Deep Breathing. Every measure uses the same 0–10 scale.
const scale = { min: 0, max: 10 };

// higherIsBetter tells the dashboard which direction counts as an improvement.
const measures = [
  { key: 'stress', label: 'Stress', question: 'How stressed do you feel right now?', low: 'Not at all', high: 'Extremely', higherIsBetter: false },
  { key: 'calmness', label: 'Calmness', question: 'How calm do you feel right now?', low: 'Not at all', high: 'Completely', higherIsBetter: true },
  { key: 'tension', label: 'Tension', question: 'How much tension do you notice in your body?', low: 'None', high: 'A lot', higherIsBetter: false },
  { key: 'troublingThoughts', label: 'Troubling thoughts', question: 'How much are troubling thoughts on your mind?', low: 'None', high: 'Constantly', higherIsBetter: false }
];

const emotions = [
  { value: 'calm', label: 'Calm' },
  { value: 'content', label: 'Content' },
  { value: 'hopeful', label: 'Hopeful' },
  { value: 'tired', label: 'Tired' },
  { value: 'restless', label: 'Restless' },
  { value: 'anxious', label: 'Anxious' },
  { value: 'sad', label: 'Sad' },
  { value: 'frustrated', label: 'Frustrated' },
  { value: 'angry', label: 'Angry' },
  { value: 'overwhelmed', label: 'Overwhelmed' }
];

module.exports = { scale, measures, emotions, maxEmotions: 5, reflectionMaxLength: 500 };
