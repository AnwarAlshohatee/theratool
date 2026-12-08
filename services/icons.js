// Inline Lucide icons (ISC licence) from the lucide-static package, rendered on the server.
// Usage in a view: <%- icon('wind', 'size-5') %>. Icons are decorative; pair them with visible text.
const fs = require('node:fs');
const path = require('node:path');

const folder = path.join(path.dirname(require.resolve('lucide-static/package.json')), 'icons');
const cache = new Map();

function icon(name, className = 'size-5') {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid icon name: ${name}`);
  if (!cache.has(name)) {
    const svg = fs.readFileSync(path.join(folder, name + '.svg'), 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s+class="[^"]*"/, '')
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    cache.set(name, svg);
  }
  const safeClass = String(className).replace(/[^\w\s:/\[\].-]/g, '');
  return cache.get(name).replace('<svg', `<svg class="${safeClass}" aria-hidden="true" focusable="false"`);
}

module.exports = { icon };
