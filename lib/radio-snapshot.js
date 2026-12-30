'use strict';

let applyChain = Promise.resolve();

async function applyRadioSnapshotNow(manager, snap) {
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
  // Les champs optionnels sont absents des anciens snapshots propriétaires.
  if (Number.isFinite(Number(snap.preamp))) await cmd('setLevel', { name: 'PREAMP', value: Number(snap.preamp) });
  if (Number.isFinite(Number(snap.att))) await cmd('setLevel', { name: 'ATT', value: Number(snap.att) });
  if (Number.isFinite(Number(snap.nbLevel))) await cmd('setLevel', { name: 'NB', value: Number(snap.nbLevel) });
  if (Number.isFinite(Number(snap.nrLevel))) await cmd('setLevel', { name: 'NR', value: Number(snap.nrLevel) });
  if (Number.isFinite(Number(snap.pbtIn))) await cmd('setLevel', { name: 'PBT_IN', value: Number(snap.pbtIn) });
  if (Number.isFinite(Number(snap.pbtOut))) await cmd('setLevel', { name: 'PBT_OUT', value: Number(snap.pbtOut) });
  if (Number.isFinite(Number(snap.notchFreq))) await cmd('setLevel', { name: 'NOTCHF_RAW', value: Number(snap.notchFreq) });
  for (const name of ['NB', 'NR', 'ANF', 'MN']) {
    const key = name.toLowerCase();
    if (typeof snap[key] === 'boolean') await cmd('setFunc', { name, value: snap[key] });
  }
  if (Number.isFinite(Number(snap.agc)) && [0, 2, 5, 3].includes(Number(snap.agc))) {
    await cmd('setAgc', { value: Number(snap.agc) });
  }
  if (Number.isFinite(Number(snap.tuneStep))) await cmd('setTuneStep', { value: Number(snap.tuneStep) });
  if (snap.meterMode) await cmd('meterMode', { value: snap.meterMode });
  return true;
}

// Les restaurations peuvent se chevaucher (retour SWL puis reconnexion du
// propriétaire). On les sérialise pour que le dernier état demandé gagne.
function applyRadioSnapshot(manager, snap) {
  const run = applyChain.then(() => applyRadioSnapshotNow(manager, snap));
  applyChain = run.catch(() => false);
  return run;
}

function captureRadioSnapshot(manager) {
  try {
    const S = manager.getState();
    const r = S?.radio;
    if (!r) return null;
    const L = S?.levels || {};
    const num = (value, fallback) => {
      const n = Number(value);
      return Number.isFinite(n) ? n : fallback;
    };
    return {
      freqA: Number(r.freqA),
      freqB: Number(r.freqB),
      mode: String(r.mode || 'USB'),
      filter: Number(r.filter) || 1,
      width: Number(r.width) || 2400,
      vfo: r.vfo === 'B' ? 'B' : 'A',
      txVfo: r.txVfo === 'A' ? 'A' : 'B',
      rit: Number(r.rit) || 0,
      ritOn: r.ritOn === true,
      xit: Number(r.xit) || 0,
      xitOn: r.xitOn === true,
      split: r.split === true,
      af: Number(r.af),
      rf: Number(r.rf),
      sql: Number(r.sql),
      power: Number(r.power),
      micGain: Number(r.micGain),
      preamp: num(r.preamp, 0),
      att: num(r.att, 0),
      agc: num(L.AGC, null),
      nb: r.nb === true,
      nr: r.nr === true,
      anf: r.anf === true,
      mn: r.mn === true,
      nbLevel: num(L.NB, r.nbLevel),
      nrLevel: num(L.NR, r.nrLevel),
      notchFreq: num(r.notchFreq, L.NOTCHF_RAW),
      pbtIn: num(L.PBT_IN, 0.5),
      pbtOut: num(L.PBT_OUT, 0.5),
      tuneStep: Number(r.tuneStep) || 100,
      meterMode: String(r.meterMode || 'S').slice(0, 8),
      savedAt: Date.now(),
    };
  } catch (_) {
    return null;
  }
}

module.exports = { applyRadioSnapshot, captureRadioSnapshot };
