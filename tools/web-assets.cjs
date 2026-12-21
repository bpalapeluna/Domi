/** Refresh local cache keys after changing a script or stylesheet in web/. */
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..', 'web');
const page = join(root, 'index.html');
const current = readFileSync(page, 'utf8');
const asset = /(src|href)="([a-z0-9_-]+\.(?:js|css))(?:\?v=[^"]+)?"/g;
const result = current.replace(asset, (_, attr, name) => {
  const hash = createHash('sha256').update(readFileSync(join(root, name))).digest('hex');
  return `${attr}="${name}?v=${hash.slice(0, 12)}"`;
});
if (result !== current) writeFileSync(page, result);
