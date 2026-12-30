'use strict';

// État de réception appliqué à la fin de chaque session SWL et au début de
// la suivante (voir buildSwlStartSnapshot), pour ne jamais hériter des
// réglages laissés par le propriétaire ou par un SWL précédent.
// On repart d'un réglage d'écoute simple et prévisible, même si le visiteur
// SWL a changé de fréquence, de mode, de filtre ou de DSP de réception.
const SWL_RETURN_DEFAULTS = Object.freeze({
  freqA: 7_100_000,
  vfo: 'A',
  mode: 'LSB',
  filter: 1,
  width: 2400,
  preamp: 0,
  att: 0,
  nb: false,
  nr: false,
  anf: false,
  mn: false,
  notchFreq: 0,
  pbtIn: 0.5,
  pbtOut: 0.5,
});

const FALLBACK_OWNER_SETTINGS = Object.freeze({
  af: 0.42,
  rf: 0.78,
  sql: 0.08,
  power: 0.5,
  micGain: 0.35,
  tuneStep: 100,
  meterMode: 'S',
});

/**
 * Construit l'état complet à appliquer après une session SWL.
 *
 * Les réglages d'écoute du propriétaire qui ne font pas partie du profil de
 * retour (AF, RF, SQL, puissance, gain micro, pas, bargraphe) sont conservés
 * lorsqu'ils existent ; sinon les valeurs par défaut prennent le relais.
 * Les VFO, le mode, le filtre et les DSP de réception sont toujours réarmés.
 */
function buildSwlReturnSnapshot(baseSnapshot) {
  const base = baseSnapshot && typeof baseSnapshot === 'object' ? baseSnapshot : {};
  return {
    ...FALLBACK_OWNER_SETTINGS,
    ...base,
    ...SWL_RETURN_DEFAULTS,
    savedAt: Date.now(),
  };
}

/**
 * État appliqué à l'ouverture d'une session SWL.
 *
 * Le SWL est un profil d'écoute : il démarre toujours sur le même profil que
 * le retour de fin de session, avec l'AF du transceiver à zéro. Le snapshot
 * propriétaire n'est pas modifié et reste disponible pour sa reconnexion.
 */
function buildSwlStartSnapshot(baseSnapshot) {
  return { ...buildSwlReturnSnapshot(baseSnapshot), af: 0 };
}

module.exports = {
  SWL_RETURN_DEFAULTS, FALLBACK_OWNER_SETTINGS,
  buildSwlReturnSnapshot, buildSwlStartSnapshot,
};
