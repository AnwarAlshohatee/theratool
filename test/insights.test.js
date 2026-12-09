const test = require('node:test');
const assert = require('node:assert/strict');
const { breathingInsights } = require('../services/insights');
const { measureChanges } = require('../services/progress');

const calmer = measureChanges(
  { stress: 7, calmness: 3, tension: 6, troublingThoughts: 5 },
  { stress: 4, calmness: 6, tension: 4, troublingThoughts: 4 }
);
const noChange = measureChanges(
  { stress: 5, calmness: 5, tension: 5, troublingThoughts: 5 },
  { stress: 5, calmness: 5, tension: 5, troublingThoughts: 5 }
);
const tracking = {
  bodyTrackedPercent: 90, faceTrackedPercent: 85, shoulderLiftEvents: 0, positionEvents: 0,
  remindersShown: 1, roundsObserved: 4, pursedExhaleRounds: 4, noseInhaleRounds: 4
};
const session = (extra) => ({ durationSeconds: 70, completedRounds: 5, status: 'completed', ambientSound: false, cameraUsed: true, tracking, ...extra });

test('a relaxed camera session is described with what went well', () => {
  const result = breathingInsights(session(), calmer);
  assert.equal(result.practice.extraRounds, 2);
  assert.ok(result.patterns.some((text) => text.includes('shoulders stayed relaxed')));
  assert.ok(result.patterns.some((text) => text.includes('pursed lips in 4 of 4')));
  assert.ok(result.recommendations.length >= 1);
  assert.equal(result.tracking.length, 7);
});

test('lifted shoulders and open-mouth exhales lead to gentle suggestions', () => {
  const result = breathingInsights(session({ tracking: { ...tracking, shoulderLiftEvents: 2, pursedExhaleRounds: 1 } }), calmer);
  assert.ok(result.patterns.some((text) => text.includes('lifted toward your ears 2 times')));
  assert.ok(result.recommendations.some((text) => text.includes('roll your shoulders back')));
  assert.ok(result.recommendations.some((text) => text.includes('blowing through a straw')));
});

test('poor camera view gives camera advice instead of posture claims', () => {
  const result = breathingInsights(session({ tracking: { ...tracking, bodyTrackedPercent: 30, faceTrackedPercent: 20, roundsObserved: 0, pursedExhaleRounds: 0, noseInhaleRounds: 0 } }), calmer);
  assert.ok(!result.patterns.some((text) => text.includes('shoulders')));
  assert.ok(result.recommendations.some((text) => text.includes('further back')));
  assert.ok(result.recommendations.some((text) => text.includes('Light in front')));
});

test('a short practice is encouraged, not discouraged', () => {
  const result = breathingInsights(session({ completedRounds: 1, status: 'incomplete', cameraUsed: false, tracking: undefined }), noChange);
  assert.equal(result.tracking, null);
  assert.ok(result.recommendations[0].includes('3 rounds'));
  assert.ok(result.recommendations.some((text) => text.includes('Turn on the camera')));
});

test('older sessions without new fields still get a result', () => {
  const result = breathingInsights({ durationSeconds: 126 }, calmer);
  assert.equal(result.practice.rounds, null);
  assert.equal(result.tracking, null);
  assert.equal(result.recommendations.length, 1);
});

test('never more than four suggestions', () => {
  const result = breathingInsights(session({
    completedRounds: 2, status: 'incomplete',
    tracking: { ...tracking, roundsObserved: 2, shoulderLiftEvents: 1, positionEvents: 3, pursedExhaleRounds: 0, noseInhaleRounds: 0 }
  }), noChange);
  assert.ok(result.recommendations.length <= 4);
});
