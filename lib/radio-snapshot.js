'use strict';

// Applique un snapshot de réglages au poste. Le snapshot peut être celui du
// propriétaire ou le profil de retour SWL, qui ajoute les champs de réception
// (préampli, atténuateur, DSP, PBT, notch).
async function applyRadioSnapshot(manager, snap) {
  if (!snap) return false;
  let connected = false;
  try { connected = manager.getState()?.server?.connected === true; } catch (_) {}
  if (!connected) return false;
  const cmd = async (action, payload) => {
    try {
      const res = await manager.command(action, payload);
      return res?.ok !== false;
    } catch (_) {
      return false;
    }
  };
  const freqA = Number(snap.freqA);
  const freqB = Number(snap.freqB);
  // RIT/XIT avant les fréquences : le pas de 10 Hz est autorisé pour la
  // restauration si l'un des deux était actif.
  if (Number.isFinite(Number(snap.rit))) await cmd('setRit', { value: Number(snap.rit) });
  await cmd('setFunc', { name: 'RIT', value: snap.ritOn === true });
  if (Number.isFinite(Number(snap.xit))) await cmd('setXit', { value: Number(snap.xit) });
  await cmd('setFunc', { name: 'XIT', value: snap.xitOn === true });
  if (Number.isFinite(freqA)) {
    await cmd('setVfo', { value: 'A' });
    await cmd('setFreq', { value: freqA, autoSideband: false });
  }
  if (Number.isFinite(freqB)) {
    await cmd('setVfo', { value: 'B' });
    await cmd('setFreq', { value: freqB, autoSideband: false });
  }
  await cmd('setVfo', { value: snap.vfo === 'B' ? 'B' : 'A' });
  if (snap.mode) await cmd('setMode', { value: snap.mode, width: snap.width });
  if (Number.isFinite(Number(snap.filter))) await cmd('setFilter', { value: Number(snap.filter) });
  if (Number.isFinite(Number(snap.width))) await cmd('setWidth', { value: Number(snap.width) });
  await cmd('setSplit', { value: snap.split === true });
  // Sur IC-7300, la commande de split peut laisser le VFO d'émission actif
  // (ex. « S 0 VFOB »). On resélectionne donc le VFO demandé après le split.
  await cmd('setVfo', { value: snap.vfo === 'B' ? 'B' : 'A' });
  const levels = [
    ['AF', snap.af], ['RF', snap.rf], ['SQL', snap.sql],
    ['RFPOWER', snap.power], ['MICGAIN', snap.micGain],
  ];
  for (const [name, value] of levels) {
    if (Number.isFinite(Number(value))) await cmd('setLevel', { name, value: Number(value) });
  }
  // Champs présents uniquement dans les profils de retour SWL (ou dans de
  // futurs snapshots enrichis). On ne les envoie pas pour un snapshot
  // propriétaire historique qui ne les contient pas.
  if (Number.isFinite(Number(snap.preamp))) await cmd('setLevel', { name: 'PREAMP', value: Number(snap.preamp) });
  if (Number.isFinite(Number(snap.att))) await cmd('setLevel', { name: 'ATT', value: Number(snap.att) });
  if (Number.isFinite(Number(snap.pbtIn))) await cmd('setLevel', { name: 'PBT_IN', value: Number(snap.pbtIn) });
  if (Number.isFinite(Number(snap.pbtOut))) await cmd('setLevel', { name: 'PBT_OUT', value: Number(snap.pbtOut) });
  if (Number.isFinite(Number(snap.notchFreq))) await cmd('setLevel', { name: 'NOTCHF_RAW', value: Number(snap.notchFreq) });
  for (const name of ['NB', 'NR', 'ANF', 'MN', 'APF']) {
    const key = name.toLowerCase();
    if (typeof snap[key] === 'boolean') await cmd('setFunc', { name, value: snap[key] });
  }
  if (Number.isFinite(Number(snap.tuneStep))) await cmd('setTuneStep', { value: Number(snap.tuneStep) });
  if (snap.meterMode) await cmd('meterMode', { value: snap.meterMode });
  return true;
}

module.exports = { applyRadioSnapshot };
