// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import P from '../puzzle.js';

const colors = (L) => L.bottles.map((b) => b.map((id) => L.units[id]));

// Plays a level by the game's own rules, following the hints to the end.
// Hidden layers only pour once uncovered, so a pour can move fewer than the solver expects.
function playByHints(L) {
  const hidden = new Set(L.hidden), s = L.bottles.map((b) => b.slice());
  const c = (id) => L.units[id];
  const done = (b) => b.length === P.CAP && b.every((id) => c(id) === c(b[0]));
  let steps = 0;
  while (!s.every((b) => !b.length || done(b))) {
    const path = P.shortSolve(s.map((b) => b.map(c)));
    assert.ok(path && path.length, 'a hint exists');
    const [src, dst] = path[0].map((i) => s[i]), top = c(src.at(-1));
    assert.ok(!dst.length || c(dst.at(-1)) === top, 'the hinted pour is allowed');
    while (src.length && dst.length < P.CAP && c(src.at(-1)) === top && !hidden.has(src.at(-1))) dst.push(src.pop());
    if (src.length) hidden.delete(src.at(-1));
    if (done(dst)) dst.forEach((id) => hidden.delete(id));
    assert.ok(++steps < 200, 'hints never go in circles');
  }
  return steps;
}

function check(L) {
  const all = colors(L).flat();
  assert.equal(all.length, L.spec.colors * P.CAP);
  for (let k = 0; k < L.spec.colors; k++) assert.equal(all.filter((c) => c === k).length, P.CAP);
  return playByHints(L);
}

test('levels are the same puzzles as before this version', () => {
  const old = JSON.parse(readFileSync(new URL('./levels-v4.json', import.meta.url)));
  old.forEach((want, i) => {
    const L = P.buildLevel(i + 1);
    assert.equal(colors(L).map((b) => b.map((c) => c.toString(16)).join('')).join('.') + '/' + L.hidden.join('.'), want, `level ${i + 1}`);
  });
});

test('levels 1 to 150 can be finished by following the hints', () => {
  for (let n = 1; n <= 150; n++) check(P.buildLevel(n));
});

test('a year of dailies, all different and all solvable', () => {
  const seen = new Set();
  for (let d = 0; d < 366; d++) {
    const date = new Date(Date.UTC(2026, 11, 1) + d * 864e5).toISOString().slice(0, 10);
    const L = P.buildDaily(date);
    check(L);
    seen.add(JSON.stringify(colors(L)));
  }
  assert.equal(seen.size, 366);
  assert.deepEqual(P.buildDaily('2026-12-14'), P.buildDaily('2026-12-14'));
});

test('every practice difficulty', () => {
  let last = 0;
  for (const tier of ['easy', 'medium', 'hard', 'expert', 'extreme']) {
    let steps = 0;
    for (let n = 1; n <= 30; n++) steps += check(P.buildPractice(tier, n));
    assert.ok(steps > last, `${tier} takes more pours than the one before`);
    last = steps;
  }
});
