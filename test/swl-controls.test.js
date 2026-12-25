'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');

test('SWL : le bloc FILTRES & AMP reste actif', () => {
  // Les boutons de réception du bloc ne doivent plus être neutralisés.
  for (const id of ['fnFilter', 'fnPreamp', 'fnAtt', 'fnPbt', 'fnNb', 'fnNr', 'fnNotch', 'fnAgc']) {
    assert.doesNotMatch(app, new RegExp(`disableGuestSelector\\([^\\n]*#${id}`), `${id} ne doit pas être désactivé`);
  }
  // Les réglages de réception correspondants dans l'onglet RX sont réactivés
  // après la désactivation générique des panneaux de configuration.
  assert.match(app, /'rxAgc', 'rxPreamp', 'rxAtt', 'rxRf', 'rxSql', 'rxPbtIn', 'rxPbtOut'/);
  assert.match(app, /\[data-panel="rx"\] \.chip\[data-func\]/);
  // L'émission reste bien neutralisée.
  assert.match(app, /disableGuestSelector\('#fnComp, #scanKey, #lockKey'\)/);
  assert.match(app, /disableGuestSelector\('#potAf, #potPower, #potMic, #txPower, #txUsbAf/);
});
