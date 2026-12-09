// Keep the worksheet timing here so the browser and server use the same numbers.
const phases = [
  { key: 'inhale', label: 'Breathe in', cue: 'Slowly through your nose.', seconds: 4 },
  { key: 'hold', label: 'Hold', cue: 'Pause gently.', seconds: 4 },
  { key: 'exhale', label: 'Breathe out', cue: 'Slowly through your mouth.', seconds: 6 }
];

// A round is one inhale, one hold, and one exhale (4 + 4 + 6 = 14 seconds).
const secondsPerRound = phases.reduce((total, phase) => total + phase.seconds, 0);

// A session counts as complete after this many full rounds; the client may keep going.
// minSeconds is derived so it can never fall out of step with the phases above.
const minRounds = 3;
const minSeconds = minRounds * secondsPerRound;

// Safety cap: the server rejects anything longer, and the browser finishes on its own here.
const maxSeconds = 60 * 60;

// Optional background sound (public/audio). It loops and doesn't affect timing.
// startVolume is 0–1. The recording is mastered quite loud, so 0.25 keeps it in the background.
const ambience = {
  src: '/audio/soothing-ambiance-sound.mp3',
  startVolume: 0.25
};

module.exports = {
  exercise: { slug: 'deep-breathing', title: 'Deep Breathing', phases, secondsPerRound, minRounds, minSeconds, maxSeconds, ambience },
  // Sessions saved before the four-measure check-in used one 1–5 tension rating.
  legacyTensionLabels: ['Very calm', 'Somewhat calm', 'Neutral', 'Somewhat tense', 'Very tense']
};
