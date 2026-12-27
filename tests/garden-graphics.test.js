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

test('every picture a theme uses is a local WebP file in the offline cache', () => {
  const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const worker = read('sw.js'), code = read('art.js') + read('style.css');
  const used = new Set([...code.matchAll(/assets\/[a-z]+\/[a-z-]+\.webp/g)].map((m) => m[0]));
  const files = /const FILES = (\{[\s\S]*?\n  \});/.exec(read('art.js'))[1];
  for (const [id, parts] of Object.entries(new Function(`return ${files}`)())) {
    assert.ok(T.LOOKS.some((l) => l.id === id), id);
    for (const name of Object.values(parts)) used.add(`assets/${name.includes('/') ? name : `${id}/${name}`}.webp`);
  }
  assert.ok(used.size >= 8);
  for (const asset of used) {
    const bytes = fs.readFileSync(path.join(root, asset));
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
    assert.ok(worker.includes("'/" + asset + "'"), asset + ' missing from offline cache');
  }
});
