// What the Deep Breathing results page says about one saved session.
// Plain if/else rules over the numbers that were actually saved: nothing is invented,
// no AI service is called, and nothing here guesses feelings or health.
// Pure function (no database), so it's easy to test: see test/insights.test.js.
const { exercise } = require('../config/breathing');

// "3 of 4" style fraction, or null when there's nothing to compare.
const share = (part, whole) => (whole > 0 ? part / whole : null);

// Most of the time = at least two thirds.
const MOSTLY = 2 / 3;
// Below this, the camera didn't see enough to say much about posture.
const ENOUGH_TRACKING = 60;

// session: a saved BreathingSession (lean object)
// changes: from measureChanges(before, after), or [] when check-ins are missing
// Returns:
//   practice        facts about the practice (always)
//   tracking        rows for the camera summary, or null without the camera
//   patterns        short observations from the camera (what was noticed)
//   recommendations 1–4 supportive suggestions for next time
function breathingInsights(session, changes = []) {
  const rounds = Number.isInteger(session.completedRounds) ? session.completedRounds : null;
  const extraRounds = rounds !== null ? Math.max(0, rounds - exercise.minRounds) : 0;
  const incomplete = session.status === 'incomplete';

  const practice = {
    rounds,
    extraRounds,
    incomplete,
    ambientSound: session.ambientSound === true,
    cameraUsed: session.cameraUsed === true
  };

  const patterns = [];
  const recommendations = [];

  // --- The practice itself -------------------------------------------------
  if (incomplete) {
    recommendations.push(`Next time, see if ${exercise.minRounds} rounds feel manageable. That’s about ${exercise.minSeconds} seconds, and it counts toward your streak. Shorter practice still has value.`);
  } else if (extraRounds > 0) {
    patterns.push(`You kept going for ${extraRounds} extra round${extraRounds === 1 ? '' : 's'} after the first ${exercise.minRounds}.`);
  }

  // --- Check-ins -------------------------------------------------------------
  // Only refers to measures that got worse or didn't move; no claims about why.
  const eased = changes.filter((item) => item.improved);
  const notEased = changes.filter((item) => !item.improved);
  if (changes.length && eased.length === 0) {
    recommendations.push('Your ratings didn’t ease this time, and that’s okay. Some sessions feel different. A few extra rounds, or practicing at a quieter moment, may help next time.');
  }

  // --- Camera tracking -------------------------------------------------------
  let tracking = null;
  const t = session.cameraUsed ? session.tracking : null;
  if (t) {
    const pursed = share(t.pursedExhaleRounds, t.roundsObserved);
    const nose = share(t.noseInhaleRounds, t.roundsObserved);
    tracking = [
      { label: 'Shoulders in view', value: `${t.bodyTrackedPercent}% of the time` },
      { label: 'Face in view', value: `${t.faceTrackedPercent}% of the time` },
      { label: 'Shoulders lifted toward ears', value: plural(t.shoulderLiftEvents, 'time') },
      { label: 'Larger position shifts', value: plural(t.positionEvents, 'time') },
      { label: 'Breathed out through pursed lips', value: t.roundsObserved ? `${t.pursedExhaleRounds} of ${t.roundsObserved} rounds seen` : 'Not enough face data' },
      { label: 'Mouth closed breathing in and holding', value: t.roundsObserved ? `${t.noseInhaleRounds} of ${t.roundsObserved} rounds seen` : 'Not enough face data' },
      { label: 'Tips shown during practice', value: String(t.remindersShown) }
    ];

    // Shoulders and position: only talk about them if the camera could see them well enough.
    if (t.bodyTrackedPercent < ENOUGH_TRACKING) {
      recommendations.push('Set the camera a little further back so both shoulders stay in view. That makes the posture tips more accurate.');
    } else {
      if (t.shoulderLiftEvents === 0) {
        patterns.push('Your shoulders stayed relaxed throughout.');
      } else {
        patterns.push(`Your shoulders lifted toward your ears ${plural(t.shoulderLiftEvents, 'time')}.`);
        recommendations.push('Before you begin, roll your shoulders back and let them drop. Resting a hand on your belly can help the breath move there instead.');
      }
      if (t.positionEvents >= 2) {
        recommendations.push('A supported seat, with your back resting against something, can make it easier to stay comfortable and still.');
      }
    }

    // Mouth: only if enough rounds were seen to say anything.
    if (t.roundsObserved === 0 || t.faceTrackedPercent < ENOUGH_TRACKING) {
      recommendations.push('Your face was hard to see. Light in front of you, rather than behind, helps the camera.');
    } else {
      if (pursed >= MOSTLY) patterns.push(`You breathed out through pursed lips in ${t.pursedExhaleRounds} of ${t.roundsObserved} rounds.`);
      else recommendations.push('Practice the out-breath: lips gently pursed, like blowing through a straw, for the full 6 seconds.');
      if (nose >= MOSTLY) patterns.push('You kept your mouth closed while breathing in and holding.');
      else recommendations.push('Try breathing in through your nose with your mouth gently closed, and keep it closed while you hold.');
    }
  } else if (session.completedRounds !== undefined) {
    // New-style session without the camera (older sessions didn't have the option, so say nothing).
    recommendations.push('Want posture and breathing tips? Turn on the camera next time. Nothing is recorded or saved.');
  }

  // Always leave the client with something encouraging to try.
  if (!recommendations.length) {
    recommendations.push(notEased.length
      ? 'Keep the same rhythm next time and notice how your ratings compare.'
      : 'Lovely session. Keep the same rhythm, and try a few extra rounds when you have time.');
  }

  return { practice, tracking, patterns, recommendations: recommendations.slice(0, 4) };
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

module.exports = { breathingInsights };
