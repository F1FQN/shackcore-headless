'use strict';

/**
 * Analyse de la sortie `rigctl -m <modele> -u` (Hamlib >= 4.5).
 * On en extrait les modes, fonctions et niveaux réellement supportés
 * par le poste, afin de construire l'interface "expert" sans coder
 * en dur les capacités d'un IC-7300.
 */

function number(value) {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function parseCaps(text) {
  const caps = {
    modelId: null,
    modelName: '',
    mfgName: '',
    hamlibVersion: '',
    modes: [],
    vfos: [],
    functions: [],
    levels: [],
    preamp: [],
    attenuator: [],
    agcLevels: [],
    maxRit: 0,
    maxXit: 0,
    raw: text,
  };
  if (!text || typeof text !== 'string') return caps;

  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    let m;
    if ((m = line.match(/^Caps dump for model:\s*(\d+)/))) caps.modelId = Number(m[1]);
    else if ((m = line.match(/^Model name:\s*(.+)$/))) caps.modelName = m[1].trim();
    else if ((m = line.match(/^Mfg name:\s*(.+)$/))) caps.mfgName = m[1].trim();
    else if ((m = line.match(/^Hamlib version:\s*(.+)$/))) caps.hamlibVersion = m[1].trim();
    else if ((m = line.match(/^Max RIT:\s*([-0-9.]+)kHz\/\+?([-0-9.]+)kHz/))) {
      caps.maxRit = Math.max(Math.abs(number(m[1])), Math.abs(number(m[2]))) * 1000;
      caps.maxXit = caps.maxRit;
    } else if ((m = line.match(/^Mode list:\s*(.+)$/))) {
      caps.modes = m[1].trim().split(/\s+/).filter(Boolean);
    } else if ((m = line.match(/^VFO list:\s*(.+)$/))) {
      caps.vfos = m[1].trim().split(/\s+/).filter(Boolean);
    } else if ((m = line.match(/^Get functions:\s*(.*)$/))) {
      caps.functions = m[1].trim().split(/\s+/).filter(Boolean);
    } else if ((m = line.match(/^Get level:\s*(.*)$/))) {
      const re = /([A-Z][A-Z0-9_]*)\((-?[0-9.]+)\.\.(-?[0-9.]+)\/([-0-9.]+)\)/g;
      let lm;
      while ((lm = re.exec(m[1]))) {
        caps.levels.push({
          name: lm[1],
          min: number(lm[2]),
          max: number(lm[3]),
          step: number(lm[4]),
        });
      }
    } else if ((m = line.match(/^Preamp:\s*(.*)$/))) {
      caps.preamp = [...m[1].matchAll(/([-0-9.]+)dB/g)].map((x) => number(x[1]));
    } else if ((m = line.match(/^Attenuator:\s*(.*)$/))) {
      caps.attenuator = [...m[1].matchAll(/([-0-9.]+)dB/g)].map((x) => number(x[1]));
    } else if ((m = line.match(/^AGC levels:\s*(.*)$/))) {
      const re = /(\d+)=([A-Z]+)/g;
      let am;
      while ((am = re.exec(m[1]))) caps.agcLevels.push({ value: Number(am[1]), name: am[2] });
    }
  }

  // Certains backends listent les niveaux sur la ligne "Set level:", on
  // complète les trous avec celle-ci (mais on garde l'ordre de "Get level").
  const known = new Set(caps.levels.map((l) => l.name));
  const setLine = lines.find((l) => /^Set level:/.test(l));
  if (setLine) {
    const re = /([A-Z][A-Z0-9_]*)\((-?[0-9.]+)\.\.(-?[0-9.]+)\/([-0-9.]+)\)/g;
    let lm;
    while ((lm = re.exec(setLine))) {
      if (known.has(lm[1])) continue;
      known.add(lm[1]);
      caps.levels.push({
        name: lm[1],
        min: number(lm[2]),
        max: number(lm[3]),
        step: number(lm[4]),
      });
    }
  }

  caps.levels = caps.levels.filter((l) => l.min !== 0 || l.max !== 0);
  return caps;
}

/** Capacités de repli quand rigctl -u n'est pas disponible. */
function fallbackCaps() {
  return parseCaps(`Caps dump for model: 3073
Model name:\tIC-7300
Mfg name:\tGeneric
Hamlib version:\tindisponible (mode simulation)
Max RIT:\t-9.999kHz/+9.999kHz
Max XIT:\t-9.999kHz/+9.999kHz
Preamp: 10dB 20dB
Attenuator: 20dB
AGC levels: 0=OFF 2=FAST 5=MEDIUM 3=SLOW
Get functions: NB COMP VOX TONE TSQL SBKIN FBKIN ANF NR MON MN LOCK RIT SCOPE TUNER XIT TRANSCEIVE SPECTRUM SPECTRUM_HOLD SEND_MORSE SEND_VOICE_MEM OVF_STATUS
Get level: PREAMP(0..20/10) ATT(0..12/0) VOXDELAY(0..20/1) AF(0.000000..1.000000/0.003922) RF(0.000000..1.000000/0.003922) SQL(0.000000..1.000000/0.003922) NR(0.000000..1.000000/0.066667) PBT_IN(0.000000..1.000000/0.003922) PBT_OUT(0.000000..1.000000/0.003922) CWPITCH(300..900/1) RFPOWER(0.050000..1.000000/0.003922) MICGAIN(0.000000..1.000000/0.003922) KEYSPD(6..48/1) COMP(0.000000..1.000000/0.010000) BKINDL(30..3000/1) VOXGAIN(0.000000..1.000000/0.003922) ANTIVOX(0.000000..1.000000/0.003922) SWR(0.000000..5.000000/0.003922) ALC(0.000000..1.000000/0.008333) STRENGTH(0..60/0) RFPOWER_METER(0.000000..1.000000/0.003922) COMP_METER(0.000000..1.000000/0.003922) VD_METER(0.000000..1.000000/0.003922) ID_METER(0.000000..1.000000/0.003922) MONITOR_GAIN(0.000000..1.000000/0.003922) NB(0.000000..10.000000/1.000000) RFPOWER_METER_WATTS(0.000000..100.000000/0.003922) USB_AF(0.000000..1.000000/0.003922) AGC_TIME(0.000000..8.000000/0.100000)
Set level: PREAMP(0..20/10) ATT(0..12/0) VOXDELAY(0..20/1) AF(0.000000..1.000000/0.003922) RF(0.000000..1.000000/0.003922) SQL(0.000000..1.000000/0.003922) NR(0.000000..1.000000/0.066667) PBT_IN(0.000000..1.000000/0.003922) PBT_OUT(0.000000..1.000000/0.003922) CWPITCH(300..900/1) RFPOWER(0.050000..1.000000/0.003922) MICGAIN(0.000000..1.000000/0.003922) KEYSPD(6..48/1) COMP(0.000000..1.000000/0.010000) BKINDL(30..3000/1) VOXGAIN(0.000000..1.000000/0.003922) ANTIVOX(0.000000..1.000000/0.003922) MONITOR_GAIN(0.000000..1.000000/0.003922) NB(0.000000..10.000000/1.000000) USB_AF(0.000000..1.000000/0.003922) AGC_TIME(0.000000..8.000000/0.100000)
Mode list: AM CW USB LSB RTTY FM CWR RTTYR PKTLSB PKTUSB FM-D AM-D
VFO list: VFOA VFOB MEM`);
}

module.exports = { parseCaps, fallbackCaps };
