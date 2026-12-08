// Keep the worksheet timing here so the browser and server use the same numbers.
const phases = [
  { key: 'inhale', label: 'Breathe in', cue: 'Slowly through your nose.', seconds: 4 },
  { key: 'hold', label: 'Hold', cue: 'Pause gently.', seconds: 4 },
  { key: 'exhale', label: 'Breathe out', cue: 'Slowly through your mouth.', seconds: 6 }
];

// A round is one inhale, one hold, and one exhale.
const rounds = 9;
const secondsPerRound = phases.reduce((total, phase) => total + phase.seconds, 0);
const totalSeconds = rounds * secondsPerRound;

module.exports = {
  exercise: { slug: 'deep-breathing', title: 'Deep Breathing', phases, rounds, secondsPerRound, totalSeconds },
  // Sessions saved before the four-measure check-in used one 1–5 tension rating.
  legacyTensionLabels: ['Very calm', 'Somewhat calm', 'Neutral', 'Somewhat tense', 'Very tense']
};
