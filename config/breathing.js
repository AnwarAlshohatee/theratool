// Keep the worksheet timing here so the browser and server use the same numbers.
const phases = [
  { label: 'Breathe in', cue: 'Slowly through your nose.', seconds: 4 },
  { label: 'Hold', cue: 'Pause gently.', seconds: 4 },
  { label: 'Breathe out', cue: 'Slowly through your mouth.', seconds: 6 }
];

// A round is one inhale, one hold, and one exhale.
const rounds = 3;
const secondsPerRound = phases.reduce((total, phase) => total + phase.seconds, 0);
const totalSeconds = rounds * secondsPerRound;

// Tension is rated from 1 (very calm) to 10 (very tense).
const maxTension = 10;

module.exports = {
  exercise: { urlPath: 'deep-breathing', title: 'Deep breathing', phases, rounds, secondsPerRound, totalSeconds },
  maxTension
};
