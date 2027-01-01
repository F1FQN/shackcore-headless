'use strict';

// Adresses CI-V par défaut des modèles Icom supportés. Elles reprennent la
// table icom_addr_list de Hamlib (icom.c) : l'IC-7300 est à 94h, mais ce
// n'est pas le cas des autres modèles. Le modèle 3075 couvre à la fois
// l'IC-7850 et l'IC-7851 (adresse usine 8Eh).
const ICOM_MODELS = Object.freeze([
  Object.freeze({ id: 3056, name: 'IC-7800', civ: 0x6a }),
  Object.freeze({ id: 3061, name: 'IC-7200', civ: 0x76 }),
  Object.freeze({ id: 3062, name: 'IC-7700', civ: 0x74 }),
  Object.freeze({ id: 3063, name: 'IC-7600', civ: 0x7a }),
  Object.freeze({ id: 3067, name: 'IC-7410', civ: 0x80 }),
  Object.freeze({ id: 3070, name: 'IC-7100', civ: 0x88 }),
  Object.freeze({ id: 3073, name: 'IC-7300', civ: 0x94 }),
  Object.freeze({ id: 3075, name: 'IC-7850/7851', civ: 0x8e }),
  Object.freeze({ id: 3078, name: 'IC-7610', civ: 0x98 }),
  Object.freeze({ id: 3081, name: 'IC-9700', civ: 0xa2 }),
  Object.freeze({ id: 3085, name: 'IC-705', civ: 0xa4 }),
  Object.freeze({ id: 3094, name: 'IC-7300 MK2', civ: 0xb6 }),
]);

const ICOM_CIV_BY_MODEL = new Map(ICOM_MODELS.map((m) => [m.id, m.civ]));

function defaultCivForModel(model) {
  return ICOM_CIV_BY_MODEL.get(Number(model)) || 0x94;
}

module.exports = { ICOM_MODELS, ICOM_CIV_BY_MODEL, defaultCivForModel };
