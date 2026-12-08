// Geometry for the small server-rendered SVG charts. Views draw the shapes; this only does the maths.

// A before/after line chart on a fixed 0–max scale. series: [{ key, values: [number] }], labels: one per point.
function lineChart(series, labels, { width = 360, height = 180, min = 0, max = 10 } = {}) {
  if (!labels.length) throw new Error('lineChart needs at least one point.');
  const pad = { top: 12, right: 52, bottom: 26, left: 24 };
  const plot = { left: pad.left, right: width - pad.right, top: pad.top, bottom: height - pad.bottom };
  const count = labels.length;
  const step = count > 1 ? (plot.right - plot.left) / (count - 1) : 0;
  const xAt = (index) => count > 1 ? plot.left + index * step : (plot.left + plot.right) / 2;
  const yAt = (value) => plot.bottom - ((value - min) / (max - min)) * (plot.bottom - plot.top);
  const round = (n) => Math.round(n * 10) / 10;

  const lines = series.map((line) => {
    const points = line.values.map((value, index) => ({ x: round(xAt(index)), y: round(yAt(value)), value }));
    return { key: line.key, points, path: points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ') };
  });

  // End-of-line labels, nudged apart when the last values are close together.
  const ends = lines.map((line) => ({ key: line.key, y: line.points[line.points.length - 1].y }));
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 14) {
    const [upper, lower] = ends[0].y <= ends[1].y ? [ends[0], ends[1]] : [ends[1], ends[0]];
    const middle = (upper.y + lower.y) / 2;
    upper.y = middle - 7;
    lower.y = middle + 7;
  }

  // Hover columns: one invisible strip per point, wider than the marks.
  const columnWidth = count > 1 ? step : plot.right - plot.left;
  const columns = labels.map((label, index) => ({
    index, label,
    x: round(Math.max(plot.left - 8, xAt(index) - columnWidth / 2)),
    width: round(Math.min(columnWidth, plot.right + 8 - Math.max(plot.left - 8, xAt(index) - columnWidth / 2))),
    cx: round(xAt(index))
  }));

  const ticks = [min, (min + max) / 2, max].map((value) => ({ value, y: round(yAt(value)) }));
  return { width, height, plot, lines, ends, columns, ticks, endX: plot.right + 10 };
}

module.exports = { lineChart };
