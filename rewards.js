/* Rewards for clean play, in Challenge and each Practice difficulty.
 *
 * A perfect level (no undo, no added bottle, no hint) banks one extra undo for
 * the next level. Every third perfect level in a row also banks an extra bottle.
 * Any other finish ends the run of perfects, but keeps what's banked and unspent.
 * A level's own undos and bottle are always used before the banked ones.
 */
(function (root) {
  'use strict';
  const UNDOS = 5;               // undos per level
  const BOTTLES = 1;             // extra empty bottles per level
  const MAX_BANKED_UNDOS = 2;
  const MAX_BANKED_BOTTLES = 1;
  const STREAK = 3;              // perfect levels in a row for an extra bottle

  const whole = (v, max = Number.MAX_SAFE_INTEGER) => (Number.isInteger(v) && v > 0 ? Math.min(v, max) : 0);

  // Reads a saved bank, whatever state it's in.
  function parse(v) {
    v = v && typeof v === 'object' ? v : {};
    const streak = whole(v.streak);
    return {
      undos: whole(v.undos, MAX_BANKED_UNDOS),
      bottles: whole(v.bottles, MAX_BANKED_BOTTLES),
      streak,
      best: Math.max(streak, whole(v.best)),
    };
  }

  // Settles a finished level: the bank before it, what was left over, and whether it was perfect.
  function settle(bank, undoLeft, bottlesLeft, perfect) {
    const undos = Math.min(bank.undos, undoLeft), bottles = Math.min(bank.bottles, bottlesLeft);
    const streak = perfect ? bank.streak + 1 : 0;
    const next = {
      undos: Math.min(MAX_BANKED_UNDOS, undos + (perfect ? 1 : 0)),
      bottles: Math.min(MAX_BANKED_BOTTLES, bottles + (perfect && streak % STREAK === 0 ? 1 : 0)),
      streak,
      best: Math.max(bank.best, streak),
    };
    return { next, perfect, earnedUndo: next.undos > undos, earnedBottle: next.bottles > bottles };
  }

  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // One friendly line for the result card.
  function message({ next, perfect, earnedUndo, earnedBottle }) {
    if (!perfect) {
      const kept = [next.undos && count(next.undos, 'extra undo'), next.bottles && count(next.bottles, 'extra bottle')].filter(Boolean);
      return kept.length ? `Still saved for you: ${kept.join(' and ')}.` : 'Finish with no undo, bottle or hint to bank an extra undo.';
    }
    const row = next.streak > 1 ? `${next.streak} in a row. ` : '';
    const got = earnedUndo ? 'One more undo for the next level.' : 'Your extra undos are full.';
    return `Perfect! ${row}${got}${earnedBottle ? ' And an extra bottle, too.' : ''}`;
  }

  const tier = (perfect, streak) => (!perfect ? 'calm' : streak >= STREAK ? 'streak' : 'perfect');

  const api = { UNDOS, BOTTLES, MAX_BANKED_UNDOS, MAX_BANKED_BOTTLES, STREAK, parse, settle, message, tier };
  root.PourRewards = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
