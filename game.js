/* Pour: a calm color-sorting puzzle.
 *
 * Tap a bottle to pick it up, then tap another to pour. Liquid only pours
 * onto the same color or into an empty bottle, and only as much as fits.
 * A level is done when every bottle holds a single color (or nothing).
 *
 * Some levels hide the layers under the top one ("?"). A hidden layer shows
 * itself once everything above it has been poured away.
 *
 * Plain JavaScript, no build step: the same setup as Sandfall.
 */
(() => {
  'use strict';

  // ---------- Tuning ----------
  const CAP = 4;                 // layers per bottle
  const UNDOS = 5;               // undos per level
  const ADD_BOTTLES = 1;         // extra empty bottles per level
  const HINT_SHOW = 3.2;         // seconds a hint stays on screen
  const HINT_REST = 3;           // seconds before you can ask again
  const SOLVER_LIMIT = 120000;   // states the solver may visit before giving up

  // Liquid colors. Picked to stay apart on the paper and charcoal cards; the
  // shapes back them up for colorblind play (Settings → Color symbols).
  const COLORS = [
    { name: 'Red', hex: '#c8473d' },
    { name: 'Sky', hex: '#84bfd6' },
    { name: 'Yellow', hex: '#e6cc5c' },
    { name: 'Green', hex: '#7fa24a' },
    { name: 'Lavender', hex: '#a98bd3' },
    { name: 'Orange', hex: '#eb9a4a' },
    { name: 'Navy', hex: '#3b4c8c' },
    { name: 'Pink', hex: '#ef9fb5' },
    { name: 'Forest', hex: '#2f5d52' },
    { name: 'Brown', hex: '#8a5a3c' },
    { name: 'Berry', hex: '#9e3f6b' },
    { name: 'Stone', hex: '#a8a29a' },
  ];

  // Canvas colors for each appearance.
  const THEMES = {
    light: {
      glass: 'rgba(222, 236, 230, 0.34)', glassTop: 'rgba(238, 246, 242, 0.22)',
      glassEdge: 'rgba(86, 136, 168, 0.9)', edge: 'rgba(70, 120, 150, 0.2)', glow: 'rgba(120, 180, 215, 0)',
      rim: 'rgba(255, 255, 255, 0.85)', spec: 'rgba(255, 255, 255, 0.8)',
      lipLight: 'rgba(236, 246, 252, 0.98)', lipDark: 'rgba(120, 164, 192, 0.98)',
      shadow: 'rgba(70, 55, 35, 0.26)', caustic: 0.22,
      hidden: '#4a4540', hiddenMark: '#d9cdbb',
      ink: '#3c3a36', cork: '#d2a777', corkLine: '#9c7047',
    },
    dark: {
      glass: 'rgba(200, 225, 218, 0.07)', glassTop: 'rgba(220, 238, 232, 0.04)',
      glassEdge: 'rgba(132, 186, 222, 0.85)', edge: 'rgba(130, 185, 220, 0.12)', glow: 'rgba(110, 175, 220, 0.55)',
      rim: 'rgba(225, 242, 255, 0.32)', spec: 'rgba(255, 255, 255, 0.5)',
      lipLight: 'rgba(200, 228, 246, 0.85)', lipDark: 'rgba(82, 128, 160, 0.85)',
      shadow: 'rgba(0, 0, 0, 0.55)', caustic: 0.14,
      hidden: '#151311', hiddenMark: '#7d7366',
      ink: '#ece3d6', cork: '#bf9165', corkLine: '#7d5534',
    },
  };
  let T = THEMES.light;

  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
    remove(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
  };

  // ---------- Random numbers (seeded, so each level is always the same) ----------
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

  // ---------- Levels ----------
  // Colors grow from 3 to 12. From level 6, every third level is a "mystery"
  // level where only the top layer of each bottle shows; from level 15 the
  // levels in between hide some bottles too.
  function levelSpec(level) {
    const n = level <= 1 ? 3 : level === 2 ? 4 : level <= 4 ? 5 : Math.min(12, 6 + Math.floor((level - 5) / 4));
    let mystery = 'none';
    if (level >= 6 && level % 3 === 0) mystery = 'all';
    else if (level >= 15 && level % 3 === 1) mystery = 'some';
    return { colors: n, empties: 2, mystery };
  }

  function buildLevel(level) {
    const spec = levelSpec(level);
    for (let attempt = 0; attempt < 200; attempt++) {
      const rand = rng(level * 7919 + attempt * 104729 + 17);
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
    throw new Error('Could not build level ' + level);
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
  // Depth-first search over bottle states (as color lists). Used to make sure
  // every level can be solved, and to find a hint from where you are.
  // Returns the list of moves [from, to], [] if already solved, or null.
  function solve(start, limit = SOLVER_LIMIT) {
    const seen = new Set();
    let visited = 0;
    const solved = (s) => s.every((b) => b.length === 0 || (b.length === CAP && runOf(b) === CAP));
    const key = (s) => s.map((b) => b.join('')).sort().join('|');

    function moves(s) {
      const out = [];
      let emptyTried = false;
      for (let i = 0; i < s.length; i++) {
        const src = s[i];
        if (!src.length) continue;
        const run = runOf(src);
        if (run === CAP) continue;                         // already sorted
        const c = src[src.length - 1];
        for (let j = 0; j < s.length; j++) {
          if (i === j) continue;
          const dst = s[j];
          if (dst.length === CAP) continue;
          if (dst.length === 0) {
            if (run === src.length) continue;              // pointless: moves a whole bottle
            out.push([i, j, 1]);
          } else if (dst[dst.length - 1] === c) {
            // Better first: moves that finish a run onto a matching color.
            out.push([i, j, 0]);
          }
        }
      }
      // Try pours onto matching colors before pours into empty bottles,
      // and only one empty bottle per source (they're all the same).
      out.sort((a, b) => a[2] - b[2]);
      const filtered = [];
      const emptyFrom = new Set();
      for (const m of out) {
        if (m[2] === 1) { if (emptyFrom.has(m[0])) continue; emptyFrom.add(m[0]); }
        filtered.push(m);
      }
      void emptyTried;
      return filtered;
    }

    function apply(s, [i, j]) {
      const n = s.map((b) => b.slice());
      const src = n[i], dst = n[j];
      const k = Math.min(runOf(src), CAP - dst.length);
      for (let x = 0; x < k; x++) dst.push(src.pop());
      return n;
    }

    function dfs(s) {
      if (solved(s)) return [];
      if (++visited > limit) return undefined;
      const k = key(s);
      if (seen.has(k)) return null;
      seen.add(k);
      for (const m of moves(s)) {
        const r = dfs(apply(s, m));
        if (r === undefined) return undefined;
        if (r) return [[m[0], m[1]], ...r];
      }
      return null;
    }
    const r = dfs(start);
    return r === undefined ? null : r;
  }

  // ---------- State ----------
  const state = {
    level: 1,
    units: [],            // color of each layer, by id
    bottles: [],          // each bottle: layer ids, bottom to top
    hidden: new Set(),    // layers that start hidden
    revealed: new Set(),  // hidden layers you've uncovered (stay uncovered after an undo)
    sel: -1,
    moves: 0,
    history: [],          // undo snapshots
    undoLeft: UNDOS,
    addLeft: ADD_BOTTLES,
    anim: null,           // the pour in progress
    complete: false,
    paused: true,
    hint: null,           // { from, to, t }
    hintRest: 0,
    spec: null,
  };
  const vis = [];         // per-bottle animation values

  const colorOf = (id) => state.units[id];
  const isHidden = (id) => state.hidden.has(id) && !state.revealed.has(id);
  const bottleColors = () => state.bottles.map((b) => b.map(colorOf));
  function isDone(b) {
    return b.length === CAP && b.every((id) => colorOf(id) === colorOf(b[0]) && !isHidden(id));
  }
  // Layers of the top color that can pour (hidden ones never do).
  function pourRun(b) {
    if (!b.length) return 0;
    const c = colorOf(b[b.length - 1]);
    let n = 0;
    for (let i = b.length - 1; i >= 0 && colorOf(b[i]) === c && !isHidden(b[i]); i--) n++;
    return n;
  }
  function canPour(from, to) {
    if (from === to) return 0;
    const src = state.bottles[from], dst = state.bottles[to];
    if (!src || !dst || !src.length || isDone(src) || dst.length >= CAP) return 0;
    if (dst.length && colorOf(dst[dst.length - 1]) !== colorOf(src[src.length - 1])) return 0;
    return Math.min(pourRun(src), CAP - dst.length);
  }
  function anyMoves() {
    for (let i = 0; i < state.bottles.length; i++) {
      const src = state.bottles[i];
      for (let j = 0; j < state.bottles.length; j++) {
        if (!canPour(i, j)) continue;
        // pouring a whole one-color bottle into an empty one changes nothing
        if (!state.bottles[j].length && pourRun(src) === src.length) continue;
        return true;
      }
    }
    return false;
  }
  function ensureVis() {
    while (vis.length < state.bottles.length) vis.push({ lift: 0, shake: 0, cork: 0, reveal: 0, pop: 0 });
    vis.length = state.bottles.length;
  }

  function startLevel(level, resume) {
    state.level = level;
    $('done').hidden = true;
    const saved = resume ? store.get('pour.save', null) : null;
    const built = buildLevel(level);
    state.spec = built.spec;
    if (saved && saved.level === level) {
      state.units = saved.units;
      state.bottles = saved.bottles;
      state.hidden = new Set(saved.hidden);
      state.revealed = new Set(saved.revealed);
      state.history = saved.history || [];
      state.undoLeft = saved.undoLeft;
      state.addLeft = saved.addLeft;
      state.moves = saved.moves;
    } else {
      state.units = built.units;
      state.bottles = built.bottles;
      state.hidden = new Set(built.hidden);
      state.revealed = new Set();
      state.history = [];
      state.undoLeft = UNDOS;
      state.addLeft = ADD_BOTTLES;
      state.moves = 0;
      store.remove('pour.save');
    }
    store.set('pour.level', level);
    state.sel = -1;
    state.anim = null;
    state.hint = null;
    state.complete = false;
    vis.length = 0;
    ensureVis();
    state.bottles.forEach((b, i) => { if (isDone(b)) vis[i].cork = 1; });
    layout();
    updateHud();
    setHint(defaultHint());
  }

  function saveNow() {
    if (state.complete) return;
    store.set('pour.save', {
      level: state.level,
      units: state.units,
      bottles: state.bottles,
      hidden: [...state.hidden],
      revealed: [...state.revealed],
      history: state.history.slice(-40),
      undoLeft: state.undoLeft,
      addLeft: state.addLeft,
      moves: state.moves,
    });
  }

  // ---------- Moves ----------
  function pour(from, to) {
    const k = canPour(from, to);
    if (!k) return false;
    finishAnim();
    state.history.push({ bottles: state.bottles.map((b) => b.slice()), moves: state.moves });
    const src = state.bottles[from], dst = state.bottles[to];
    const color = colorOf(src[src.length - 1]);
    const dstBase = dst.length;
    for (let x = 0; x < k; x++) dst.push(src.pop());
    // Uncover the layer that's now on top.
    const top = src[src.length - 1];
    let revealed = false;
    if (top !== undefined && isHidden(top)) { state.revealed.add(top); revealed = true; }
    state.moves++;
    state.sel = -1;
    state.hint = null;
    state.anim = { from, to, k, color, dstBase, t: 0, revealed, pourDur: 0.22 + 0.13 * k };
    pourSound(state.anim.pourDur, dstBase / CAP, (dstBase + k) / CAP, 0.28);
    saveNow();
    updateHud();
    return true;
  }

  // Ends the pour animation at once (when the next pour starts before it's over).
  function finishAnim() {
    const a = state.anim;
    if (!a) return;
    state.anim = null;
    afterPour(a);
  }

  function afterPour(a) {
    if (a.revealed) vis[a.from].reveal = 1;
    if (isDone(state.bottles[a.to])) {
      vis[a.to].pop = 1;
      SFX.done(countDone() - 1);
    }
    if (state.bottles.every((b) => !b.length || isDone(b))) { winLevel(); return; }
    if (!anyMoves()) {
      setHint(state.undoLeft > 0 || state.addLeft > 0
        ? 'NO POURS LEFT · TRY UNDO OR ADD A BOTTLE'
        : 'NO POURS LEFT · RESTART THE LEVEL FROM THE MENU', true);
    } else setHint(defaultHint());
  }

  function countDone() { return state.bottles.filter(isDone).length; }

  function undo() {
    if (state.complete || !state.history.length || state.undoLeft <= 0) {
      if (!state.history.length) setHint('NOTHING TO UNDO YET', true);
      return;
    }
    finishAnim();
    if (state.complete) return;
    const snap = state.history.pop();
    state.bottles = snap.bottles.map((b) => b.slice());
    // An added bottle stays, even if you undo past it.
    while (state.bottles.length < vis.length) state.bottles.push([]);
    state.moves = snap.moves;
    state.undoLeft--;
    state.sel = -1;
    state.hint = null;
    ensureVis();
    state.bottles.forEach((b, i) => { vis[i].cork = isDone(b) ? 1 : 0; });
    SFX.undo();
    saveNow();
    updateHud();
    setHint(defaultHint());
  }

  function addBottle() {
    if (state.complete || state.addLeft <= 0) return;
    state.addLeft--;
    state.bottles.push([]);
    ensureVis();
    vis[vis.length - 1].pop = 1;
    layout();
    SFX.place();
    saveNow();
    updateHud();
    setHint(defaultHint());
  }

  // ---------- Hints ----------
  function showHint() {
    if (state.complete || state.anim || state.hintRest > 0) return;
    // The solver sees hidden layers too, so it always knows a way through.
    const path = solve(bottleColors());
    let move = path && path[0];
    if (move && !canPour(move[0], move[1])) move = null; // hidden layer differs from the visible rule
    if (!move) {
      setHint(state.undoLeft > 0 || state.addLeft > 0
        ? 'THIS ONE IS STUCK · TRY UNDO OR ADD A BOTTLE'
        : 'THIS ONE IS STUCK · RESTART THE LEVEL FROM THE MENU', true);
    } else {
      state.sel = -1;
      state.hint = { from: move[0], to: move[1], t: HINT_SHOW };
      setHint('POUR THE MARKED BOTTLE INTO THE OTHER');
    }
    state.hintRest = HINT_SHOW + HINT_REST;
    $('hintBtn').classList.add('cooling');
  }

  // ---------- HUD ----------
  function updateHud() {
    const total = state.spec.colors;
    const done = countDone();
    const pct = Math.round((done / total) * 100);
    $('barFill').style.width = pct + '%';
    $('pct').textContent = pct + '%';
    $('sub').textContent = `LEVEL ${state.level}${state.spec.mystery !== 'none' ? ' · MYSTERY' : ''}`;
    $('undoCount').textContent = state.undoLeft;
    $('addCount').textContent = state.addLeft;
    $('undoBtn').disabled = state.undoLeft <= 0 || !state.history.length;
    $('addBtn').disabled = state.addLeft <= 0;
  }
  let hintTimer = 0;
  function setHint(text, flash) {
    const el = $('hint');
    el.textContent = text;
    el.classList.toggle('flash', !!flash);
    clearTimeout(hintTimer);
    if (flash) hintTimer = setTimeout(() => el.classList.remove('flash'), 1600);
  }
  function defaultHint() {
    if (state.level === 1 && state.moves === 0) {
      return state.sel < 0 ? 'TAP A BOTTLE TO PICK IT UP' : 'NOW TAP A BOTTLE WITH THE SAME COLOR ON TOP, OR AN EMPTY ONE';
    }
    if (state.spec.mystery !== 'none' && state.moves === 0) return 'HIDDEN LAYERS SHOW THEMSELVES WHEN UNCOVERED';
    return 'POUR MATCHING COLORS · ONE COLOR PER BOTTLE';
  }

  function winLevel() {
    state.complete = true;
    state.sel = -1;
    store.remove('pour.save');
    store.set('pour.level', state.level + 1);
    store.set('pour.best', Math.max(store.get('pour.best', 0), state.level));
    updateHud();
    setTimeout(() => {
      $('doneTitle').textContent = `Level ${state.level}`;
      const undos = UNDOS - state.undoLeft;
      $('doneText').textContent = `Sorted in ${state.moves} ${state.moves === 1 ? 'pour' : 'pours'}` +
        (undos === 0 && state.addLeft === ADD_BOTTLES ? ', with no help.' : '.');
      $('done').hidden = false;
      SFX.win();
    }, 700);
  }

  // ---------- Layout ----------
  const stage = $('stage');
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const L = { W: 0, H: 0, dpr: 1, bw: 40, bh: 120, slots: [] };

  function layout() {
    const r = stage.getBoundingClientRect();
    L.dpr = Math.min(window.devicePixelRatio || 1, 3);
    L.W = r.width; L.H = r.height;
    canvas.width = Math.round(r.width * L.dpr);
    canvas.height = Math.round(r.height * L.dpr);
    const n = state.bottles.length || 1;
    const perRow = n <= 5 ? n : Math.ceil(n / 2);
    const rows = Math.ceil(n / perRow);
    const colW = L.W / Math.max(perRow, 3.2);
    // Each row leaves room above the bottles for the lift and the hint markers.
    const ROW = 1.5;
    let bw = Math.min(colW * 0.72, 76);
    const rowH = L.H / rows;
    let bh = Math.min(bw * 3.1, rowH / ROW);
    if (bh < bw * 2.6) bw = bh / 2.6;
    L.bw = bw; L.bh = bh;
    L.slots = [];
    const blockH = rows * bh * ROW;
    const top = (L.H - blockH) / 2;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, n - row * perRow);
      const col = i - row * perRow;
      const gap = L.W / Math.max(inRow, 3.2);
      const x = L.W / 2 + (col - (inRow - 1) / 2) * Math.min(gap, colW);
      const y = top + (row + 1) * bh * ROW - bh * 0.06;   // bottle bottom
      L.slots.push({ x, y });
    }
  }

  function hitBottle(px, py) {
    let best = -1, bestD = Infinity;
    L.slots.forEach((s, i) => {
      const halfW = Math.max(L.bw * 0.9, 24);
      if (px < s.x - halfW || px > s.x + halfW) return;
      if (py > s.y + 12 || py < s.y - L.bh * 1.2) return;
      const d = Math.abs(px - s.x);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }

  // ---------- Input ----------
  canvas.addEventListener('pointerdown', (e) => {
    initAudio();
    if (state.paused || state.complete) return;
    const r = canvas.getBoundingClientRect();
    const i = hitBottle(e.clientX - r.left, e.clientY - r.top);
    if (i < 0) { state.sel = -1; setHint(defaultHint()); return; }
    tap(i);
  });

  function tap(i) {
    const b = state.bottles[i];
    if (state.sel < 0) {
      if (!b.length || isDone(b) || (state.anim && (state.anim.from === i || state.anim.to === i) && state.anim.t < animEnd(state.anim) - 0.3)) {
        vis[i].shake = 1; SFX.bump(); return;
      }
      state.sel = i; SFX.select();
    } else if (state.sel === i) {
      state.sel = -1; SFX.deselect();
    } else if (canPour(state.sel, i)) {
      pour(state.sel, i);
    } else if (b.length && !isDone(b)) {
      state.sel = i; SFX.select();            // pick this one instead
    } else {
      vis[i].shake = 1; SFX.bump();
    }
    setHint(defaultHint());
  }

  // ---------- Drawing ----------
  const animA = 0.26, animC = 0.3;          // move-over and return times
  const animEnd = (a) => animA + a.pourDur + animC;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const lerp = (a, b, t) => a + (b - a) * t;

  // Bottle outline, in bottle space: origin at the bottom center, y up is negative.
  // A tall round-bottomed body that fills almost the whole height, a short
  // rounded shoulder, a short wide neck and a rolled lip. With `inset` it
  // traces the inside of the glass instead of the outside.
  const SHOULDER = 0.8, NECK = 0.875, LIP = 0.95, NECK_W = 0.3;
  function bottlePath(c, bw, bh, inset = 0) {
    const w = bw / 2 - inset, nw = bw * NECK_W - inset * 0.7;
    const r = Math.max(2, w * 0.72);          // a deep, rounded bottom
    const bottom = -inset * 1.1;
    const top = -bh * LIP + inset * 0.3;
    const sh = -bh * SHOULDER, nk = -bh * NECK;
    c.beginPath();
    c.moveTo(-nw, top);
    c.lineTo(-nw, nk);
    c.bezierCurveTo(-nw, nk + bh * 0.03, -w, nk + bh * 0.02, -w, sh);
    c.lineTo(-w, bottom - r);
    c.bezierCurveTo(-w, bottom - r * 0.35, -w + r * 0.35, bottom, 0, bottom);
    c.bezierCurveTo(w - r * 0.35, bottom, w, bottom - r * 0.35, w, bottom - r);
    c.lineTo(w, sh);
    c.bezierCurveTo(w, nk + bh * 0.02, nw, nk + bh * 0.03, nw, nk);
    c.lineTo(nw, top);
    c.closePath();
  }
  const glassT = () => Math.max(1.8, L.bw * 0.07);
  const baseT = () => glassT() * 1.2;
  const unitH = () => (L.bh * (SHOULDER - 0.035) - baseT()) / CAP;

  // Color helpers for shading the liquid.
  function rgbOf(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function mix(hex, to, t) {
    const a = rgbOf(hex), b = to === 'white' ? [255, 255, 255] : [0, 0, 0];
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(',')})`;
  }
  function alphaOf(hex, a) { return `rgba(${rgbOf(hex).join(',')},${a})`; }

  // Where a bottle is and how it's turned: its mouth point and angle.
  function pose(i) {
    const s = L.slots[i], v = vis[i];
    const shake = v.shake > 0 ? Math.sin(v.shake * 26) * v.shake * L.bw * 0.12 : 0;
    const home = { mx: s.x + shake, my: s.y - L.bh - v.lift * L.bh * 0.14, ang: 0 };
    const a = state.anim;
    if (!a || a.from !== i) return home;
    const t = L.slots[a.to];
    const side = s.x >= t.x ? 1 : -1;
    const pourPose = { mx: t.x + side * L.bw * 0.18, my: t.y - L.bh - L.bw * 0.95 };
    const tA = animA, tB = animA + a.pourDur;
    if (a.t < tA) {
      const p = ease(a.t / tA);
      return { mx: lerp(home.mx, pourPose.mx, p), my: lerp(home.my, pourPose.my, p), ang: -side * lerp(0, 1.2, p) };
    }
    if (a.t < tB) {
      const p = (a.t - tA) / a.pourDur;
      return { mx: pourPose.mx, my: pourPose.my, ang: -side * lerp(1.2, 1.72, ease(p)) };
    }
    const p = ease(Math.min(1, (a.t - tB) / animC));
    const back = { mx: s.x, my: s.y - L.bh };
    return { mx: lerp(pourPose.mx, back.mx, p), my: lerp(pourPose.my, back.my, p), ang: -side * lerp(1.72, 0, p) };
  }

  // Layers to draw for a bottle: [{ c, amt, hidden, id }], bottom to top.
  function layersFor(i) {
    const b = state.bottles[i];
    const a = state.anim;
    let layers = b.map((id) => ({ c: colorOf(id), amt: 1, hidden: isHidden(id), id }));
    if (a && a.t < animA + a.pourDur) {
      const p = a.t < animA ? 0 : ease((a.t - animA) / a.pourDur);
      if (a.from === i) {
        layers.push({ c: a.color, amt: a.k * (1 - p), hidden: false });
        // the uncovered layer stays dark until the pour is done
        if (a.revealed && layers.length > 1) layers[layers.length - 2].hidden = true;
      }
      if (a.to === i) {
        layers = layers.slice(0, a.dstBase);
        layers.push({ c: a.color, amt: a.k * p, hidden: false });
      }
    }
    return layers;
  }

  function drawBottle(i) {
    const v = vis[i];
    const { mx, my, ang } = pose(i);
    const bw = L.bw, bh = L.bh, g = glassT(), uh = unitH(), base = baseT();
    const dpr = L.dpr;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    // bottle space → world: rotate around the mouth
    const toWorld = (x, y) => {
      const yy = y + bh;  // relative to the mouth
      return [mx + x * cos - yy * sin, my + x * sin + yy * cos];
    };
    const standing = Math.abs(ang) < 0.01;
    const layers = layersFor(i);
    const nw = bw * NECK_W;

    // Soft shadow on the table, with a little colored light thrown through the liquid.
    if (Math.abs(ang) < 0.05) {
      const sy = L.slots[i].y + 1;
      ctx.save();
      ctx.translate(mx, sy);
      ctx.scale(1, 0.2);
      const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, bw * 0.8);
      sg.addColorStop(0, T.shadow); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(0, 0, bw * 0.8, 0, Math.PI * 2); ctx.fill();
      const lit = layers.find((Ly) => !Ly.hidden && Ly.amt > 0.3);
      if (lit) {
        const cg = ctx.createRadialGradient(bw * 0.38, 0, 0, bw * 0.38, 0, bw * 0.6);
        cg.addColorStop(0, alphaOf(COLORS[lit.c].hex, T.caustic)); cg.addColorStop(1, alphaOf(COLORS[lit.c].hex, 0));
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(bw * 0.38, 0, bw * 0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(ang);
    ctx.translate(0, bh);
    const s = 1 + v.pop * 0.08 * Math.sin(v.pop * Math.PI);
    ctx.scale(s, s);
    const M = ctx.getTransform();     // bottle space, to come back to after world-space drawing

    // 1. The glass itself: a faint tint you see through.
    bottlePath(ctx, bw, bh);
    const tint = ctx.createLinearGradient(0, -bh, 0, 0);
    tint.addColorStop(0, T.glassTop); tint.addColorStop(1, T.glass);
    ctx.fillStyle = tint;
    ctx.fill();

    // 2. Liquid: level bands in world space, clipped to the inside of the (turned) bottle.
    ctx.save();
    bottlePath(ctx, bw, bh, g);
    ctx.clip();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const corners = [[-bw / 2, -base], [bw / 2, -base], [-bw / 2, -bh * SHOULDER], [bw / 2, -bh * SHOULDER]].map(([x, y]) => toWorld(x, y));
    const lowest = Math.max(...corners.map((p) => p[1]));
    // keep each layer's area as the bottle turns: layers get thinner as it lies down
    const span = Math.abs(bw * cos) + Math.abs(bh * SHOULDER * sin);
    const per = uh * bw / Math.max(bw, span);
    let y = lowest;
    const left = mx - bh * 1.5, width = bh * 3;
    let topLayer = null;
    layers.forEach((Ly, idx) => {
      if (Ly.amt <= 0.001) return;
      const h = per * Ly.amt;
      const yTop = y - h;
      ctx.fillStyle = Ly.hidden ? T.hidden : COLORS[Ly.c].hex;
      ctx.fillRect(left, yTop - 0.5, width, h + 1);
      // a faint line where two different layers meet
      const next = layers[idx + 1];
      if (next && next.amt > 0.001 && (next.c !== Ly.c || next.hidden !== Ly.hidden)) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(left, yTop - 0.5, width, 1);
      }
      if (standing && Ly.amt > 0.6) {
        const cx = mx, cy = yTop + h / 2;
        if (Ly.hidden) {
          ctx.fillStyle = T.hiddenMark;
          ctx.font = `700 ${Math.round(per * 0.62)}px "Cormorant Garamond", Georgia, serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('?', cx, cy + per * 0.04);
        } else if (settings.symbols) {
          drawSymbol(Ly.c, cx, cy, Math.min(per * 0.26, bw * 0.19));
        }
      }
      // fading veil over a layer that was just uncovered
      if (!Ly.hidden && Ly.id !== undefined && v.reveal > 0 && idx === layers.length - 1 && state.hidden.has(Ly.id)) {
        ctx.globalAlpha = v.reveal;
        ctx.fillStyle = T.hidden;
        ctx.fillRect(left, yTop - 0.5, width, h + 1);
        ctx.globalAlpha = 1;
      }
      y = yTop;
      topLayer = Ly;
    });
    // The surface, seen slightly from above.
    if (topLayer && standing && !topLayer.hidden) {
      const rx = bw / 2 - g, ry = Math.max(2, bw * 0.12);
      const hex = COLORS[topLayer.c].hex;
      // the liquid's front edge, a touch darker, then the lit surface on top
      ctx.fillStyle = mix(hex, 'black', 0.08);
      ctx.beginPath(); ctx.ellipse(mx, y + ry * 0.35, rx, ry, 0, 0, Math.PI); ctx.fill();
      const sg2 = ctx.createLinearGradient(mx - rx, y - ry, mx + rx, y + ry);
      sg2.addColorStop(0, mix(hex, 'white', 0.28)); sg2.addColorStop(0.4, mix(hex, 'white', 0.45)); sg2.addColorStop(1, mix(hex, 'white', 0.18));
      ctx.fillStyle = sg2;
      ctx.beginPath(); ctx.ellipse(mx, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = mix(hex, 'white', 0.6);
      ctx.lineWidth = Math.max(1, bw * 0.02);
      ctx.beginPath(); ctx.ellipse(mx, y, rx * 0.97, ry * 0.9, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
    // Round the liquid: darker at the sides, a soft glow where the light comes through.
    if (topLayer) {
      ctx.beginPath(); ctx.rect(left, y, width, bh * 3); ctx.clip();
      ctx.setTransform(M);
      const cyl = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
      cyl.addColorStop(0, 'rgba(0,0,0,0.26)');
      cyl.addColorStop(0.12, 'rgba(0,0,0,0.04)');
      cyl.addColorStop(0.24, 'rgba(255,255,255,0.22)');
      cyl.addColorStop(0.36, 'rgba(255,255,255,0.05)');
      cyl.addColorStop(0.7, 'rgba(0,0,0,0)');
      cyl.addColorStop(0.9, 'rgba(0,0,0,0.12)');
      cyl.addColorStop(1, 'rgba(0,0,0,0.3)');
      ctx.fillStyle = cyl;
      ctx.fillRect(-bw / 2, -bh, bw, bh + 4);
    }
    ctx.restore();

    // 3. Glass thickness: walls look darker at the edges, where you see through more glass.
    ctx.save();
    bottlePath(ctx, bw, bh);
    ctx.clip();
    const edge = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    edge.addColorStop(0, T.edge); edge.addColorStop(0.1, 'rgba(0,0,0,0)');
    edge.addColorStop(0.9, 'rgba(0,0,0,0)'); edge.addColorStop(1, T.edge);
    ctx.fillStyle = edge;
    ctx.fillRect(-bw / 2, -bh, bw, bh);
    ctx.restore();
    // a curved reflection in the round bottom
    ctx.strokeStyle = T.rim;
    ctx.lineWidth = Math.max(1, bw * 0.025);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-bw * 0.26, -bw * 0.13);
    ctx.quadraticCurveTo(-bw * 0.16, -bw * 0.04, 0, -bw * 0.03);
    ctx.stroke();

    // 4. Outline: a thick glass edge with a soft glow, plus a bright rim just inside it.
    ctx.lineJoin = 'round';
    ctx.save();
    ctx.shadowColor = T.glow;
    ctx.shadowBlur = bw * 0.18;
    bottlePath(ctx, bw, bh);
    ctx.strokeStyle = T.glassEdge;
    ctx.lineWidth = Math.max(1.6, g * 0.95);
    ctx.stroke();
    ctx.restore();
    bottlePath(ctx, bw, bh, g * 0.8);
    ctx.strokeStyle = T.rim;
    ctx.lineWidth = Math.max(0.75, g * 0.3);
    ctx.stroke();

    // 5. Reflections: a long soft one on the left, a thin one on the right, one on the shoulder.
    const hl = ctx.createLinearGradient(0, -bh * 0.76, 0, -bh * 0.1);
    hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.12, T.spec);
    hl.addColorStop(0.82, T.spec); hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    roundRect(-bw * 0.36, -bh * 0.76, bw * 0.09, bh * 0.66, bw * 0.045);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    roundRect(bw * 0.27, -bh * 0.7, bw * 0.04, bh * 0.36, bw * 0.02);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = T.spec;
    ctx.lineWidth = Math.max(1, bw * 0.045);
    ctx.beginPath();
    ctx.moveTo(-bw * 0.34, -bh * 0.81);
    ctx.quadraticCurveTo(-bw * 0.3, -bh * 0.85, -nw * 0.75, -bh * 0.865);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, bw * 0.03);
    ctx.beginPath();
    ctx.moveTo(-nw * 0.55, -bh * 0.885);
    ctx.lineTo(-nw * 0.55, -bh * 0.935);
    ctx.stroke();

    // 6. The lip: a rolled ring of glass around the mouth.
    const lipW = nw * 2 + g * 3, lipH = bh * (1 - LIP) + g * 0.9;
    const lg2 = ctx.createLinearGradient(-lipW / 2, 0, lipW / 2, 0);
    lg2.addColorStop(0, T.lipDark); lg2.addColorStop(0.3, T.lipLight); lg2.addColorStop(0.55, T.lipLight); lg2.addColorStop(1, T.lipDark);
    ctx.fillStyle = lg2;
    roundRect(-lipW / 2, -bh - g * 0.3, lipW, lipH, lipH * 0.5);
    ctx.fill();
    ctx.strokeStyle = T.glassEdge;
    ctx.lineWidth = Math.max(0.9, g * 0.55);
    ctx.stroke();
    // the open mouth, seen just from above
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(0, -bh - g * 0.3 + lipH * 0.3, nw * 0.8, lipH * 0.18, 0, 0, Math.PI * 2); ctx.fill();

    // 7. A cork on a finished bottle.
    if (v.cork > 0) {
      const k = easeOutBack(v.cork);
      const cw = nw * 2 - g * 0.6, chh = bw * 0.42;
      ctx.save();
      ctx.translate(0, -bh - (1 - Math.min(1, v.cork)) * bw * 0.9);
      ctx.scale(k, k);
      const cg = ctx.createLinearGradient(-cw / 2, 0, cw / 2, 0);
      cg.addColorStop(0, T.corkLine); cg.addColorStop(0.35, T.cork); cg.addColorStop(1, T.corkLine);
      ctx.fillStyle = cg;
      roundRect(-cw / 2, -chh * 0.62, cw, chh, Math.min(cw, chh) * 0.18);
      ctx.fill();
      ctx.fillStyle = 'rgba(80, 50, 25, 0.35)';     // the cork's grain
      [[-0.22, -0.4], [0.12, -0.25], [-0.05, -0.05], [0.25, 0.1], [-0.28, 0.15], [0.05, 0.25]].forEach(([fx, fy]) => {
        ctx.beginPath(); ctx.arc(fx * cw, fy * chh, Math.max(0.6, cw * 0.04), 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(-cw / 2, -chh * 0.62, cw, Math.max(1, chh * 0.08));
      ctx.restore();
    }
    ctx.restore();

    // The stream while pouring
    const a = state.anim;
    if (a && a.from === i && a.t >= animA && a.t < animA + a.pourDur) {
      const p = (a.t - animA) / a.pourDur;
      const t = L.slots[a.to];
      const fill = a.dstBase + a.k * ease(p);
      const surf = t.y - base - fill * uh;
      const [ox, oy] = toWorld(0, -bh);
      const wStream = bw * 0.13 * Math.min(1, p * 6, (1 - p) * 6 + 0.25);
      const hex = COLORS[a.color].hex;
      const endY = Math.max(oy + 6, surf);
      const path = () => { ctx.beginPath(); ctx.moveTo(ox, oy); ctx.quadraticCurveTo(lerp(ox, t.x, 0.85), oy + 4, t.x, endY); };
      ctx.lineCap = 'round';
      ctx.strokeStyle = hex; ctx.lineWidth = wStream; path(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = wStream * 0.25;
      ctx.save(); ctx.translate(-wStream * 0.2, 0); path(); ctx.stroke(); ctx.restore();
      // a small ripple where it lands
      ctx.fillStyle = mix(hex, 'white', 0.35);
      ctx.beginPath(); ctx.ellipse(t.x, endY, wStream * 1.4, wStream * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function easeOutBack(t) {
    t = Math.min(1, t);
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  // A shape per color, for colorblind play.
  function luminance(hex) {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  }
  function drawSymbol(c, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    const light = luminance(COLORS[c].hex) > 0.62;
    ctx.fillStyle = light ? 'rgba(40,36,32,0.7)' : 'rgba(255,255,255,0.88)';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = r * 0.38;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const poly = (n, rot, rr = r) => {
      for (let k = 0; k < n; k++) {
        const a = rot + (k / n) * Math.PI * 2;
        k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
    };
    switch (c) {
      case 0: ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill(); break;                 // circle
      case 1: poly(3, -Math.PI / 2); ctx.fill(); break;                                  // triangle
      case 2: ctx.rect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44); ctx.fill(); break;     // square
      case 3: poly(4, 0); ctx.fill(); break;                                             // diamond
      case 4: for (let k = 0; k < 10; k++) {                                             // star
        const a = -Math.PI / 2 + (k / 10) * Math.PI * 2, rr = k % 2 ? r * 0.45 : r * 1.05;
        k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      } ctx.closePath(); ctx.fill(); break;
      case 5: ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke(); break; // plus
      case 6: poly(6, 0, r * 0.9); ctx.fill(); break;                                    // hexagon
      case 7: ctx.moveTo(-r * 0.75, -r * 0.75); ctx.lineTo(r * 0.75, r * 0.75);          // cross
        ctx.moveTo(r * 0.75, -r * 0.75); ctx.lineTo(-r * 0.75, r * 0.75); ctx.stroke(); break;
      case 8: ctx.lineWidth = r * 0.3; ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2); ctx.stroke(); break; // ring
      case 9: ctx.arc(0, 0, r * 0.85, Math.PI * 0.5, Math.PI * 1.5); ctx.closePath(); ctx.fill(); break; // half circle
      case 10: ctx.moveTo(-r, -r * 0.4); ctx.lineTo(r, -r * 0.4); ctx.moveTo(-r, r * 0.4); ctx.lineTo(r, r * 0.4); ctx.stroke(); break; // equals
      default: [-1, 0, 1].forEach((k) => { ctx.moveTo(k * r * 0.75 + r * 0.25, 0); ctx.arc(k * r * 0.75, 0, r * 0.25, 0, Math.PI * 2); }); ctx.fill(); // three dots
    }
    ctx.restore();
  }

  // Bobbing marker above a hinted bottle.
  function drawMarker(i, label, time) {
    const s = L.slots[i];
    const y = s.y - L.bh * 1.12 - L.bw * 0.2 + Math.sin(time * 5) * L.bw * 0.08;
    const r = Math.max(7, L.bw * 0.18);
    ctx.fillStyle = T.ink;
    ctx.beginPath();
    ctx.moveTo(s.x - r, y - r * 1.2);
    ctx.lineTo(s.x + r, y - r * 1.2);
    ctx.lineTo(s.x, y);
    ctx.closePath();
    ctx.fill();
    ctx.font = `700 ${Math.round(Math.max(10, L.bw * 0.24))}px "Cormorant Garamond", Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(label, s.x, y - r * 1.5);
  }

  function draw(time) {
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    ctx.clearRect(0, 0, L.W, L.H);
    const a = state.anim;
    for (let i = 0; i < state.bottles.length; i++) if (!a || a.from !== i) drawBottle(i);
    if (a) drawBottle(a.from);   // the pouring bottle goes on top
    if (state.hint) {
      drawMarker(state.hint.from, 'FROM', time);
      drawMarker(state.hint.to, 'TO', time + 0.5);
    }
  }

  // ---------- Update ----------
  function step(dt) {
    ensureVis();
    vis.forEach((v, i) => {
      const target = state.sel === i ? 1 : 0;
      v.lift += (target - v.lift) * Math.min(1, dt * 14);
      v.shake = Math.max(0, v.shake - dt * 2.4);
      v.reveal = Math.max(0, v.reveal - dt * 2.2);
      v.pop = Math.max(0, v.pop - dt * 2.5);
      if (isDone(state.bottles[i]) && !(state.anim && state.anim.to === i)) v.cork = Math.min(1.2, v.cork + dt * 3.2);
      else if (!isDone(state.bottles[i])) v.cork = 0;
    });
    const a = state.anim;
    if (a) {
      const before = a.t;
      a.t += dt;
      // the target bottle's cork waits for the pour to land
      if (before < animA + a.pourDur && a.t >= animA + a.pourDur) {
        if (a.revealed) vis[a.from].reveal = 1;
      }
      if (a.t >= animEnd(a)) {
        state.anim = null;
        a.revealed = false;          // already shown above
        afterPour(a);
      }
    }
    if (state.hint) {
      state.hint.t -= dt;
      if (state.hint.t <= 0) { state.hint = null; setHint(defaultHint()); }
    }
    if (state.hintRest > 0) {
      state.hintRest -= dt;
      if (state.hintRest <= 0) $('hintBtn').classList.remove('cooling');
    }
  }

  // ---------- Sound ----------
  // Built in the browser to sound like the real thing rather than a beep:
  // - liquid is a soft rushing stream plus many tiny random bubbles, each a
  //   quick rising "plip" (the way real bubbles sound), with the pitch of the
  //   filling bottle rising as it fills;
  // - glass is a few out-of-tune overtones that ring and fade like a tapped bottle;
  // - everything plays in a small room (a soft reverb).
  // To use recordings instead, add files to sounds/ and list them in SAMPLES,
  // e.g. { pour: 'sounds/pour.mp3', clink: 'sounds/clink.mp3', cork: 'sounds/cork.mp3' }.
  const SAMPLES = {};
  const audio = { ctx: null, muted: store.get('pour.muted', false), out: null, verb: null, white: null, brown: null, samples: {} };
  const soundBtn = $('soundBtn');
  soundBtn.classList.toggle('muted', audio.muted);

  function initAudio() {
    if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const sr = ac.sampleRate;
      const noise = (brown) => {
        const buf = ac.createBuffer(1, sr * 2, sr);
        const d = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < d.length; i++) {
          const w = Math.random() * 2 - 1;
          if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
        }
        return buf;
      };
      audio.white = noise(false);
      audio.brown = noise(true);
      // Master: a gentle compressor keeps overlapping sounds smooth.
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
      const master = ac.createGain(); master.gain.value = 0.9;
      master.connect(comp).connect(ac.destination);
      // Room: a short stereo reverb tail made from decaying noise.
      const len = Math.round(sr * 1.4);
      const ir = ac.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
      }
      const conv = ac.createConvolver(); conv.buffer = ir;
      const tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 4500;
      const wet = ac.createGain(); wet.gain.value = 0.28;
      conv.connect(tone).connect(wet).connect(master);
      audio.ctx = ac; audio.out = master; audio.verb = conv;
      for (const [name, url] of Object.entries(SAMPLES)) {
        fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((b) => b && ac.decodeAudioData(b)).then((buf) => { if (buf) audio.samples[name] = buf; })
          .catch(() => { /* fall back to the built-in sound */ });
      }
    } catch { /* no audio */ }
  }
  const live = () => audio.ctx && !audio.muted;
  // Send a node to the speakers, with some of it into the room.
  function send(node, wet = 0.5) {
    node.connect(audio.out);
    if (wet > 0) { const g = audio.ctx.createGain(); g.gain.value = wet; node.connect(g).connect(audio.verb); }
  }
  function playSample(name, vol = 1, rate = 1, when = 0) {
    const buf = audio.samples[name];
    if (!buf) return false;
    const s = audio.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = audio.ctx.createGain(); g.gain.value = vol;
    s.connect(g); send(g, 0.3);
    s.start(audio.ctx.currentTime + when);
    return true;
  }
  function noiseSource(brown, t, dur) {
    const s = audio.ctx.createBufferSource();
    s.buffer = brown ? audio.brown : audio.white;
    s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur);
    return s;
  }

  // One small bubble: a sine that rises in pitch as it fades (how real bubbles ring).
  function bubble(t, freq, vol, decay) {
    const ac = audio.ctx;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * (1.4 + Math.random() * 0.5), t + decay * 2.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay * 3);
    o.connect(g); send(g, 0.45);
    o.start(t); o.stop(t + decay * 3 + 0.02);
  }

  function pourSound(dur, fromFill, toFill, delay) {
    if (!live()) return;
    if (playSample('pour', 0.8, 1, delay)) return;
    const ac = audio.ctx, t0 = ac.currentTime + delay, end = t0 + dur;
    const env = (g, peak) => {
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.07);
      g.gain.setValueAtTime(peak, end - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.18);
    };
    // The stream: a low, soft rush.
    const rush = noiseSource(true, t0, dur + 0.25);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
    const rg = ac.createGain(); env(rg, 0.22);
    rush.connect(hp).connect(lp).connect(rg); send(rg, 0.25);
    // The bottle filling: a hollow tone that rises as the air inside gets shorter.
    const fizz = noiseSource(false, t0, dur + 0.25);
    const res = ac.createBiquadFilter(); res.type = 'bandpass'; res.Q.value = 9;
    const f0 = 320 + fromFill * 620, f1 = 320 + toFill * 620;
    res.frequency.setValueAtTime(f0, t0);
    res.frequency.exponentialRampToValueAtTime(f1, end);
    const fg = ac.createGain(); env(fg, 0.05);
    fizz.connect(res).connect(fg); send(fg, 0.35);
    // Splash: a little airy hiss on top.
    const hiss = noiseSource(false, t0, dur + 0.25);
    const hh = ac.createBiquadFilter(); hh.type = 'bandpass'; hh.frequency.value = 3200; hh.Q.value = 0.8;
    const hg = ac.createGain(); env(hg, 0.012);
    hiss.connect(hh).connect(hg); send(hg, 0.3);
    // Bubbles, scattered at random.
    const n = Math.round(dur * 46);
    for (let k = 0; k < n; k++) {
      const t = t0 + 0.04 + Math.random() * dur;
      const fill = lerp(fromFill, toFill, (t - t0) / dur);
      const f = (500 + Math.random() * 900) * (1 + fill * 0.6);
      bubble(t, f, 0.008 + Math.random() * 0.022, 0.012 + Math.random() * 0.025);
    }
  }

  // A tap on glass: a few overtones that don't line up, each fading at its own pace.
  function clink(freq, vol, when = 0) {
    if (!live()) return;
    if (playSample('clink', vol * 12, freq / 1800, when)) return;
    const ac = audio.ctx, t = ac.currentTime + when;
    [[1, 1, 0.9], [2.76, 0.45, 0.5], [5.4, 0.22, 0.28], [8.93, 0.1, 0.16]].forEach(([ratio, amp, decay]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = freq * ratio * (1 + (Math.random() - 0.5) * 0.004);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * amp, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g); send(g, 0.55);
      o.start(t); o.stop(t + decay + 0.02);
    });
    // the tiny click of contact
    const c = noiseSource(false, t, 0.02);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4000;
    const cg = ac.createGain();
    cg.gain.setValueAtTime(vol * 0.6, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
    c.connect(hp).connect(cg); send(cg, 0.2);
  }
  // A soft knock of a bottle on the table: low and muffled.
  function knock(vol) {
    if (!live()) return;
    const ac = audio.ctx, t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.08);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); send(g, 0.15);
    o.start(t); o.stop(t + 0.14);
    const n = noiseSource(true, t, 0.06);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(vol * 1.5, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(lp).connect(ng); send(ng, 0.1);
  }
  // The cork going in: a short, hollow "thup".
  function corkPop(when = 0) {
    if (!live()) return;
    if (playSample('cork', 0.8, 1, when)) return;
    const ac = audio.ctx, t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g); send(g, 0.3);
    o.start(t); o.stop(t + 0.12);
    const n = noiseSource(false, t, 0.05);
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.05, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    n.connect(bp).connect(ng); send(ng, 0.2);
  }
  // Gentle glass notes (a pentatonic scale, so any of them sound good together).
  const NOTES = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0];
  const SFX = {
    select: () => clink(1900 + Math.random() * 80, 0.03),
    deselect: () => clink(1500 + Math.random() * 60, 0.018),
    bump: () => knock(0.07),
    undo: () => { clink(1250, 0.02); clink(1050, 0.016, 0.07); },
    place: () => { knock(0.06); clink(1350, 0.022, 0.03); },
    done: (i) => { corkPop(); clink(NOTES[i % NOTES.length], 0.05, 0.12); },
    win: () => [0, 2, 3, 5].forEach((n, k) => clink(NOTES[n], 0.045, k * 0.16)),
  };

  function setMuted(m) {
    initAudio();
    audio.muted = m;
    store.set('pour.muted', m);
    soundBtn.classList.toggle('muted', m);
    refreshSettings();
  }
  soundBtn.addEventListener('click', () => setMuted(!audio.muted));

  // ---------- Appearance ----------
  // Dark mode follows the device setting until the player picks one.
  const themeBtn = $('themeBtn');
  const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let themePref = store.get('pour.theme', 'auto'); // 'auto' | 'light' | 'dark'
  function applyTheme() {
    const dark = themePref === 'dark' || (themePref === 'auto' && !!darkQuery && darkQuery.matches);
    T = dark ? THEMES.dark : THEMES.light;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    themeBtn.classList.toggle('is-dark', dark);
    themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#23201c' : '#f8f1e7');
  }
  function setThemePref(p) { themePref = p; store.set('pour.theme', p); applyTheme(); refreshSettings(); }
  themeBtn.addEventListener('click', () => setThemePref(T === THEMES.dark ? 'light' : 'dark'));
  if (darkQuery) {
    const onChange = () => { if (themePref === 'auto') applyTheme(); };
    if (darkQuery.addEventListener) darkQuery.addEventListener('change', onChange);
    else if (darkQuery.addListener) darkQuery.addListener(onChange);
  }
  applyTheme();

  const settings = { symbols: store.get('pour.symbols', false) };

  // ---------- Menu ----------
  const menuEl = $('menu');
  const panes = { main: $('menuMain'), settings: $('menuSettings'), games: $('menuGames'), confirm: $('menuConfirm') };
  let menuMode = 'title';   // 'title' | 'pause'
  let confirmAction = null;
  const inProgress = () => state.moves > 0;

  function showPane(name) { for (const [k, el] of Object.entries(panes)) el.hidden = k !== name; }
  function openMenu(mode) {
    if (!menuEl.hidden) return;
    menuMode = mode;
    state.paused = true;
    finishAnim();
    saveNow();
    refreshMain();
    showPane('main');
    menuEl.hidden = false;
  }
  function closeMenu() {
    menuEl.hidden = true;
    state.paused = false;
    initAudio();
  }
  function refreshMain() {
    const started = inProgress() || state.level > 1;
    $('mContinueLabel').textContent = menuMode === 'pause' ? 'RESUME' : started ? 'CONTINUE' : 'PLAY';
    $('mContinueSub').textContent = `Level ${state.level}${state.spec.mystery !== 'none' ? ' · Mystery' : ''}`;
    $('mRestart').hidden = !inProgress();
    $('mNew').hidden = !started;
    $('menuTag').textContent = menuMode === 'pause' ? 'PAUSED' : 'A CALM COLOR-SORTING PUZZLE';
  }
  function askConfirm(title, text, yesLabel, action) {
    $('confirmTitle').textContent = title;
    $('confirmText').textContent = text;
    $('confirmYes').textContent = yesLabel;
    confirmAction = action;
    showPane('confirm');
  }
  function refreshSettings() {
    const mark = (id, v) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    mark('segSound', audio.muted ? 'off' : 'on');
    mark('segTheme', themePref);
    mark('segSymbols', settings.symbols ? 'on' : 'off');
  }

  $('pauseBtn').addEventListener('click', () => openMenu('pause'));
  $('mContinue').addEventListener('click', closeMenu);
  $('mRestart').addEventListener('click', () => askConfirm(`Restart level ${state.level}?`, 'Your pours on this level will be cleared.', 'RESTART', () => {
    store.remove('pour.save');
    startLevel(state.level, false);
    closeMenu();
  }));
  $('mNew').addEventListener('click', () => askConfirm('Start over from level 1?', 'Your progress will be reset.', 'START OVER', () => {
    store.remove('pour.save');
    store.set('pour.level', 1);
    startLevel(1, false);
    closeMenu();
  }));
  $('mSettings').addEventListener('click', () => { refreshSettings(); showPane('settings'); });
  $('mGames').addEventListener('click', () => showPane('games'));
  $('confirmYes').addEventListener('click', () => { const f = confirmAction; confirmAction = null; if (f) f(); });
  menuEl.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { refreshMain(); showPane('main'); }));
  $('segSound').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) setMuted(v === 'off'); });
  $('segTheme').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) setThemePref(v); });
  $('segSymbols').addEventListener('click', (e) => {
    const v = e.target.dataset.v; if (!v) return;
    settings.symbols = v === 'on'; store.set('pour.symbols', settings.symbols); refreshSettings();
  });

  $('hintBtn').addEventListener('click', () => { initAudio(); if (!state.paused) showHint(); });
  $('undoBtn').addEventListener('click', () => { initAudio(); if (!state.paused) undo(); });
  $('addBtn').addEventListener('click', () => { initAudio(); if (!state.paused) addBottle(); });
  $('nextBtn').addEventListener('click', () => {
    initAudio();
    $('done').hidden = true;
    startLevel(state.level + 1, false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (menuEl.hidden) openMenu('pause'); else closeMenu(); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!state.paused) undo(); }
  });

  // ---------- Boot ----------
  new ResizeObserver(() => layout()).observe(stage);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  startLevel(store.get('pour.level', 1), true);
  openMenu('title');

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    saveNow();
    if (!state.complete) openMenu('pause'); // come back to a paused game
  });
  window.addEventListener('pagehide', saveNow);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!state.paused) step(dt);
    draw(now / 1000);
    requestAnimationFrame(frame);
  }
  // For testing from the console.
  window.pour = { state, solve, buildLevel, levelSpec, startLevel, pour, undo, addBottle, showHint, openMenu, closeMenu, layout: L };
  requestAnimationFrame(frame);
})();
