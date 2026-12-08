const test = require('node:test');
const assert = require('node:assert/strict');
const { lineChart } = require('../services/charts');

test('maps values onto the plot and spreads points across it', () => {
  const chart = lineChart([{ key: 'before', values: [0, 10] }, { key: 'after', values: [5, 5] }], ['a', 'b']);
  const [before] = chart.lines;
  assert.equal(before.points[0].x, chart.plot.left);
  assert.equal(before.points[1].x, chart.plot.right);
  assert.equal(before.points[0].y, chart.plot.bottom);
  assert.equal(before.points[1].y, chart.plot.top);
  assert.match(before.path, /^M\S+ \S+ L\S+ \S+$/);
  assert.equal(chart.columns.length, 2);
});

test('a single session sits in the middle', () => {
  const chart = lineChart([{ key: 'after', values: [4] }], ['only']);
  assert.equal(chart.lines[0].points[0].x, (chart.plot.left + chart.plot.right) / 2);
});

test('end labels are pushed apart when values end close together', () => {
  const chart = lineChart([{ key: 'before', values: [3, 5] }, { key: 'after', values: [3, 5] }], ['a', 'b']);
  assert.ok(Math.abs(chart.ends[0].y - chart.ends[1].y) >= 14);
});

test('refuses to draw a chart with no points', () => {
  assert.throws(() => lineChart([{ key: 'after', values: [] }], []));
});
