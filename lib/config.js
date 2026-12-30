'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG_FILE = process.env.SHACKCORE_CONFIG || path.join(ROOT, 'config.json');

const DEFAULT_MEMORIES = [
  { name: '20m FT8', freq: 14074000, mode: 'USB', filter: 1, width: 2400, tone: 'data' },
  { name: '20m SSB', freq: 14200000, mode: 'USB', filter: 1, width: 2400, tone: 'voice' },
  { name: '40m LSB', freq: 7100000, mode: 'LSB', filter: 1, width: 2400, tone: 'voice' },
  { name: '20m CW', freq: 14030000, mode: 'CW', filter: 2, width: 500, tone: 'cw' },
  { name: '6m FT8', freq: 50313000, mode: 'USB', filter: 1, width: 2400, tone: 'data' },
  { name: '80m LSB', freq: 3700000, mode: 'LSB', filter: 1, width: 2400, tone: 'voice' },
  { name: '30m FT8', freq: 10136000, mode: 'USB', filter: 1, width: 2400, tone: 'data' },
  { name: '15m FT8', freq: 21074000, mode: 'USB', filter: 1, width: 2400, tone: 'data' },
  { name: '10m FM', freq: 29600000, mode: 'FM', filter: 1, width: 12000, tone: 'fm' },
  { name: '17m SSB', freq: 18145000, mode: 'USB', filter: 1, width: 2400, tone: 'voice' },
  { name: '160m LSB', freq: 1840000, mode: 'LSB', filter: 1, width: 2400, tone: 'voice' },
  { name: '60m USB', freq: 5357000, mode: 'USB', filter: 1, width: 2400, tone: 'voice' },
  { name: '12m FT8', freq: 24915000, mode: 'USB', filter: 1, width: 2400, tone: 'data' },
  { name: '10m SSB', freq: 28500000, mode: 'USB', filter: 1, width: 2400, tone: 'voice' },
  { name: '6m SSB', freq: 50150000, mode: 'USB', filter: 1, width: 2400, tone: 'voice' },
  { name: '4m FM', freq: 70200000, mode: 'FM', filter: 1, width: 12000, tone: 'fm' },
];

const MEMORY_SLOTS = 16;

const DEFAULT_MACROS = {
  cw: [
    { label: 'CQ', text: 'CQ CQ DE {CALL} {CALL} K' },
    { label: 'RAPPORT', text: '{TO} DE {CALL} UR 599 599 K' },
    { label: '73', text: '{TO} DE {CALL} 73 SK' },
  ],
  rtty: [
    { label: 'CQ', text: 'CQ CQ DE {CALL} {CALL} CQ' },
    { label: 'RAPPORT', text: '{TO} DE {CALL} 599 599 K' },
    { label: '73', text: '{TO} DE {CALL} 73 SK' },
  ],
  js8: [
    { label: 'CQ', text: 'CQ CQ DE {CALL} {CALL} K' },
    { label: 'QSL', text: 'QSL {TO} DE {CALL}' },
    { label: '73', text: '73 {TO} DE {CALL}' },
  ],
  mercury: [
    { label: 'CQ', text: 'CQ CQ DE {CALL} {CALL} K' },
    { label: 'QSL', text: 'QSL {TO} DE {CALL}' },
    { label: '73', text: '73 {TO} DE {CALL}' },
  ],
};

function sanitizeMacros(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const mode of ['cw', 'rtty', 'js8', 'mercury']) {
    if (!Array.isArray(src[mode])) continue;
    out[mode] = src[mode].slice(0, 12).map((m) => ({
      label: String(m?.label || '').trim().slice(0, 16),
      text: String(m?.text || '').trim().slice(0, 500),
    })).filter((m) => m.text);
  }
  return out;
}


function normalizeMemories(list) {
  const src = Array.isArray(list) ? list : [];
  return Array.from({ length: MEMORY_SLOTS }, (_, i) => {
    const m = clone(src[i] || DEFAULT_MEMORIES[i] || {
      name: `M${i + 1}`, freq: 14074000, mode: 'USB', filter: 1, width: 2400, tone: 'voice',
    });
    if (typeof m.tuner !== 'boolean') m.tuner = true;
    return m;
  });
}

