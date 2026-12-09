const test = require('node:test');
const assert = require('node:assert/strict');
const { createFeedback, measure } = require('../public/js/breathing-feedback');

// A fake body: shoulders across the middle, ears `neck` above them (all fractions of the frame).
// scale shrinks everything toward the centre, like sitting further from the camera.
function body({ neck = 0.12, scale = 1, visibility = 1, noseX = 0.5 } = {}) {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility }));
  const at = (x, y) => ({ x: 0.5 + (x - 0.5) * scale, y: 0.5 + (y - 0.5) * scale, z: 0, visibility });
  points[0] = at(noseX, 0.6 - neck - 0.02);
  points[7] = at(0.56, 0.6 - neck);
  points[8] = at(0.44, 0.6 - neck);
  points[11] = at(0.65, 0.6);
  points[12] = at(0.35, 0.6);
  return { landmarks: points };
}
const face = (mouth = {}) => ({ landmarks: [], mouth: { mouthPucker: 0, mouthFunnel: 0, jawOpen: 0, ...mouth } });

// Where the 4-4-6 guide is after `elapsed` seconds of practice.
function practiceAt(elapsed, active = true) {
  const round = Math.floor(elapsed / 14);
  const t = elapsed % 14;
  const phase = t < 4 ? 'inhale' : t < 8 ? 'hold' : 'exhale';
  const secondsIntoPhase = t < 4 ? t : t < 8 ? t - 4 : t - 8;
  return { active, round, phase, secondsIntoPhase };
}

// Feed 15 frames a second from `from` to `to` seconds of practice; collect the messages shown.
function run(coach, from, to, frame) {
  const shown = [];
  for (let t = from; t < to; t += 1 / 15) {
    const { pose = body(), mouth = face() } = frame(t, practiceAt(t)) || {};
    const message = coach.addFrame({ time: t, pose, face: mouth, aspect: 4 / 3, practice: practiceAt(t) });
    if (message) shown.push({ at: Math.round(t), id: message.id });
  }
  return shown;
}

// Settle in with a normal posture and take the baseline, like pressing Start breathing.
function settledCoach() {
  const coach = createFeedback();
  for (let t = -3; t < 0; t += 1 / 15) coach.observeSetup({ time: t, pose: body(), face: face(), aspect: 4 / 3 });
  assert.equal(coach.takeBaseline(), true);
  return coach;
}

test('measurements are the same close to the camera and far away', () => {
  const near = measure(body({ scale: 1 }), null, 4 / 3).body;
  const far = measure(body({ scale: 0.5 }), null, 4 / 3).body;
  assert.ok(Math.abs(near.neck - far.neck) < 1e-9);
});

test('low-visibility body points are ignored', () => {
  assert.equal(measure(body({ visibility: 0.3 }), null, 4 / 3).body, null);
});

test('mouth shape uses the stronger of pucker and funnel', () => {
  assert.deepEqual(measure(null, face({ mouthPucker: 0.2, mouthFunnel: 0.6, jawOpen: 0.1 }), 1).mouth, { pursed: 0.6, open: 0.1 });
});

test('a brief shoulder shrug is not reported', () => {
  const coach = settledCoach();
  const shown = run(coach, 0, 40, (t) => (t > 20 && t < 21 ? { pose: body({ neck: 0.08 }) } : null));
  assert.equal(shown.filter((m) => m.id === 'shoulders').length, 0);
  assert.equal(coach.summary().shoulderLiftEvents, 0);
});

test('shoulders lifted for a while: one reminder, then praise when they come down', () => {
  const coach = settledCoach();
  const shown = run(coach, 0, 50, (t, p) => {
    const lifted = t > 16 && t < 30;
    // pursed lips on every exhale, so only shoulder messages are in play
    return { pose: body({ neck: lifted ? 0.08 : 0.12 }), mouth: face(p.phase === 'exhale' ? { mouthPucker: 0.8 } : {}) };
  });
  const ids = shown.map((m) => m.id);
  assert.equal(ids.filter((id) => id === 'shoulders').length, 1, 'not repeated inside the 30 s cooldown');
  assert.ok(ids.includes('relaxed'));
  assert.equal(coach.summary().shoulderLiftEvents, 1);
});

test('the first round stays quiet', () => {
  const coach = settledCoach();
  const shown = run(coach, 0, 14, () => ({ pose: body({ neck: 0.07 }) }));
  assert.deepEqual(shown, []);
});

test('pursed-lip exhales are counted and praised', () => {
  const coach = settledCoach();
  const shown = run(coach, 0, 56, (t, p) => ({ mouth: face(p.phase === 'exhale' ? { mouthPucker: 0.7 } : {}) }));
  const summary = coach.summary();
  assert.equal(summary.pursedExhaleRounds, 3); // rounds 1–3 closed by the time round 4 is running
  assert.equal(summary.noseInhaleRounds, 3);
  assert.ok(shown.some((m) => m.id === 'goodExhale'));
});

test('two exhales in a row without pursed lips gives one gentle tip', () => {
  const coach = settledCoach();
  const shown = run(coach, 0, 50, () => ({ mouth: face({ jawOpen: 0.05 }) }));
  assert.equal(shown.filter((m) => m.id === 'exhale').length, 1);
});

test('asks to adjust the camera when the client cannot be seen', () => {
  const coach = settledCoach();
  const shown = run(coach, 0, 40, (t) => (t > 15 ? { pose: null, mouth: null } : null));
  assert.ok(shown.some((m) => m.id === 'camera'));
});

test('nothing is counted or shown while paused', () => {
  const coach = settledCoach();
  for (let t = 0; t < 30; t += 1 / 15) {
    const message = coach.addFrame({ time: t, pose: body({ neck: 0.05 }), face: face(), aspect: 4 / 3, practice: practiceAt(20, false) });
    assert.equal(message, null);
  }
  assert.equal(coach.summary().bodyTrackedPercent, null);
});

test('messages are at least 10 seconds apart', () => {
  const coach = settledCoach();
  const shown = run(coach, 0, 120, () => ({ pose: body({ neck: 0.07, noseX: 0.8 }), mouth: face({ jawOpen: 0.6 }) }));
  for (let i = 1; i < shown.length; i++) assert.ok(shown[i].at - shown[i - 1].at >= 10, JSON.stringify(shown));
});
