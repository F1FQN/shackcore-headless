'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { buildSwlStartSnapshot, buildSwlReturnSnapshot } = require('../lib/swl-return');
const { applyRadioSnapshot } = require('../lib/radio-snapshot');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

function functionSource(name) {
  const start = server.indexOf(`async function ${name}(`);
  assert.ok(start >= 0, `${name} introuvable`);
  let paren = 0;
  let body = -1;
  for (let i = server.indexOf('(', start); i < server.length; i++) {
    if (server[i] === '(') paren += 1;
    else if (server[i] === ')') {
      paren -= 1;
      if (paren === 0) { body = server.indexOf('{', i); break; }
    }
  }
  let depth = 0;
  for (let i = body; i < server.length; i++) {
    if (server[i] === '{') depth += 1;
    else if (server[i] === '}') {
      depth -= 1;
      if (depth === 0) return server.slice(start, i + 1);
    }
  }
  throw new Error(`${name} incomplet`);
}

test('SWL : le snapshot d’ouverture force le profil d’écoute et l’AF à zéro', () => {
  const owner = {
    freqA: 14_074_000, freqB: 7_074_000, vfo: 'B', mode: 'USB', filter: 2,
    width: 1800, af: 0.25, rf: 0.62, sql: 0.1, power: 0.4, micGain: 0.3,
    preamp: 1, att: 20, nb: true, nr: true, anf: true, mn: true,
    tuneStep: 100, meterMode: 'S',
  };
  const before = JSON.stringify(owner);
  const snap = buildSwlStartSnapshot(owner);
  assert.equal(snap.freqA, 7_100_000);
  assert.equal(snap.vfo, 'A');
  assert.equal(snap.mode, 'LSB');
  assert.equal(snap.filter, 1);
  assert.equal(snap.preamp, 0);
  assert.equal(snap.att, 0);
  assert.equal(snap.af, 0);
  assert.equal(snap.nb, false);
  assert.equal(snap.nr, false);
  assert.equal(JSON.stringify(owner), before, 'le snapshot propriétaire ne doit pas être modifié');
  assert.equal(buildSwlReturnSnapshot(owner).af, 0.25, 'le retour de fin de session conserve l’AF propriétaire');
});

test('SWL : l’ouverture applique réellement les réglages par défaut sans écraser le propriétaire', async () => {
  const source = functionSource('startGuestSession');
  const ownerState = {
    freqA: 14_074_000, freqB: 7_074_000, mode: 'USB', filter: 2, width: 1800,
    af: 0.25, rf: 0.62, sql: 0.1, power: 0.4, micGain: 0.3, preamp: 1, att: 20,
    nb: true, nr: true, anf: true, mn: true, tuneStep: 100, meterMode: 'S',
  };
  const authState = {
    ownerState, startupState: null, guestActive: false, guestCooldownUntil: 0,
    ownerRestorePending: false,
  };
  let applied = null;
  let saved = 0;
  let ensured = 0;
  let timer = null;
  const factory = new Function(
    'ensureStartupSnapshot', 'makeSession', 'clientIp', 'authState', 'GUEST_MAX_MS',
    'clearTimer', 'setTimeout', 'armGuestPresence', 'GUEST_CONNECT_GRACE_MS',
    'buildSwlStartSnapshot', 'applyRadioSnapshot', 'manager', 'appendConnectionLog', 'saveAuthState',
    `
    let guestSession = null;
    let guestExpiryTimer = null;
    let pendingRestoreSnapshot = null;
    ${source}
    return {
      start: startGuestSession,
      authState,
      guest: () => guestSession,
      pending: () => pendingRestoreSnapshot,
      expiryTimer: () => guestExpiryTimer,
    };
    `,
  )(
    () => { ensured += 1; },
    (role, origin, tabId, ip) => ({ role, origin, tabId, ip, token: 'test-token' }),
    () => '192.0.2.1',
    authState,
    15 * 60 * 1000,
    () => {},
    () => { timer = { id: 1 }; return timer; },
    () => {},
    15000,
    buildSwlStartSnapshot,
    async (_manager, snap) => { applied = snap; return true; },
    { getState: () => ({ server: { connected: true } }) },
    () => {},
    () => { saved += 1; },
  );

  const session = await factory.start({ socket: { remoteAddress: '192.0.2.1' } }, 'remote-1');
  assert.equal(session.role, 'guest');
  assert.equal(ensured, 1);
  assert.equal(saved, 1);
  assert.equal(factory.authState.guestActive, true);
  assert.equal(factory.authState.ownerRestorePending, true);
  assert.equal(factory.guest()?.token, 'test-token');
  assert.equal(factory.expiryTimer(), timer);
  assert.equal(factory.pending(), null);
  assert.ok(applied, 'le snapshot SWL doit être appliqué');
  assert.equal(applied.freqA, 7_100_000);
  assert.equal(applied.mode, 'LSB');
  assert.equal(applied.filter, 1);
  assert.equal(applied.af, 0);
  // Le propriétaire doit retrouver son contexte intact après le SWL.
  assert.equal(authState.ownerState, ownerState);
  assert.equal(authState.ownerState.freqA, 14_074_000);
  assert.equal(authState.ownerState.af, 0.25);
  assert.equal(authState.ownerState.preamp, 1);
});


test('SWL : le snapshot d’ouverture applique bien 7.100 MHz LSB FIL1 et AF 0 au poste', async () => {
  const calls = [];
  const manager = {
    getState: () => ({ server: { connected: true } }),
    command: async (action, payload) => {
      calls.push({ action, payload });
      return { ok: true };
    },
  };
  await applyRadioSnapshot(manager, buildSwlStartSnapshot({ freqA: 14_074_000, mode: 'USB', filter: 2, af: 0.25, rf: 0.62, preamp: 1 }));
  const has = (action, predicate = () => true) => calls.some((c) => c.action === action && predicate(c.payload));
  assert.ok(has('setFreq', (p) => p.value === 7_100_000 && p.autoSideband === false));
  assert.ok(has('setMode', (p) => p.value === 'LSB' && p.width === 2400));
  assert.ok(has('setFilter', (p) => p.value === 1));
  assert.ok(has('setLevel', (p) => p.name === 'AF' && p.value === 0));
  assert.ok(has('setLevel', (p) => p.name === 'PREAMP' && p.value === 0));
  assert.ok(has('setLevel', (p) => p.name === 'ATT' && p.value === 0));
  for (const name of ['NB', 'NR', 'ANF', 'MN']) {
    assert.ok(has('setFunc', (p) => p.name === name && p.value === false), `${name} doit être coupé`);
  }
});