const DEFAULTS = {
  language: 'fr',
  auth: null,
  swlEnabled: true,
  station: { callsign: '', operator: '', nationality: '', country: '', timezone: '', qra: '' },
  setupComplete: false,
  radeMessage: '',
  // Racine des médias (SSTV, CQ, enregistrements…). Vide = ~/ShackCore.
  mediaRoot: '',
  audioProfiles: {},
  privacy: {
    updateCheck: true,
    shareVersion: false,
    shareStation: false,
    shareHub: false,
    policyVersion: 1,
    promptSeenVersion: 0,
    versionConsentAt: 0,
    stationConsentAt: 0,
    hubConsentAt: 0,
  },
  rig: {
    mode: 'hamlib', // hamlib | external
    model: 3073,
    port: process.platform === 'win32' ? 'COM3' : '/dev/ttyUSB0',
    baud: 115200,
    civAddr: 148, // 0x94
    pollMs: 500,
    host: '127.0.0.1',
    tcpPort: 4533,
    autoReconnect: true,
    spectrum: true,
    multicastAddr: '239.255.73.73',
    multicastPort: 4534,
  },
  scope: {
    span: 50000,
    speed: 'fast',
    avg: 0,
    ref: -10,
    displayMode: 'FLUID',
    spectrum3d: false,
    palette: 'classic',
    mode: 'FIX',
    hold: false,
    peak: true,
    waterfallSpeed: 6,
    waterfallAvg: 4,
  },
  filters: {
    // largeurs par défaut des FIL1/2/3, en Hz
    USB: [2400, 1800, 600],
    LSB: [2400, 1800, 600],
    CW: [500, 250, 50],
    CWR: [500, 250, 50],
    RTTY: [500, 250, 50],
    RTTYR: [500, 250, 50],
    AM: [6000, 3000, 1500],
    'AM-D': [6000, 3000, 1500],
    FM: [12000, 8000, 4000],
    'FM-D': [12000, 8000, 4000],
    PKTUSB: [2400, 1800, 600],
    PKTLSB: [2400, 1800, 600],
  },
  ui: {
    pttOnSpace: true,
    showCatLog: true,
    bootMinimumMs: 900,
    scanStep: 1000,
    sstvAutoSave: false,
  },
  macros: DEFAULT_MACROS,
  // Derniers périphériques audio utilisés (libellés système, portables d'un
  // navigateur à l'autre). Les identifiants restent propres au navigateur.
  audio: {
    inputLabel: '',
    outputLabel: '',
    micLabel: '',
    txLabel: '',
  },
  memories: DEFAULT_MEMORIES,
};

function normalizePrivacy(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const stamp = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n > 1e12 ? Math.floor(n / 1000) : Math.trunc(n);
  };
  return {
    updateCheck: src.updateCheck !== false,
    shareVersion: src.shareVersion === true,
    shareStation: src.shareStation === true,
    shareHub: src.shareHub === true,
    policyVersion: Math.max(1, Math.trunc(Number(src.policyVersion) || 1)),
    promptSeenVersion: Math.max(0, Math.trunc(Number(src.promptSeenVersion) || 0)),
    versionConsentAt: stamp(src.versionConsentAt),
    stationConsentAt: stamp(src.stationConsentAt),
    hubConsentAt: stamp(src.hubConsentAt),
  };
}

function normalizeAudioLabels(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const pick = (value) => (typeof value === 'string' ? value.trim().slice(0, 200) : '');
  return {
    inputLabel: pick(src.inputLabel),
    outputLabel: pick(src.outputLabel),
    micLabel: pick(src.micLabel),
    txLabel: pick(src.txLabel),
  };
}

