// Keep the worksheet timing here so the browser and server use the same numbers.
const phases = [
  { label: 'Breathe in', cue: 'Slowly through your nose.', seconds: 4 },
  { label: 'Hold', cue: 'Pause gently.', seconds: 4 },
  { label: 'Breathe out', cue: 'Slowly through your mouth.', seconds: 6 }
];

// A round is one inhale, one hold, and one exhale.
const rounds = 9;
const secondsPerRound = phases.reduce((total, phase) => total + phase.seconds, 0);
const totalSeconds = rounds * secondsPerRound;

module.exports = {
  exercise: { slug: 'deep-breathing', title: 'Deep breathing', phases, rounds, secondsPerRound, totalSeconds },
  tensionLabels: ['Very calm', 'Somewhat calm', 'Neutral', 'Somewhat tense', 'Very tense']
};
