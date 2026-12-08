const test = require('node:test');
const assert = require('node:assert/strict');
const { computeStreaks, measureChanges, averageChanges, emotionChanges, dayKey } = require('../services/progress');

const at = (iso) => new Date(iso);

test('no sessions means no streak', () => {
  assert.deepEqual(computeStreaks([], 'UTC', at('2026-12-08T12:00Z')), { current: 0, longest: 0, practicedToday: false });
});

test('consecutive days ending today count as the current streak', () => {
  const dates = ['2026-12-06T09:00Z', '2026-12-07T09:00Z', '2026-12-07T20:00Z', '2026-12-08T08:00Z'].map(at);
  assert.deepEqual(computeStreaks(dates, 'UTC', at('2026-12-08T12:00Z')), { current: 3, longest: 3, practicedToday: true });
});

test('a streak ending yesterday is still current', () => {
  const dates = ['2026-12-06T09:00Z', '2026-12-07T09:00Z'].map(at);
  assert.equal(computeStreaks(dates, 'UTC', at('2026-12-08T12:00Z')).current, 2);
});

test('a gap of a full day ends the current streak but keeps the longest', () => {
  const dates = ['2026-12-01T09:00Z', '2026-12-02T09:00Z', '2026-12-03T09:00Z', '2026-12-06T09:00Z'].map(at);
  assert.deepEqual(computeStreaks(dates, 'UTC', at('2026-12-08T12:00Z')), { current: 0, longest: 3, practicedToday: false });
});

test('streak days follow the user time zone', () => {
  // 03:00 UTC on Dec 8 is still Dec 7 in New York.
  assert.equal(dayKey(at('2026-12-08T03:00Z'), 'America/New_York'), '2026-12-07');
  const dates = ['2026-12-07T15:00Z', '2026-12-08T03:00Z'].map(at);
  assert.equal(computeStreaks(dates, 'UTC', at('2026-12-08T12:00Z')).longest, 2);
  assert.equal(computeStreaks(dates, 'America/New_York', at('2026-12-08T12:00Z')).longest, 1);
});

test('streaks cross month and year boundaries', () => {
  const dates = ['2026-12-31T10:00Z', '2027-01-01T10:00Z'].map(at);
  assert.equal(computeStreaks(dates, 'UTC', at('2027-01-01T12:00Z')).current, 2);
});

const before = { stress: 7, calmness: 3, tension: 6, troublingThoughts: 5, emotions: ['anxious', 'tired'] };
const after = { stress: 4, calmness: 6, tension: 6, troublingThoughts: 7, emotions: ['tired', 'calm'] };

test('measure changes respect which direction is an improvement', () => {
  const byKey = Object.fromEntries(measureChanges(before, after).map((item) => [item.key, item]));
  assert.equal(byKey.stress.change, -3);
  assert.equal(byKey.stress.improved, true);
  assert.equal(byKey.calmness.change, 3);
  assert.equal(byKey.calmness.improved, true);
  assert.equal(byKey.tension.improved, false);
  assert.equal(byKey.tension.worsened, false);
  assert.equal(byKey.troublingThoughts.worsened, true);
});

test('averages skip sessions without both check-ins', () => {
  const result = averageChanges([
    { before, after },
    { before: { ...before, stress: 9 }, after: { ...after, stress: 8 } },
    { tensionBefore: 4, tensionAfter: 2 }
  ]);
  assert.equal(result.count, 2);
  const stress = result.measures.find((measure) => measure.key === 'stress');
  assert.equal(stress.before, 8);
  assert.equal(stress.after, 6);
  assert.equal(stress.change, -2);
});

test('averages are null when there is no data', () => {
  const result = averageChanges([]);
  assert.equal(result.count, 0);
  assert.equal(result.measures[0].change, null);
});

test('emotion changes', () => {
  assert.deepEqual(emotionChanges(before.emotions, after.emotions), { added: ['calm'], eased: ['anxious'], kept: ['tired'] });
});

test('records missing a measure are left out of averages instead of producing NaN', () => {
  const foreign = { before: { stress: 7, calmness: 6, thoughtIntensity: 7 }, after: { stress: 9, calmness: 8, thoughtIntensity: 5 } };
  const result = averageChanges([{ before, after }, foreign]);
  assert.equal(result.count, 1);
  for (const measure of result.measures) assert.ok(Number.isFinite(measure.change), measure.key);
});

test('emotion changes tolerate missing lists', () => {
  assert.deepEqual(emotionChanges(undefined, 'calm'), { added: [], eased: [], kept: [] });
});
