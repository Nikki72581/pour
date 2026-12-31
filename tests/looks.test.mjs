// The seven themes are the same, in the same order, in all five Cozy Hill games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';

const T = createRequire(import.meta.url)('../themes.js');
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Pour has the same seven themes as the other games, starting with Classic Paper', () => {
  assert.deepEqual(T.LOOKS.map((l) => l.name), ['Classic Paper', 'Garden', 'Candy Shop', 'Woodland Cabin', 'Winter Frost', 'Zen Stone', 'Neon']);
});

test('saved themes that are gone open one that is still here', () => {
  assert.equal(T.lookById('twilight').id, 'classic');
  assert.equal(T.lookById('garden-glass').id, 'garden');
  assert.equal(T.lookById(undefined).id, 'classic');
  assert.equal(T.paletteFor(T.MATCH, T.lookById('twilight')).id, 'classic');
  // The page picks the theme before the scripts load, so it has to agree or the wrong one flashes.
  const line = /root\.dataset\.look = (.*);/.exec(read('index.html'))[1];
  const early = new Function('look', `return ${line}`);
  for (const id of [null, 'twilight', 'garden-glass', 'nope', ...T.LOOKS.map((l) => l.id)]) assert.equal(early(id), T.lookById(id).id, `${id}`);
});

test('every picture kept for offline play exists', () => {
  for (const [, f] of read('sw.js').matchAll(/'\/(assets\/[^']+)'/g)) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f);
});
