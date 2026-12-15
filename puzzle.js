/* Pour's puzzles: the levels, the daily, practice, and the solver behind them.
 *
 * Nothing here touches the page, so tests/ can run it in Node. A bottle is a
 * list of color numbers from the bottom up, e.g. [0, 2, 2, 1].
 */
(function (root) {
  'use strict';

  // ---------- Tuning ----------
  const CAP = 4;                 // layers per bottle
  const SOLVER_LIMIT = 120000;   // states the solver may visit before giving up
  const DAILY_COLORS = 7;        // the daily is a medium puzzle

  // Random numbers (seeded, so each level is always the same).
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Turns a name such as a date into a seed.
  function seedOf(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  // ---------- Levels ----------
  // Colors grow from 3 to 12. From level 6, every third level is a "mystery"
  // level where only the top layer of each bottle shows; from level 15 the
  // levels in between hide some bottles too. Challenge and Zen share these.
  function levelSpec(level) {
    const n = level <= 1 ? 3 : level === 2 ? 4 : level <= 4 ? 5 : Math.min(12, 6 + Math.floor((level - 5) / 4));
    let mystery = 'none';
    if (level >= 6 && level % 3 === 0) mystery = 'all';
    else if (level >= 15 && level % 3 === 1) mystery = 'some';
    return { colors: n, empties: 2, mystery };
  }

  // Practice: each difficulty repeats these specs in order: [colors, hidden layers].
  const PRACTICE = {
    easy: [[4, 'none'], [5, 'none']],
    medium: [[6, 'none'], [7, 'none'], [6, 'some']],
    hard: [[8, 'some'], [9, 'none'], [8, 'all']],
    expert: [[10, 'some'], [10, 'all'], [11, 'some']],
    extreme: [[12, 'all'], [12, 'some'], [12, 'all']],
  };
  function practiceSpec(tier, level) {
    const list = PRACTICE[tier], [colors, mystery] = list[(level - 1) % list.length];
    return { colors, empties: 2, mystery };
  }

  const buildLevel = (level) => build(levelSpec(level), level * 7919 + 17);
  const buildPractice = (tier, level) => build(practiceSpec(tier, level), seedOf(`pour practice v1 ${tier} ${level}`));
  const buildDaily = (date) => build({ colors: DAILY_COLORS, empties: 2, mystery: 'none' }, seedOf(`pour daily v1 ${date}`));

  function build(spec, seed) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const rand = rng(seed + attempt * 104729);
      const pool = [];
      for (let c = 0; c < spec.colors; c++) for (let k = 0; k < CAP; k++) pool.push(c);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const colorsOf = [];
      for (let b = 0; b < spec.colors; b++) colorsOf.push(pool.slice(b * CAP, b * CAP + CAP));
      for (let e = 0; e < spec.empties; e++) colorsOf.push([]);
      // No bottle may start sorted, or have three of a color stacked together.
      if (colorsOf.some((b) => b.length && runOf(b) >= 3)) continue;
      if (solve(colorsOf) === null) continue;

      const units = [];      // units[id] = color
      const bottles = colorsOf.map((b) => b.map((c) => { units.push(c); return units.length - 1; }));
      const hidden = [];
      if (spec.mystery !== 'none') {
        bottles.forEach((b) => {
          if (spec.mystery === 'some' && rand() < 0.5) return;
          for (let i = 0; i < b.length - 1; i++) hidden.push(b[i]);
        });
      }
      return { units, bottles, hidden, spec };
    }
    throw new Error('Could not build a puzzle for seed ' + seed);
  }

  // How many layers of the top color sit together at the top of a color list.
  function runOf(b) {
    if (!b.length) return 0;
    const c = b[b.length - 1];
    let n = 0;
    for (let i = b.length - 1; i >= 0 && b[i] === c; i--) n++;
    return n;
  }

  // ---------- Solver ----------
  const solved = (s) => s.every((b) => b.length === 0 || (b.length === CAP && runOf(b) === CAP));
  const key = (s) => s.map((b) => b.join('.')).sort().join('|');

  function moves(s) {
    const onto = [], empty = [];
    for (let i = 0; i < s.length; i++) {
      const src = s[i];
      if (!src.length) continue;
      const run = runOf(src);
      if (run === CAP) continue;                           // already sorted
      const c = src[src.length - 1];
      let emptyUsed = false;                               // empty bottles are all the same
      for (let j = 0; j < s.length; j++) {
        if (i === j) continue;
        const dst = s[j];
        if (dst.length === CAP) continue;
        if (dst.length === 0) {
          if (run === src.length || emptyUsed) continue;   // pointless: moves a whole bottle
          emptyUsed = true;
          empty.push([i, j]);
        } else if (dst[dst.length - 1] === c) onto.push([i, j]);
      }
    }
    return [...onto, ...empty];                            // matching colors first
  }

  function apply(s, [i, j]) {
    const n = s.slice();
    const src = n[i] = s[i].slice(), dst = n[j] = s[j].slice();
    const k = Math.min(runOf(src), CAP - dst.length);
    for (let x = 0; x < k; x++) dst.push(src.pop());
    return n;
  }

  // Depth-first search, used to make sure every level can be solved. Returns a
  // list of moves [from, to], [] if already solved, or null. Which puzzles the
  // generator accepts depends on this, so changing it changes the levels.
  function solve(start, limit = SOLVER_LIMIT) {
    const seen = new Set();
    let visited = 0;
    function dfs(s) {
      if (solved(s)) return [];
      if (++visited > limit) return undefined;
      const k = key(s);
      if (seen.has(k)) return null;
      seen.add(k);
      for (const m of moves(s)) {
        const r = dfs(apply(s, m));
        if (r === undefined) return undefined;
        if (r) return [m, ...r];
      }
      return null;
    }
    const r = dfs(start);
    return r === undefined ? null : r;
  }

  // Looks for a short way through, for hints: always explores the position that
  // seems closest to done first. Falls back to solve() if it runs long.
  function shortSolve(start, limit = 6000) {
    // Each place where two colors meet in a bottle needs at least one pour.
    const left = (s) => {
      let n = 0;
      for (const b of s) for (let i = 1; i < b.length; i++) if (b[i] !== b[i - 1]) n++;
      const bottom = new Set();
      for (const b of s) if (b.length) { if (bottom.has(b[0])) n++; bottom.add(b[0]); }
      return n;
    };
    const buckets = [];
    const push = (node, cost) => { (buckets[cost] = buckets[cost] || []).push(node); };
    const seen = new Set([key(start)]);
    push({ s: start, depth: 0, prev: null, move: null }, 2 * left(start));
    let visited = 0;
    for (let cost = 0; cost < buckets.length && visited < limit;) {
      const node = buckets[cost] && buckets[cost].pop();
      if (!node) { cost++; continue; }
      if (solved(node.s)) {
        const path = [];
        for (let n = node; n.move; n = n.prev) path.unshift(n.move);
        return path;
      }
      visited++;
      for (const move of moves(node.s)) {
        const s = apply(node.s, move), k = key(s);
        if (seen.has(k)) continue;
        seen.add(k);
        const next = node.depth + 1 + 2 * left(s);
        push({ s, depth: node.depth + 1, prev: node, move }, next);
        if (next < cost) cost = next;
      }
    }
    return solve(start);
  }

  const api = { CAP, PRACTICE, rng, levelSpec, practiceSpec, buildLevel, buildPractice, buildDaily, runOf, solve, shortSolve };
  root.PourPuzzle = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