function normalizeAudioProfile(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const text = (value, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const bool = (value) => value === true;
  const number = (value, lo, hi, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  };
  return {
    inputId: text(src.inputId), outputId: text(src.outputId),
    micId: text(src.micId), txId: text(src.txId),
    inputLabel: text(src.inputLabel), outputLabel: text(src.outputLabel),
    micLabel: text(src.micLabel), txLabel: text(src.txLabel),
    inputGain: number(src.inputGain, 0, 2, 1),
    volume: number(src.volume, 0, 1, 0.7),
    txGain: number(src.txGain, 0, 2, 1),
    txVolume: number(src.txVolume, 0, 1, 0.8),
    monitor: src.monitor !== false,
    autoStart: src.autoStart !== false,
    consent: bool(src.consent),
    inputChosen: bool(src.inputChosen), outputChosen: bool(src.outputChosen),
    micChosen: bool(src.micChosen), txChosen: bool(src.txChosen),
    savedAt: Math.max(0, Math.trunc(Number(src.savedAt) || Date.now())),
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepMerge(base, extra) {
  if (!extra || typeof extra !== 'object') return clone(base);
  const out = Array.isArray(base) ? clone(base) : { ...base };
  for (const [key, value] of Object.entries(extra)) {
    if (value === undefined) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)
        && base && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      out[key] = deepMerge(base[key], value);
    } else {
      out[key] = clone(value);
    }
  }
  return out;
}

function loadConfig() {
  let stored = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      stored = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch (err) {
    console.warn('[config] lecture impossible :', err.message);
  }
  const legacyScope = stored && typeof stored.scope === 'object' && typeof stored.scope.displayMode === 'undefined'
    ? stored.scope : null;
  const config = deepMerge(DEFAULTS, stored);
  if (typeof config.mediaRoot !== 'string') config.mediaRoot = '';
  config.mediaRoot = config.mediaRoot.trim().slice(0, 500);
  config.memories = normalizeMemories(config.memories);
  config.audio = normalizeAudioLabels(config.audio);
  if (!config.audioProfiles || typeof config.audioProfiles !== 'object' || Array.isArray(config.audioProfiles)) config.audioProfiles = {};
  else {
    const profiles = {};
    for (const [key, profile] of Object.entries(config.audioProfiles).slice(0, 12)) {
      if (!/^[a-f0-9]{8,64}$/.test(key)) continue;
      profiles[key] = normalizeAudioProfile(profile);
    }
    config.audioProfiles = profiles;
  }
  config.scope.waterfallSpeed = Math.min(8, Math.max(1, Math.trunc(Number(config.scope.waterfallSpeed) || 6)));
  config.scope.waterfallAvg = [0, 2, 4, 8].includes(Number(config.scope.waterfallAvg)) ? Number(config.scope.waterfallAvg) : 4;
  config.scope.mode = String(config.scope.mode || 'FIX').toUpperCase() === 'CENTER' ? 'CENTER' : 'FIX';
  config.scope.displayMode = String(config.scope.displayMode || 'FLUID').toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID';
  config.scope.spectrum3d = config.scope.spectrum3d === true;
  // Avant l'interpolation, la valeur par défaut était une moyenne ×2.
  // On la remet à 0 une seule fois pour les anciennes configurations.
  if (legacyScope && Number(legacyScope.avg) === 2) config.scope.avg = 0;
  // La simulation n'est plus un mode d'exploitation : on migre toute
  // ancienne configuration vers le poste réel.
  if (!['hamlib', 'external'].includes(config.rig.mode)) config.rig.mode = 'hamlib';
  return config;
}

function publicConfig(config) {
  return {
    language: ['fr','en','es','it','pt'].includes(config.language) ? config.language : 'fr',
    station: config.station,
    setupComplete: config.setupComplete === true,
    rig: config.rig,
    scope: config.scope,
    filters: config.filters,
    ui: { pttOnSpace: config.ui.pttOnSpace, scanStep: config.ui.scanStep, sstvAutoSave: config.ui.sstvAutoSave === true },
    macros: config.macros,
    audio: normalizeAudioLabels(config.audio),
    privacy: normalizePrivacy(config.privacy),
  };
}

function saveConfig(config) {
  const tmp = CONFIG_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, CONFIG_FILE);
  try { fs.chmodSync(CONFIG_FILE, 0o600); } catch (_) {}
}

module.exports = {
  ROOT,
  CONFIG_FILE,
  DEFAULTS,
  DEFAULT_MEMORIES,
  DEFAULT_MACROS,
  MEMORY_SLOTS,
  sanitizeMacros,
  normalizeMemories,
  normalizeAudioLabels,
  normalizeAudioProfile,
  normalizePrivacy,
  loadConfig,
  saveConfig,
  publicConfig,
  deepMerge,
  clone,
};
