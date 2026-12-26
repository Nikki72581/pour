const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../themes');

test('Garden Glass saves keep their Garden appearance and palette', () => {
  assert.equal(T.LOOKS.filter(l => l.id.startsWith('garden')).length, 1);
  assert.equal(T.lookById('garden-glass'), T.lookById('garden'));
  assert.equal(T.paletteFor(T.MATCH, T.lookById('garden-glass')).id, 'garden');
  const garden = T.lookById('garden');
  assert.ok(garden.opticalGlass);
  assert.notDeepEqual(garden.light, garden.dark);
});

test('the Garden assets are local WebP files in the offline cache', () => {
  const root = path.join(__dirname, '..');
  const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const name of ['moss-shelf.webp', 'sprig.webp', 'daisy-cork.webp', 'neck-vine.webp']) {
    const asset = 'assets/garden/' + name;
    const bytes = fs.readFileSync(path.join(root, asset));
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
    assert.ok(worker.includes("'/" + asset + "'"), asset + ' missing from offline cache');
  }
});
