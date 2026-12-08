// Hover layer for the server-drawn line charts: a crosshair and a tooltip for the nearest session.
// Keyboard and screen-reader users get the same numbers from the table under each chart.
document.querySelectorAll('[data-chart]').forEach((figure) => {
  const svg = figure.querySelector('svg');
  const crosshair = svg.querySelector('[data-crosshair]');
  const tooltip = figure.querySelector('[data-tooltip]');

  const row = (label, value, swatchClass) => {
    const line = document.createElement('div');
    line.className = 'flex items-center justify-between gap-4';
    const name = document.createElement('span');
    name.className = 'flex items-center gap-2 text-moss';
    const swatch = document.createElement('span');
    swatch.className = `h-1 w-4 rounded-full ${swatchClass}`;
    name.append(swatch, label);
    const number = document.createElement('span');
    number.className = 'font-bold tabular-nums';
    number.textContent = value;
    line.append(name, number);
    return line;
  };

  const hide = () => {
    tooltip.hidden = true;
    crosshair.setAttribute('visibility', 'hidden');
  };

  svg.querySelectorAll('[data-column]').forEach((column) => {
    column.addEventListener('pointerenter', () => {
      const cx = column.dataset.cx;
      crosshair.setAttribute('x1', cx);
      crosshair.setAttribute('x2', cx);
      crosshair.setAttribute('visibility', 'visible');

      const title = document.createElement('div');
      title.className = 'mb-1 font-bold';
      title.textContent = column.dataset.title;
      tooltip.replaceChildren(title, row('Before', column.dataset.before, 'bg-chart-before'), row('After', column.dataset.after, 'bg-chart-after'));
      tooltip.hidden = false;

      // Place the tooltip beside the crosshair, flipping left near the right edge.
      const box = figure.getBoundingClientRect();
      const scale = box.width / svg.viewBox.baseVal.width;
      const x = Number(cx) * scale;
      const left = x + 12 + tooltip.offsetWidth > box.width ? x - 12 - tooltip.offsetWidth : x + 12;
      tooltip.style.left = `${Math.max(0, left)}px`;
      tooltip.style.top = '0px';
    });
  });
  svg.addEventListener('pointerleave', hide);
});
