// Moving from the old address must never lose progress.
import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../move-home.js';

const { collect, slim, pack, unpack, merge, fingerprint, hasProgress } = M;
const storage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; }, key: (i) => [...m.keys()][i],
    getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
    all: () => Object.fromEntries(m),
  };
};
const trip = (from, to = {}) => { const s = storage(to); merge(s, unpack(pack(slim(collect(storage(from)))))); return s.all(); };
const save = (level, moves = 3) => JSON.stringify({ level, moves, note: 'é ✓' });
const bank = (undos, bottles, streak, best) => JSON.stringify({ undos, bottles, streak, best });

test('a new visitor gets everything exactly as it was', () => {
  const old = { 'pour.level': '23', 'pour.save': save(23), 'pour.rewards': bank(2, 1, 4, 6), 'pour.best': '22', 'pour.theme': '"dark"',
    'pour.mode': '"zen"', 'pour.zen.v1.level': '7', 'pour.zen.v1.save': save(7), 'pour.practice.v1.hard.level': '4', 'pour.practice.v1.hard.save': save(4),
    'pour.practice.v1.hard.rewards': bank(1, 0, 1, 1), 'pour.daily.v1.completed': '["2026-12-14"]', 'pour.daily.v1.save.2026-12-15': save(1) };
  assert.deepEqual(trip({ ...old, 'moreGames.seen': '1', 'pour.move.last': 'x' }), old);
});
test('further progress wins, with its own save and extras', () => {
  const ahead = { 'pour.level': '9', 'pour.save': save(9), 'pour.rewards': bank(1, 0, 1, 3) };
  const behind = { 'pour.level': '5', 'pour.save': save(5), 'pour.rewards': bank(2, 1, 2, 2) };
  assert.deepEqual(trip(behind, ahead), ahead);
  assert.deepEqual(trip(ahead, behind), ahead);
  assert.deepEqual(trip({ 'pour.level': '12' }, { 'pour.level': '9', 'pour.save': save(9) }), { 'pour.level': '12' });
});
test('each mode is decided on its own', () => {
  assert.deepEqual(trip({ 'pour.level': '3', 'pour.zen.v1.level': '8' }, { 'pour.level': '6', 'pour.zen.v1.level': '2' }), { 'pour.level': '6', 'pour.zen.v1.level': '8' });
});
test('a level started only at the old address is kept when both are on that level', () => {
  assert.deepEqual(trip({ 'pour.level': '1', 'pour.save': save(1) }, { 'pour.level': '1' }), { 'pour.level': '1', 'pour.save': save(1) });
  assert.equal(trip({ 'pour.level': '4', 'pour.save': save(4, 9) }, { 'pour.level': '4', 'pour.save': save(4, 2) })['pour.save'], save(4, 2));
});
test('records keep the better of the two', () => {
  const r = trip({ 'pour.level': '9', 'pour.rewards': bank(0, 0, 0, 2), 'pour.best': '8' }, { 'pour.level': '4', 'pour.rewards': bank(2, 1, 5, 5), 'pour.best': '15' });
  assert.deepEqual([r['pour.level'], r['pour.best'], JSON.parse(r['pour.rewards'])], ['9', '15', { undos: 0, bottles: 0, streak: 0, best: 5 }]);
  const kept = trip({ 'pour.level': '2', 'pour.rewards': bank(0, 0, 0, 7) }, { 'pour.level': '4' });
  assert.equal(JSON.parse(kept['pour.rewards']).best, 7);
});
test('finished dailies are combined and settings already chosen here stay', () => {
  assert.deepEqual(trip({ 'pour.daily.v1.completed': '["2026-12-13","2026-12-14"]', 'pour.theme': '"dark"' }, { 'pour.daily.v1.completed': '["2026-12-14","2026-12-15"]', 'pour.theme': '"light"' }),
    { 'pour.daily.v1.completed': '["2026-12-13","2026-12-14","2026-12-15"]', 'pour.theme': '"light"' });
});
test('damaged or foreign links are ignored', () => {
  for (const bad of ['', '%%%', 'abc', btoa('{"v":2}')]) assert.equal(unpack(bad), null);
  assert.deepEqual(unpack(btoa(JSON.stringify({ v: 1, data: { 'evil.key': 'x', 'pour.level': 5 } }))), {});
  assert.deepEqual(trip({ 'pour.level': 'banana', 'pour.rewards': '{', 'pour.best': 'null' }, { 'pour.level': '3' }), { 'pour.level': '3' });
});
test('very long undo histories are shortened, and nothing else', () => {
  const step = { bottles: Array.from({ length: 14 }, () => [40, 41, 42, 43]), moves: 1 };
  const big = { 'pour.zen.v1.level': '40' };
  for (const k of ['pour.save', 'pour.zen.v1.save', 'pour.practice.v1.extreme.save']) big[k] = JSON.stringify({ level: 40, history: Array(100).fill(step), moves: 100 });
  const out = slim(big), s = JSON.parse(out['pour.zen.v1.save']);
  assert.deepEqual([s.history.length, s.moves, s.level], [20, 100, 40]);
  const small = { 'pour.save': JSON.stringify({ history: Array(30).fill(step) }) };
  assert.deepEqual(slim(small), small);
});
test('only real progress changes the fingerprint and the message', () => {
  assert.equal(fingerprint({ 'pour.level': '3', 'pour.save': 'a' }), fingerprint({ 'pour.level': '3', 'pour.save': 'b', 'pour.zen.v1.level': '1' }));
  assert.notEqual(fingerprint({ 'pour.level': '3' }), fingerprint({ 'pour.level': '4' }));
  assert.equal(hasProgress({ 'pour.level': '1', 'pour.theme': '"dark"' }), false);
  assert.equal(hasProgress({ 'pour.level': '1', 'pour.save': save(1) }), true);
});
