'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ICOM_MODELS, ICOM_CIV_BY_MODEL, defaultCivForModel } = require('../lib/icom-models');

// Adresses usine reprises de la table icom_addr_list de Hamlib.
const EXPECTED = new Map([
  [3056, 0x6a],
  [3061, 0x76],
  [3062, 0x74],
  [3063, 0x7a],
  [3067, 0x80],
  [3070, 0x88],
  [3073, 0x94],
  [3075, 0x8e],
  [3078, 0x98],
  [3081, 0xa2],
  [3085, 0xa4],
  [3094, 0xb6],
]);

test('chaque modèle Icom a son adresse CI-V usine', () => {
  assert.equal(ICOM_MODELS.length, EXPECTED.size);
  for (const model of ICOM_MODELS) {
    assert.equal(model.civ, EXPECTED.get(model.id), `${model.name} (${model.id})`);
    assert.equal(ICOM_CIV_BY_MODEL.get(model.id), model.civ);
  }
});

test('l’IC-7850/7851 est à 8Eh et non à l’adresse de l’IC-7300', () => {
  assert.equal(defaultCivForModel(3075), 0x8e);
  assert.equal(defaultCivForModel(3073), 0x94);
});

test('un modèle inconnu retombe sur 94h', () => {
  assert.equal(defaultCivForModel(9999), 0x94);
  assert.equal(defaultCivForModel(undefined), 0x94);
});
