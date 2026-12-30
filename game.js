/* Pour: a calm color-sorting puzzle.
 *
 * Tap a bottle to pick it up, then tap another to pour. Liquid only pours
 * onto the same color or into an empty bottle, and only as much as fits.
 * A level is done when every bottle holds a single color (or nothing).
 *
 * This file is the game itself: rules in play, modes, saving, menu and settings.
 *   puzzle.js   levels, daily, practice and the solver
 *   rewards.js  what perfect levels earn
 *   themes.js   themes and liquid colors
 *   board.js    layout and movement; art.js and effects.js draw it; sound.js plays it
 *
 * Plain JavaScript, no build step: the same setup as Sandfall.
 */
(() => {
  'use strict';

  // ---------- Tuning ----------
  const ZEN_BOTTLES = 2;         // extra empty bottles per Zen level (undo is unlimited)
  const HINT_SHOW = 3.2;         // seconds a hint stays on screen
  const HINT_REST = 3;           // seconds before you can ask again
  const { CAP, buildLevel, buildPractice, buildDaily, shortSolve } = PourPuzzle;
  const { LOOKS, PALETTES, MATCH, lookById, paletteFor } = PourThemes;
  const { dailyDate, dayName, nextDailyTime, completedDates, dailyStats, Feedback } = CalmKit;
  const MODES = ['challenge', 'zen', 'daily', 'practice'];
  const TIERS = ['easy', 'medium', 'hard', 'expert', 'extreme'];

  const $ = (id) => document.getElementById(id);
  const buttons = (id) => [...$(id).querySelectorAll('button')];
  const SFX = PourSound;

  // ---------- Saving ----------
  // Challenge keeps the keys the game has always used (pour.level, pour.save);
  // the other modes have their own under a prefix, so they never touch each other.
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pour.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('pour.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
    remove(k) { try { localStorage.removeItem('pour.' + k); } catch { /* private mode */ } },
  };
  const pick = (v, list, d) => (list.includes(v) ? v : d);

  // ---------- State ----------
  const state = {
    mode: pick(store.get('mode', null), MODES, 'challenge'),
    tier: pick(store.get('practice.difficulty', null), TIERS, 'easy'),
    day: dailyDate(),
    level: 1,
    units: [],            // color of each layer, by id
    bottles: [],          // each bottle: layer ids, bottom to top
    hidden: new Set(),    // layers that start hidden
    revealed: new Set(),  // hidden layers you've uncovered (stay uncovered after an undo)
    sel: -1,
    moves: 0,
    history: [],          // undo snapshots
    undoLeft: 0,
    addLeft: 0,
    helped: false,        // used an undo, a bottle or a hint on this level
    bank: PourRewards.parse(null), // extras brought into this level
    complete: false,
    paused: true,
    hint: null,           // { from, to }
    plan: null,           // the rest of the last hint's way through, if you follow it
    spec: null,
  };
  const prefs = {
    look: lookById(store.get('look', 'twilight')),
    theme: pick(store.get('theme', 'auto'), ['auto', 'light', 'dark'], 'auto'),
    palette: pick(store.get('palette', MATCH), PALETTES.map((p) => p.id), MATCH),
    symbols: store.get('symbols', false) === true,
    effects: store.get('effects', true) !== false,
    guideSeen: store.get('guideSeen', false) === true,
  };
  let completed = new Set(completedDates(store.get('daily.v1.completed', [])));
  let guideStep = 0;

  const zen = () => state.mode === 'zen';
  const isRewarded = () => state.mode === 'challenge' || state.mode === 'practice';
  const run = (mode = state.mode, tier = state.tier) => (mode === 'challenge' ? '' : mode === 'practice' ? `practice.v1.${tier}.` : `${mode}.v1.`);
  const saveKey = () => (state.mode === 'daily' ? `daily.v1.save.${state.day}` : run() + 'save');
  const reached = (prefix) => { const n = store.get(prefix + 'level', 1); return Number.isSafeInteger(n) && n > 0 ? n : 1; };
  const dailyDone = () => state.mode === 'daily' && completed.has(state.day);

  const colorOf = (id) => state.units[id];
  const isHidden = (id) => state.hidden.has(id) && !state.revealed.has(id);
  const bottleColors = () => state.bottles.map((b) => b.map(colorOf));
  const isDone = (b) => b.length === CAP && b.every((id) => colorOf(id) === colorOf(b[0]) && !isHidden(id));
  const palette = () => paletteFor(prefs.palette, prefs.look);

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const feedback = new Feedback();       // haptics only: Pour has its own sounds
  const buzz = (cue) => feedback.play(cue, calm.matches);

  const board = PourBoard({
    stage: $('stage'), canvases: [$('shelves'), $('game'), $('air')], keys: $('keys'),
    state, colorOf, isHidden, isDone,
    on: {
      land(a) { if (isDone(state.bottles[a.to])) board.cork(a.to); },
      corked() { SFX.done(Math.max(0, countDone() - 1)); buzz('clear'); },
      end: afterPour,
    },
  });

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
    return state.bottles.some((src, i) => state.bottles.some((dst, j) =>
      // pouring a whole one-color bottle into an empty one changes nothing
      canPour(i, j) && (dst.length || pourRun(src) < src.length)));
  }
  const countDone = () => state.bottles.filter(isDone).length;
  // A bottle holding four of one color has nothing left to hide. Returns what it uncovered.
  function reveal(b) {
    if (b.length < CAP || b.some((id) => colorOf(id) !== colorOf(b[0]))) return [];
    const found = b.filter(isHidden);
    found.forEach((id) => state.revealed.add(id));
    return found;
  }

  // ---------- Levels ----------
  // Inside the Cozy Hill app (window.Cozy), a level past the free ones opens the
  // app's paywall as play is about to start: when the menu closes or the next
  // level loads. On the web, web-limit.js points
  // to the app instead.
  const cozyGate = () => { const limit = window.Cozy || window.CozyWeb; return !limit || limit.gate(state.level, state.mode, state.tier); };

  function loadLevel(level, resume) {
    hideGuide();
    clearTimeout(doneTimer);
    celebrating = false;
    state.level = level;
    const built = state.mode === 'daily' ? buildDaily(state.day) : state.mode === 'practice' ? buildPractice(state.tier, level) : buildLevel(level);
    state.spec = built.spec;
    state.bank = PourRewards.parse(isRewarded() ? store.get(run() + 'rewards', null) : null);
    Object.assign(state, {
      units: built.units, bottles: built.bottles, hidden: new Set(built.hidden), revealed: new Set(), history: [],
      undoLeft: PourRewards.UNDOS + state.bank.undos, addLeft: zen() ? ZEN_BOTTLES : PourRewards.BOTTLES + state.bank.bottles,
      moves: 0, helped: false, sel: -1, hint: null, plan: null, complete: false,
    });
    if (dailyDone()) {                       // already solved today: show it sorted
      state.bottles = Array.from({ length: built.bottles.length }, (_, i) => state.units.map((c, id) => id).filter((id) => colorOf(id) === i));
      state.complete = true;
    } else {
      const saved = resume ? readSave(built) : null;
      if (saved) Object.assign(state, saved);
      else store.remove(saveKey());
    }
    if (state.mode !== 'daily') store.set(run() + 'level', level);
    endHint();
    $('done').hidden = true;
    board.reset();
    updateHud();
    say(prompt());
    // A level saved in the moment it was sorted: finish it now.
    if (!state.complete && state.bottles.every((b) => !b.length || isDone(b))) winLevel();
  }

  function loadProgress() {
    if (state.mode === 'daily') {
      state.day = dailyDate();
      for (const date of completedDates(store.get('daily.v1.completed', []))) completed.add(date);
      tidyDaily();
      loadLevel(1, true);
    } else loadLevel(reached(run()), true);
  }
  // Old unfinished dailies can't be reached again, so they don't need to take up space.
  function tidyDaily() {
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('pour.daily.v1.save.') && k.slice(-10) < state.day) localStorage.removeItem(k);
    } catch { /* private mode */ }
  }

  function saveNow() {
    if (state.complete) return;
    if (!state.moves && !state.history.length && !state.helped) return;
    store.set(saveKey(), {
      level: state.level,
      units: state.units,
      bottles: state.bottles,
      hidden: [...state.hidden],
      revealed: [...state.revealed],
      history: state.history.slice(-100),
      undoLeft: state.undoLeft,
      addLeft: state.addLeft,
      moves: state.moves,
      helped: state.helped,
    });
  }

  // Reads the saved level back, or null if there is none or it doesn't fit this puzzle.
  function readSave(built) {
    const s = store.get(saveKey(), null);
    if (!s || s.level !== state.level || !Array.isArray(s.units) || s.units.join() !== built.units.join() || !Array.isArray(s.bottles)) return null;
    const ids = (list) => (Array.isArray(list) ? list.filter((id) => Number.isInteger(id) && id >= 0 && id < s.units.length) : []);
    const whole = (bottles) => Array.isArray(bottles) && bottles.every((b) => Array.isArray(b) && b.length <= CAP) && new Set(ids(bottles.flat())).size === s.units.length;
    if (!whole(s.bottles)) return null;
    const { UNDOS, BOTTLES } = PourRewards;
    const most = (v, max) => (Number.isInteger(v) ? Math.max(0, Math.min(v, max)) : max);
    const saved = {
      bottles: s.bottles,
      hidden: new Set(ids(s.hidden)),
      revealed: new Set(ids(s.revealed)),
      history: Array.isArray(s.history) ? s.history.filter((h) => h && whole(h.bottles)) : [],
      undoLeft: most(s.undoLeft, UNDOS + state.bank.undos),
      addLeft: most(s.addLeft, zen() ? ZEN_BOTTLES : BOTTLES + state.bank.bottles),
      moves: Number.isInteger(s.moves) ? s.moves : 0,
    };
    // Saves from before rewards don't say whether help was used, but what's left does.
    saved.helped = typeof s.helped === 'boolean' ? s.helped : saved.undoLeft < UNDOS || saved.addLeft < BOTTLES;
    Object.assign(state, saved);
    state.bottles.forEach(reveal);
    return saved;
  }

  // ---------- Moves ----------
  function pour(from, to) {
    const k = canPour(from, to);
    if (!k) return false;
    board.finish(from, to);                  // other pours carry on
    if (state.complete) return false;
    const before = state.bottles.map((b) => b.slice());
    const src = state.bottles[from], dst = state.bottles[to];
    const color = colorOf(src[src.length - 1]), dstBase = dst.length;
    state.history.push({ bottles: before, moves: state.moves });
    for (let x = 0; x < k; x++) dst.push(src.pop());
    // Uncover the layer that's now on top, and a full bottle's last secrets.
    const uncovered = reveal(dst);
    const top = src[src.length - 1], fresh = top !== undefined && isHidden(top);
    if (fresh) state.revealed.add(top);
    // Keep the hint's plan only while you follow it.
    const next = state.plan && state.plan[0];
    const followed = next && next[0] === from && next[1] === to && k === Math.min(CAP - dstBase, PourPuzzle.runOf(before[from].map(colorOf)));
    state.plan = followed ? state.plan.slice(1) : null;
    state.moves++;
    state.sel = -1;
    endHint();
    const a = board.pour({ from, to, k, color, dstBase, held: src.length, uncovered: fresh ? [top, ...uncovered] : uncovered });
    SFX.pour(a.dur, dstBase / CAP, (dstBase + k) / CAP, 0.28);
    buzz('clear');
    saveNow();
    updateHud();
    advanceGuide('pour');
    return true;
  }

  function afterPour() {
    if (board.anims.length || state.complete) return;
    if (state.bottles.every((b) => !b.length || isDone(b))) { winLevel(); return; }
    if (!anyMoves()) {
      say(canHelp() ? 'NO POURS LEFT · TRY UNDO OR ADD A BOTTLE' : 'NO POURS LEFT · RESTART THE LEVEL FROM THE MENU', true, true);
    } else if (state.sel < 0 && !state.hint) say(prompt());
  }
  const undoLeft = () => (zen() ? Infinity : state.undoLeft);
  const canHelp = () => undoLeft() > 0 || state.addLeft > 0;

  function undo() {
    if (state.complete) return;
    if (!state.history.length) { say('NOTHING TO UNDO YET', true); return; }
    if (undoLeft() <= 0) return;
    board.finish();
    if (state.complete) return;
    const snap = state.history.pop(), count = state.bottles.length;
    state.bottles = snap.bottles.map((b) => b.slice());
    // An added bottle stays, even if you undo past it.
    while (state.bottles.length < count) state.bottles.push([]);
    state.moves = snap.moves;
    if (!zen()) state.undoLeft--;
    state.helped = true;
    state.sel = -1;
    state.plan = null;
    endHint();
    board.sync();
    SFX.undo();
    buzz('undo');
    saveNow();
    updateHud();
    say(prompt());
  }

  function addBottle() {
    if (state.complete || state.addLeft <= 0) return;
    state.addLeft--;
    state.helped = true;
    state.plan = null;
    state.bottles.push([]);
    endHint();
    board.added();
    SFX.place();
    buzz('clear');
    saveNow();
    updateHud();
    say(prompt());
  }

  // ---------- Hints ----------
  let hintTimer = 0, restTimer = 0;
  // The next pour on a way through. The solver sees hidden layers too, so it always knows one if there is one.
  function nextPour() {
    if (!state.plan || !state.plan.length) state.plan = shortSolve(bottleColors());
    const move = state.plan && state.plan[0];
    return move && canPour(move[0], move[1]) ? move : null;
  }
  // While it rests the button says so. `disabled` would drop the keyboard focus.
  function restHint(on) {
    $('hintBtn').classList.toggle('cooling', on);
    $('hintBtn').setAttribute('aria-disabled', String(on));
  }
  function showHint() {
    if (state.complete || board.anims.length || $('hintBtn').classList.contains('cooling')) return;
    const move = nextPour();
    if (!move) {
      say(canHelp() ? 'THIS ONE IS STUCK · TRY UNDO OR ADD A BOTTLE' : 'THIS ONE IS STUCK · RESTART THE LEVEL FROM THE MENU', true, true);
    } else {
      state.sel = -1;
      state.helped = true;
      state.hint = { from: move[0], to: move[1] };
      board.mark({ ...state.hint, labels: ['FROM', 'TO'] });
      say('POUR THE MARKED BOTTLE INTO THE OTHER');
      hintTimer = setTimeout(() => { if (state.hint) { endHint(); say(prompt()); } }, HINT_SHOW * 1000);
      buzz('hint');
      saveNow();
      updateHud();
    }
    restHint(true);
    restTimer = setTimeout(() => restHint(false), (HINT_SHOW + HINT_REST) * 1000);
  }
  function endHint() {
    clearTimeout(hintTimer);
    state.hint = null;
    if (guideStep !== 1 && guideStep !== 2) board.mark(null);
  }

  // ---------- Guided first steps ----------
  function startGuide() {
    if (state.complete) return;
    setGuide(1);
  }
  function setGuide(step) {
    const move = step < 3 ? nextPour() : null;
    if (step < 3 && !move) step = 3;
    guideStep = step;
    const [title, text] = [
      ['1 · Pick up a bottle', 'Tap the marked bottle. It lifts up, ready to pour.'],
      ['2 · Pour it', 'Now tap the other marked bottle. A color pours onto the same color, or into an empty bottle.'],
      ['3 · One color in each', 'Four layers of one color close a bottle. Sort them all. If you get stuck, try Undo, an extra bottle or the light bulb.'],
    ][step - 1];
    $('guideTitle').textContent = title;
    $('guideText').textContent = text;
    $('guideSkip').textContent = step === 3 ? 'Got it' : 'Skip';
    $('guide').hidden = false;
    board.mark(step === 1 ? { from: move[0], to: -1, labels: ['TAP', ''] } : step === 2 ? { from: -1, to: move[1], labels: ['', 'POUR HERE'] } : null);
  }
  function advanceGuide(did) {
    if (!guideStep) return;
    if (did === 'pour') { if (guideStep < 3) setGuide(3); else finishGuide(); }
    else if (guideStep < 3) {
      const move = nextPour();
      setGuide(move && state.sel === move[0] ? 2 : 1);
    }
  }
  function hideGuide() { $('guide').hidden = true; guideStep = 0; board.mark(null); }
  function finishGuide() { hideGuide(); prefs.guideSeen = true; store.set('guideSeen', true); }

  // ---------- Header, messages and the result card ----------
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  // Only presentation labels; mode IDs and save data are unchanged.
  const uiCase = (s) => s.toLowerCase().replace(/(^|·\s+)([a-z])/g, (_, prefix, letter) => prefix + letter.toUpperCase()).replace(/\butc\b/gi, 'UTC');
  function levelLabel() {
    const name = state.mode === 'daily' ? `Daily · ${dayName(state.day, true)}` : state.mode === 'practice' ? `${cap(state.tier)} ${state.level}` : `${zen() ? 'Zen' : 'Level'} ${state.level}`;
    return name + (state.spec.mystery !== 'none' ? ' · Mystery' : '');
  }
  const percent = () => Math.round((countDone() / state.spec.colors) * 100);

  function updateHud() {
    const pct = percent(), over = state.complete;
    $('barFill').style.width = pct + '%';
    $('bar').setAttribute('aria-valuenow', pct);
    $('pct').textContent = pct + '%';
    const [name, more] = levelLabel().split(' · Mystery');
    $('sub').innerHTML = name + (more === undefined ? '' : '<span class="more"> · Mystery</span>');
    // Extras from perfect levels show apart, and are spent last.
    const count = (left, extra) => { const own = Math.max(0, left - extra), more = left - own; return more ? `${own || ''}<i>+${more}</i>` : String(own); };
    const told = (left, extra) => `${left} left${Math.min(left, extra) ? `, ${Math.min(left, extra)} of them extra` : ''}`;
    $('undoCount').innerHTML = zen() ? '∞' : count(state.undoLeft, state.bank.undos);
    $('addCount').innerHTML = zen() ? String(state.addLeft) : count(state.addLeft, state.bank.bottles);
    $('undoBtn').setAttribute('aria-label', `Undo the last pour (${zen() ? 'unlimited' : told(state.undoLeft, state.bank.undos)})`);
    $('addBtn').setAttribute('aria-label', `Add an empty bottle (${told(state.addLeft, zen() ? 0 : state.bank.bottles)})`);
    $('undoBtn').disabled = over || undoLeft() <= 0 || !state.history.length;
    $('addBtn').disabled = over || state.addLeft <= 0;
    $('hintBtn').disabled = over;
    describe();
  }
  // What each bottle holds, for screen readers.
  function describe() {
    const names = palette().names;
    state.bottles.forEach((b, i) => {
      const el = $('keys').children[i];
      if (!el) return;
      const inside = !b.length ? 'empty' : isDone(b) ? `sorted, ${names[colorOf(b[0])]}` : 'from the top: ' + b.slice().reverse().map((id) => (isHidden(id) ? 'hidden' : names[colorOf(id)])).join(', ');
      el.setAttribute('aria-label', `Bottle ${i + 1}, ${inside}`);
      el.setAttribute('aria-pressed', String(state.sel === i));
      el.disabled = state.complete;
    });
  }

  let sayTimer = 0;
  // `flash` colors a message and lets it fade back to the usual prompt, unless it should `stay`.
  function say(text, flash, stay) {
    const el = $('hint');
    el.textContent = uiCase(text).replace(/ · /g, '\u00a0· ');  // never start a line with the dot
    el.classList.toggle('flash', !!flash);
    clearTimeout(sayTimer);
    if (flash && !stay) sayTimer = setTimeout(() => say(prompt()), 2600);
  }
  function prompt() {
    if (state.complete) return 'ALL SORTED';
    if (state.level === 1 && state.moves === 0 && state.mode !== 'daily') {
      return state.sel < 0 ? 'TAP A BOTTLE TO PICK IT UP' : 'NOW TAP THE SAME COLOR, OR AN EMPTY BOTTLE';
    }
    if (state.spec.mystery !== 'none' && state.moves === 0) return 'HIDDEN LAYERS SHOW THEMSELVES WHEN UNCOVERED';
    return 'POUR MATCHING COLORS · ONE COLOR PER BOTTLE';
  }

  let doneTimer = 0;
  let celebrating = false;                   // from the last pour until the result card shows
  function winLevel() {
    state.complete = true;
    celebrating = true;
    state.sel = -1;
    if (guideStep) finishGuide();
    endHint();
    store.remove(saveKey());
    // Settled now, so closing the app during the celebration still lands on the next level.
    const perfect = !state.helped, pours = `${state.moves} ${state.moves === 1 ? 'pour' : 'pours'}`;
    let eyebrow, title = 'A moment of calm', text, label = 'NEXT LEVEL', result = null, next;
    if (state.mode === 'daily') {
      for (const date of completedDates(store.get('daily.v1.completed', []))) completed.add(date);
      completed.add(state.day);
      store.set('daily.v1.completed', [...completed].sort());
      // For the app's daily leaderboard: fewest pours is best. Not ranked with an undo, a bottle or a hint.
      if (window.Cozy) window.Cozy.levelDone(0, { mode: 'daily', day: state.day, score: state.helped ? null : state.moves });
      const streak = dailyStats([...completed]).current;
      eyebrow = 'DAILY · COMPLETE';
      text = `Sorted in ${pours}. ${streak > 1 ? `That's ${streak} days in a row.` : `The next puzzle arrives at ${nextDailyTime()}.`}`;
      label = 'BACK TO MENU';
      next = () => { loadProgress(); openMenu('title'); };
    } else {
      store.set(run() + 'level', state.level + 1);
      if (state.mode === 'challenge') store.set('best', Math.max(store.get('best', 0) || 0, state.level));
      if (window.Cozy) window.Cozy.levelDone(state.level, { mode: state.mode, tier: state.tier });
      eyebrow = state.mode === 'practice' ? `${state.tier.toUpperCase()} · COMPLETE` : zen() ? 'ZEN · COMPLETE' : 'LEVEL COMPLETE';
      title = `Level ${state.level}`;
      text = `Sorted in ${pours}${perfect && !isRewarded() ? ', with no help' : ''}.`;
      if (isRewarded()) {
        result = PourRewards.settle(state.bank, state.undoLeft, state.addLeft, perfect);
        store.set(run() + 'rewards', result.next);
        text += ' ' + PourRewards.message(result);
        if (perfect) eyebrow = 'PERFECT · ' + eyebrow;
      }
      next = () => loadLevel(state.level + 1, false);
    }
    const tier = PourRewards.tier(perfect, result ? result.next.streak : 0);
    updateHud();
    say('ALL SORTED');
    const wait = calm.matches ? 300 : 600;   // the last stopper goes in first
    clearTimeout(doneTimer);
    doneTimer = setTimeout(() => {
      board.celebrate(tier);
      SFX.win();
      buzz(tier === 'calm' ? 'complete' : tier);
      doneTimer = setTimeout(() => showDone({ eyebrow, title, text, label, result, tier, next }), calm.matches ? 300 : 1500);
    }, wait);
  }

  function showDone({ eyebrow, title, text, label, result, tier, next }) {
    celebrating = false;
    $('doneEyebrow').textContent = uiCase(eyebrow);
    $('doneTitle').textContent = title;
    $('doneText').textContent = text;
    $('doneCard').dataset.tier = tier;
    // What was earned, and progress to the next extra bottle. The text says the same for screen readers.
    const row = $('doneBadges');
    row.hidden = !(result && result.perfect);
    if (!row.hidden) {
      const { STREAK } = PourRewards, { streak } = result.next, filled = streak % STREAK || STREAK;
      row.innerHTML = (result.earnedUndo ? '<span class="done-chip">+1 undo</span>' : '') + (result.earnedBottle ? '<span class="done-chip chip-undo">+1 bottle</span>' : '') +
        `<span class="done-pips">${Array.from({ length: STREAK }, (_, i) => `<i class="${i < filled ? 'on' : ''}" style="--i:${i}"></i>`).join('')}<b>${streak > 1 ? `${streak} in a row` : 'Streak'}</b></span>`;
    }
    $('nextBtn').textContent = uiCase(label);
    $('nextBtn').onclick = () => { SFX.start(); $('done').hidden = true; state.paused = false; next(); if ($('menu').hidden) cozyGate(); };
    $('done').hidden = false;
    $('nextBtn').focus({ preventScroll: true });
  }

  // ---------- Input ----------
  $('stage').addEventListener('pointerdown', (e) => {
    SFX.start();
    if (state.paused || state.complete || e.button > 0) return;
    const i = board.hit(e.clientX, e.clientY);
    if (i >= 0) tap(i);
    else if (state.sel >= 0) { state.sel = -1; board.wake(); say(prompt()); describe(); advanceGuide('tap'); }
  });
  // Keyboards and screen readers press the buttons that lie over the bottles.
  $('keys').addEventListener('click', (e) => { const i = e.target.dataset.i; if (i && !state.paused && !state.complete) { SFX.start(); tap(Number(i)); } });
  $('keys').addEventListener('keydown', (e) => {
    const i = Number(e.target.dataset.i), here = board.slots[i];
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!dir || !here) return;
    e.preventDefault();
    let to = i + dir[0];
    if (dir[1]) { const row = board.slots.map((s, k) => ({ s, k })).filter(({ s }) => s.row === here.row + dir[1]); if (row.length) to = row.reduce((a, b) => (Math.abs(b.s.x - here.x) < Math.abs(a.s.x - here.x) ? b : a)).k; }
    if ($('keys').children[to]) $('keys').children[to].focus();
  });

  const EXPLAIN_UNTIL = 5; // levels that say why a pour wasn't possible
  function tap(i) {
    const b = state.bottles[i];
    let why = '';
    const no = () => { board.bump(i); SFX.bump(); buzz('blocked'); };
    if (state.sel < 0) {
      if (!b.length || isDone(b)) { no(); return; }
      state.sel = i; SFX.select(); buzz('hint'); board.stir(i, 1.1);
    } else if (state.sel === i) {
      state.sel = -1; SFX.deselect(); board.stir(i, -0.8);
    } else if (canPour(state.sel, i)) {
      pour(state.sel, i);
    } else if (b.length && !isDone(b)) {
      const from = state.bottles[state.sel], top = (x) => colorOf(x[x.length - 1]);
      if (state.level <= EXPLAIN_UNTIL && state.mode !== 'daily') why = top(b) !== top(from) ? 'ONLY ONTO THE SAME COLOR' : 'THAT ONE IS FULL';
      state.sel = i; SFX.select(); buzz('hint'); board.stir(i, 1.1); // pick this one instead
    } else no();
    board.wake();
    if (!state.complete && !state.hint) { if (why) say(why, true); else say(prompt()); }
    describe();
    advanceGuide('tap');
  }

  // ---------- Sound ----------
  SFX.muted = store.get('muted', false) === true;
  function setMuted(m) {
    SFX.start();
    SFX.muted = m;
    store.set('muted', m);
    refreshSettings();
  }
  $('soundBtn').addEventListener('click', () => setMuted(!SFX.muted));

  // ---------- Appearance ----------
  // Dark mode follows the device setting until the player picks one.
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => prefs.theme === 'dark' || (prefs.theme === 'auto' && darkQuery.matches);
  let twilightFontRequested = false;
  function applyTheme() {
    const dark = isDark(), root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.look = prefs.look.id;
    $('themeBtn').classList.toggle('is-dark', dark);
    $('themeBtn').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    const css = getComputedStyle(root);
    document.querySelector('meta[name="theme-color"]').setAttribute('content', css.getPropertyValue('--paper').trim());
    board.setStyle({
      look: prefs.look, dark, colors: palette().colors, symbols: prefs.symbols, effects: prefs.effects, calm: calm.matches,
      ring: css.getPropertyValue('--celebrate').trim(), ink: css.getPropertyValue('--ink').trim(), paper: css.getPropertyValue('--paper').trim(),
    });
    if (state.spec) describe();
    refreshSettings();
    if (!$('menu').hidden && !$('menuHelp').hidden) drawHow(); // light or dark changed while it was open
    // Redraw canvas mystery labels once the local font is ready, including
    // when Twilight is selected after starting with another theme.
    if (prefs.look.opticalGlass && !twilightFontRequested && document.fonts && document.fonts.load) {
      twilightFontRequested = true;
      document.fonts.load('700 16px "Cozy Manrope"').then(() => {
        if (prefs.look.opticalGlass) board.wake(true);
      }).catch(() => { twilightFontRequested = false; });
    }
  }
  const setTheme = (v) => { prefs.theme = v; store.set('theme', v); applyTheme(); };
  $('themeBtn').addEventListener('click', () => setTheme(isDark() ? 'light' : 'dark'));
  darkQuery.addEventListener('change', applyTheme);
  calm.addEventListener('change', applyTheme);

  // ---------- Settings ----------
  function mark(b, on) {
    b.classList.toggle('on', on);
    b.setAttribute(b.getAttribute('role') === 'radio' ? 'aria-checked' : 'aria-pressed', String(on));
  }
  let pictured = '';
  // Themes with finished artwork: lay the board out again once it has loaded.
  // The drawn version stays if it can't.
  function drawnWithArt() {
    const { id } = prefs.look;
    PourArt.load(id).then((ok) => { if (ok && prefs.look.id === id) board.layout(); });
  }
  let previewsWithArt = false;
  function refreshSettings() {
    const dark = isDark();
    const now = {
      segTheme: prefs.theme,
      segText: document.documentElement.dataset.text === 'large' ? 'large' : 'standard',
      segSymbols: prefs.symbols ? 'on' : 'off',
      segSound: SFX.muted ? 'off' : 'on',
      segHaptics: feedback.haptics ? 'on' : 'off',
      segEffects: prefs.effects ? 'on' : 'off',
    };
    for (const [id, v] of Object.entries(now)) buttons(id).forEach((b) => mark(b, b.dataset.v === v));
    buttons('segHaptics').forEach((b) => { b.disabled = !feedback.hapticsSupported; });
    $('soundBtn').classList.toggle('muted', SFX.muted);
    $('soundBtn').setAttribute('aria-label', SFX.muted ? 'Turn sound on' : 'Turn sound off');
    buttons('lookList').forEach((b) => mark(b, b.dataset.id === prefs.look.id));
    buttons('paletteList').forEach((b) => mark(b, b.dataset.id === prefs.palette));
    // The pictures are only drawn when the pane is open and something changed.
    const id = `${dark} ${prefs.palette} ${prefs.look.id}`;
    if ($('menuSettings').hidden || pictured === id) return;
    if (!previewsWithArt) {                  // the theme pictures show every theme's artwork
      previewsWithArt = true;
      Promise.all(PourThemes.LOOKS.map((l) => PourArt.load(l.id))).then(() => { pictured = ''; refreshSettings(); });
    }
    if (!pictured.startsWith(`${dark} ${prefs.palette} `)) buttons('lookList').forEach((b) => { const look = lookById(b.dataset.id); PourArt.preview(b.querySelector('canvas'), look, dark, paletteFor(prefs.palette, look).colors); });
    pictured = id;
    buttons('paletteList').forEach((b) => b.querySelector('.palette-dots').replaceChildren(...paletteFor(b.dataset.id, prefs.look).colors.map((color) => Object.assign(document.createElement('i'), { style: `background:${color}` }))));
  }

  $('lookList').replaceChildren(...LOOKS.map((look) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'look-choice'; b.dataset.id = look.id; b.setAttribute('role', 'radio');
    b.innerHTML = `<span class="look-preview look-${look.id}" aria-hidden="true"><canvas width="390" height="228"></canvas></span><span class="look-label"><strong>${look.name}</strong><small>${look.description}</small></span>`;
    b.addEventListener('click', () => { prefs.look = look; store.set('look', look.id); applyTheme(); drawnWithArt(); });
    return b;
  }));
  $('paletteList').replaceChildren(...[{ id: MATCH, name: 'Match theme' }, ...PALETTES].map((p) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'palette'; b.dataset.id = p.id; b.setAttribute('role', 'radio');
    b.innerHTML = `<span class="palette-name">${p.name}</span><span class="palette-dots" aria-hidden="true"></span>`;
    b.addEventListener('click', () => { prefs.palette = p.id; store.set('palette', p.id); applyTheme(); });
    return b;
  }));
  // Arrow keys move within the theme and color lists, as in any radio group.
  for (const id of ['lookList', 'paletteList']) $(id).addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key], list = buttons(id);
    if (!step) return;
    e.preventDefault();
    const b = list[(list.indexOf(document.activeElement) + step + list.length) % list.length];
    b.focus(); b.click();
  });

  const choose = (id, fn) => buttons(id).forEach((b) => b.addEventListener('click', () => { fn(b.dataset.v); refreshSettings(); }));
  choose('segTheme', setTheme);
  choose('segText', (v) => {
    store.set('text', v);
    if (v === 'large') document.documentElement.dataset.text = 'large'; else delete document.documentElement.dataset.text;
  });
  choose('segSymbols', (v) => { prefs.symbols = v === 'on'; store.set('symbols', prefs.symbols); applyTheme(); });
  choose('segSound', (v) => { setMuted(v === 'off'); if (v === 'on') SFX.select(); });
  choose('segHaptics', (v) => { feedback.setHaptics(v === 'on'); store.set('haptics', v === 'on'); if (v === 'on') buzz('clear'); });
  choose('segEffects', (v) => { prefs.effects = v === 'on'; store.set('effects', prefs.effects); applyTheme(); });
  feedback.setHaptics(store.get('haptics', true) !== false);
  $('hapticsNote').textContent = !feedback.hapticsSupported ? 'Haptics are not available on this device or browser.'
    : feedback.hapticsAreTicks ? 'On iPhone, haptics are one light tap as you play (iOS 18 or later). Off when Reduce Motion is active.'
    : 'Vibration is turned off when Reduce Motion is active.';
  // iPhone haptics need the real tap to pass through a hidden switch.
  for (const el of [$('stage'), $('undoBtn'), $('addBtn'), $('hintBtn')]) feedback.tickOnTap(el);

  // ---------- Menu ----------
  const PANES = ['menuMain', 'menuStats', 'menuHelp', 'menuSettings', 'menuGames', 'menuConfirm'];
  let opener = null;                         // the menu button that opened a pane, to return to
  let confirmAction = null;
  let moveFocus = false;                     // off until the title screen shows, so launch draws no focus ring
  const inProgress = () => !state.complete && (state.moves > 0 || state.helped);

  function showPane(id) {
    const active = document.activeElement;
    if (id !== 'menuMain' && active && $('menuMain').contains(active)) opener = active;
    for (const p of PANES) $(p).hidden = p !== id;
    const pane = $(id);
    pane.scrollTop = 0;
    const target = (id === 'menuMain' && opener && !opener.hidden && opener) || pane.querySelector('[tabindex="-1"]') ||
      pane.querySelector('.menu-btn.primary:not([disabled])') || pane.querySelector('button:not([disabled]):not([hidden]), a[href]');
    if (id === 'menuMain') { opener = null; refreshMain(); }
    if (moveFocus && target) target.focus({ preventScroll: true });
    if (id === 'menuSettings') refreshSettings();
  }
  // The title screen at launch and the pause screen during play.
  function openMenu() {
    if (state.complete && !dailyDone()) return;
    if (celebrating || !$('done').hidden) return; // the result card is on its way, or here
    board.finish();
    if (celebrating || (state.complete && !dailyDone())) return; // that last pour sorted it
    state.paused = true;
    saveNow();
    // A new day's puzzle, unless you're in the middle of the last one.
    if (state.mode === 'daily' && state.day !== dailyDate() && !inProgress()) loadProgress();
    $('menu').hidden = false;
    showPane('menuMain');
  }
  let lastKey = 0;
  $('keys').addEventListener('focusin', (e) => { lastKey = Number(e.target.dataset.i) || 0; });
  function closeMenu() {
    if (dailyDone()) { showPane('menuMain'); return; }
    if (!cozyGate()) return;
    const had = $('menu').contains(document.activeElement);
    $('menu').hidden = true;
    state.paused = false;
    SFX.start();
    board.wake(true);
    // A keyboard carries on where it was on the board, once menu.js has brought the board back.
    if (had) {
      document.activeElement.blur();
      setTimeout(() => { if ($('menu').hidden && document.activeElement === document.body) ($('keys').children[lastKey] || $('keys').firstElementChild)?.focus({ preventScroll: true }); });
    }
  }
  function refreshMain() {
    const { mode } = state, over = dailyDone(), started = inProgress();
    $('mContinueLabel').textContent = over ? 'Completed' : started || (state.level > 1 && mode !== 'daily') ? 'Continue' : 'Play';
    $('mContinueSub').textContent = over ? `Next puzzle at ${nextDailyTime()}` : levelLabel() + (started && percent() ? ` · ${percent()}%` : '');
    $('mContinue').disabled = $('guideStart').disabled = over;
    $('mRestart').hidden = !started;
    $('mNew').hidden = mode === 'daily' || (state.level === 1 && !started);
    $('practicePicker').hidden = mode !== 'practice';
    $('practiceTier').value = state.tier;
    buttons('modePicker').forEach((b) => mark(b, b.dataset.mode === mode));
    $('modeDescription').textContent = {
      challenge: 'Five undos and an extra bottle per level. Finish without help to bank more.',
      zen: 'The same puzzles, with all the undos you like and two extra bottles.',
      daily: `${dayName(state.day)} · One puzzle a day, the same for everyone. Try as often as you like. The next one arrives at ${nextDailyTime()}.`,
      practice: 'Pick a difficulty. Each one saves separately and banks its own extras.',
    }[mode];
  }
  function switchMode(mode) {
    if (mode === state.mode) return;
    saveNow();
    state.mode = mode;
    store.set('mode', mode);
    loadProgress();
    refreshMain();
  }
  // The pictures in How to play: this theme's own bottles, on a shelf.
  function drawHow() {
    const { look } = prefs, dark = isDark(), { colors } = palette(), base = 212;
    for (const canvas of $('menuHelp').querySelectorAll('canvas[data-how]')) {
      const c = HowSign.on(canvas), kind = canvas.dataset.how, dpr = canvas.width / 300, bw = 66, bh = 128;
      const kit = PourArt.kit({ look, dark, colors, bw, bh, dpr, symbols: prefs.symbols });
      const full = (...list) => list.map((color, id) => ({ c: color, amt: 1, id }));
      const xs = kind === 'fill' ? [80, 220] : kind === 'tap' ? [84, 216] : [64, 150, 236];
      PourArt.shelf(c, look, dark, 300, base, 24, xs, bw, 1, dpr);
      const put = (x, layers, { up = 0, stopper = 0 } = {}) => { if (!up) kit.shadow(c, x, base, 0, undefined, 300); kit.bottle(c, x, base - bh - up, 0, layers, { stopper }); };
      if (kind === 'tap') {
        put(xs[1], full(0, 1)); put(xs[0], full(2, 0, 1), { up: 24 });
        HowSign.arrow(c, xs[0] + 8, 42, xs[1], 62, 0.3);
        HowSign.badge(c, '1', xs[0], base - 22); HowSign.badge(c, '2', xs[1], base - 22);
      } else if (kind === 'match') {
        put(xs[0], full(2, 1)); put(xs[1], full(0, 1)); put(xs[2], full(1, 2));
        HowSign.arrow(c, xs[0] + 8, 66, xs[1] - 4, 66, 0.42);
        HowSign.mark(c, true, xs[1], base - 14); HowSign.mark(c, false, xs[2], base - 14);
      } else {
        put(xs[0], full(0, 0, 0)); put(xs[1], full(0, 0, 0, 0), { stopper: 1.2 });
        HowSign.arrow(c, 122, 140, 176, 140);
      }
    }
  }
  function askConfirm(title, text, yes, action) {
    $('confirmTitle').textContent = title;
    $('confirmText').textContent = text;
    $('confirmYes').textContent = uiCase(yes);
    confirmAction = action;
    showPane('menuConfirm');
  }
  function showStats() {
    for (const date of completedDates(store.get('daily.v1.completed', []))) completed.add(date);
    const s = dailyStats([...completed]);
    const put = (id, n) => { $(id).textContent = n; };
    put('statTotal', s.total); put('statCurrent', s.current); put('statLongest', s.longest);
    put('statChallenge', Math.max(store.get('best', 0) || 0, reached('') - 1));
    put('statZen', reached('zen.v1.') - 1);
    const tiers = TIERS.map((t) => run('practice', t));
    put('statPractice', tiers.reduce((n, p) => n + reached(p) - 1, 0));
    put('statPerfect', Math.max(...['', ...tiers].map((p) => PourRewards.parse(store.get(p + 'rewards', null)).best)));
    $('dailyCalendar').replaceChildren(...s.calendar.map((day) => {
      const cell = document.createElement('span');
      cell.className = 'calendar-day' + (day.complete ? ' complete' : '') + (day.today ? ' today' : '');
      cell.textContent = day.date.slice(8);
      cell.title = `${dayName(day.date)} · ${day.complete ? 'Solved' : 'Not solved'}`;
      cell.setAttribute('aria-label', cell.title + (day.today ? ' · Today' : ''));
      cell.setAttribute('role', 'listitem');
      return cell;
    }));
    showPane('menuStats');
  }

  const click = (id, fn) => $(id).addEventListener('click', fn);
  click('pauseBtn', openMenu);
  click('mContinue', () => {
    if (dailyDone()) return;
    closeMenu();
    if (!prefs.guideSeen && (state.mode === 'challenge' || zen()) && state.level === 1 && !inProgress()) startGuide();
  });
  click('mRestart', () => askConfirm(state.mode === 'daily' ? "Restart today's puzzle?" : `Restart level ${state.level}?`, 'Your pours on this level will be cleared.', 'RESTART', () => { loadLevel(state.level, false); closeMenu(); }));
  click('mNew', () => {
    const name = state.mode === 'practice' ? `${cap(state.tier)} Practice` : cap(state.mode);
    askConfirm(`Start ${name} over from level 1?`, `Only your ${name} progress will be reset.`, 'START OVER', () => { loadLevel(1, false); closeMenu(); });
  });
  click('mStats', showStats);
  click('mHelp', () => { showPane('menuHelp'); drawHow(); });
  click('mSettings', () => showPane('menuSettings'));
  click('mGames', () => showPane('menuGames'));
  click('confirmYes', () => { const f = confirmAction; confirmAction = null; if (f) f(); });
  click('guideStart', () => { closeMenu(); startGuide(); });
  click('guideSkip', finishGuide);
  click('hintBtn', () => { SFX.start(); if (!state.paused) showHint(); });
  click('undoBtn', () => { SFX.start(); if (!state.paused) undo(); });
  click('addBtn', () => { SFX.start(); if (!state.paused) addBottle(); });
  $('menu').querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => showPane('menuMain')));
  buttons('modePicker').forEach((b) => b.addEventListener('click', () => switchMode(b.dataset.mode)));
  $('practiceTier').addEventListener('change', (e) => {
    const tier = pick(e.target.value, TIERS, state.tier);
    if (tier === state.tier) return;
    saveNow();
    state.tier = tier;
    store.set('practice.difficulty', tier);
    loadProgress();
    refreshMain();
  });

  document.addEventListener('keydown', (e) => {
    if (!$('done').hidden || !$('installSheet').hidden) return;
    const open = !$('menu').hidden;
    if (e.key === 'Escape') { if (!open) openMenu(); else if ($('menuMain').hidden) showPane('menuMain'); else closeMenu(); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!state.paused) undo(); }
  });

  // ---------- Boot ----------
  applyTheme();
  loadProgress();
  openMenu();
  moveFocus = true;
  new ResizeObserver(() => board.layout()).observe($('stage'));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => applyTheme());
  drawnWithArt();

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { board.wake(true); return; }
    saveNow();
    if (!state.complete && $('menu').hidden) openMenu(); // come back to a paused game
  });
  window.addEventListener('pagehide', saveNow);
  // Refresh a daily menu left open across midnight, without interrupting play.
  setInterval(() => {
    if (state.mode === 'daily' && !$('menu').hidden && !$('menuMain').hidden && state.day !== dailyDate() && !inProgress()) { loadProgress(); refreshMain(); }
  }, 15000);

  // For testing from the console.
  window.pour = { state, prefs, board, loadLevel, pour, undo, addBottle, showHint, openMenu, closeMenu, nextPour };
})();
