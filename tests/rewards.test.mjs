import test from 'node:test';
import assert from 'node:assert/strict';
import R from '../rewards.js';

const empty = R.parse(null);

test('each perfect level banks an undo, up to two', () => {
  let bank = empty;
  const undos = [];
  for (let i = 0; i < 4; i++) { bank = R.settle(bank, R.UNDOS + bank.undos, R.BOTTLES + bank.bottles, true).next; undos.push(bank.undos); }
  assert.deepEqual(undos, [1, 2, 2, 2]);
  assert.equal(bank.streak, 4);
});

test('every third perfect in a row banks a bottle', () => {
  let bank = empty;
  const earned = [];
  for (let i = 0; i < 6; i++) {
    const r = R.settle(bank, R.UNDOS + bank.undos, R.BOTTLES + bank.bottles, true);
    earned.push(r.earnedBottle); bank = r.next;
  }
  assert.deepEqual(earned, [false, false, true, false, false, false]); // the sixth finds the bank already full
  assert.equal(bank.bottles, 1);
});

test('another finish ends the run but keeps what is unspent', () => {
  const bank = { undos: 2, bottles: 1, streak: 4, best: 4 };
  assert.deepEqual(R.settle(bank, 4, 1, false).next, { undos: 2, bottles: 1, streak: 0, best: 4 });  // used three of the level's own
  assert.deepEqual(R.settle(bank, 1, 0, false).next, { undos: 1, bottles: 0, streak: 0, best: 4 });  // dipped into the bank
});

test('broken saves read as an empty bank', () => {
  for (const v of [undefined, null, 'x', [], { undos: -3, bottles: 'a', streak: 1.5 }]) assert.deepEqual(R.parse(v), { undos: 0, bottles: 0, streak: 0, best: 0 });
  assert.deepEqual(R.parse({ undos: 99, bottles: 9, streak: 5 }), { undos: 2, bottles: 1, streak: 5, best: 5 });
});

test('celebration grows with the run', () => {
  assert.deepEqual([R.tier(false, 0), R.tier(true, 1), R.tier(true, 3)], ['calm', 'perfect', 'streak']);
});
