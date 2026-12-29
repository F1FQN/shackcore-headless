'use strict';

const { EventEmitter } = require('events');
const { fallbackCaps } = require('./caps');
const { clone } = require('./config');

const BAND_PLAN = [
  { name: '160m', low: 1_800_000, high: 2_000_000, start: 1_840_000, mode: 'LSB' },
  { name: '80m', low: 3_500_000, high: 4_000_000, start: 3_700_000, mode: 'LSB' },
  { name: '60m', low: 5_351_500, high: 5_366_500, start: 5_354_500, mode: 'USB' },
  { name: '40m', low: 7_000_000, high: 7_300_000, start: 7_074_000, mode: 'LSB' },
  { name: '30m', low: 10_100_000, high: 10_150_000, start: 10_136_000, mode: 'CW' },
  { name: '20m', low: 14_000_000, high: 14_350_000, start: 14_074_000, mode: 'USB' },
  { name: '17m', low: 18_068_000, high: 18_168_000, start: 18_100_000, mode: 'USB' },
  { name: '15m', low: 21_000_000, high: 21_450_000, start: 21_074_000, mode: 'USB' },
  { name: '12m', low: 24_890_000, high: 24_990_000, start: 24_915_000, mode: 'USB' },
  { name: '10m', low: 28_000_000, high: 29_700_000, start: 28_074_000, mode: 'USB' },
  { name: '6m', low: 50_000_000, high: 54_000_000, start: 50_313_000, mode: 'USB' },
];

const MODE_LABEL = {
  LSB: 'LSB', USB: 'USB', AM: 'AM', FM: 'FM', CW: 'CW', CWR: 'CW-R',
  RTTY: 'RTTY', RTTYR: 'RTTY-R', PKTLSB: 'LSB-D', PKTUSB: 'USB-D',
  'AM-D': 'AM-D', 'FM-D': 'FM-D',
};

const MODE_FILTERS = {
  LSB: [2400, 1800, 600], USB: [2400, 1800, 600],
  CW: [500, 250, 50], CWR: [500, 250, 50],
  RTTY: [500, 250, 50], RTTYR: [500, 250, 50],
  AM: [6000, 3000, 1500], 'AM-D': [6000, 3000, 1500],
  FM: [12000, 8000, 4000], 'FM-D': [12000, 8000, 4000],
  PKTUSB: [2400, 1800, 600], PKTLSB: [2400, 1800, 600],
};

const AGC_NAMES = { 0: 'OFF', 2: 'FAST', 5: 'MID', 3: 'SLOW' };
const AGC_VALUES = { OFF: 0, FAST: 2, MID: 5, SLOW: 3 };

const TUNE_STEPS = [1, 10, 100, 1000, 5000, 9000, 10000, 12500, 25000];

// Stations "connues" pour rendre le waterfall vivant dès le premier lancement.
const KNOWN_STATIONS = [
  // 20 m
  { freq: 14_030_000, width: 90, power: -92, kind: 'CW' },
  { freq: 14_060_000, width: 120, power: -84, kind: 'CW' },
  { freq: 14_070_000, width: 700, power: -88, kind: 'RTTY' },
  { freq: 14_074_000, width: 180, power: -79, kind: 'FT8' },
  { freq: 14_075_600, width: 160, power: -72, kind: 'FT8' },
  { freq: 14_076_800, width: 160, power: -88, kind: 'FT8' },
  { freq: 14_080_000, width: 140, power: -91, kind: 'FT8' },
  { freq: 14_090_000, width: 220, power: -86, kind: 'DATA' },
  { freq: 14_200_000, width: 2300, power: -63, kind: 'SSB' },
  { freq: 14_285_000, width: 2500, power: -71, kind: 'SSB' },
  { freq: 14_300_000, width: 2100, power: -80, kind: 'SSB' },
  // 40 m
  { freq: 7_030_000, width: 110, power: -82, kind: 'CW' },
  { freq: 7_040_000, width: 200, power: -90, kind: 'CW' },
  { freq: 7_074_000, width: 170, power: -76, kind: 'FT8' },
  { freq: 7_090_000, width: 2500, power: -78, kind: 'SSB' },
  { freq: 7_150_000, width: 2400, power: -69, kind: 'SSB' },
  { freq: 7_200_000, width: 7000, power: -48, kind: 'BC' },
  // 80 m
  { freq: 3_573_000, width: 170, power: -80, kind: 'FT8' },
  { freq: 3_620_000, width: 2400, power: -72, kind: 'SSB' },
  { freq: 3_700_000, width: 2600, power: -66, kind: 'SSB' },
  { freq: 3_850_000, width: 8000, power: -52, kind: 'BC' },
  // 30 m / 17 m / 15 m / 12 m / 10 m / 6 m
  { freq: 10_136_000, width: 190, power: -83, kind: 'FT8' },
  { freq: 10_120_000, width: 110, power: -95, kind: 'CW' },
  { freq: 18_100_000, width: 220, power: -84, kind: 'FT8' },
  { freq: 18_130_000, width: 2300, power: -75, kind: 'SSB' },
  { freq: 21_074_000, width: 200, power: -82, kind: 'FT8' },
  { freq: 21_250_000, width: 2400, power: -70, kind: 'SSB' },
  { freq: 24_915_000, width: 210, power: -89, kind: 'FT8' },
  { freq: 28_074_000, width: 200, power: -86, kind: 'FT8' },
  { freq: 28_400_000, width: 2300, power: -72, kind: 'SSB' },
  { freq: 29_600_000, width: 9000, power: -66, kind: 'FM' },
  { freq: 50_313_000, width: 210, power: -87, kind: 'FT8' },
  { freq: 50_150_000, width: 180, power: -92, kind: 'CW' },
  { freq: 1_840_000, width: 2500, power: -70, kind: 'SSB' },
  { freq: 5_354_500, width: 2300, power: -74, kind: 'SSB' },
];

