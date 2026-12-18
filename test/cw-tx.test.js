'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CwTxController, cleanCwText, cwSeconds } = require('../lib/cw-tx');

test('nettoyage du texte CW et estimation PARIS', () => {
  const r = cleanCwText('  cq de f1fqn  ');
  assert.equal(r.text, 'CQ DE F1FQN');
  assert.ok(cwSeconds('E', 20) > 0.05 && cwSeconds('E', 20) < 0.1);
  assert.ok(cwSeconds('TEST', 20) > cwSeconds('E', 20));
});

test('émission CW : réglages appliqués puis restaurés', async () => {
  let tx = false;
  let tCalls = 0;
  const rig = {
    connected: true,
    powered: true,
    radio: { mode: 'CW' },
    caps: { functions: ['SEND_MORSE', 'SBKIN'] },
    levels: { KEYSPD: 25 },
    funcs: { SBKIN: 0 },
    emitted: [],
    emit(event, value) { this.emitted.push([event, value]); },
    async getLevel() { return 25; },
    async getFunc() { return 0; },
    async setLevel(name, value) { this.levels[name] = value; return { ok: true }; },
    async setFunc(name, value) { this.funcs[name] = value; return { ok: true }; },
    async setPtt(value) { tx = !!value; return { ok: true }; },
    async request(cmd) {
      if (cmd.startsWith('b ')) { tx = true; return { ok: true, lines: ['RPRT 0'] }; }
      if (cmd === 't') {
        tCalls += 1;
        if (tCalls > 1) tx = false;
        return { ok: true, lines: [tx ? '1' : '0'] };
      }
      return { ok: true, lines: ['RPRT 0'] };
    },
  };
  const ctl = new CwTxController(rig);
  const res = await ctl.send('E', 20);
  assert.equal(res.ok, true);
  assert.equal(rig.levels.KEYSPD, 20);
  assert.equal(rig.funcs.SBKIN, 1);
  await new Promise((r) => setTimeout(r, 900));
  assert.equal(ctl.status().active, false);
  assert.equal(rig.levels.KEYSPD, 25);
  assert.equal(rig.funcs.SBKIN, 0);
});
