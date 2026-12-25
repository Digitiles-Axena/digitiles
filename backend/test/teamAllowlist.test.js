const { test } = require('node:test');
const assert = require('node:assert');
const { isTeamEmail } = require('../src/services/teamAllowlist');

test('allowlisted team emails may register', () => {
  for (const e of ['islamtanzim2000@gmail.com','joyetamondal958@gmail.com','md.zunayed02@gmail.com','shahidhossainlekhon99@gmail.com','shahidlekhon06@gmail.com','syed.mostafa.ashef@g.bracu.ac.bd'])
    assert.strictEqual(isTeamEmail(e), true, e);
  assert.strictEqual(isTeamEmail(' JoyetaMondal958@Gmail.com '), true);
});
test('everyone else is blocked', () => {
  for (const e of ['random@gmail.com','customer@digitiles.equisaas-bd.com','',null,undefined])
    assert.strictEqual(isTeamEmail(e), false, String(e));
});
