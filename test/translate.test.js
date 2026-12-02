// Run with: npm test  (plain Node, no Electron needed)
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');

// translate.js requires electron; a stub is enough for the name-protection helpers.
const load = Module._load;
Module._load = function (req, ...rest) { return req === 'electron' ? { app: {}, net: {} } : load.call(this, req, ...rest); };
const { _test: { protect, setNames, nameRanges } } = require('../translate');
Module._load = load;

test('a client name in the names list is never translated (Amigo Food)', () => {
  setNames(['Amigo Food']);
  assert.deepStrictEqual(nameRanges('Amigo Food'), [[0, 10]]);
  assert.deepStrictEqual(protect('Amigo Food'), { whole: true });
  const p = protect('Quote sent to Amigo Food yesterday');
  assert.ok(p.html.includes('<span translate="no">Amigo Food</span>'), p.html);
});

test('names list match also works next to brackets and Ltd', () => {
  setNames(['Amigo Food', 'Amigo Food Ltd']);
  assert.deepStrictEqual(protect('Amigo Food Ltd'), { whole: true });
  assert.ok(protect('Call Amigo Food (John) about the van').html.includes('<span translate="no">Amigo Food</span>'));
});

test('Title Case labels not in the names list are still translated', () => {
  setNames([]);
  assert.ok(protect('New Enquiries').html !== undefined);
});