// Générateur pseudo-aléatoire déterministe (même station au même endroit).
function hash32(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function formatHz(hz) {
  const s = String(Math.round(hz)).padStart(1, '0');
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function bandFor(freq) {
  const b = BAND_PLAN.find((x) => freq >= x.low && freq <= x.high);
  if (b) return b;
  if (freq < 2_000_000) return BAND_PLAN[0];
  if (freq > 54_000_000) return BAND_PLAN[BAND_PLAN.length - 1];
  return { name: 'GEN', low: 0, high: 75_000_000, start: 14_074_000, mode: 'USB' };
}

class DemoRig extends EventEmitter {
  constructor(config) {
    super();
    this.config = config;
    this.caps = fallbackCaps();
    this.timers = new Set();
    this.interval = null;
    this.running = false;
    this.bootIndex = 0;
    this.catSeq = 0;
    this.catLog = [];
    this.txRamp = 0;
    this.temp = 31.5;
    this.audioLevel = 0.08;
    this.startedAt = Date.now();
    this.lastCat = null;
    this.scopeHoldBins = null;
    this.peak = null;
    this.stations = [];

    this.radio = {
      freqA: 14_074_000,
      freqB: 7_074_000,
      vfo: 'A',
      mode: 'USB',
      filter: 1,
      width: 2400,
      split: false,
      txVfo: 'B',
      rit: 0,
      ritOn: false,
      xit: 0,
      xitOn: false,
      preamp: 0,
      att: 0,
      agc: 'FAST',
      af: 0.42,
      rf: 0.78,
      sql: 0.08,
      power: 0.5,
      micGain: 0.35,
      nb: false,
      nbLevel: 5,
      nr: false,
      nrLevel: 0.35,
      anf: false,
      mn: false,
      notchFreq: 0,
      comp: false,
      compLevel: 0.3,
      monitor: false,
      monitorGain: 0.2,
      vox: false,
      voxGain: 0.2,
      antiVox: 0.1,
      voxDelay: 0.5,
      keyerSpeed: 25,
      cwPitch: 600,
      breakIn: false,
      apf: false,
      tuner: false,
      tuning: false,
      tuningUntil: 0,
      ptt: false,
      pttSince: null,
      tuneStep: 100,
      meterMode: 'S',
      locked: false,
      scan: false,
    };

    this.meter = {
      s: 6, raw: 128, dbm: -91, over: null, power: 0, swr: 1.1,
      alc: 0, comp: 0, vd: 13.8, id: 0, temp: 31.5,
    };

    this.levels = {
      PREAMP: 0, ATT: 0, AF: 0.42, RF: 0.78, SQL: 0.08, RFPOWER: 0.5,
      MICGAIN: 0.35, COMP: 0.3, NR: 0.35, NB: 5, PBT_IN: 0.5, PBT_OUT: 0.5,
      CWPITCH: 600, KEYSPD: 25, MONITOR_GAIN: 0.2, VOXGAIN: 0.2,
      ANTIVOX: 0.1, VOXDELAY: 0.5, BKINDL: 300, AGC: 2, AGC_TIME: 2.0,
      STRENGTH: 0, RAWSTR: 128, SWR: 1.1, ALC: 0, RFPOWER_METER: 0,
      RFPOWER_METER_WATTS: 0, COMP_METER: 0, VD_METER: 13.8, ID_METER: 0,
      NOTCHF_RAW: 0, USB_AF: 0.42, SPECTRUM_SPEED: 2, SPECTRUM_REF: -10,
      SPECTRUM_AVG: 2,
    };

    this.funcs = {};
    for (const f of this.caps.functions) this.funcs[f] = 0;
    Object.assign(this.funcs, {
      NB: 0, COMP: 0, VOX: 0, ANF: 0, NR: 0, MON: 0, MN: 0,
      RIT: 0, XIT: 0, TUNER: 0, LOCK: 0,
    });

    this.memories = clone(config.memories || []);

    this.bootFields = [];
    this.state = {
      server: {
        mode: 'demo', connected: true, powered: true, model: 'IC-7300',
        modelId: 3073, port: 'SIMULATION', baud: 115200, civAddr: 148,
        pollMs: config.rig.pollMs, latencyMs: 1, error: null, hamlib: 'mode démo',
        since: Date.now(),
      },
      radio: this.radio,
      meter: this.meter,
      levels: this.levels,
      funcs: this.funcs,
      caps: this.caps,
      scope: {
        center: 14_074_000, span: config.scope.span, bins: [],
        speed: config.scope.speed, avg: config.scope.avg, ref: config.scope.ref,
        modeSetting: String(config.scope.mode || 'FIX').toUpperCase() === 'CENTER' ? 'CENTER' : 'FIX',
        displayMode: String(config.scope.displayMode || 'FLUID').toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID',
        spectrum3d: config.scope.spectrum3d === true,
        hold: config.scope.hold, palette: config.scope.palette,
        peak: config.scope.peak, waterfallSpeed: config.scope.waterfallSpeed ?? 6,
        waterfallAvg: config.scope.waterfallAvg ?? 4,
        source: 'sim', marker: null,
      },
      audio: { level: 0.08, peak: 0.12, source: 'none', active: false },
      boot: { done: false, fields: [], progress: 0, startedAt: Date.now() },
      cat: { count: 0, last: null },
      memories: this.memories,
      station: config.station,
      timestamp: Date.now(),
    };

    this.refreshStations(true);
    this.tick = this.tick.bind(this);
  }

  // ------------------------------------------------------------------ boot
  start() {
    if (this.running) return;
    this.running = true;
    this.startedAt = Date.now();
    this.state.server.connected = true;
    this.state.server.error = null;
    this.beginBoot();
    this.interval = setInterval(this.tick, 100);
    this.tick();
    this.emit('status', { connected: true, message: 'Mode simulation prêt' });
  }

  stop() {
    this.running = false;
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.setPtt(false, { silent: true });
    this.emit('status', { connected: false, message: 'Simulation arrêtée' });
  }

  schedule(fn, ms) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
    return t;
  }

  pushCat(entry) {
    this.catSeq += 1;
    const item = { id: this.catSeq, t: Date.now(), ...entry };
    this.catLog.push(item);
    if (this.catLog.length > 250) this.catLog.splice(0, this.catLog.length - 250);
    this.lastCat = item;
    this.state.cat = { count: this.catSeq, last: item };
    this.emit('cat', item);
  }

  catCommand(cmd, result, ok = true, kind = 'set') {
    this.pushCat({ dir: 'tx', cmd, kind, ok });
    this.pushCat({ dir: 'rx', cmd: result, kind, ok });
  }

  bootEntries() {
    const r = this.radio;
    const m = this.meter;
    return [
      ['FRÉQUENCE', 'f', formatHz(r.freqA) + ' Hz'],
      ['VFO', 'v', 'VFO' + r.vfo],
      ['MODE', 'm', MODE_LABEL[r.mode] || r.mode],
      ['FILTRE', 'M', `FIL${r.filter} · ${r.width} Hz`],
      ['SPLIT', 's', r.split ? 'ON' : 'OFF'],
      ['RIT', 'j', `${r.rit} Hz`],
      ['XIT', 'z', `${r.xit} Hz`],
      ['PTT', 't', r.ptt ? 'TX' : 'RX'],
      ['AGC', 'l AGC', AGC_NAMES[this.levels.AGC] || 'FAST'],
      ['PRÉAMPLI', 'l PREAMP', r.preamp ? `PRE ${r.preamp}` : 'OFF'],
      ['ATTÉNUATEUR', 'l ATT', r.att ? `${r.att} dB` : 'OFF'],
      ['GAIN AF', 'l AF', `${Math.round(r.af * 100)} %`],
      ['GAIN RF', 'l RF', `${Math.round(r.rf * 100)} %`],
      ['SQUELCH', 'l SQL', `${Math.round(r.sql * 100)} %`],
      ['PUISSANCE TX', 'l RFPOWER', `${Math.round(r.power * 100)} W`],
      ['GAIN MICRO', 'l MICGAIN', `${Math.round(r.micGain * 100)} %`],
      ['COMPRESSEUR', 'l COMP', `${Math.round(r.compLevel * 100)} %`],
      ['NOISE BLANKER', 'u NB', r.nb ? `ON · ${r.nbLevel}` : 'OFF'],
      ['NOISE REDUCTION', 'u NR', r.nr ? `ON · ${Math.round(r.nrLevel * 100)} %` : 'OFF'],
      ['NOTCH AUTO', 'u ANF', r.anf ? 'ON' : 'OFF'],
      ['NOTCH MANUEL', 'l NOTCHF_RAW', r.mn ? `${r.notchFreq} Hz` : 'OFF'],
      ['PBT IN / OUT', 'l PBT_IN', `${Math.round(this.levels.PBT_IN * 100)} / ${Math.round(this.levels.PBT_OUT * 100)}`],
      ['MONITEUR', 'u MON', r.monitor ? `ON · ${Math.round(r.monitorGain * 100)} %` : 'OFF'],
      ['VOX', 'u VOX', r.vox ? `ON · ${Math.round(r.voxDelay / 10) / 100}s` : 'OFF'],
      ['VITESSE CW', 'l KEYSPD', `${r.keyerSpeed} WPM`],
      ['PITCH CW', 'l CWPITCH', `${r.cwPitch} Hz`],
      ['TUNER', 'u TUNER', r.tuner ? 'ON' : 'OFF'],
      ['S-MÈTRE', 'l STRENGTH', `S${Math.floor(m.s)} · ${m.dbm} dBm`],
      ['SWR', 'l SWR', m.swr.toFixed(1)],
      ['ALC', 'l ALC', `${Math.round(m.alc * 100)} %`],
      ['TEMPÉRATURE', 'l TEMP_METER', `${m.temp.toFixed(1)} °C`],
    ];
  }

  beginBoot() {
    this.bootIndex = 0;
    const entries = this.bootEntries();
    const fields = [];
    this.state.boot = { done: false, fields, progress: 0, startedAt: Date.now() };
    const step = () => {
      if (!this.running) return;
      if (this.bootIndex >= entries.length) {
        this.state.boot.done = true;
        this.state.boot.progress = 1;
        this.emit('boot', { done: true, fields });
        return;
      }
      const [label, cmd, value] = entries[this.bootIndex++];
      const field = { label, cmd, value, ok: true, t: Date.now() };
      fields.push(field);
      this.state.boot.progress = this.bootIndex / entries.length;
      this.pushCat({ dir: 'rx', cmd: `${label}: ${value}`, kind: 'boot', ok: true });
      this.emit('boot', { done: false, field, progress: this.state.boot.progress });
      this.schedule(step, 22);
    };
    step();
  }

  // --------------------------------------------------------------- snapshot
  get frequency() {
    return this.radio[this.radio.vfo === 'A' ? 'freqA' : 'freqB'];
  }

  set frequency(hz) {
    this.radio[this.radio.vfo === 'A' ? 'freqA' : 'freqB'] = hz;
  }

  get txFrequency() {
    const v = this.radio.vfo === 'A' ? 'freqB' : 'freqA';
    return this.radio[v === 'A' ? 'freqA' : 'freqB'];
  }

  snapshot() {
    const r = this.radio;
    const freq = this.frequency;
    const txFreq = r.split ? this.txFrequency : freq;
    const band = bandFor(freq);
    const levels = {
      ...this.levels,
      AF: r.af, RF: r.rf, SQL: r.sql, RFPOWER: r.power, MICGAIN: r.micGain,
      COMP: r.compLevel, NR: r.nrLevel, NB: r.nbLevel,
      MONITOR_GAIN: r.monitorGain, VOXGAIN: r.voxGain, ANTIVOX: r.antiVox,
      VOXDELAY: r.voxDelay, CWPITCH: r.cwPitch, KEYSPD: r.keyerSpeed,
      PREAMP: r.preamp * 10, ATT: r.att, AGC: AGC_VALUES[r.agc] ?? 2,
      STRENGTH: this.meter.raw / 255 * 60,
      SWR: this.meter.swr, ALC: this.meter.alc,
      RFPOWER_METER: this.meter.power / 100,
      RFPOWER_METER_WATTS: this.meter.power,
      COMP_METER: this.meter.comp, VD_METER: this.meter.vd, ID_METER: this.meter.id,
      NOTCHF_RAW: r.notchFreq,
    };
    const funcs = {
      ...this.funcs,
      NB: r.nb ? 1 : 0, NR: r.nr ? 1 : 0, COMP: r.comp ? 1 : 0, VOX: r.vox ? 1 : 0,
      ANF: r.anf ? 1 : 0, MN: r.mn ? 1 : 0, MON: r.monitor ? 1 : 0,
      RIT: r.ritOn ? 1 : 0, XIT: r.xitOn ? 1 : 0, TUNER: r.tuner ? 1 : 0,
      LOCK: r.locked ? 1 : 0,
    };
    const rxOffset = (r.ritOn ? r.rit : 0);
    return {
      server: { ...this.state.server, ts: Date.now() },
      radio: {
        ...r,
        freq, freqTx: txFreq, band: band.name, bandLow: band.low, bandHigh: band.high,
        modeLabel: MODE_LABEL[r.mode] || r.mode,
        ritOffset: r.ritOn ? r.rit : 0,
        xitOffset: r.xitOn ? r.xit : 0,
        powerWatts: Math.round(r.power * 100),
      },
      meter: { ...this.meter },
      levels,
      funcs,
      caps: {
        modelId: this.caps.modelId, modelName: this.caps.modelName,
        hamlibVersion: this.caps.hamlibVersion, modes: this.caps.modes,
        vfos: this.caps.vfos, functions: this.caps.functions,
        levels: this.caps.levels, preamp: this.caps.preamp,
        attenuator: this.caps.attenuator, agcLevels: this.caps.agcLevels,
      },
      scope: {
        ...this.state.scope,
        center: freq + rxOffset,
        bins: this.state.scope.bins,
        source: 'sim',
      },
      audio: { ...this.state.audio },
      boot: { ...this.state.boot, fields: this.state.boot.fields, total: this.state.boot.fields.length },
      cat: {
        count: this.catSeq,
        last: this.lastCat,
      },
      memories: this.memories,
      station: this.config.station,
      timestamp: Date.now(),
    };
  }

  status() {
    return {
      ...this.state.server,
      boot: this.state.boot,
      caps: this.caps,
      memories: this.memories,
      catLog: this.catLog.slice(-120),
    };
  }

  // ------------------------------------------------------------- signal sim
  refreshStations(force = false) {
    const center = this.frequency;
    const span = this.state ? this.state.scope.span : 50_000;
    const key = Math.floor(center / 5000);
    if (!force && this.stationsKey === key) return;
    this.stationsKey = key;
    const stations = KNOWN_STATIONS.filter(
      (s) => Math.abs(s.freq - center) < Math.max(span, 100_000) * 1.5,
    );
    const lo = center - span;
    const hi = center + span;
    const step = 3000;
    const first = Math.floor(lo / step);
    const last = Math.ceil(hi / step);
    for (let i = first; i <= last; i++) {
      const h = hash32(i * 2654435761 + 17);
      if (h > 0.72) {
        const f = i * step + Math.floor(hash32(i + 99) * step);
        const kindRoll = hash32(i + 1234);
        const kind = kindRoll > 0.82 ? 'SSB' : kindRoll > 0.66 ? 'CW' : kindRoll > 0.5 ? 'FT8' : 'DATA';
        stations.push({
          freq: f,
          width: kind === 'SSB' ? 2400 : kind === 'CW' ? 110 : kind === 'FT8' ? 180 : 600,
          power: -108 + hash32(i + 7) * 38,
          kind,
          random: true,
          phase: hash32(i + 5) * Math.PI * 2,
        });
      }
    }
    for (const s of stations) {
      if (s.phase === undefined) s.phase = hash32(Math.round(s.freq)) * Math.PI * 2;
      if (s.drift === undefined) s.drift = (hash32(Math.round(s.freq) + 3) - 0.5) * 18;
      if (s.fade === undefined) s.fade = 0.8 + hash32(Math.round(s.freq) + 4) * 1.8;
    }
    this.stations = stations;
  }

  stationPower(s, t) {
    const fade = 1.6 * Math.sin(t * 0.00035 * s.fade + s.phase);
    const flutter = 0.7 * Math.sin(t * 0.0013 + s.phase * 2.1);
    return s.power + fade + flutter;
  }

  noiseFloor() {
    const r = this.radio;
    return -121 + r.preamp * 8 - r.att * 0.75 - (1 - r.rf) * 9 + (this.running ? 0 : -8);
  }

  computeS(t) {
    if (this.radio.ptt || !this.state.server.powered) {
      this.meter.s = 0; this.meter.raw = 0; this.meter.dbm = -140; this.meter.over = null;
      return;
    }
    const center = this.frequency + (this.radio.ritOn ? this.radio.rit : 0);
    const pass = Math.max(this.radio.width, 400);
    let strongest = this.noiseFloor() + (Math.random() - 0.5) * 3;
    for (const s of this.stations) {
      const d = Math.abs(s.freq - center);
      if (d <= pass / 2 + s.width / 2) {
        const p = this.stationPower(s, t) - Math.max(0, d - s.width / 2) * 0.004;
        if (p > strongest) strongest = p;
      }
    }
    // Bruit crête + fluctuation lente du S-mètre.
    const dbm = clamp(strongest + (Math.random() - 0.5) * 2.5, -135, 10);
    const sUnits = clamp((dbm + 127) / 6, 0, 9 + 10);
    this.meter.dbm = Math.round(dbm);
    this.meter.s = Math.round(sUnits * 10) / 10;
    this.meter.raw = Math.round(clamp((sUnits / 15) * 255, 0, 255));
    const over = dbm > -73 ? Math.round((dbm + 73) / 5) * 5 : 0;
    this.meter.over = over > 0 ? over : null;
    const audioGate = dbm > (-121 + this.radio.sql * 70) ? 1 : 0;
    const target = this.radio.af * audioGate * clamp(sUnits / 12, 0, 1.2) * 0.55;
    this.audioLevel += (target + (Math.random() - 0.5) * 0.01 - this.audioLevel) * 0.18;
    this.state.audio.level = clamp(this.audioLevel, 0, 1);
    this.state.audio.peak = Math.max(this.state.audio.peak * 0.985, this.state.audio.level);
  }

  computeBins(t) {
    const span = this.state.scope.span;
    const n = 256;
    const center = this.frequency + (this.radio.ritOn ? this.radio.rit : 0);
    const lo = center - span / 2;
    const binHz = span / n;
    const bins = new Float32Array(n);
    const noise = this.noiseFloor();
    for (let i = 0; i < n; i++) {
      bins[i] = noise + (Math.random() - 0.5) * 4.5
        + 1.1 * Math.sin(i * 0.31 + t * 0.0002);
    }
    if (this.radio.ptt && this.state.server.powered) {
      const peak = -66 + this.radio.power * 38 + this.radio.micGain * 7;
      for (let i = 0; i < n; i++) {
        const x = (i - n / 2) / (n / 2);
        const hump = peak - Math.abs(x) * 42 - Math.pow(Math.abs(x), 4) * 30;
        bins[i] = Math.max(bins[i], hump + (Math.random() - 0.5) * 3);
      }
      // Raies de modulation.
      for (const off of [-0.08, 0.08, -0.16, 0.16]) {
        const idx = Math.round(n / 2 + off * n / 2);
        if (idx >= 0 && idx < n) bins[idx] = Math.max(bins[idx], peak - 8);
      }
    } else {
      for (const s of this.stations) {
        const p = this.stationPower(s, t);
        if (p < noise - 25) continue;
        const sigma = Math.max(1, s.width / binHz / 2.35);
        const pos = (s.freq - lo) / binHz;
        if (pos < -sigma * 4 || pos > n + sigma * 4) continue;
        const amp = p - noise;
        const start = Math.max(0, Math.floor(pos - sigma * 4));
        const end = Math.min(n - 1, Math.ceil(pos + sigma * 4));
        for (let i = start; i <= end; i++) {
          const d = (i - pos) / sigma;
          bins[i] += amp * Math.exp(-0.5 * d * d);
        }
      }
      // Étalement du bruit de fond + petites raies fixes (artefacts).
      for (let i = 0; i < n; i++) {
        bins[i] += Math.random() * 1.5;
        if (i % 37 === 0) bins[i] += 1.2;
      }
    }
    for (let i = 0; i < n; i++) bins[i] = clamp(Math.round(bins[i]), -135, -10);
    this.state.scope.bins = Array.from(bins);
    this.state.scope.center = center;
    this.state.scope.span = span;
  }

  // ------------------------------------------------------------------- tick
  tick() {
    if (!this.running) return;
    const t = Date.now();
    const r = this.radio;
    const powered = this.state.server.powered;

    if (powered) {
      if (r.tuning && t >= r.tuningUntil) {
        r.tuning = false;
        r.tuner = true;
        this.catCommand('U TUNER 1', 'RPRT 0');
        this.pushCat({ dir: 'rx', cmd: 'ATU: réglage terminé (SWR < 1.5)', kind: 'system' });
        this.meter.swr = 1.18;
        this.emit('status', { message: 'ATU réglé' });
      }

      this.refreshStations();

      if (r.ptt) {
        this.txRamp = Math.min(1, this.txRamp + 0.14);
        const watts = (r.power * 100) * this.txRamp * (0.94 + Math.random() * 0.06);
        this.meter.power = Math.round(watts * 10) / 10;
        this.meter.swr = clamp(1.12 + r.power * 0.35 + Math.random() * 0.08, 1, 3);
        this.meter.alc = clamp(0.28 + r.micGain * 0.35 + Math.random() * 0.06, 0, 1) * this.txRamp;
        this.meter.comp = r.comp ? clamp(r.compLevel * this.txRamp * 0.9, 0, 1) : 0;
        this.meter.id = watts / 13.8;
        this.meter.vd = 13.8 - r.power * 0.35;
        this.meter.temp = Math.min(58, this.meter.temp + 0.025 * this.txRamp);
        this.audioLevel += ((r.micGain * 0.7) - this.audioLevel) * 0.2;
      } else {
        this.txRamp = Math.max(0, this.txRamp - 0.18);
        this.meter.power = Math.max(0, this.meter.power * 0.55 - 0.5);
        this.meter.swr += (1.12 - this.meter.swr) * 0.1;
        this.meter.alc *= 0.55;
        this.meter.comp *= 0.55;
        this.meter.id *= 0.5;
        this.meter.temp = Math.max(31.5, this.meter.temp - 0.004);
        this.meter.vd = 13.8 + Math.sin(t / 3000) * 0.02;
        this.audioLevel += ((this.state.audio.level || 0.08) - this.audioLevel) * 0.12;
      }
      this.meter.temp = Math.round(this.meter.temp * 10) / 10;
      this.meter.vd = Math.round(this.meter.vd * 100) / 100;
      this.meter.id = Math.round(this.meter.id * 100) / 100;
      this.computeS(t);
      this.computeBins(t);
    } else {
      this.meter.power = 0;
      this.meter.s = 0;
      this.meter.alc = 0;
      this.meter.comp = 0;
      this.audioLevel *= 0.8;
      this.state.audio.level = this.audioLevel;
      this.state.audio.peak *= 0.98;
    }

    this.state.timestamp = t;
    this.state.audio.active = false;
    this.state.scope.bins = this.state.scope.bins;
  }

  // ---------------------------------------------------------------- actions
  setPower(on) {
    on = Boolean(on);
    if (this.state.server.powered === on) return { ok: true };
    this.state.server.powered = on;
    this.catCommand(`\\set_powerstat ${on ? 1 : 0}`, 'RPRT 0');
    if (!on) {
      this.setPtt(false, { silent: true });
      this.radio.tuning = false;
      this.emit('status', { message: 'Poste en veille' });
    } else {
      this.emit('status', { message: 'Poste sous tension' });
      this.beginBoot();
    }
    return { ok: true };
  }

  requirePower() {
    if (!this.state.server.powered) return { ok: false, error: 'Poste en veille' };
    return null;
  }

  setFrequency(hz, options = {}) {
    if (!options.force) {
      const p = this.requirePower();
      if (p) return p;
    }
    const n = Math.round(Number(hz));
    if (!Number.isFinite(n)) return { ok: false, error: 'Fréquence invalide' };
    const f = clamp(n, 30_000, 74_800_000);
    this.frequency = f;
    this.catCommand(`F ${f}`, 'RPRT 0');
    this.refreshStations(true);
    return { ok: true, freq: f };
  }

  tune(delta) {
    if (this.radio.locked) return { ok: false, error: 'Dial verrouillé' };
    const p = this.requirePower();
    if (p) return p;
    const step = Math.trunc(Number(delta)) || 0;
    if (!step) return { ok: true };
    const f = clamp(this.frequency + step, 30_000, 74_800_000);
    if (f === this.frequency) return { ok: true, freq: f };
    this.frequency = f;
    this.pushCat({ dir: 'tx', cmd: `F ${f}`, kind: 'set', ok: true });
    this.pushCat({ dir: 'rx', cmd: 'RPRT 0', kind: 'set', ok: true });
    return { ok: true, freq: f };
  }

  setVfo(vfo) {
    const v = String(vfo).toUpperCase().replace(/^VFO/, '');
    if (!['A', 'B'].includes(v)) return { ok: false, error: 'VFO inconnu' };
    if (this.radio.vfo === v) return { ok: true };
    this.radio.vfo = v;
    this.catCommand(`V VFO${v}`, 'RPRT 0');
    this.refreshStations(true);
    return { ok: true };
  }

  swapVfo() {
    const a = this.radio.freqA;
    this.radio.freqA = this.radio.freqB;
    this.radio.freqB = a;
    this.catCommand('\\vfo_op XCHG', 'RPRT 0');
    this.refreshStations(true);
    return { ok: true };
  }

  copyVfo() {
    if (this.radio.vfo === 'A') this.radio.freqB = this.radio.freqA;
    else this.radio.freqA = this.radio.freqB;
    this.catCommand('\\vfo_op CPY', 'RPRT 0');
    return { ok: true };
  }

  setSplit(on) {
    this.radio.split = Boolean(on);
    this.catCommand(`S ${on ? 1 : 0} VFO${this.radio.vfo === 'A' ? 'B' : 'A'}`, 'RPRT 0');
    return { ok: true };
  }

  setMode(mode, width) {
    const p = this.requirePower();
    if (p) return p;
    const m = String(mode).toUpperCase();
    if (!this.caps.modes.includes(m) && !MODE_LABEL[m]) {
      return { ok: false, error: `Mode non supporté : ${mode}` };
    }
    this.radio.mode = m;
    const widths = MODE_FILTERS[m] || [2400, 1800, 600];
    this.radio.filter = 1;
    const requested = Number(width);
    this.radio.width = Number.isFinite(requested) && requested > 0 ? Math.round(requested) : widths[0];
    this.catCommand(`M ${m} ${this.radio.width}`, 'RPRT 0');
    return { ok: true };
  }

  setFilter(n) {
    const p = this.requirePower();
    if (p) return p;
    const idx = clamp(Math.trunc(Number(n)) || 1, 1, 3);
    const widths = MODE_FILTERS[this.radio.mode] || [2400, 1800, 600];
    this.radio.filter = idx;
    this.radio.width = widths[idx - 1];
    this.catCommand(`M ${this.radio.mode} ${this.radio.width}`, 'RPRT 0');
    return { ok: true };
  }

  setWidth(width) {
    const p = this.requirePower();
    if (p) return p;
    const w = clamp(Math.round(Number(width)), 50, 12000);
    this.radio.width = w;
    this.catCommand(`M ${this.radio.mode} ${w}`, 'RPRT 0');
    return { ok: true };
  }

  setLevel(name, value) {
    const p = this.requirePower();
    if (p) return p;
    const key = String(name).toUpperCase();
    let v = Number(value);
    if (!Number.isFinite(v)) return { ok: false, error: 'Valeur invalide' };
    const meta = this.caps.levels.find((l) => l.name === key);
    if (meta) v = clamp(v, meta.min, meta.max);
    if (key === 'AF') v = clamp(v, 0, 1);
    const r = this.radio;
    // Préampli et atténuateur sont exclusifs sur l'IC-7300.
    if (key === 'PREAMP' && v > 0) {
      r.att = 0;
      this.levels.ATT = 0;
    } else if (key === 'ATT' && v > 0) {
      r.preamp = 0;
      this.levels.PREAMP = 0;
    }
    switch (key) {
      case 'AF': r.af = v; break;
      case 'RF': r.rf = v; break;
      case 'SQL': r.sql = v; break;
      case 'RFPOWER': r.power = v; break;
      case 'MICGAIN': r.micGain = v; break;
      case 'COMP': r.compLevel = v; break;
      case 'NR': r.nrLevel = v; break;
      case 'NB': r.nbLevel = Math.round(v); break;
      case 'PBT_IN': this.levels.PBT_IN = v; break;
      case 'PBT_OUT': this.levels.PBT_OUT = v; break;
      case 'CWPITCH': r.cwPitch = Math.round(v); break;
      case 'KEYSPD': r.keyerSpeed = Math.round(v); break;
      case 'MONITOR_GAIN': r.monitorGain = v; break;
      case 'VOXGAIN': r.voxGain = v; break;
      case 'ANTIVOX': r.antiVox = v; break;
      case 'VOXDELAY': r.voxDelay = v; break;
      case 'PREAMP':
        r.preamp = clamp(Math.round(v / 10), 0, 2);
        this.levels.PREAMP = r.preamp * 10;
        break;
      case 'ATT':
        r.att = clamp(Math.round(v / 20) * 20, 0, 20);
        this.levels.ATT = r.att;
        break;
      case 'AGC': {
        const agc = AGC_NAMES[Math.round(v)] || 'FAST';
        r.agc = agc;
        this.levels.AGC = AGC_VALUES[agc];
        break;
      }
      case 'NOTCHF_RAW':
      case 'NOTCHF':
        r.notchFreq = clamp(Math.round(v), -5000, 5000);
        this.levels.NOTCHF_RAW = r.notchFreq;
        break;
      case 'BKINDL': this.levels.BKINDL = v; break;
      case 'AGC_TIME': this.levels.AGC_TIME = v; break;
      default:
        this.levels[key] = v;
        break;
    }
    this.catCommand(`L ${key} ${Number(v).toFixed(6)}`, 'RPRT 0');
    return { ok: true, value: v };
  }

  setFunc(name, on) {
    const key = String(name).toUpperCase();
    const value = on === true || on === 1 || on === '1' || on === 'ON' ? 1 : 0;
    const p = this.requirePower();
    if (p) return p;
    const r = this.radio;
    switch (key) {
      case 'NB': r.nb = !!value; break;
      case 'NR': r.nr = !!value; break;
      case 'ANF': r.anf = !!value; break;
      case 'MN': r.mn = !!value; break;
      case 'COMP': r.comp = !!value; break;
      case 'MON': r.monitor = !!value; break;
      case 'VOX': r.vox = !!value; break;
      case 'RIT': r.ritOn = !!value; break;
      case 'XIT': r.xitOn = !!value; break;
      case 'TUNER': r.tuner = !!value; break;
      case 'LOCK': r.locked = !!value; break;
      case 'APF': r.apf = !!value; break;
      case 'BKIN': r.breakIn = !!value; break;
      default: break;
    }
    this.funcs[key] = value;
    this.catCommand(`U ${key} ${value}`, 'RPRT 0');
    return { ok: true, value };
  }

  setPtt(on, options = {}) {
    on = Boolean(on);
    if (on && !options.force) {
      const p = this.requirePower();
      if (p) return p;
    }
    if (this.radio.ptt === on) return { ok: true };
    this.radio.ptt = on;
    this.radio.pttSince = on ? Date.now() : null;
    this.catCommand(`T ${on ? 1 : 0}`, 'RPRT 0', true, 'ptt');
    this.state.scope.hold = false;
    this.emit('ptt', on);
    return { ok: true };
  }

  setTuneStep(step) {
    const s = TUNE_STEPS.includes(Number(step)) ? Number(step) : null;
    if (!s) return { ok: false, error: 'Pas inconnu' };
    this.radio.tuneStep = s;
    this.catCommand(`N ${s}`, 'RPRT 0');
    return { ok: true };
  }

  setRit(v) {
    this.radio.rit = clamp(Math.round(Number(v) || 0), -9999, 9999);
    this.catCommand(`J ${this.radio.rit}`, 'RPRT 0');
    return { ok: true };
  }

  setXit(v) {
    this.radio.xit = clamp(Math.round(Number(v) || 0), -9999, 9999);
    this.catCommand(`Z ${this.radio.xit}`, 'RPRT 0');
    return { ok: true };
  }

  setBand(name) {
    const band = BAND_PLAN.find((b) => b.name === String(name));
    if (!band) return { ok: false, error: 'Bande inconnue' };
    this.setFrequency(band.start, { force: false });
    if (!this.radio.tuner) {
      // rien : on ne force pas le mode du poste
    }
    return { ok: true };
  }

  cycleBand(dir = 1) {
    const cur = bandFor(this.frequency).name;
    let idx = BAND_PLAN.findIndex((b) => b.name === cur);
    if (idx < 0) idx = 5;
    idx = (idx + (dir >= 0 ? 1 : -1) + BAND_PLAN.length) % BAND_PLAN.length;
    return this.setBand(BAND_PLAN[idx].name);
  }

  setScope(opts = {}) {
    const s = this.state.scope;
    if (opts.span !== undefined) s.span = clamp(Number(opts.span) || 50000, 2000, 1_000_000);
    if (opts.speed !== undefined) s.speed = String(opts.speed);
    if (opts.avg !== undefined) s.avg = clamp(Number(opts.avg) || 0, 0, 8);
    if (opts.ref !== undefined) s.ref = clamp(Number(opts.ref) || 0, -30, 20);
    if (opts.mode !== undefined) s.modeSetting = String(opts.mode).toUpperCase() === 'CENTER' ? 'CENTER' : 'FIX';
    if (opts.hold !== undefined) s.hold = Boolean(opts.hold);
    if (opts.displayMode !== undefined) s.displayMode = String(opts.displayMode).toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID';
    if (opts.spectrum3d !== undefined) s.spectrum3d = opts.spectrum3d === true;
    if (opts.palette !== undefined) s.palette = String(opts.palette);
    if (opts.peak !== undefined) s.peak = Boolean(opts.peak);
    if (opts.waterfallSpeed !== undefined) s.waterfallSpeed = clamp(Number(opts.waterfallSpeed) || 6, 1, 8);
    if (opts.waterfallAvg !== undefined) s.waterfallAvg = [0, 2, 4, 8].includes(Number(opts.waterfallAvg)) ? Number(opts.waterfallAvg) : 4;
    this.refreshStations(true);
    return { ok: true };
  }

  startTune() {
    if (!this.state.server.powered) return { ok: false, error: 'Poste en veille' };
    if (this.radio.tuning) return { ok: true };
    this.radio.tuning = true;
    this.radio.tuningUntil = Date.now() + 2600;
    this.catCommand('\\set_func TUNER 1', 'RPRT 0');
    this.emit('status', { message: 'Réglage de l’ATU…' });
    return { ok: true };
  }

  setMeterMode(mode) {
    const m = String(mode || 'S').toUpperCase();
    this.radio.meterMode = ['S', 'PO', 'SWR', 'ALC', 'COMP'].includes(m) ? m : 'S';
    return { ok: true };
  }

  storeMemory(index, payload = {}) {
    const i = clamp(Math.trunc(Number(index)) - 1, 0, this.memories.length - 1);
    if (Number.isNaN(i)) return { ok: false, error: 'Mémoire invalide' };
    this.memories[i] = {
      name: payload.name || `M${i + 1}`,
      freq: this.frequency,
      mode: this.radio.mode,
      filter: this.radio.filter,
      width: this.radio.width,
      tone: payload.tone || 'voice',
    };
    this.emit('memories', this.memories);
    this.pushCat({ dir: 'tx', cmd: `MEM STORE ${i + 1} ${this.frequency}`, kind: 'system', ok: true });
    return { ok: true, memories: this.memories };
  }

  recallMemory(index) {
    const m = this.memories[Number(index) - 1];
    if (!m) return { ok: false, error: 'Mémoire vide' };
    this.frequency = m.freq;
    if (m.mode) this.radio.mode = m.mode;
    if (m.filter) this.radio.filter = m.filter;
    if (m.width) this.radio.width = m.width;
    this.catCommand(`F ${m.freq}`, 'RPRT 0');
    this.emit('status', { message: `Mémoire ${index} : ${m.name}` });
    this.refreshStations(true);
    return { ok: true };
  }

  raw(line) {
    const text = String(line || '').trim();
    if (!text) return { ok: false, error: 'Commande vide' };
    this.pushCat({ dir: 'tx', cmd: text, kind: 'raw', ok: true });
    let out;
    let ok = true;
    const [cmd, ...args] = text.split(/\s+/);
    const r = this.radio;
    switch (cmd) {
      case 'f': out = String(this.frequency); break;
      case 'F': out = this.setFrequency(Number(args[0])).ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      case 'm': out = `${r.mode}\n${r.width}`; break;
      case 'M': out = this.setMode(args[0], Number(args[1])).ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      case 'v': out = `VFO${r.vfo}`; break;
      case 'V': out = this.setVfo(args[0]).ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      case 's': out = `${r.split ? 1 : 0}\nVFO${r.split ? (r.vfo === 'A' ? 'B' : 'A') : r.vfo}`; break;
      case 'S': out = this.setSplit(args[0] === '1').ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      case 't': out = String(r.ptt ? 1 : 0); break;
      case 'T': out = this.setPtt(args[0] === '1').ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      case 'j': out = String(r.rit); break;
      case 'J': out = this.setRit(Number(args[0])).ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      case 'z': out = String(r.xit); break;
      case 'Z': out = this.setXit(Number(args[0])).ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      case 'n': out = String(r.tuneStep); break;
      case 'N': out = this.setTuneStep(Number(args[0])).ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      case 'l': {
        const k = String(args[0] || '').toUpperCase();
        const v = this.snapshot().levels[k];
        if (v === undefined) { out = 'RPRT -11'; ok = false; } else out = String(v);
        break;
      }
      case 'L': {
        const res = this.setLevel(args[0], Number(args[1]));
        out = res.ok ? 'RPRT 0' : 'RPRT -1'; ok = res.ok;
        break;
      }
      case 'u': {
        const k = String(args[0] || '').toUpperCase();
        if (this.funcs[k] === undefined) { out = 'RPRT -11'; ok = false; } else out = String(this.funcs[k] ? 1 : 0);
        break;
      }
      case 'U': {
        const res = this.setFunc(args[0], args[1] === '1');
        out = res.ok ? 'RPRT 0' : 'RPRT -1'; ok = res.ok;
        break;
      }
      case '\\dump_caps': out = 'Mode simulation : capacités IC-7300 intégrées.'; break;
      case '\\get_info': out = 'IC-7300 (simulation)'; break;
      case '\\get_powerstat': out = this.state.server.powered ? '1' : '0'; break;
      case '\\set_powerstat': out = this.setPower(args[0] === '1').ok ? 'RPRT 0' : 'RPRT -1'; ok = out === 'RPRT 0'; break;
      default: out = 'RPRT -1 (commande inconnue en simulation)'; ok = false; break;
    }
    this.pushCat({ dir: 'rx', cmd: String(out), kind: 'raw', ok });
    return { ok, result: String(out) };
  }

  command(action, payload = {}) {
    switch (action) {
      case 'tune': return this.tune(payload.delta ?? payload.value);
      case 'setFreq': return this.setFrequency(payload.value ?? payload.freq);
      case 'setMode': return this.setMode(payload.value ?? payload.mode, payload.width);
      case 'setFilter': return this.setFilter(payload.value ?? payload.filter);
      case 'setWidth': return this.setWidth(payload.value ?? payload.width);
      case 'setVfo': return this.setVfo(payload.value ?? payload.vfo);
      case 'vfoSwap': return this.swapVfo();
      case 'vfoCopy': return this.copyVfo();
      case 'setSplit': return this.setSplit(payload.value);
      case 'setRit': return this.setRit(payload.value);
      case 'setXit': return this.setXit(payload.value);
      case 'setLevel': return this.setLevel(payload.name, payload.value);
      case 'setFunc': return this.setFunc(payload.name, payload.value);
      case 'setPtt': return this.setPtt(payload.value ?? payload.on, { force: payload.force });
      case 'setTuneStep': return this.setTuneStep(payload.value ?? payload.step);
      case 'band': return this.setBand(payload.value ?? payload.band);
      case 'cycleBand': return this.cycleBand(payload.value ?? 1);
      case 'setScope': return this.setScope(payload);
      case 'meterMode': return this.setMeterMode(payload.value);
      case 'power': return this.setPower(payload.value);
      case 'lock': {
        const res = this.setFunc('LOCK', payload.value);
        this.radio.locked = !!payload.value;
        return res;
      }
      case 'tuneStart': return this.startTune();
      case 'storeMemory': return this.storeMemory(payload.index, payload);
      case 'recallMemory': return this.recallMemory(payload.index);
      case 'raw': return this.raw(payload.value ?? payload.line);
      case 'clearRit': this.setRit(0); return this.setFunc('RIT', 0);
      case 'clearXit': this.setXit(0); return this.setFunc('XIT', 0);
      default: return { ok: false, error: `Action inconnue : ${action}` };
    }
  }
}

module.exports = { DemoRig, BAND_PLAN, MODE_LABEL, formatHz, bandFor, TUNE_STEPS };
