/* ==========================================================================
   CAT Control Desk · logique client
   ========================================================================== */
(() => {
  'use strict';

  // Le lanceur Electron ajoute ?desktop=1 : les écrans de démarrage et de
  // préconfiguration prennent alors les proportions du plein écran.
  try {
    if (new URLSearchParams(location.search).get('desktop') === '1') document.body.classList.add('desktop-shell');
  } catch (_) {}

  // ------------------------------------------------------------- utilitaires
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const now = () => Date.now();

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function fmtHz(hz) {
    // le poste : résolution de 10 Hz. On supprime le chiffre des unités :
    // 14 074 000 Hz s'affiche 14.074.00 (et non 14.074.000).
    const n = Math.round((Number(hz) || 0) / 10) * 10;
    const raw = String(n);
    const d = raw.length > 2 ? raw.slice(0, -1) : raw;
    if (d.length <= 2) return d;
    const last = d.slice(-2);
    const rest = d.slice(0, -2);
    const khz = rest.slice(-3);
    const mhz = rest.slice(0, -3);
    return [mhz, khz, last].filter((v) => v !== '').join('.');
  }

  function freqHTML(hz) {
    const groups = fmtHz(hz).split('.');
    return groups.map((g, i) => `<span>${g}</span>` + (i < groups.length - 1 ? '<span class="fdot">.</span>' : '')).join('');
  }

  function fmtMhz(hz) {
    return (Math.round(Number(hz) || 0) / 1_000_000).toFixed(3);
  }

  const SCOPE_SPANS = [5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];
  const SCOPE_3D_ROWS = 40;
  const SCOPE_3D_COLS = 96;
  const WATERFALL_SCROLL_MIN = 1;
  const WATERFALL_SCROLL_MAX = 8;
  const WATERFALL_SCROLL_DEFAULT = 6;

  function waterfallScrollRows(S = state.snapshot) {
    const value = Number(S?.scope?.waterfallSpeed);
    return clamp(Number.isFinite(value) ? Math.round(value) : WATERFALL_SCROLL_DEFAULT, WATERFALL_SCROLL_MIN, WATERFALL_SCROLL_MAX);
  }
  let scopeSpanPending = null;
  let scopeSpanPendingAt = 0;
  let scopeModePending = null;
  let scopeModePendingAt = 0;
  let scopeViewPending = null;
  let scopeViewPendingAt = 0;

  function fmtSpan(span) {
    const s = Number(span) || 0;
    return '± ' + (s / 2000) + ' kHz';
  }

  function fmtStep(step) {
    const s = Number(step) || 0;
    if (s >= 1000) return (s / 1000) + ' kHz';
    return s + ' Hz';
  }

  function fmtTime(t) {
    const d = new Date(t || Date.now());
    return d.toLocaleTimeString('fr-FR', { hour12: false });
  }

  function fmtUtc(d = new Date()) {
    return d.toISOString().slice(11, 19);
  }

  function stationTimezone() {
    return state.config?.station?.timezone
      || state.snapshot?.station?.timezone
      || 'Europe/Paris';
  }

  const safeTzCache = new Map();
  const tzFormatCache = new Map();

  function safeTimezone(tz) {
    if (safeTzCache.has(tz)) return safeTzCache.get(tz);
    let safe = 'UTC';
    try {
      new Intl.DateTimeFormat('fr-FR', { timeZone: tz }).format(new Date());
      safe = tz;
    } catch (_) {}
    safeTzCache.set(tz, safe);
    return safe;
  }

  function tzFormats(tz) {
    const key = safeTimezone(tz);
    if (tzFormatCache.has(key)) return tzFormatCache.get(key);
    const loc = ({ fr: 'fr-FR', en: 'en-GB', es: 'es-ES', it: 'it-IT', pt: 'pt-PT' })[state.config?.language] || 'fr-FR';
    const formats = {
      date: new Intl.DateTimeFormat(loc, { timeZone: key, day: '2-digit', month: '2-digit', year: 'numeric' }),
      dateLong: new Intl.DateTimeFormat(loc, { timeZone: key, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      time: new Intl.DateTimeFormat(loc, { timeZone: key, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
      zone: new Intl.DateTimeFormat(loc, { timeZone: key, timeZoneName: 'short' }),
    };
    tzFormatCache.set(key, formats);
    return formats;
  }

  function fmtDateLocal(d, tz) {
    try { return tzFormats(tz).date.format(d); } catch (_) { return '--/--/----'; }
  }

  function fmtDateLong(d, tz) {
    try { return tzFormats(tz).dateLong.format(d); } catch (_) { return '--'; }
  }

  function fmtTimeLocal(d, tz) {
    try { return tzFormats(tz).time.format(d); } catch (_) { return '--:--:--'; }
  }

  function fmtZoneName(d, tz) {
    try {
      const f = tzFormats(tz).zone;
      const parts = f.formatToParts(d);
      return (parts.find((p) => p.type === 'timeZoneName')?.value || safeTimezone(tz)).toUpperCase();
    } catch (_) { return 'LOCAL'; }
  }

  function toHex(n) {
    return Number(n || 0).toString(16).toUpperCase().padStart(2, '0');
  }

  const LEVEL_PCT = new Set(['AF', 'RF', 'SQL', 'NR', 'PBT_IN', 'PBT_OUT', 'COMP',
    'MICGAIN', 'MONITOR_GAIN', 'VOXGAIN', 'ANTIVOX', 'USB_AF', 'ALC', 'RFPOWER_METER',
    'COMP_METER']);
  const LEVEL_WATT = new Set(['RFPOWER', 'RFPOWER_METER_WATTS']);

  function levelText(name, value) {
    const v = Number(value);
    if (!Number.isFinite(v)) return '—';
    if (LEVEL_WATT.has(name)) return name === 'RFPOWER' ? Math.round(v * 100) + ' W' : v.toFixed(0) + ' W';
    if (LEVEL_PCT.has(name)) return Math.round(v * 100) + ' %';
    if (name === 'NB' || name === 'KEYSPD') return Math.round(v) + (name === 'KEYSPD' ? ' WPM' : '');
    if (name === 'CWPITCH') return Math.round(v) + ' Hz';
    if (name === 'VOXDELAY') return (v * 0.1).toFixed(1) + ' s';
    if (name === 'BKINDL') return Math.round(v) + ' ms';
    if (name === 'NOTCHF_RAW' || name === 'NOTCHF') return Math.round(v) + ' Hz';
    if (name === 'PREAMP') return v === 0 ? 'OFF' : 'PRE ' + Math.round(v / 10);
    if (name === 'ATT') return v ? Math.round(v) + ' dB' : 'OFF';
    if (name === 'STRENGTH') return 'S' + (v / 6).toFixed(1);
    if (name === 'SWR') return v.toFixed(2);
    if (name === 'VD_METER') return v <= 1.5 ? (v * 13.8).toFixed(1) + ' V' : v.toFixed(1) + ' V';
    if (name === 'ID_METER') return v <= 1.5 ? (v * 20).toFixed(1) + ' A' : v.toFixed(1) + ' A';
    if (name === 'TEMP_METER') return v.toFixed(1) + ' °C';
    if (name === 'AGC') {
      return ({ 0: 'OFF', 1: 'FAST', 2: 'FAST', 3: 'SLOW', 5: 'MID', 6: 'AUTO' })[Math.round(v)] || '—';
    }
    return String(Math.round(v * 1000) / 1000);
  }

  const MODES = [
    ['LSB', 'LSB'], ['USB', 'USB'], ['AM', 'AM'], ['FM', 'FM'],
    ['CW', 'CW'], ['CWR', 'CW-R'], ['RTTY', 'RTTY'], ['RTTYR', 'RTTY-R'],
    ['PKTLSB', 'LSB-D'], ['PKTUSB', 'USB-D'], ['AM-D', 'AM-D'], ['FM-D', 'FM-D'],
  ];
  const MODE_LABEL = Object.fromEntries(MODES);

  // Modèles strictement compatibles : CI-V USB + audio USB, même famille
  // de dialogue CAT que l'IC-7300. Cette liste est volontairement fermée.
  const SUPPORTED_RIG_IDS = new Set([3056, 3061, 3062, 3063, 3067, 3070, 3073, 3075, 3078, 3081, 3085, 3094]);
  // Adresses CI-V usine, alignées sur la table icom_addr_list de Hamlib.
  const RIG_MODELS = [
    { id: 3056, name: 'IC-7800', civ: 0x6A },
    { id: 3061, name: 'IC-7200', civ: 0x76 },
    { id: 3062, name: 'IC-7700', civ: 0x74 },
    { id: 3063, name: 'IC-7600', civ: 0x7A },
    { id: 3067, name: 'IC-7410', civ: 0x80 },
    { id: 3070, name: 'IC-7100', civ: 0x88 },
    { id: 3073, name: 'IC-7300', civ: 0x94 },
    { id: 3075, name: 'IC-7850/7851', civ: 0x8E },
    { id: 3078, name: 'IC-7610', civ: 0x98 },
    { id: 3081, name: 'IC-9700', civ: 0xA2 },
    { id: 3085, name: 'IC-705', civ: 0xA4 },
    { id: 3094, name: 'IC-7300 MK2', civ: 0xB6 },
  ];

  const BANDS = [
    ['160m', '160m', 1_840_000], ['80m', '80m', 3_700_000], ['60m', '60m', 5_354_500],
    ['40m', '40m', 7_074_000], ['30m', '30m', 10_136_000], ['20m', '20m', 14_074_000],
    ['17m', '17m', 18_100_000], ['15m', '15m', 21_074_000], ['12m', '12m', 24_915_000],
    ['10m', '10m', 28_074_000], ['6m', '6m', 50_313_000],
  ];

  // Fréquences d'appel RTTY par bande. Les bandes basses diffèrent entre
  // l'Europe (IARU R1) et l'Amérique du Nord.
  const RTTY_CALLING_EU = {
    '160m': 1_807_000, '80m': 3_590_000, '60m': 5_354_500, '40m': 7_040_000,
    '30m': 10_140_000, '20m': 14_080_000, '17m': 18_100_000, '15m': 21_080_000,
    '12m': 24_920_000, '10m': 28_080_000, '6m': 50_300_000,
  };
  const RTTY_CALLING_US = {
    ...RTTY_CALLING_EU, '40m': 7_080_000,
  };
  const RTTY_CENTER_HZ = 2210;
  const RTTY_DEFAULT_BAUD = 45.45;
  const RTTY_DEFAULT_SHIFT_HZ = 170;
  const RTTY_BAUD_RATES = [45.45, 50, 75, 100, 110, 150, 200, 300];
  const RTTY_SHIFT_HZ = [170, 200, 425, 850];
  // JS8Call est mondial sauf la bande 30 m, où l'IARU R1 utilise 10,130
  // et la région 2 / le reste du monde 10,136.
  const JS8_CALLING_EU = {
    '160m': 1_842_000, '80m': 3_578_000, '60m': 5_357_000, '40m': 7_078_000,
    '30m': 10_130_000, '20m': 14_078_000, '17m': 18_104_000, '15m': 21_078_000,
    '12m': 24_922_000, '10m': 28_078_000, '6m': 50_318_000,
  };
  const JS8_CALLING_US = {
    ...JS8_CALLING_EU, '30m': 10_136_000,
  };
  // Fréquences d'appel FreeDV/RADEv1 par bande. La première est la
  // fréquence par défaut ; certaines bandes ont une seconde fréquence
  // d'appel communautaire. Les QSY sont calculées à ±3, ±6 et ±9 kHz.
  const RADE_BANDS = {
    '160m': [1_870_000],
    '80m': [3_625_000, 3_643_000, 3_693_000, 3_697_000, 3_803_000],
    '60m': [5_368_500, 5_403_500],
    '40m': [7_177_000, 7_197_000],
    '20m': [14_236_000, 14_240_000],
    '17m': [18_118_000],
    '15m': [21_313_000],
    '12m': [24_933_000],
    '10m': [28_330_000, 28_720_000],
  };
  const RADE_QSY_OFFSETS = [3, 6, 9];
  const RADE_DEFAULT_BAND = '40m';
  const RADE_DEFAULT_FILTER = 1; // documentation FreeDV : filtre le plus large
  const RADE_FILTER_WIDTHS = [3000, 1800, 600];

  const JS8_SUBMODES = { 0: 15, 1: 10, 2: 6, 4: 30, 8: 4 };
  const JS8_SUBMODE_NAMES = { 0: 'NORMAL', 1: 'FAST', 2: 'JS8 40', 4: 'SLOW', 8: 'JS8 60' };
  const JS8_DEFAULT_FILTER = 1; // documentation JS8 : filtre le plus large (~3 kHz)
  // SSTV : l'Amérique du Nord utilise 3,845 / 7,171 MHz ; l'Europe
  // privilégie 3,730 / 7,043 MHz. Les autres bandes sont communes.
  const SSTV_CALLING_EU = {
    '160m': 1_890_000, '80m': 3_730_000, '40m': 7_043_000, '20m': 14_230_000,
    '17m': 18_160_000, '15m': 21_340_000, '12m': 24_940_000,
    '10m': 28_680_000, '6m': 50_950_000,
  };
  const SSTV_CALLING_US = {
    ...SSTV_CALLING_EU, '80m': 3_845_000, '40m': 7_171_000,
  };
  // Région déduite du fuseau horaire choisi à l'initialisation. Les
  // indicatifs américains et canadiens servent de secours.
  function stationCallingRegion() {
    const tz = String(state.config?.station?.timezone || '').toLowerCase();
    if (tz.startsWith('america/') || tz.startsWith('us/') || tz.startsWith('canada/')) return 'US';
    if (tz.startsWith('europe/')) return 'EU';
    // UTC/Etc/UTC ne tranchent pas : l'indicatif décide (W/K/N/VE/VA = US,
    // les autres = EU par défaut).
    const call = String(state.config?.station?.callsign || '').toUpperCase();
    if (/^(K|W|N|A[A-K]?|VE|VA)[0-9]/.test(call)) return 'US';
    return 'EU';
  }

  const SSTV_MODES = ['M1', 'M2', 'R36', 'R72', 'PD90', 'PD120', 'PD180'];
  const VOICE_MODES = new Set(['USB', 'LSB', 'AM', 'FM']);
  const SSTV_WASM_DURATION = {
    Scottie1: 110.5, Scottie2: 71.5, ScottieDx: 270, Martin1: 115.2, Martin2: 58,
    Robot36: 36.9, Robot72: 72.9, WrasseSc2180: 182.8, PasokonP3: 203.6,
    PasokonP5: 305, PasokonP7: 406, Pd50: 50.6, Pd90: 91, Pd120: 126.9,
    Pd160: 161.6, Pd180: 188, Pd240: 249, Pd290: 289,
  };
  const CW_DEFAULT_FILTER = 1;   // filtre le plus large du poste : meilleur décodage CW
  const RTTY_DEFAULT_FILTER = 1; // 500 Hz : adapté au shift AFSK de 170 Hz
  const RTTY_FILTER_WIDTHS = [500, 250, 50];
  const SSTV_DEFAULT_FILTER = 1; // 2400 Hz : meilleur compromis pour le SSTV
  const SSTV_MAX_TX_SEC = 330; // modes PD longs + marge de sécurité

  const TUNE_STEPS = [10, 100, 1000, 5000, 9000, 10000, 12500, 25000];
  const STEP_CYCLE = [10, 100, 1000];

  // Le pas de 10 Hz n'est disponible que lorsque le RIT/XIT est actif, ou
  // temporairement lorsqu'un autotune vient de se caler sur une fréquence
  // fine. Un réglage manuel de fréquence annule cette exception.
  function ritXitFine(S = state.snapshot) {
    return !!(S?.radio?.ritOn || S?.radio?.xitOn);
  }
  function fineTuneAllowed(S = state.snapshot) {
    return ritXitFine(S) || !!S?.radio?.fineUnlock;
  }
  function manualTuneGrid(S = state.snapshot) {
    return ritXitFine(S) ? 10 : 100;
  }
  function roundManualTuneHz(hz, S = state.snapshot) {
    const grid = manualTuneGrid(S);
    return Math.round((Number(hz) || 0) / grid) * grid;
  }
  function lockAutoFine(S = state.snapshot) {
    if (!S?.radio?.fineUnlock) return;
    S.radio.fineUnlock = false;
    if (!ritXitFine(S) && Number(S.radio.tuneStep) === 10) S.radio.tuneStep = 100;
  }
  function tuneGrid(S = state.snapshot) {
    return fineTuneAllowed(S) ? 10 : 100;
  }
  function roundTuneHz(hz, S = state.snapshot) {
    const grid = tuneGrid(S);
    return Math.round((Number(hz) || 0) / grid) * grid;
  }
  function allowedTuneSteps(S = state.snapshot) {
    return fineTuneAllowed(S) ? TUNE_STEPS : TUNE_STEPS.filter((step) => step !== 10);
  }
  function allowedStepCycle(S = state.snapshot) {
    return fineTuneAllowed(S) ? STEP_CYCLE : STEP_CYCLE.filter((step) => step !== 10);
  }
  function effectiveTuneStep(S = state.snapshot) {
    const step = Number(S?.radio?.tuneStep) || 100;
    return (!fineTuneAllowed(S) && step === 10) ? 100 : step;
  }

  const SPAN_OPTIONS = [
    [5000, '± 2.5 kHz'], [10000, '± 5 kHz'], [25000, '± 12.5 kHz'],
    [50000, '± 25 kHz'], [100000, '± 50 kHz'], [250000, '± 125 kHz'],
    [500000, '± 250 kHz'], [1000000, '± 500 kHz'],
  ];

  // ------------------------------------------------------------------- état
  let guestDisabledObserver = null;
  const state = {
    snapshot: null,
    env: null,
    config: null,
    auth: {
      tabId: '',
      role: 'anonymous',
      origin: null,
      pending: false,
      status: null,
      language: 'fr',
      pollTimer: null,
      gateVisible: false,
      popupTimer: null,
      popupCountdown: null,
      guestExpiresAt: 0,
    },
    system: { timer: null, inFlight: false, data: null },
    settingsOpen: false,
    settingsEmbedded: false,
    settingsMenuOpen: false,
    scopeTouchMoved: false,
    modeIntegrated: null,
    modeIntegrationRefs: null,
    settingsTab: 'conn',
    media: { info: null, importTarget: '', importing: false, recordings: [], recordingsTotal: 0, recordingsDir: '', recordingsLoading: false },
    catOpen: false,
    displayFreq: null,
    lastTuneAt: 0,
    tunePending: 0,
    tuneTimer: null,
    vfoSnapFrom: null,
    vfoSnapAt: 0,
    stepFixAt: 0,
    lastCat: null,
    catLog: [],
    catFilter: '',
    bootDoneAt: null,
    pageLoadedAt: now(),
    bootHidden: false,
    pttDown: false,
    powerBusy: false,
    spaceDown: false,
    scanOn: false,
    scanTimer: null,
    localLevels: {},
    localUntil: 0,
    levelTimers: new Map(),
    audioAutoStarted: false,
    audioAutoStart: true,
    audioConsent: false,
    audioResumeArmed: false,
    clientLocal: true,
    remoteAudio: false,
    remoteAudioSocket: null,
    remoteAudioNext: 0,
    remoteAudioDest: null,
    audioPermissionDenied: false,
    meterSmooth: null,
    meterTargetFrac: null,
    meterLastAnim: 0,
    meterAnimating: false,
    vuPair: 1,
    meterTxPair: 'PO',
    meterWasTx: false,
    dialRot: 0,
    mouseScope: null,
    scope: {
      canvas: null, ctx: null, w: 0, h: 0, dpr: 1, specH: 0, waterH: 0,
      wf: null, wfCtx: null, wfW: 512,
      avgBins: null, peakBins: null, holdBins: null, wfAvgBins: null, wfHistory: [],
      lastPacketAt: 0, lastHudSig: '', lastCenter: 0, lastSpan: 0, lastPalette: '', lastMode: '',
      interpFrom: null, interpTo: null, interpStart: 0, interpDuration: 0, interpActive: false, interpBins: null,
      lastPacketTimestamp: 0,
      estimate: { ts: 0, bins: null },
      colorMap: null, dirty: true,
    },
    audio: {
      active: false, ctx: null, stream: null, source: null,
      inputGainNode: null, inputAnalyser: null,
      outputGainNode: null, outputAnalyser: null,
      mediaDest: null, sink: null,
      level: 0, inputLevel: 0, outputLevel: 0, peak: 0,
      devices: { inputs: [], outputs: [] },
      inputId: '', outputId: '', inputGain: 1, volume: 0.7, monitor: true,
      inputLabel: '', outputLabel: '',
      inputChosen: false, outputChosen: false, labelsReady: false, lastDraw: 0,
      serverLabelsLoaded: false,
      // Liste des périphériques vus lors de la dernière session (id + libellé).
      known: { inputs: [], outputs: [] },
    },
    txAudio: {
      active: false, ctx: null, stream: null, source: null,
      inputGainNode: null, inputAnalyser: null,
      outputGainNode: null, outputAnalyser: null,
      mediaDest: null, sink: null,
      inputLevel: 0, outputLevel: 0,
      micId: '', txId: '', gain: 1, volume: 0.8,
      micLabel: '', txLabel: '', micChosen: false, txChosen: false,
      gateOpen: false, lastDraw: 0, voiceChain: null,
    },
    voice: { profile: 'standard' },
    beepRoger: {
      profile: 'off', timer: null, tone: null, releaseSource: 'ui',
      micMuted: false, tx: null,
    },
    memSlot: 0,
    lastPotBar: 0,
    js8: {
      open: false, band: null, filter: 1, submode: 0, baseHz: 1500, returnCtx: null, target: '@ALLCALL', autoAck: false, lastText: '', autoReplies: new Map(),
      module: null, loadPromise: null, decoder: null, loadError: '',
      rxBuffer: null, rxWritePos: 0, rxPhase: 0, lastSlot: {}, lastTxSlot: -1,
      timer: null, decoding: false, messages: [], stations: new Map(), chains: [],
      txQueue: [], prepared: null, txBusy: false, txCtx: null, txNode: null, txSink: null, txTimer: null,
      status: 'En attente d’un créneau UTC.', lastSpectrum: 0, spectrumW: 0, spectrumH: 0,
      switchingUntil: 0, lastSignalAt: 0, lastStationSweep: 0, lastHbAt: 0, serverRx: false, serverTimer: null, serverSeq: 0, rxEpoch: 0, inbox: [], inboxUnread: 0, inboxTimer: null,
    },
    mercury: { open: false, timer: null, status: null, busy: false, error: '', started: false, rxEpoch: 0 },
    qso: { open: false, entries: [], editingId: '', search: '', loaded: false, loading: false, macroDraft: null, macroMode: 'cw', macrosOpen: false },
    recorder: { recording: false, busy: false, mediaRecorder: null, dest: null, source: null, chunks: [], mime: '', startedAt: 0 },
    cqRec: { phase: 'idle', mediaRecorder: null, stream: null, ownsStream: false, chunks: [], mime: '', startedAt: 0, tick: null, autoStop: null, aborted: false, uiKey: '' },
    diffusion: { running: false, busy: false, name: '', error: '', timer: null, libraryOpen: false, files: [], total: 0, dir: '', loading: false, importing: false },
    cqOpen: false,
    radeHelpOpen: false,
    modeHelpOpen: null,
    reporter: { open: false, timer: null, stations: [], connected: false, error: '', updatedAt: 0, total: 0 },
    rade: {
      open: false, enabled: false, loading: false, modem: null, returnCtx: null, message: '', version: 'v1', renderedVersion: null, rxOnly: false,
      filter: 1, width: 3000, switchingUntil: 0, band: null, freq: null, pttActive: false, monitor: false,
      modeRequested: '', modeRequestedAt: 0,
      cq: { active: false, source: null, gain: null, timer: null, buffer: null, loadedName: '', loadedType: '', bytes: null, duration: 0 },
      rxGain: null, txQueue: [], nextPlay: 0, micNode: null, outNode: null,
      silentNode: null, rawRxConnected: true, rawTxConnected: true, eooTimer: null,
      sync: false, snr: 0, freqOffset: 0, callsign: '',
      spectra: { rx: null, mic: null, lastDraw: 0 },
    },
    cw: {
      open: false, dismissed: false, syncGuard: null, decoder: null, tap: null, tapSink: null,
      messageInit: false, messageCall: '', lastSpectrum: 0, audioError: '', txPending: false, workletCtx: null, wasTx: false, needsFilter: false, filterPending: false, filterAttemptAt: 0, returnCtx: null,
      deepWorker: null, useDeep: false, deepAccum: [], deepLast: 0, deepPhase: 0, deepReady: false, deepCommitted: '', deepPending: '', deepBusy: false, deepPrev: null, deepLp: 0, serverRx: false, serverTimer: null, serverText: '', rxEpoch: 0,
      vfoDir: 1, lastTune: null, tuneAt: 0, signals: [], integrated: false, intStateObserver: null,
      multi: { enabled: false, pitch: 1000, worker: null, ready: false, busy: false, accum: [], prev: null, phase: 0, lp: 0, last: 0, committed: '', pending: '', filter: null, filterPitch: 0 },
      auto: { active: false, timer: null, dir: 1, checked: false, pending: null, steps: 0, busy: false, lastFreq: null, lastFreqAt: 0, lastSignalAt: 0, commandAt: 0 },
    },
    rtty: {
      open: false, decoder: null, band: null, sideband: 'USB', reverse: false, filter: 1, switchingUntil: 0, returnCtx: null,
      lastSpectrum: 0, lastTune: null, tuneAt: 0, messageInit: false, messageCall: '', txPending: false,
      auto: { active: false, continuous: false, timer: null, dir: 1, checked: false, pending: null, steps: 0, busy: false, lastFreq: null, lastFreqAt: 0, lastSignalAt: 0, commandAt: 0 },
      needsFilter: false, deepWorker: null, useDeep: false, centerHz: 800, baud: RTTY_DEFAULT_BAUD, shiftHz: RTTY_DEFAULT_SHIFT_HZ, profile: 'auto', altDecoder: null, altText: '', lastCall: '', lastAlertAt: 0, alert: false, serverRx: false, serverTimer: null, serverText: '', rxEpoch: 0,
      tx: { active: false, ctx: null, source: null, sink: null, mediaDest: null, timer: null },
    },
    sstv: {
      open: false, decoder: null, band: null, mode: 'M1', modeId: 3, modes: [], wasmReady: false, useWasm: false, returnCtx: null,
      sideband: 'USB', filter: SSTV_DEFAULT_FILTER, switchingUntil: 0, sourceImage: null, sourceName: '', rxImage: null,
      rx: { chunks: [], length: 0, sampleRate: 48000, lastSignalAt: 0, started: false, timer: null, decoding: false },
      tx: { active: false, ctx: null, source: null, sink: null, mediaDest: null, timer: null },
      autoSave: false, autoSaveDir: '', autoSaveBusy: false, autoSaveSaved: 0, lastSavedSeq: 0, slantPx: 0, rxOriginal: null, cwId: true,
      serverRx: false, serverTimer: null, serverSeq: 0, serverRows: 0, saveNoticeUntil: 0,
      galleryOpen: false, galleryImages: [], galleryTotal: 0, galleryRole: '', galleryCanDelete: false,
      gallerySessionOnly: false, galleryDir: '', galleryIndex: -1, galleryLoading: false,
      previewMode: null, rxPreviewTimer: null, rxComplete: false,
      txOpen: false, txImages: [], txTotal: 0, txDir: '', txLoading: false, txImporting: false,
      txEdit: { template: 'call', text: '', textPos: 'top', rotation: 0, zoom: 1, panX: 0.5, panY: 0.5 },
    },
    lastVoice: null,
    digitalReturnChecked: false,
    restorePending: false,
    selectedMemory: null,
    expertSig: '',
    bootStatusText: 'Connexion au serveur…',
    startupComplete: false,
    startupReady: false,
    autoTune: { enabled: false, candidate: null, stable: 0, lastTune: 0, busy: false },
    autoModeProfiles: true,
    autoAlignOnOpen: true,
    openAlign: null,
    defaultProfileApplied: false,
    lastStatusMessage: '',
    lastStatusAt: 0,
    lastErrorMessage: '',
    lastErrorAt: 0,
  };

  // --------------------------------------------------------------------- SSTV
  function sstvSidebandForFreq(hz) {
    const f = Number(hz) || 0;
    // 60 m est une exception : USB malgré une fréquence inférieure à 10 MHz.
    if (f >= 5_351_500 && f <= 5_406_500) return 'USB';
    return f < 10_000_000 ? 'LSB' : 'USB';
  }

  function sstvModeLabel() {
    if (state.sstv.useWasm) return state.sstv.mode || 'SSTV';
    return window.SstvCodec?.MODES?.[state.sstv.mode]?.name || state.sstv.mode || 'SSTV';
  }

  function sstvModeInfo() {
    if (state.sstv.useWasm) {
      return state.sstv.modes.find((m) => m.id === state.sstv.modeId) || null;
    }
    return window.SstvCodec?.MODES?.[state.sstv.mode] || null;
  }

  async function loadSstvWasm() {
    if (!window.SstvWasm) return false;
    try {
      await window.SstvWasm.load('/sstv.wasm');
      state.sstv.modes = window.SstvWasm.modes || [];
      state.sstv.wasmReady = state.sstv.modes.length > 0;
      state.sstv.useWasm = state.sstv.wasmReady;
      if (state.sstv.useWasm) {
        const preferred = state.sstv.modes.find((m) => m.raw === 'Martin1') || state.sstv.modes[0];
        state.sstv.modeId = preferred.id;
        state.sstv.mode = preferred.raw;
      }
      populateSstvModes();
      return state.sstv.useWasm;
    } catch (err) {
      state.sstv.useWasm = false;
      state.sstv.wasmReady = false;
      populateSstvModes();
      return false;
    }
  }

  function populateSstvModes() {
    const sel = $('#sstvMode');
    if (!sel) return;
    if (state.sstv.useWasm) {
      sel.innerHTML = state.sstv.modes.map((m) => `<option value="${m.id}">${m.name}</option>`).join('');
      sel.value = String(state.sstv.modeId);
    } else if (window.SstvCodec) {
      sel.innerHTML = SSTV_MODES.map((id) => {
        const m = window.SstvCodec.MODES[id];
        return `<option value="${id}">${m ? m.name : id}</option>`;
      }).join('');
      sel.value = state.sstv.mode;
    }
  }

  function sstvDurationForMode(id) {
    if (state.sstv.useWasm) {
      return SSTV_WASM_DURATION[state.sstv.mode] || 0;
    }
    const m = window.SstvCodec?.MODES?.[id];
    if (!m) return 0;
    const periods = window.SstvCodec.isPd(id) ? m.lines / 2 : m.lines;
    return 0.9 + periods * m.line;
  }

  function bindSstvWindow() {
    bindModeSpectrumWheel('sstvSpectrum');
    bindModeSpectrumDrag('sstvSpectrum');
    bindModeFrequencyWheel('sstvFreq');
    const overlay = $('#sstvOverlay');
    if (!overlay) return;
    populateSstvModes();
    $('#sstvSave')?.addEventListener('click', (event) => {
      event.preventDefault();
      void saveSstvImage();
    });
    $('#sstvClose')?.addEventListener('click', () => closeSstvWindow());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeSstvWindow(); });
    document.addEventListener('keydown', (e) => {
      if (state.sstv.txOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeSstvTxLibrary();
        }
        return;
      }
      if (state.sstv.previewMode === 'rx' && e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeSstvPreview();
        return;
      }
      if (state.sstv.galleryOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (state.sstv.galleryIndex >= 0) closeSstvPreview();
          else closeSstvGallery();
          return;
        }
        if (state.sstv.galleryIndex >= 0 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          moveSstvPreview(e.key === 'ArrowLeft' ? -1 : 1);
          return;
        }
      }
      if (e.key === 'Escape' && state.sstv.open) closeSstvWindow();
    });
    $('#sstvMode')?.addEventListener('change', (e) => {
      if (state.sstv.useWasm) {
        state.sstv.modeId = Number(e.target.value);
        const m = state.sstv.modes.find((x) => x.id === state.sstv.modeId);
        state.sstv.mode = m ? m.raw : 'Martin1';
      } else {
        state.sstv.mode = e.target.value;
      }
      renderSstvPreview();
      updateSstvDuration();
    });
    $('#sstvSideband')?.addEventListener('change', (e) => setSstvSideband(e.target.value));
    $('#sstvChoose')?.addEventListener('click', openSstvTxLibrary);
    $('#sstvFile')?.addEventListener('change', (e) => { const file = e.target.files?.[0]; e.target.value = ''; void importSstvImage(file); });
    $('#sstvTest')?.addEventListener('click', () => { state.sstv.sourceImage = null; state.sstv.sourceName = ''; resetSstvEditGeometry(); renderSstvPreview(); });
    {
      const edit = sstvEditState();
      try {
        const savedTemplate = localStorage.getItem('shackcore.sstvTemplate');
        if (['call', 'call_qra', 'info', 'frame', 'cq', 'none'].includes(savedTemplate)) edit.template = savedTemplate;
        const savedText = localStorage.getItem('shackcore.sstvOverlayText');
        if (savedText != null) edit.text = savedText.slice(0, 32);
        const savedPos = localStorage.getItem('shackcore.sstvOverlayTextPos');
        if (['top', 'center', 'bottom'].includes(savedPos)) edit.textPos = savedPos;
      } catch (_) {}
      const chooseTemplate = $('#sstvTemplate');
      chooseTemplate?.addEventListener('change', () => {
        edit.template = ['call', 'call_qra', 'info', 'frame', 'cq', 'none'].includes(chooseTemplate.value) ? chooseTemplate.value : 'call';
        try { localStorage.setItem('shackcore.sstvTemplate', edit.template); } catch (_) {}
        renderSstvPreview();
      });
      const textInput = $('#sstvOverlayText');
      textInput?.addEventListener('input', () => {
        edit.text = String(textInput.value || '').slice(0, 32);
        try { localStorage.setItem('shackcore.sstvOverlayText', edit.text); } catch (_) {}
        renderSstvPreview();
      });
      const posSelect = $('#sstvOverlayTextPos');
      posSelect?.addEventListener('change', () => {
        edit.textPos = ['top', 'center', 'bottom'].includes(posSelect.value) ? posSelect.value : 'top';
        try { localStorage.setItem('shackcore.sstvOverlayTextPos', edit.textPos); } catch (_) {}
        renderSstvPreview();
      });
      const zoom = $('#sstvZoom');
      zoom?.addEventListener('input', () => {
        edit.zoom = clamp(Number(zoom.value) || 1, 1, 2);
        setText('sstvZoomOut', `${Math.round(edit.zoom * 100)} %`);
        renderSstvPreview();
      });
      const panX = $('#sstvPanX');
      panX?.addEventListener('input', () => { edit.panX = clamp(Number(panX.value) || .5, 0, 1); renderSstvPreview(); });
      const panY = $('#sstvPanY');
      panY?.addEventListener('input', () => { edit.panY = clamp(Number(panY.value) || .5, 0, 1); renderSstvPreview(); });
      $('#sstvRotate')?.addEventListener('click', () => {
        edit.rotation = (Number(edit.rotation || 0) + 90) % 360;
        syncSstvEditControls();
        renderSstvPreview();
      });
      $('#sstvResetEdit')?.addEventListener('click', () => {
        resetSstvEditGeometry();
        renderSstvPreview();
      });
      syncSstvEditControls();
    }
    $('#sstvSend')?.addEventListener('click', () => sendSstv());
    $('#sstvStop')?.addEventListener('click', () => stopSstvTx());
    $('#sstvAutoSave')?.addEventListener('click', () => setSstvAutoSave(!state.sstv.autoSave));
    $('#sstvGalleryBtn')?.addEventListener('click', openSstvGallery);
    $('#sstvGalleryClose')?.addEventListener('click', closeSstvGallery);
    $('#sstvGalleryRefresh')?.addEventListener('click', () => void refreshSstvGallery());
    $('#sstvTxClose')?.addEventListener('click', closeSstvTxLibrary);
    $('#sstvTxRefresh')?.addEventListener('click', () => void refreshSstvTxFiles());
    $('#sstvTxImport')?.addEventListener('click', () => $('#sstvFile')?.click());
    $('#sstvTxOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSstvTxLibrary(); });
    {
      const txOverlay = $('#sstvTxOverlay');
      const txWindow = txOverlay?.querySelector('.sstv-tx-library-window');
      if (txOverlay && txWindow) {
        txOverlay.addEventListener('dragover', (e) => { e.preventDefault(); txWindow.classList.add('drop-active'); });
        txOverlay.addEventListener('dragleave', (e) => { if (!txWindow.contains(e.relatedTarget)) txWindow.classList.remove('drop-active'); });
        txOverlay.addEventListener('drop', (e) => {
          e.preventDefault();
          txWindow.classList.remove('drop-active');
          const file = e.dataTransfer?.files?.[0];
          if (file) void importSstvImage(file);
        });
      }
    }
    $('#sstvTxGrid')?.addEventListener('click', (e) => {
      const remove = e.target.closest?.('[data-tx-delete]');
      if (remove) { e.preventDefault(); void deleteSstvTxImage(Number(remove.dataset.txDelete)); return; }
      const open = e.target.closest?.('[data-tx-open]');
      if (open) { e.preventDefault(); void loadSstvTxImage(String(open.dataset.txOpen)); }
    });
    $('#sstvGalleryOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSstvGallery(); });
    $('#sstvGalleryGrid')?.addEventListener('click', (e) => {
      const remove = e.target.closest?.('[data-gallery-delete]');
      if (remove) {
        e.preventDefault();
        void deleteSstvGalleryImage(Number(remove.dataset.galleryDelete));
        return;
      }
      const open = e.target.closest?.('[data-gallery-open]');
      if (open) {
        e.preventDefault();
        openSstvPreview(Number(open.dataset.galleryOpen));
      }
    });
    $('#sstvRxCanvas')?.addEventListener('click', openSstvRxPreview);
    $('#sstvRxCanvas')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSstvRxPreview(); }
    });
    $('#sstvPreviewClose')?.addEventListener('click', closeSstvPreview);
    $('#sstvPreviewOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSstvPreview(); });
    $('#sstvPreviewPrev')?.addEventListener('click', () => moveSstvPreview(-1));
    $('#sstvPreviewNext')?.addEventListener('click', () => moveSstvPreview(1));
    $('#sstvPreviewDelete')?.addEventListener('click', () => void deleteSstvGalleryImage(Number(state.sstv.galleryIndex)));
    try { state.sstv.cwId = localStorage.getItem('shackcore.sstvCwId') !== '0'; } catch (_) {}
    const cwId = $('#sstvCwId');
    if (cwId) {
      cwId.checked = !!state.sstv.cwId;
      cwId.addEventListener('change', () => {
        state.sstv.cwId = !!cwId.checked;
        try { localStorage.setItem('shackcore.sstvCwId', state.sstv.cwId ? '1' : '0'); } catch (_) {}
      });
    }
    $('#sstvSlant')?.addEventListener('input', (e) => {
      state.sstv.slantPx = Number(e.target.value) || 0;
      const out = $('#sstvSlantOut'); if (out) out.textContent = `${state.sstv.slantPx} px`;
      renderSstvReceivedImage();
    });
    try { state.sstv.autoSave = localStorage.getItem('shackcore.sstvAutoSave') === '1'; } catch (_) {}
    updateSstvAutoSaveUi();
    refreshSstvAutoSaveDir();
    $$('#sstvFilter button').forEach((b) => b.addEventListener('click', () => setSstvFilter(Number(b.dataset.sstvFilter))));
    $('#sstvSpectrum')?.addEventListener('click', (e) => {
      const S = state.snapshot;
      if (!S || !state.sstv.open) return;
      lockAutoFine(S);
      const rect = e.currentTarget.getBoundingClientRect();
      const center = Number(S.scope?.center || S.radio.freq);
      const span = Number(S.scope?.span || 50000);
      const hz = roundTuneHz(center - span / 2 + ((e.clientX - rect.left) / rect.width) * span, S);
      cmd('setFreq', { value: Math.max(30_000, hz), autoSideband: false });
    });
    window.addEventListener('resize', resizeSstvSpectrum);
    loadSstvWasm().then(() => { renderSstvPreview(); updateSstvDuration(); });
    renderSstvPreview();
    updateSstvDuration();
  }

  function ensureSstvDecoder() {
    if (state.sstv.useWasm) return null;
    if (!window.SstvCodec) return null;
    const sr = Number(state.audio.ctx?.sampleRate) || 48000;
    if (state.sstv.decoder && state.sstv.decoder.sampleRate === sr) return state.sstv.decoder;
    state.sstv.decoder = new window.SstvCodec.SstvDecoder({
      sampleRate: sr,
      onImage: (img) => drawSstvReceived(img),
      onStatus: (st) => {
        if (!state.sstv.open) return;
        if (st.state === 'receiving') setText('sstvRxState', `RÉCEPTION · ${st.name}`);
        else if (st.state === 'done') setText('sstvRxState', `REÇU · ${st.name}`);
        if (st.mode) setText('sstvRxMode', st.name || st.mode);
      },
      onProgress: (p) => {
        if (state.sstv.open) setText('sstvProgress', `${Math.round((p.progress || 0) * 100)} %`);
      },
    });
    return state.sstv.decoder;
  }

  function stopSstvServerRx() {
    if (state.sstv.serverTimer) { clearInterval(state.sstv.serverTimer); state.sstv.serverTimer = null; }
    state.sstv.serverRx = false;
    state.sstv.serverSeq = 0;
    api('/api/sstv/rx/stop', {}).catch(() => {});
  }

  async function pollSstvServerRx() {
    if (!state.sstv.open) return;
    try {
      const data = await api('/api/sstv/rx/status');
      const rx = data?.sstv;
      if (!rx) return;
      const notice = Date.now() < (state.sstv.saveNoticeUntil || 0);
      if (!notice && rx.inputError) {
        state.cw.audioError = rx.inputError;
        setText('sstvRxState', 'AUDIO RX SERVEUR INDISPONIBLE');
      } else if (!notice && rx.running && !rx.ready) {
        setText('sstvRxState', 'SERVEUR · INITIALISATION');
      } else if (!notice && rx.running && !rx.decoding && !rx.started) {
        setText('sstvRxState', 'EN ATTENTE · SERVEUR');
      } else if (!notice && rx.started && !rx.decoding) {
        setText('sstvRxState', `SIGNAL SERVEUR · ${rx.seconds} s`);
      } else if (!notice && rx.decoding) {
        setText('sstvRxState', 'DÉCODAGE SERVEUR…');
      }
      if (rx.partial && rx.partial.rows > state.sstv.serverRows) {
        state.sstv.serverRows = rx.partial.rows;
        const bin = atob(rx.partial.rgb);
        const rgb = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) rgb[i] = bin.charCodeAt(i);
        drawSstvPartial({
          width: rx.partial.width, height: rx.partial.height, rgb,
          mode: rx.partial.mode, name: rx.partial.mode, rows: rx.partial.rows,
        });
      }
      if (rx.image && rx.image.seq > state.sstv.serverSeq) {
        state.sstv.serverSeq = rx.image.seq;
        state.sstv.serverRows = 0;
        const bin = atob(rx.image.rgb);
        const rgb = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) rgb[i] = bin.charCodeAt(i);
        drawSstvReceived({
          width: rx.image.width,
          height: rx.image.height,
          rgb,
          mode: rx.image.mode,
          name: rx.image.mode,
          autoSlant: rx.image.autoSlant,
          complete: true,
        });
      }
      if (Number.isFinite(Number(rx.autoSaveSaved))) {
        state.sstv.autoSaveSaved = Number(rx.autoSaveSaved) || 0;
        updateSstvAutoSaveUi();
      }
    } catch (err) {
      console.debug('[SSTV serveur]', err.message);
    }
  }

  async function startSstvServerRx() {
    state.sstv.serverRx = true;
    state.sstv.serverSeq = 0;
    try {
      const data = await api('/api/sstv/rx/start', {});
      if (data?.sstv?.error) {
        state.cw.audioError = data.sstv.error;
        setText('sstvRxState', 'SERVEUR INDISPONIBLE');
        toast('SSTV RX serveur : ' + data.sstv.error, 'error', 6000);
        return;
      }
      setText('sstvRxState', 'EN ATTENTE · SERVEUR');
      if (state.sstv.serverTimer) clearInterval(state.sstv.serverTimer);
      state.sstv.serverTimer = setInterval(pollSstvServerRx, 700);
      void pollSstvServerRx();
    } catch (err) {
      setText('sstvRxState', 'SERVEUR INDISPONIBLE');
      toast('SSTV RX serveur : ' + err.message, 'error', 6000);
    }
  }

  // Les fenêtres de mode vivent désormais dans l'écran du transceiver.
  // cw-embedded reste posé pour compatibilité avec les règles CW existantes ;
  // mode-embedded porte le modèle commun à tous les modes.
  function embedModeOverlay(overlay) {
    if (!overlay) return;
    if (state.settingsOpen && state.settingsEmbedded) closeSettings();
    const screen = $('#screen');
    if (!screen) return;
    if (overlay.parentElement !== screen) screen.appendChild(overlay);
    screen.classList.add('mode-embedded');
    screen.classList.add('cw-embedded');
    document.body.classList.remove('cw-open');
    syncPortraitModeClass();
  }

  function releaseModeOverlay(overlay) {
    if (overlay && overlay.parentElement !== document.body) document.body.appendChild(overlay);
    const screen = $('#screen');
    if (screen) {
      screen.classList.remove('mode-embedded');
      screen.classList.remove('cw-embedded');
    }
    document.body.classList.remove('cw-open');
    syncPortraitModeClass();
  }

  // Les fenêtres média lancées depuis un mode restent dans la zone de ce
  // mode (ou dans l'écran du poste pour la diffusion), sans surimpression
  // plein page.
  function containMediaOverlay(overlay, hostSelector) {
    if (!overlay) return;
    const host = typeof hostSelector === 'string' ? $(hostSelector) : hostSelector;
    if (!host) return;
    // Les modes sont désormais intégrés : leur ancienne surcouche est masquée.
    // Une sous-fenêtre libre ne doit pas être déplacée dans un hôte caché.
    let target = host;
    if (host.hidden || host.getClientRects().length === 0) {
      target = document.querySelector('#modeIntegrated:not([hidden]), #cwIntegrated:not([hidden])');
    }
    if (!target) {
      if (overlay.parentElement !== document.body) document.body.appendChild(overlay);
      overlay.classList.remove('contained-layer');
      return;
    }
    if (overlay.parentElement !== target) target.appendChild(overlay);
    overlay.classList.add('contained-layer');
  }

  // En portrait, une fenêtre de mode devient une vraie modale plein écran :
  // elle masque les commandes principales, verrouille le défilement de la
  // page et la croix reste accessible dans l'en-tête collant.
  function syncPortraitModeClass() {
    const open = document.querySelector('.screen.mode-embedded > .cw-overlay:not([hidden])');
    const portrait = window.matchMedia('(orientation: portrait)').matches
      || window.innerWidth <= window.innerHeight;
    const on = !!open && portrait;
    document.body.classList.toggle('mode-portrait-open', on);
    document.documentElement.classList.toggle('mode-portrait-open', on);
  }
  window.matchMedia('(orientation: portrait)').addEventListener?.('change', syncPortraitModeClass);
  window.addEventListener('resize', syncPortraitModeClass);

  async function openSstvWindow() {
    if (state.sstv.open) { closeSstvWindow(); return; }
    if (state.cw.open) closeCwWindow({ restore: false });
    if (state.rtty.open) closeRttyWindow({ restore: false });
    if (state.js8.open) closeJs8Window({ restore: false });
    if (state.rade.open) closeRadeWindow({ restore: false });
    const S = state.snapshot;
    if (!S) return;
    const band = currentBandName(S);
    const freq = (stationCallingRegion() === 'US' ? SSTV_CALLING_US : SSTV_CALLING_EU)[band] || S.radio.freq;
    state.sstv.returnCtx = captureVoiceContext(S);
    state.sstv.open = true;
    state.sstv.band = band;
    state.sstv.sideband = sstvSidebandForFreq(freq);
    state.sstv.switchingUntil = Date.now() + 2500;
    state.sstv.filter = SSTV_DEFAULT_FILTER;
    const overlay = $('#sstvOverlay');
    if (!overlay) return;
    overlay.hidden = true;
    enterModeIntegrated('sstv');
    const side = $('#sstvSideband'); if (side) side.value = state.sstv.sideband;
    populateSstvModes();
    const modeSel = $('#sstvMode'); if (modeSel) modeSel.value = state.sstv.useWasm ? String(state.sstv.modeId) : state.sstv.mode;
    ensureSstvDecoder();
    state.sstv.decoder?.reset();
    resetSstvRxBuffer();
    if (!state.sstv.rx.watch) state.sstv.rx.watch = setInterval(sstvRxWatch, 500);
    renderSstvPreview();
    updateSstvDuration();
    updateSstvMeta(S);
    if (state.audio.active && !state.cw.tap && state.audio.ctx && state.audio.inputGainNode) {
      await attachCwTap(state.audio.ctx, state.audio.inputGainNode).catch(() => {});
    }
    refreshAudioTap();
    resizeSstvSpectrum();
    void startSstvServerRx();
    if (state.sstv.autoSave) void syncSstvAutoSaveServer(true);
    await cmd('setMode', { value: modeForAudioData('SSTV', state.sstv.sideband) }, { silent: true });
    await cmd('setFreq', { value: freq, autoSideband: false }, { silent: true });
    await cmd('setFilter', { value: SSTV_DEFAULT_FILTER }, { silent: true });
    await applyModeProfile('SSTV');
    updateSstvMeta();
    toast(`SSTV ${modeForAudioData('SSTV', state.sstv.sideband)} — ${fmtMhz(freq)} MHz`, 'info', 2600);
  }

  function closeSstvWindow(options = {}) {
    if (!state.sstv.open) return;
    const ctx = state.sstv.returnCtx;
    const restore = options.restore !== false;
    closeSstvGallery();
    closeSstvTxLibrary();
    stopSstvTx();
    state.sstv.open = false;
    const overlay = $('#sstvOverlay');
    if (overlay) overlay.hidden = true;
    leaveModeIntegrated('sstv');
    refreshAudioTap();
    state.sstv.decoder?.reset();
    if (state.sstv.rx.watch) { clearInterval(state.sstv.rx.watch); state.sstv.rx.watch = null; }
    if (state.sstv.autoSave) {
      if (state.sstv.serverTimer) { clearInterval(state.sstv.serverTimer); state.sstv.serverTimer = null; }
      state.sstv.serverRx = false;
      state.sstv.serverSeq = 0;
    } else {
      stopSstvServerRx();
    }
    stopSstvAudioFallback();
    resetSstvRxBuffer();
    state.sstv.returnCtx = null;
    restoreModeAfterVoice(restore, ctx);
  }

  function syncSstvWindow(S) {
    if (!state.sstv.open || !S) return;
    const mode = String(S.radio.mode || '').toUpperCase();
    const sideMode = sidebandOfMode(mode);
    if (!sideMode) {
      if (Date.now() - (state.sstv.switchingUntil || 0) > 1500) {
        closeSstvWindow({ restore: false });
        toast('SSTV fermé : le poste n’est plus en USB/LSB ou USB-D/LSB-D', 'warn', 2500);
      }
      return;
    }
    if (sideMode !== state.sstv.sideband && Date.now() >= (state.sstv.switchingUntil || 0)) {
      state.sstv.sideband = sideMode;
      const side = $('#sstvSideband'); if (side) side.value = sideMode;
    }
    // Une restauration asynchrone du mode précédent (RTTY 500 Hz, etc.) peut
    // réécrire le filtre après l'ouverture. SSTV doit rester sur FIL1 par défaut,
    // ou sur le filtre explicitement choisi par l'opérateur.
    const wantedFilter = clamp(Math.trunc(Number(state.sstv.filter)) || SSTV_DEFAULT_FILTER, 1, 3);
    if (Number(S.radio.filter) !== wantedFilter && Date.now() >= (state.sstv.filterRequestedUntil || 0)) {
      state.sstv.filterRequestedUntil = Date.now() + 1200;
      cmd('setFilter', { value: wantedFilter }, { silent: true });
    }
    updateSstvMeta(S);
    updateSstvTxUi();
  }

  function updateSstvMeta(S = state.snapshot) {
    if (!S) return;
    setText('sstvVfoLabel', 'VFO ' + (S.radio.vfo || 'A'));
    setText('sstvFreq', fmtHz(roundTuneHz(S.radio.freq, S)));
    setText('sstvScopeState', S.scope?.trueData ? (S.scope.stale ? 'SCOPE PÉRIMÉ' : 'SCOPE RF CI-V') : 'SCOPE INDISPONIBLE');
    setText('sstvAudioState', state.cw.audioError
      ? 'AUDIO SSTV INDISPONIBLE'
      : state.audio.active ? 'AUDIO RX ACTIF' : 'AUDIO RX INACTIF');
    setText('sstvSidebandState', state.sstv.sideband);
    setText('sstvTxState', state.sstv.tx.active ? 'ÉMISSION' : 'PRÊT');
    $$('#sstvFilter button').forEach((b) => b.classList.toggle('active', Number(b.dataset.sstvFilter) === (state.sstv.filter || SSTV_DEFAULT_FILTER)));
  }

  async function applySstvBand(bandName) {
    stopSstvTx();
    const hz = (stationCallingRegion() === 'US' ? SSTV_CALLING_US : SSTV_CALLING_EU)[bandName];
    if (!hz) { toast('Pas de fréquence SSTV usuelle sur cette bande', 'warn', 2800); return; }
    const side = sstvSidebandForFreq(hz);
    state.sstv.band = bandName;
    state.sstv.sideband = side;
    state.sstv.switchingUntil = Date.now() + 2500;
    const sideEl = $('#sstvSideband'); if (sideEl) sideEl.value = side;
    await cmd('setMode', { value: modeForAudioData('SSTV', side) }, { silent: true });
    await cmd('setFreq', { value: hz, autoSideband: false }, { silent: true });
    await cmd('setFilter', { value: state.sstv.filter || SSTV_DEFAULT_FILTER }, { silent: true });
    updateSstvMeta();
  }

  async function setSstvSideband(value) {
    const sb = value === 'LSB' ? 'LSB' : 'USB';
    state.sstv.sideband = sb;
    state.sstv.switchingUntil = Date.now() + 1500;
    const side = $('#sstvSideband'); if (side) side.value = sb;
    (async () => {
      await cmd('setMode', { value: modeForAudioData('SSTV', sb) }, { silent: true });
      await cmd('setFilter', { value: state.sstv.filter || SSTV_DEFAULT_FILTER }, { silent: true });
    })();
    updateSstvMeta();
  }

  async function setSstvFilter(value) {
    const n = clamp(Math.trunc(Number(value)) || SSTV_DEFAULT_FILTER, 1, 3);
    state.sstv.filter = n;
    await cmd('setFilter', { value: n }, { silent: true });
    updateSstvMeta();
  }

  function drawSstvTestPattern(ctx, W, H) {
    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * .465;
    const call = cwCallSign();
    const operator = String(state.config?.station?.operator || state.snapshot?.station?.operator || '').trim().slice(0, 32);
    const qra = String(state.config?.station?.qra || state.snapshot?.station?.qra || '').toUpperCase();

    ctx.fillStyle = '#071116';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();

    // Couronne de secteurs colorés.
    const colors = ['#f2f0e6', '#ffd84d', '#3fd8e8', '#46d17a', '#e35be0', '#f04b4b', '#557bf0', '#15191d',
      '#f2f0e6', '#ffd84d', '#3fd8e8', '#46d17a'];
    const n = colors.length;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a1);
      ctx.arc(cx, cy, R * .74, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = colors[i]; ctx.fill();
    }

    // Anneaux de niveaux.
    const rings = ['#0b1a20', '#21343a', '#3b5158', '#61757b', '#93a4a7', '#d8ddd9'];
    for (let i = 0; i < rings.length; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * (.72 - i * .035), 0, Math.PI * 2);
      ctx.strokeStyle = rings[i]; ctx.lineWidth = Math.max(1, R * .018); ctx.stroke();
    }

    // Secteurs de contrôle et repères radiaux.
    ctx.strokeStyle = 'rgba(4, 12, 16, .85)'; ctx.lineWidth = Math.max(1, R * .006);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * .74, cy + Math.sin(a) * R * .74);
      ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
    }

    // Disque central.
    ctx.beginPath(); ctx.arc(cx, cy, R * .62, 0, Math.PI * 2);
    ctx.fillStyle = '#061015'; ctx.fill();
    ctx.strokeStyle = 'rgba(228, 238, 230, .85)'; ctx.lineWidth = Math.max(1, R * .012); ctx.stroke();

    // Croix de centrage.
    ctx.strokeStyle = 'rgba(120, 215, 228, .55)'; ctx.lineWidth = Math.max(1, R * .006);
    ctx.beginPath();
    ctx.moveTo(cx - R * .52, cy); ctx.lineTo(cx + R * .52, cy);
    ctx.moveTo(cx, cy - R * .52); ctx.lineTo(cx, cy + R * .52);
    ctx.stroke();
    ctx.restore();

    // Bord extérieur.
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#d9e6e4'; ctx.lineWidth = Math.max(1, R * .016); ctx.stroke();

    // Texte intérieur : indicatif, prénom de l'opérateur et QRA.
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#eff5ee';
    ctx.font = `600 ${Math.max(12, Math.round(W / 20))}px "DejaVu Sans Mono", monospace`;
    ctx.fillText('SSTV TEST', cx, cy - Math.max(22, R * .32));
    ctx.fillStyle = '#ffd66b';
    ctx.font = `700 ${Math.max(16, Math.round(W / 12))}px "Barlow Condensed", sans-serif`;
    if (call) ctx.fillText(call, cx, cy - Math.max(3, R * .13));
    ctx.fillStyle = '#e7efe9';
    ctx.font = `700 ${Math.max(13, Math.round(W / 16))}px "Barlow Condensed", sans-serif`;
    if (operator) {
      ctx.fillText(operator, cx, cy + Math.max(14, R * .07));
      // Une ligne vide sépare le prénom du QRA.
      if (qra) ctx.fillText(qra, cx, cy + Math.max(32, R * .35));
    } else if (qra) {
      ctx.fillText(qra, cx, cy + Math.max(18, R * .14));
    }
  }

  function drawSstvCallsign(ctx, W, H) {
    const call = String(state.config?.station?.callsign || state.snapshot?.station?.callsign || $('#stationCall')?.textContent || '').trim().toUpperCase().replace(/^—$/, '');
    if (!call) return;
    const size = Math.max(10, Math.round(W / 18));
    ctx.save();
    ctx.font = `700 ${size}px "DejaVu Sans Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    const pad = Math.max(3, Math.round(W / 80));
    const boxW = ctx.measureText(call).width + pad * 2;
    const boxH = size + pad * 2;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(pad, H - boxH - pad, boxW, boxH);
    ctx.fillStyle = '#fff';
    ctx.fillText(call, pad * 2, H - pad * 2);
    ctx.restore();
  }

  function sstvEditState() {
    if (!state.sstv.txEdit) state.sstv.txEdit = { template: 'call', text: '', textPos: 'top', rotation: 0, zoom: 1, panX: 0.5, panY: 0.5 };
    return state.sstv.txEdit;
  }

  function sstvStationMeta() {
    return {
      call: sstvCallsign(),
      qra: String(state.config?.station?.qra || state.snapshot?.station?.qra || '').trim().toUpperCase(),
      mode: sstvModeLabel(),
    };
  }

  function sstvFitFont(ctx, text, maxWidth, startSize, family, weight = '700') {
    let size = Math.max(8, Math.round(startSize));
    const fitted = String(text || '');
    while (size > 8) {
      ctx.font = `${weight} ${size}px ${family}`;
      if (ctx.measureText(fitted).width <= maxWidth) break;
      size -= 1;
    }
    ctx.font = `${weight} ${size}px ${family}`;
    return size;
  }

  function drawSstvCallQra(ctx, W, H) {
    const { call, qra } = sstvStationMeta();
    if (!call && !qra) return;
    const pad = Math.max(3, Math.round(W / 80));
    const callSize = Math.max(10, Math.round(W / 18));
    const qraSize = Math.max(8, Math.round(callSize * .6));
    ctx.save();
    ctx.font = `700 ${callSize}px "DejaVu Sans Mono", monospace`;
    const callW = call ? ctx.measureText(call).width : 0;
    ctx.font = `600 ${qraSize}px "DejaVu Sans Mono", monospace`;
    const qraW = qra ? ctx.measureText(qra).width : 0;
    const boxW = Math.min(W - pad * 2, Math.max(callW, qraW) + pad * 2);
    const boxH = (call ? callSize : 0) + (qra ? qraSize + Math.max(2, Math.round(pad * .35)) : 0) + pad * 2;
    const x = pad, y = H - boxH - pad;
    ctx.fillStyle = 'rgba(0,0,0,.58)';
    ctx.fillRect(x, y, boxW, boxH);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let lineY = y + pad;
    if (call) {
      ctx.font = `700 ${callSize}px "DejaVu Sans Mono", monospace`;
      ctx.fillText(call, x + pad, lineY);
      lineY += callSize + Math.max(2, Math.round(pad * .35));
    }
    if (qra) {
      ctx.font = `600 ${qraSize}px "DejaVu Sans Mono", monospace`;
      ctx.fillText(qra, x + pad, lineY);
    }
    ctx.restore();
  }

  function sstvInfoBarHeight(H) {
    return Math.max(24, Math.round(H * .16));
  }

  function drawSstvInfoBar(ctx, W, H) {
    const { call, qra, mode } = sstvStationMeta();
    const barH = sstvInfoBarHeight(H);
    const barY = H - barH;
    const pad = Math.max(4, Math.round(W / 80));
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.74)';
    ctx.fillRect(0, barY, W, barH);
    ctx.fillStyle = 'rgba(255,255,255,.38)';
    ctx.fillRect(0, barY, W, Math.max(1, Math.round(H / 250)));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let top = barY + Math.max(2, Math.round(barH * .12));
    if (call) {
      const size = sstvFitFont(ctx, call, W - pad * 2, barH * .46, '"DejaVu Sans Mono", monospace');
      ctx.fillStyle = '#fff';
      ctx.fillText(call, pad, top);
      top += size + Math.max(1, Math.round(barH * .04));
    }
    const sub = [qra, mode].filter(Boolean).join(' · ');
    if (sub) {
      sstvFitFont(ctx, sub, W - pad * 2, Math.max(8, barH * .24), '"DejaVu Sans Mono", monospace', '400');
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fillText(sub, pad, top);
    }
    ctx.restore();
  }

  function drawSstvCqBanner(ctx, W, H) {
    const { call, qra } = sstvStationMeta();
    const bannerH = Math.max(34, Math.round(H * .25));
    const pad = Math.max(4, Math.round(W / 80));
    const text = call ? `CQ DE ${call}` : 'CQ';
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.76)';
    ctx.fillRect(0, 0, W, bannerH);
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    ctx.fillRect(0, bannerH - 1, W, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = sstvFitFont(ctx, text, W - pad * 2, bannerH * .48, '"Barlow Condensed", "DejaVu Sans", sans-serif');
    ctx.fillStyle = '#fff';
    ctx.fillText(text, W / 2, qra ? bannerH * .40 : bannerH * .50);
    if (qra) {
      sstvFitFont(ctx, qra, W - pad * 2, Math.max(8, size * .42), '"DejaVu Sans Mono", monospace', '400');
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fillText(qra, W / 2, bannerH * .78);
    }
    ctx.restore();
  }

  function drawSstvTemplate(ctx, W, H) {
    const edit = sstvEditState();
    const template = edit.template || 'call';
    if (template === 'none') return;
    if (template === 'call') { drawSstvCallsign(ctx, W, H); return; }
    if (template === 'call_qra') { drawSstvCallQra(ctx, W, H); return; }
    if (template === 'info') { drawSstvInfoBar(ctx, W, H); return; }
    if (template === 'cq') { drawSstvCqBanner(ctx, W, H); return; }
    if (template === 'frame') {
      drawSstvCallsign(ctx, W, H);
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,.65)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, W - 4, H - 4);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, W - 4, H - 4);
      ctx.restore();
    }
  }

  function drawSstvCustomText(ctx, W, H) {
    const edit = sstvEditState();
    const text = String(edit.text || '').trim();
    if (!text) return;
    const pad = Math.max(3, Math.round(W / 80));
    const position = edit.textPos || 'top';
    let x, y, align, baseline;
    if (position === 'center') { x = W / 2; y = H / 2; align = 'center'; baseline = 'middle'; }
    else if (position === 'bottom') { x = W - pad; y = H - pad; align = 'right'; baseline = 'bottom'; }
    else { x = pad; y = pad; align = 'left'; baseline = 'top'; }
    ctx.save();
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    const maxW = W * .62;
    const size = sstvFitFont(ctx, text, maxW, Math.max(11, W / 22), '"DejaVu Sans Mono", monospace');
    const width = ctx.measureText(text).width;
    const boxPad = Math.max(2, Math.round(size * .22));
    let boxX = x;
    if (align === 'center') boxX = x - width / 2;
    else if (align === 'right') boxX = x - width;
    let boxY = y;
    if (baseline === 'middle') boxY = y - size / 2;
    else if (baseline === 'bottom') boxY = y - size;
    ctx.fillStyle = 'rgba(0,0,0,.62)';
    ctx.fillRect(boxX - boxPad, boxY - boxPad, width + boxPad * 2, size + boxPad * 2);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawSstvSource(ctx, image, W, H, edit) {
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const rotation = ((Math.round((Number(edit.rotation) || 0) / 90) * 90) % 360 + 360) % 360;
    const swapped = rotation === 90 || rotation === 270;
    const rotatedW = swapped ? image.height : image.width;
    const rotatedH = swapped ? image.width : image.height;
    const zoom = clamp(Number(edit.zoom) || 1, 1, 2);
    const scale = Math.max(W / rotatedW, H / rotatedH) * zoom;
    const excessX = Math.max(0, rotatedW * scale - W);
    const excessY = Math.max(0, rotatedH * scale - H);
    const panX = clamp(Number(edit.panX) || .5, 0, 1) - .5;
    const panY = clamp(Number(edit.panY) || .5, 0, 1) - .5;
    ctx.translate(W / 2 + panX * excessX, H / 2 + panY * excessY);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.imageSmoothingEnabled = true;
    try { ctx.imageSmoothingQuality = 'high'; } catch (_) {}
    ctx.drawImage(image, -image.width * scale / 2, -image.height * scale / 2, image.width * scale, image.height * scale);
    ctx.restore();
  }

  function resetSstvEditGeometry() {
    const edit = sstvEditState();
    edit.rotation = 0;
    edit.zoom = 1;
    edit.panX = 0.5;
    edit.panY = 0.5;
    syncSstvEditControls();
  }

  function syncSstvEditControls() {
    const edit = sstvEditState();
    const set = (id, value) => { const el = $(id); if (el && el.value !== value) el.value = value; };
    set('#sstvTemplate', edit.template || 'call');
    set('#sstvOverlayText', edit.text || '');
    set('#sstvOverlayTextPos', edit.textPos || 'top');
    set('#sstvZoom', String(edit.zoom || 1));
    set('#sstvPanX', String(edit.panX ?? .5));
    set('#sstvPanY', String(edit.panY ?? .5));
    setText('sstvZoomOut', `${Math.round((Number(edit.zoom) || 1) * 100)} %`);
    const rotate = $('#sstvRotateValue');
    if (rotate) rotate.textContent = `${((Math.round((Number(edit.rotation) || 0) / 90) * 90) % 360 + 360) % 360}°`;
  }

  function renderSstvPreview() {
    const canvas = $('#sstvTxCanvas');
    const m = sstvModeInfo();
    if (!canvas || !m) return;
    const W = m.width, H = m.height || m.lines;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    if (state.sstv.sourceImage) {
      drawSstvSource(ctx, state.sstv.sourceImage, W, H, sstvEditState());
    } else {
      drawSstvTestPattern(ctx, W, H);
    }
    drawSstvTemplate(ctx, W, H);
    drawSstvCustomText(ctx, W, H);
    updateSstvDuration();
  }

  function updateSstvDuration() {
    const key = state.sstv.useWasm ? ({ Scottie1: 'S1', Scottie2: 'S2', ScottieDX: 'SDX', Martin1: 'M1', Martin2: 'M2', Robot36: 'R36', Robot72: 'R72', PD90: 'PD90', PD120: 'PD120', PD180: 'PD180' }[state.sstv.mode]) : state.sstv.mode;
    const sec = sstvDurationForMode(key);
    setText('sstvDuration', sec ? `≈ ${sec < 60 ? Math.ceil(sec) + ' s' : (sec / 60).toFixed(1) + ' min'}` : '≈ —');
  }

  function resetSstvRxBuffer() {
    const rx = state.sstv.rx;
    if (rx.timer) clearTimeout(rx.timer);
    rx.chunks = [];
    rx.length = 0;
    rx.started = false;
    rx.lastSignalAt = 0;
    rx.timer = null;
    rx.decoding = false;
    state.sstv.rxOriginal = null;
    setText('sstvProgress', '0 %');
    setText('sstvRxTitle', 'IMAGE REÇUE');
    setText('sstvRxState', 'EN ATTENTE');
    setText('sstvRxMode', '—');
  }

  function pushSstvWasmSamples(data) {
    const rx = state.sstv.rx;
    rx.lastChunkAt = performance.now();
    const sr = Number(state.audio.ctx?.sampleRate) || 48000;
    const dec = Math.max(1, Math.round(sr / 12000));
    const n = Math.floor(data.length / dec);
    if (!n) return;
    const out = new Int16Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = clamp(data[i * dec] || 0, -1, 1);
      out[i] = Math.round(v * 32767);
      sum += v * v;
    }
    rx.chunks.push(out);
    rx.length += n;
    rx.sampleRate = Math.round(sr / dec);
    const rms = Math.sqrt(sum / n);
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]) / 32768);
    const now = performance.now();
    if (!rx.debugAt || now - rx.debugAt > 2000) {
      rx.debugAt = now;
      console.debug(`[SSTV RX] ${(rx.length / rx.sampleRate).toFixed(1)} s · RMS ${rms.toFixed(4)} · crête ${peak.toFixed(3)}`);
    }
    // 0,0025 était sous le bruit de fond du CODEC USB : le buffer ne
    // voyait jamais la fin du signal et le décodage n'était pas lancé.
    if (rms > 0.006 || peak > 0.05) {
      rx.started = true;
      rx.lastSignalAt = now;
      if (!rx.decoding) setText('sstvRxState', `SIGNAL · ${(rx.length / rx.sampleRate).toFixed(1)} s`);
      if (rx.timer) { clearTimeout(rx.timer); rx.timer = null; }
    }
    if (rx.started && rx.length > rx.sampleRate * 3 && now - rx.lastSignalAt > 2000 && !rx.decoding) {
      if (rx.timer) clearTimeout(rx.timer);
      rx.timer = setTimeout(decodeSstvWasm, 120);
    }
  }

  function stopSstvAudioFallback() {
    const fb = state.sstv.rx?.fallback;
    if (!fb) return;
    try { fb.source?.disconnect(); } catch (_) {}
    try { fb.input?.disconnect(fb.proc); } catch (_) {}
    try { fb.proc.disconnect(); } catch (_) {}
    try { fb.mute.disconnect(); } catch (_) {}
    state.sstv.rx.fallback = null;
  }

  function ensureSstvAudioFallback() {
    const rx = state.sstv.rx;
    if (rx.fallback || !state.sstv.open || !state.audio.active || state.sstv.serverRx) return;
    const ctx = state.audio.ctx;
    const input = state.audio.inputGainNode;
    const stream = state.audio.stream;
    if (!ctx || typeof ctx.createScriptProcessor !== 'function') return;
    try {
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const mute = ctx.createGain();
      mute.gain.value = 0;
      // Source indépendante depuis le MediaStream : ne dépend ni du taper
      // AudioWorklet, ni du nœud de gain de l'interface.
      let source = null;
      if (stream && stream.getAudioTracks?.().length) {
        source = ctx.createMediaStreamSource(stream);
        source.connect(proc);
      } else if (input) {
        input.connect(proc);
      } else {
        return;
      }
      proc.connect(mute);
      mute.connect(ctx.destination);
      proc.onaudioprocess = (event) => {
        if (!state.sstv.open || state.sstv.tx.active) return;
        const data = event.inputBuffer.getChannelData(0);
        if (state.sstv.useWasm) pushSstvWasmSamples(data);
        else state.sstv.decoder?.pushSamples(data);
      };
      rx.fallback = { proc, mute, input, source };
      console.info('[SSTV RX] taper de secours ScriptProcessor actif');
    } catch (err) {
      console.debug('[SSTV RX] taper de secours indisponible', err.message);
    }
  }

  function sstvRxWatch() {
    const rx = state.sstv.rx;
    if (!state.sstv.open || !state.audio.active || state.sstv.serverRx) return;
    if (!rx.fallback) ensureSstvAudioFallback();
    if (!rx.started || rx.decoding || !rx.length) return;
    if (performance.now() - rx.lastSignalAt < 2000) return;
    if (rx.timer) return;
    rx.timer = setTimeout(decodeSstvWasm, 120);
  }

  function decodeSstvWithJs(samples, sampleRate) {
    if (!window.SstvCodec?.SstvDecoder) return null;
    let image = null;
    try {
      const decoder = new window.SstvCodec.SstvDecoder({
        sampleRate,
        onImage: (img) => { image = img; },
      });
      const float = new Float32Array(samples.length);
      for (let i = 0; i < samples.length; i++) float[i] = samples[i] / 32768;
      for (let i = 0; i < float.length; i += 512) {
        decoder.pushSamples(float.subarray(i, Math.min(float.length, i + 512)));
      }
    } catch (err) {
      console.debug('[SSTV] décodeur JS', err.message);
      return null;
    }
    return image;
  }

  function decodeSstvWasm() {
    const rx = state.sstv.rx;
    if (!state.sstv.open || rx.decoding || !state.sstv.useWasm) return;
    if (!rx.length) return;
    // Le signal a repris entre la programmation et l'exécution : attendre
    // la prochaine vraie fin de transmission.
    if (rx.started && performance.now() - rx.lastSignalAt < 1800) {
      rx.timer = null;
      return;
    }
    rx.decoding = true;
    setText('sstvRxState', 'DÉCODAGE…');
    // Ajouter un court silence de fin : le décodeur a besoin de dépasser
    // la dernière ligne pour terminer les paires de chrominance Robot.
    const tail = Math.round(rx.sampleRate * 0.6);
    const all = new Int16Array(rx.length + tail);
    let pos = 0;
    for (const c of rx.chunks) { all.set(c, pos); pos += c.length; }
    setTimeout(() => {
      try {
        let img = window.SstvWasm.decode(all, rx.sampleRate);
        // Le décodeur WASM de la crate gère mal la couleur Robot 36 en
        // réception réelle (Y/Cr/Cb par paires). Le décodeur JS autonome
        // est utilisé pour ce mode ; il est également complété par le
        // silence de fin ci-dessus.
        if (img && /robot/i.test(String(img.mode || img.name || ''))) {
          const wasmComplete = img.complete !== false;
          const jsImage = decodeSstvWithJs(all, rx.sampleRate);
          if (jsImage) {
            jsImage.complete = wasmComplete;
            img = jsImage;
          }
        }
        if (img) {
          const complete = img.complete !== false;
          drawSstvReceived(img, { complete });
          if (complete) {
            rx.chunks = []; rx.length = 0; rx.started = false;
          } else {
            // Conserver les échantillons : la transmission continue et
            // l'image sera finalisée au prochain silence.
            rx.started = true;
            rx.lastSignalAt = performance.now();
          }
        } else {
          setText('sstvRxState', 'SIGNAL SANS IMAGE');
          rx.started = false;
        }
      } catch (err) {
        setText('sstvRxState', 'ERREUR DÉCODAGE');
      } finally {
        rx.decoding = false;
        rx.timer = null;
      }
    }, 0);
  }

  function drawSstvPartial(img) {
    const canvas = $('#sstvRxCanvas');
    if (!canvas) return;
    state.sstv.rxOriginal = img;
    state.sstv.rxComplete = false;
    renderSstvReceivedImage();
    setText('sstvRxState', `SIGNAL SERVEUR · ${img.rows} lignes`);
    setText('sstvRxMode', img.name);
    setText('sstvProgress', `${Math.round((img.rows / Math.max(1, img.height)) * 100)} %`);
  }

  function drawSstvReceived(img, options = {}) {
    const complete = options.complete !== false;
    const canvas = $('#sstvRxCanvas');
    if (!canvas) return;
    state.sstv.rxOriginal = img;
    state.sstv.rxComplete = complete;
    const hasAuto = Object.prototype.hasOwnProperty.call(img, 'autoSlant');
    const slant = clamp(Number(img.autoSlant) || 0, -80, 80);
    state.sstv.slantPx = slant;
    const slider = $('#sstvSlant'); if (slider) slider.value = String(slant);
    const out = $('#sstvSlantOut'); if (out) out.textContent = `${slant} px${hasAuto ? ' · AUTO' : ''}`;
    renderSstvReceivedImage();
    setText('sstvRxState', complete ? ('REÇU · ' + img.name) : ('IMAGE INCOMPLÈTE · ' + img.name));
    setText('sstvRxMode', img.name);
    setText('sstvProgress', complete ? '100 %' : '…');
  }

  function renderSstvReceivedImage() {
    const canvas = $('#sstvRxCanvas');
    const img = state.sstv.rxOriginal;
    if (!canvas || !img) return;
    const { width, height, rgb } = img;
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(width, height);
    const out = imageData.data;
    const slant = clamp(Number(state.sstv.slantPx) || 0, -80, 80);
    for (let y = 0; y < height; y++) {
      const shift = Math.round(slant * ((y / Math.max(1, height - 1)) - 0.5) * 2);
      for (let x = 0; x < width; x++) {
        const srcX = x - shift;
        const di = (y * width + x) * 4;
        if (srcX < 0 || srcX >= width) {
          out[di] = 0; out[di + 1] = 0; out[di + 2] = 0; out[di + 3] = 255;
        } else {
          const si = (y * width + srcX) * 3;
          out[di] = rgb[si]; out[di + 1] = rgb[si + 1]; out[di + 2] = rgb[si + 2]; out[di + 3] = 255;
        }
      }
    }
    ctx.putImageData(imageData, 0, 0);
    state.sstv.rxImage = { canvas, width, height, mode: img.mode, name: img.name };
    if (state.sstv.previewMode === 'rx') scheduleSstvRxPreviewUpdate();
  }


  let sstvWakeLock = null;

  function updateSstvAutoSaveUi() {
    const sstv = state.sstv;
    const btn = $('#sstvAutoSave');
    if (btn) {
      btn.textContent = sstv.autoSave ? 'DÉSACTIVER AUTO-SAUVEGARDE' : 'ACTIVER AUTO-SAUVEGARDE';
      btn.classList.toggle('on', !!sstv.autoSave);
      btn.setAttribute('aria-pressed', sstv.autoSave ? 'true' : 'false');
    }
    const info = $('#sstvAutoSaveInfo');
    if (info) {
      const count = sstv.autoSaveSaved ? ` · ${sstv.autoSaveSaved} image(s) reçue(s)` : '';
      info.textContent = `Dossier : ${sstv.autoSaveDir || '—'}${count}`;
    }
  }

  async function refreshSstvAutoSaveDir() {
    try {
      const res = await api('/api/sstv/dir');
      if (res?.dir) state.sstv.autoSaveDir = res.dir;
    } catch (_) {}
    updateSstvAutoSaveUi();
  }

  async function syncSstvAutoSaveServer(enabled) {
    try {
      const data = await api('/api/sstv/autosave', { enabled: !!enabled });
      if (data?.sstv) {
        state.sstv.autoSaveSaved = Number(data.sstv.autoSaveSaved) || 0;
        if (data.sstv.error) state.sstv.autoSaveError = data.sstv.error;
        else state.sstv.autoSaveError = '';
        state.config = {
          ...(state.config || {}),
          ui: { ...(state.config?.ui || {}), sstvAutoSave: !!enabled },
        };
        updateSstvAutoSaveUi();
      }
      return data?.sstv;
    } catch (err) {
      state.sstv.autoSaveError = err.message;
      return null;
    }
  }

  async function setSstvAutoSave(on) {
    const next = !!on;
    state.sstv.autoSave = next;
    try { localStorage.setItem('shackcore.sstvAutoSave', next ? '1' : '0'); } catch (_) {}
    updateSstvAutoSaveUi();
    if (next) {
      await refreshSstvAutoSaveDir();
      if (!state.sstv.autoSaveDir) {
        toast('Dossier SSTV indisponible côté serveur.', 'error', 4500);
        return;
      }
      const status = await syncSstvAutoSaveServer(true);
      if (!status) {
        toast('Sauvegarde automatique SSTV : serveur indisponible.', 'error', 4500);
        return;
      }
      try {
        if ('wakeLock' in navigator && !sstvWakeLock) {
          sstvWakeLock = await navigator.wakeLock.request('screen');
          sstvWakeLock.addEventListener?.('release', () => { sstvWakeLock = null; });
        }
      } catch (_) {}
      toast('Sauvegarde SSTV automatique activée (serveur).', 'info', 3000);
    } else {
      await syncSstvAutoSaveServer(false);
      try { await sstvWakeLock?.release(); } catch (_) {}
      sstvWakeLock = null;
      toast('Sauvegarde SSTV automatique désactivée.', 'info', 2200);
    }
  }

  function sstvAutoFileName(rx) {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const mode = String(rx?.name || rx?.mode || 'SSTV').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40);
    return `sstv-${mode}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
  }

  async function saveSstvImage() {
    const rx = state.sstv.rxImage;
    const canvas = rx?.canvas || $('#sstvRxCanvas');
    const btn = $('#sstvSave');
    const label = btn?.textContent || '';
    const restore = () => {
      if (!btn) return;
      btn.disabled = false;
      btn.textContent = label;
    };
    if (!canvas?.width) {
      setText('sstvRxState', 'AUCUNE IMAGE À ENREGISTRER');
      if (btn) { btn.textContent = 'AUCUNE IMAGE À ENREGISTRER'; setTimeout(restore, 2200); }
      toast('Aucune image SSTV reçue', 'warn');
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'SAUVEGARDE…'; }
    setText('sstvRxState', 'SAUVEGARDE…');
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG vide');
      const name = sstvAutoFileName(rx || { mode: 'SSTV', name: 'SSTV' });
      const res = await fetch('/api/sstv/save', {
        method: 'POST',
        headers: { 'Content-Type': 'image/png', 'X-File-Name': encodeURIComponent(name), 'X-ShackCore-Tab': authTabId() },
        body: blob,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.sstv.saveNoticeUntil = Date.now() + 3000;
      setText('sstvRxState', 'IMAGE ENREGISTRÉE');
      if (btn) btn.textContent = 'IMAGE ENREGISTRÉE';
      setTimeout(restore, 3000);
      toast('Image SSTV enregistrée : ' + data.name, 'info', 2600);
    } catch (err) {
      state.sstv.saveNoticeUntil = Date.now() + 4000;
      setText('sstvRxState', 'SAUVEGARDE IMPOSSIBLE');
      if (btn) btn.textContent = 'ÉCHEC SAUVEGARDE';
      setTimeout(restore, 4000);
      toast('Sauvegarde SSTV impossible : ' + err.message, 'error', 4500);
    }
  }

  function sstvGalleryFileUrl(name, download = false) {
    const query = new URLSearchParams({ name: String(name || ''), tab: authTabId() });
    if (download) query.set('download', '1');
    return `/api/sstv/gallery/file?${query.toString()}`;
  }

  function sstvGalleryDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    const tz = stationTimezone();
    return `${fmtDateLocal(date, tz)} ${fmtTimeLocal(date, tz)}`;
  }

  function sstvGallerySize(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} Mo`;
    if (n >= 1024) return `${Math.round(n / 1024)} Ko`;
    return `${n} o`;
  }

  function updateSstvGalleryHeader() {
    const total = Number(state.sstv.galleryTotal) || 0;
    const loaded = (state.sstv.galleryImages || []).length;
    setText('sstvGalleryCount', loaded && loaded < total
      ? `${loaded} / ${total} images`
      : `${total} image${total > 1 ? 's' : ''}`);
    const info = $('#sstvGalleryInfo');
    if (!info) return;
    if (state.sstv.gallerySessionOnly) info.textContent = 'Images reçues pendant cette session SWL';
    else if (state.sstv.galleryDir) info.textContent = `Dossier : ${state.sstv.galleryDir}`;
    else info.textContent = '';
  }

  function renderSstvGalleryEmpty(message, detail) {
    const grid = $('#sstvGalleryGrid');
    if (!grid) return;
    grid.innerHTML = `<div class="sstv-gallery-empty"><b>${esc(message)}</b>${esc(detail)}</div>`;
  }

  function renderSstvGallery() {
    const grid = $('#sstvGalleryGrid');
    if (!grid) return;
    const images = state.sstv.galleryImages || [];
    updateSstvGalleryHeader();
    if (!images.length) {
      if (state.sstv.gallerySessionOnly) {
        renderSstvGalleryEmpty('AUCUNE IMAGE SUR CETTE SESSION', 'Les images reçues pendant cette session SWL apparaîtront ici.');
      } else {
        renderSstvGalleryEmpty('AUCUNE IMAGE ENREGISTRÉE', 'Activez l’auto-sauvegarde ou enregistrez une image reçue.');
      }
      return;
    }
    grid.innerHTML = images.map((img, index) => {
      const name = esc(img.name);
      const date = esc(sstvGalleryDate(img.mtime));
      const dimensions = img.width && img.height ? `${img.width}×${img.height}` : '—';
      const src = sstvGalleryFileUrl(img.name);
      const download = sstvGalleryFileUrl(img.name, true);
      return `<article class="sstv-gallery-card">
        <button class="sstv-gallery-thumb" type="button" data-gallery-open="${index}" title="Ouvrir ${name}">
          <img src="${esc(src)}" alt="${name}" loading="lazy" decoding="async">
        </button>
        <div class="sstv-gallery-meta">
          <span class="sstv-gallery-name" title="${name}">${name}</span>
          <span class="sstv-gallery-date">${date} · ${dimensions} · ${sstvGallerySize(img.size)}</span>
        </div>
        <div class="sstv-gallery-actions">
          <button class="cw-mini" type="button" data-gallery-open="${index}">VOIR</button>
          <a class="cw-mini" href="${esc(download)}" download="${name}">TÉLÉCHARGER</a>
          ${state.sstv.galleryCanDelete ? `<button class="cw-mini sstv-gallery-delete" type="button" data-gallery-delete="${index}">SUPPRIMER</button>` : ''}
        </div>
      </article>`;
    }).join('');
  }

  function closeSstvPreview() {
    state.sstv.galleryIndex = -1;
    state.sstv.previewMode = null;
    if (state.sstv.rxPreviewTimer) {
      clearTimeout(state.sstv.rxPreviewTimer);
      state.sstv.rxPreviewTimer = null;
    }
    const overlay = $('#sstvPreviewOverlay');
    if (overlay) overlay.hidden = true;
    const image = $('#sstvPreviewImage');
    if (image) image.src = '';
  }

  function scheduleSstvRxPreviewUpdate() {
    if (state.sstv.previewMode !== 'rx' || state.sstv.rxPreviewTimer) return;
    state.sstv.rxPreviewTimer = setTimeout(() => {
      state.sstv.rxPreviewTimer = null;
      updateSstvRxPreview();
    }, 150);
  }

  function updateSstvRxPreview() {
    if (state.sstv.previewMode !== 'rx') return;
    const overlay = $('#sstvPreviewOverlay');
    const canvas = $('#sstvRxCanvas');
    const img = state.sstv.rxOriginal;
    if (!overlay || !canvas || !img) return;
    const image = $('#sstvPreviewImage');
    if (image) {
      image.src = canvas.toDataURL('image/png');
      image.alt = `Image SSTV ${state.sstv.rxComplete ? 'reçue' : 'en cours'}`;
    }
    setText('sstvPreviewTitle', state.sstv.rxComplete ? 'IMAGE REÇUE' : 'RÉCEPTION EN COURS');
    const meta = $('#sstvPreviewMeta');
    if (meta) {
      const mode = $('#sstvRxMode')?.textContent || img.name || '—';
      const progress = $('#sstvProgress')?.textContent || '';
      meta.textContent = `${state.sstv.rxComplete ? 'Image reçue' : 'Image en cours de réception'} · ${mode} · ${progress}`;
    }
    const nav = $('#sstvPreviewNav'); if (nav) nav.hidden = true;
    const download = $('#sstvPreviewDownload'); if (download) download.hidden = true;
    const del = $('#sstvPreviewDelete'); if (del) del.hidden = true;
  }

  function openSstvRxPreview() {
    if (!state.sstv.open) return;
    const canvas = $('#sstvRxCanvas');
    if (!canvas || !state.sstv.rxOriginal) return;
    const overlay = $('#sstvPreviewOverlay');
    if (!overlay) return;
    if (state.sstv.rxPreviewTimer) {
      clearTimeout(state.sstv.rxPreviewTimer);
      state.sstv.rxPreviewTimer = null;
    }
    state.sstv.previewMode = 'rx';
    state.sstv.galleryIndex = -1;
    const nav = $('#sstvPreviewNav'); if (nav) nav.hidden = true;
    const download = $('#sstvPreviewDownload'); if (download) download.hidden = true;
    const del = $('#sstvPreviewDelete'); if (del) del.hidden = true;
    const prev = $('#sstvPreviewPrev'); if (prev) prev.disabled = true;
    const next = $('#sstvPreviewNext'); if (next) next.disabled = true;
    const footerNav = $('#sstvPreviewFooterNav'); if (footerNav) footerNav.hidden = true;
    if (overlay.parentElement !== document.body) document.body.appendChild(overlay);
    overlay.classList.remove('contained-layer');
    overlay.hidden = false;
    raiseFloatingWindow(overlay.querySelector('.floating-window'));
    updateSstvRxPreview();
  }

  function updateSstvGalleryPreview() {
    const images = state.sstv.galleryImages || [];
    const index = Number(state.sstv.galleryIndex);
    const img = images[index];
    const overlay = $('#sstvPreviewOverlay');
    if (!img || !overlay) { closeSstvPreview(); return; }
    state.sstv.previewMode = 'gallery';
    if (state.sstv.rxPreviewTimer) {
      clearTimeout(state.sstv.rxPreviewTimer);
      state.sstv.rxPreviewTimer = null;
    }
    const image = $('#sstvPreviewImage');
    if (image) {
      image.src = sstvGalleryFileUrl(img.name);
      image.alt = `Image SSTV ${img.name}`;
    }
    setText('sstvPreviewTitle', 'APERÇU');
    setText('sstvPreviewPosition', `${index + 1} / ${images.length}`);
    const meta = $('#sstvPreviewMeta');
    if (meta) {
      const dims = img.width && img.height ? `${img.width}×${img.height}` : 'dimensions inconnues';
      meta.textContent = `${img.name} · ${sstvGalleryDate(img.mtime)} · ${dims} · ${sstvGallerySize(img.size)}`;
    }
    const nav = $('#sstvPreviewNav'); if (nav) nav.hidden = false;
    const footerNav = $('#sstvPreviewFooterNav'); if (footerNav) footerNav.hidden = false;
    const download = $('#sstvPreviewDownload');
    if (download) {
      download.hidden = false;
      download.href = sstvGalleryFileUrl(img.name, true);
      download.setAttribute('download', img.name);
    }
    const del = $('#sstvPreviewDelete');
    if (del) del.hidden = !state.sstv.galleryCanDelete;
    const prev = $('#sstvPreviewPrev');
    const next = $('#sstvPreviewNext');
    if (prev) prev.disabled = images.length < 2;
    if (next) next.disabled = images.length < 2;
    containMediaOverlay(overlay, '#sstvOverlay');
    overlay.hidden = false;
  }

  function openSstvPreview(index) {
    const images = state.sstv.galleryImages || [];
    if (!Number.isInteger(index) || index < 0 || index >= images.length) return;
    state.sstv.galleryIndex = index;
    updateSstvGalleryPreview();
  }

  function moveSstvPreview(delta) {
    const images = state.sstv.galleryImages || [];
    if (!images.length) return;
    const current = Number(state.sstv.galleryIndex);
    if (current < 0) return;
    const next = (current + delta + images.length) % images.length;
    openSstvPreview(next);
  }

  async function refreshSstvGallery() {
    if (state.sstv.galleryLoading) return;
    state.sstv.galleryLoading = true;
    const button = $('#sstvGalleryRefresh');
    if (button) button.disabled = true;
    try {
      const data = await api('/api/sstv/gallery');
      state.sstv.galleryImages = Array.isArray(data?.images) ? data.images : [];
      state.sstv.galleryTotal = Number(data?.total) || state.sstv.galleryImages.length;
      state.sstv.galleryRole = String(data?.role || '');
      state.sstv.galleryCanDelete = data?.canDelete === true;
      state.sstv.gallerySessionOnly = data?.sessionOnly === true;
      state.sstv.galleryDir = String(data?.dir || state.sstv.autoSaveDir || '');
      state.sstv.galleryIndex = -1;
      closeSstvPreview();
      renderSstvGallery();
    } catch (err) {
      state.sstv.galleryImages = [];
      state.sstv.galleryTotal = 0;
      updateSstvGalleryHeader();
      renderSstvGalleryEmpty('GALERIE INDISPONIBLE', err.message || 'Erreur de lecture.');
      setText('sstvGalleryInfo', '—');
    } finally {
      state.sstv.galleryLoading = false;
      if (button) button.disabled = false;
    }
  }

  function openSstvGallery() {
    if (!state.sstv.open) return;
    const overlay = $('#sstvGalleryOverlay');
    if (!overlay) return;
    closeSstvTxLibrary();
    containMediaOverlay(overlay, '#sstvOverlay');
    state.sstv.galleryOpen = true;
    closeSstvPreview();
    overlay.hidden = false;
    renderSstvGallery();
    void refreshSstvGallery();
  }

  function closeSstvGallery() {
    state.sstv.galleryOpen = false;
    closeSstvPreview();
    const overlay = $('#sstvGalleryOverlay');
    if (overlay) overlay.hidden = true;
  }

  async function deleteSstvGalleryImage(index) {
    if (!state.sstv.galleryCanDelete) return;
    const image = state.sstv.galleryImages[index];
    if (!image) return;
    if (!window.confirm(`Supprimer définitivement l’image « ${image.name} » ?`)) return;
    try {
      await api('/api/sstv/gallery/delete', { name: image.name });
      toast('Image SSTV supprimée', 'info', 2200);
      closeSstvPreview();
      await refreshSstvGallery();
    } catch (err) {
      toast('Suppression SSTV impossible : ' + err.message, 'error', 4000);
    }
  }

  function sstvTxFileUrl(name, download = false) {
    const query = new URLSearchParams({ name: String(name || ''), tab: authTabId() });
    if (download) query.set('download', '1');
    return `/api/sstv/tx/file?${query.toString()}`;
  }

  function updateSstvTxHeader() {
    const total = Number(state.sstv.txTotal) || 0;
    setText('sstvTxCount', `${total} image${total > 1 ? 's' : ''}`);
    setText('sstvTxInfo', state.sstv.txDir ? `Dossier : ${state.sstv.txDir}` : 'Chargement…');
  }

  function renderSstvTxLibrary() {
    const grid = $('#sstvTxGrid');
    if (!grid) return;
    const images = state.sstv.txImages || [];
    updateSstvTxHeader();
    if (!images.length) {
      grid.innerHTML = '<div class="sstv-gallery-empty"><b>AUCUNE IMAGE À ÉMETTRE</b>Importez une image PNG, JPEG ou WebP dans SSTV/tx.</div>';
      return;
    }
    grid.innerHTML = images.map((image, index) => {
      const name = esc(image.name);
      const src = sstvTxFileUrl(image.name);
      const download = sstvTxFileUrl(image.name, true);
      const date = esc(sstvGalleryDate(image.mtime));
      return `<article class="sstv-gallery-card">
        <button class="sstv-gallery-thumb" type="button" data-tx-open="${name}" title="Utiliser ${name}">
          <img src="${esc(src)}" alt="${name}" loading="lazy" decoding="async">
        </button>
        <div class="sstv-gallery-meta">
          <span class="sstv-gallery-name" title="${name}">${name}</span>
          <span class="sstv-gallery-date">${date} · ${sstvGallerySize(image.size)}</span>
        </div>
        <div class="sstv-gallery-actions">
          <button class="cw-mini" type="button" data-tx-open="${name}">UTILISER</button>
          <a class="cw-mini" href="${esc(download)}" download="${name}">TÉLÉCHARGER</a>
          <button class="cw-mini sstv-gallery-delete" type="button" data-tx-delete="${index}">SUPPRIMER</button>
        </div>
      </article>`;
    }).join('');
  }

  async function refreshSstvTxFiles() {
    if (state.sstv.txLoading) return;
    state.sstv.txLoading = true;
    const button = $('#sstvTxRefresh');
    if (button) button.disabled = true;
    try {
      const data = await api('/api/sstv/tx/files');
      state.sstv.txImages = Array.isArray(data?.images) ? data.images : [];
      state.sstv.txTotal = Number(data?.total) || state.sstv.txImages.length;
      state.sstv.txDir = String(data?.dir || '');
      setText('sstvTxInfo', state.sstv.txDir ? `Dossier : ${state.sstv.txDir}` : 'Chargement…');
      renderSstvTxLibrary();
    } catch (err) {
      state.sstv.txImages = [];
      state.sstv.txTotal = 0;
      setText('sstvTxCount', '0 image');
      setText('sstvTxInfo', '—');
      const grid = $('#sstvTxGrid');
      if (grid) grid.innerHTML = `<div class="sstv-gallery-empty"><b>BIBLIOTHÈQUE TX INDISPONIBLE</b>${esc(err.message || 'Erreur de lecture.')}</div>`;
    } finally {
      state.sstv.txLoading = false;
      if (button) button.disabled = false;
    }
  }

  function openSstvTxLibrary() {
    if (!state.sstv.open) return;
    const overlay = $('#sstvTxOverlay');
    if (!overlay) return;
    if (state.sstv.galleryOpen) closeSstvGallery();
    containMediaOverlay(overlay, '#sstvOverlay');
    state.sstv.txOpen = true;
    overlay.hidden = false;
    renderSstvTxLibrary();
    void refreshSstvTxFiles();
  }

  function closeSstvTxLibrary() {
    state.sstv.txOpen = false;
    const overlay = $('#sstvTxOverlay');
    if (overlay) overlay.hidden = true;
  }

  function loadSstvTxImage(name) {
    if (!name) return;
    const image = new Image();
    image.onload = () => {
      state.sstv.sourceImage = image;
      state.sstv.sourceName = name;
      resetSstvEditGeometry();
      renderSstvPreview();
      updateSstvDuration();
      setText('sstvTxStatus', 'Image prête : ' + name);
      closeSstvTxLibrary();
    };
    image.onerror = () => {
      toast('Image SSTV TX illisible : ' + name, 'error', 4500);
    };
    image.src = sstvTxFileUrl(name);
  }

  async function importSstvImage(file) {
    if (!file) return;
    if (state.sstv.txImporting) return;
    if (!/\.(png|jpe?g|webp)$/i.test(file.name) && !/image\/(png|jpeg|webp)/i.test(file.type || '')) {
      toast('Image SSTV : PNG, JPEG ou WebP attendu.', 'error');
      return;
    }
    state.sstv.txImporting = true;
    setText('sstvTxInfo', `Import de ${file.name}…`);
    try {
      const res = await fetch('/api/media/import?target=sstv-tx', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
          'X-ShackCore-Tab': authTabId(),
        },
        body: file,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      await refreshSstvTxFiles();
      loadSstvTxImage(data.name);
    } catch (err) {
      setText('sstvTxInfo', 'Import impossible : ' + (err.message || err));
      toast('Import image SSTV impossible : ' + (err.message || err), 'error', 4500);
    } finally {
      state.sstv.txImporting = false;
    }
  }

  async function deleteSstvTxImage(index) {
    const image = (state.sstv.txImages || [])[index];
    if (!image) return;
    if (!window.confirm(`Supprimer définitivement l’image TX « ${image.name} » ?`)) return;
    try {
      await api('/api/sstv/tx/delete', { name: image.name });
      if (state.sstv.sourceName === image.name) {
        state.sstv.sourceImage = null;
        state.sstv.sourceName = '';
        renderSstvPreview();
        setText('sstvTxStatus', 'Choisissez une image dans SSTV/tx et un mode.');
      }
      toast('Image SSTV TX supprimée', 'info', 2200);
      await refreshSstvTxFiles();
    } catch (err) {
      toast('Suppression image TX impossible : ' + (err.message || err), 'error', 4000);
    }
  }

  function startSstvTxPreview(sourceCanvas, W, H, duration) {
    const rx = $('#sstvRxCanvas');
    if (!rx) return null;
    const snap = document.createElement('canvas');
    snap.width = W; snap.height = H;
    snap.getContext('2d').drawImage(sourceCanvas, 0, 0);
    rx.width = W; rx.height = H;
    const ctx = rx.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    state.sstv.rxImage = null;
    setText('sstvRxTitle', 'IMAGE EN COURS D’ÉMISSION');
    setText('sstvRxMode', sstvModeLabel());
    setText('sstvRxState', 'PRÉPARATION ÉMISSION');
    setText('sstvProgress', '0 %');
    return { snap, rx, ctx, W, H, duration, startedAt: 0 };
  }

  function updateSstvTxPreview(tx) {
    const p = tx?.preview;
    if (!p) return;
    let elapsed = 0;
    if (p.startedAt) {
      elapsed = Math.max(0, (tx.ctx?.currentTime || 0) - p.startedAt);
    }
    const frac = clamp(elapsed / Math.max(.001, p.duration), 0, 1);
    const rows = Math.max(0, Math.min(p.H, Math.ceil(p.H * frac)));
    p.ctx.clearRect(0, 0, p.W, p.H);
    if (rows > 0) p.ctx.drawImage(p.snap, 0, 0, p.W, rows, 0, 0, p.W, rows);
    const remaining = Math.max(0, Math.ceil(p.duration - elapsed));
    setText('sstvProgress', `${Math.round(frac * 100)} % · ${remaining} s`);
    setText('sstvRxState', elapsed > 0 ? `ÉMISSION · ${remaining} s restantes` : 'PRÉPARATION ÉMISSION');
    if (elapsed > 0) {
      setText('sstvTxStatus', `Émission ${state.sstv.mode} · ${Math.floor(elapsed)} / ${Math.round(p.duration)} s · ${remaining} s restantes`);
    }
  }

  function clearSstvTxPreview() {
    const canvas = $('#sstvRxCanvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    state.sstv.rxImage = null;
    setText('sstvRxTitle', 'IMAGE REÇUE');
    setText('sstvRxState', 'EN ATTENTE');
    setText('sstvRxMode', '—');
    setText('sstvProgress', '0 %');
  }

  function updateSstvTxUi() {
    const active = !!state.sstv.tx.active;
    const send = $('#sstvSend');
    const stop = $('#sstvStop');
    if (send) send.disabled = active;
    if (stop) stop.disabled = !active;
    setText('sstvTxState', active ? 'ÉMISSION' : 'PRÊT');
  }

  function sstvTxDeviceId() {
    if (state.txAudio.txId) return state.txAudio.txId;
    const dev = (state.audio.devices.outputs || []).find((d) => /usb audio|codec/i.test(d.label || ''));
    return dev ? dev.deviceId : '';
  }

  function sstvCallsign() {
    return String(state.config?.station?.callsign || state.snapshot?.station?.callsign || $('#stationCall')?.textContent || '').trim().toUpperCase().replace(/^—$/, '');
  }

  function sstvCwIdSamples(sampleRate, call, wpm = 20, toneHz = 700) {
    if (!call) return new Float32Array(0);
    const table = { A:'.-',B:'-...',C:'-.-.',D:'-..',E:'.',F:'..-.',G:'--.',H:'....',I:'..',J:'.---',K:'-.-',L:'.-..',M:'--',N:'-.',O:'---',P:'.--.',Q:'--.-',R:'.-.',S:'...',T:'-',U:'..-',V:'...-',W:'.--',X:'-..-',Y:'-.--',Z:'--..',0:'-----',1:'.----',2:'..---',3:'...--',4:'....-',5:'.....',6:'-....',7:'...--',8:'---..',9:'----.', '/':'-..-.', '.':'.-.-.-' };
    const unit = 1.2 / clamp(Number(wpm) || 20, 6, 48);
    const seq = [];
    const text = `DE ${call}`;
    for (let ci = 0; ci < text.length; ci++) {
      const ch = text[ci];
      if (ch === ' ') { seq.push({ off: 7 }); continue; }
      const code = table[ch];
      if (!code) continue;
      for (let i = 0; i < code.length; i++) {
        seq.push({ on: code[i] === '-' ? 3 : 1 });
        if (i < code.length - 1) seq.push({ off: 1 });
      }
      if (ci < text.length - 1) seq.push({ off: 3 });
    }
    const total = seq.reduce((n, e) => n + (e.on || e.off || 0), 0) * unit + 0.25;
    const out = new Float32Array(Math.max(1, Math.floor(sampleRate * total)));
    let pos = Math.floor(sampleRate * 0.25);
    let phase = 0;
    const amp = 0.32;
    for (const e of seq) {
      if (e.off) { pos += Math.floor(sampleRate * e.off * unit); continue; }
      const n = Math.floor(sampleRate * e.on * unit);
      for (let i = 0; i < n && pos < out.length; i++, pos++) {
        const ramp = Math.min(1, i / 40, (n - i) / 40);
        out[pos] = Math.sin(phase) * amp * Math.max(0, ramp);
        phase += (2 * Math.PI * toneHz) / sampleRate;
      }
    }
    return out;
  }

  async function sendSstv() {
    if (!state.sstv.open || state.sstv.tx.active) return;
    const S = state.snapshot;
    if (!S || !['USB', 'LSB'].includes(String(S.radio.mode).toUpperCase())) {
      toast('Placez le poste en USB ou LSB', 'error'); return;
    }
    if (S.radio.ptt) { toast('Le poste est déjà en émission', 'warn'); return; }
    const txId = sstvTxDeviceId();
    if (!txId && !state.remoteAudio) { toast('Sélectionnez la sortie TX du codec USB dans les réglages audio', 'error', 5000); return; }
    const canvas = $('#sstvTxCanvas');
    const m = sstvModeInfo();
    if (!canvas || !m) return;
    const ctx2 = canvas.getContext('2d');
    const W = m.width, H = m.height || m.lines;
    renderSstvPreview();
    // getImageData renvoie RGBA ; les deux encodeurs SSTV attendent RGB
    // compact. Passer RGBA directement décalait tous les canaux et rendait
    // l'image décodée inexploitable.
    const rgba = ctx2.getImageData(0, 0, W, H).data;
    const data = new Uint8ClampedArray(W * H * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
      data[j] = rgba[i];
      data[j + 1] = rgba[i + 1];
      data[j + 2] = rgba[i + 2];
    }
    const sink = $('#sstvTxSink');
    if (!sink) return;
    let ctx;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctx();
      await ctx.resume();
      let encoded;
      // RF Guru/OpenX6X00 utilise une fenêtre Robot 36 de 36,91 s et
      // Robot 72 de 72,91 s. L'encodeur WASM ajoute 800 ms de VOX et
      // produit 37,71 s / 73,71 s : en mode manuel, le X6200 coupe la fin.
      // L'encodeur JS autonome respecte exactement ces durées.
      const robotCodecId = state.sstv.mode === 'Robot36' ? 'R36'
        : state.sstv.mode === 'Robot72' ? 'R72' : '';
      if (state.sstv.useWasm && !robotCodecId) {
        const w = window.SstvWasm.encode(state.sstv.modeId, data, ctx.sampleRate);
        const samples = new Float32Array(w.samples.length);
        for (let i = 0; i < samples.length; i++) samples[i] = w.samples[i] / 32768;
        encoded = { samples, durationSec: w.durationSec };
      } else {
        encoded = window.SstvCodec.encodeSstv(data, W, H, robotCodecId || state.sstv.mode, {
          sampleRate: ctx.sampleRate, amplitude: 0.45,
        });
      }
      if (state.sstv.cwId) {
        const id = sstvCwIdSamples(ctx.sampleRate, sstvCallsign());
        if (id.length) {
          const combined = new Float32Array(encoded.samples.length + id.length);
          combined.set(encoded.samples, 0);
          combined.set(id, encoded.samples.length);
          encoded = { samples: combined, durationSec: combined.length / ctx.sampleRate };
        }
      }
      if (encoded.durationSec > SSTV_MAX_TX_SEC) throw new Error(`Mode trop long pour la sécurité PTT (${Math.round(encoded.durationSec)} s / ${SSTV_MAX_TX_SEC} s)`);
      const dest = ctx.createMediaStreamDestination();
      if (state.remoteAudio) {
        attachStreamToRemoteBridge(dest.stream, ctx);
      } else {
        sink.srcObject = dest.stream; sink.muted = false; sink.volume = 1;
        const ok = await setSinkForElement(sink, txId);
        if (!ok) throw new Error('Sortie TX du codec USB indisponible');
        await sink.play();
      }
      const buffer = ctx.createBuffer(1, encoded.samples.length, ctx.sampleRate);
      buffer.copyToChannel(encoded.samples, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain(); gain.gain.value = 0.8;
      source.connect(gain); gain.connect(dest);
      state.sstv.tx = { active: true, ctx, source, sink, mediaDest: dest, timer: null, previewTimer: null, startedAt: Date.now(), duration: encoded.durationSec, preview: null };
      resetSstvRxBuffer();
      state.sstv.tx.preview = startSstvTxPreview(canvas, W, H, encoded.durationSec);
      updateSstvTxUi();
      source.onended = () => { if (state.sstv.tx.source === source) stopSstvTx(false); };
      const progress = setInterval(() => {
        if (!state.sstv.tx.active) return;
        updateSstvTxPreview(state.sstv.tx);
      }, 120);
      state.sstv.tx.timer = progress;
      updateSstvMeta();
      source.onended = () => { clearInterval(progress); if (state.sstv.tx.source === source) stopSstvTx(false); };
      const ptt = await setRttyServerPtt(true);
      if (!ptt || ptt.ok === false) throw new Error(ptt?.error || 'PTT refusé');
      setTimeout(() => { try { source.start(); if (state.sstv.tx.preview) state.sstv.tx.preview.startedAt = ctx.currentTime; } catch (_) {} }, 220);
      setText('sstvTxStatus', `Émission ${state.sstv.mode} en cours…`);
    } catch (err) {
      const hadPreview = !!state.sstv.tx.preview;
      await setRttyServerPtt(false).catch(() => {});
      if (ctx) ctx.close().catch(() => {});
      state.sstv.tx = { active: false, ctx: null, source: null, sink: null, mediaDest: null, timer: null, previewTimer: null, preview: null };
      if (hadPreview) clearSstvTxPreview();
      updateSstvTxUi();
      setText('sstvTxStatus', err.message);
      toast('SSTV : ' + err.message, 'error', 4500);
      updateSstvMeta();
    }
  }

  async function stopSstvTx(silent = false) {
    const tx = state.sstv.tx;
    if (!tx.active && !tx.ctx) return;
    if (tx.timer) clearInterval(tx.timer);
    if (tx.previewTimer) clearInterval(tx.previewTimer);
    try { tx.source?.stop(); } catch (_) {}
    try { await setRttyServerPtt(false); } catch (_) {}
    if (tx.sink) { try { tx.sink.pause(); tx.sink.srcObject = null; } catch (_) {} }
    if (tx.ctx) tx.ctx.close().catch(() => {});
    state.sstv.tx = { active: false, ctx: null, source: null, sink: null, mediaDest: null, timer: null, previewTimer: null, preview: null };
    clearSstvTxPreview();
    updateSstvTxUi();
    if (!silent) setText('sstvTxStatus', 'Émission SSTV terminée.');
    updateSstvMeta();
  }

  // ------------------------------------------------------------------ JS8
  function js8CallingForBand(band) {
    return (stationCallingRegion() === 'US' ? JS8_CALLING_US : JS8_CALLING_EU)[band] || Number(state.snapshot?.radio?.freq) || 14_078_000;
  }

  function js8Period() {
    return JS8_SUBMODES[state.js8.submode] || 15;
  }

  function js8MyGrid() {
    return String(state.config?.station?.qra || state.snapshot?.station?.qra || '').toUpperCase().slice(0, 6);
  }

  async function ensureJs8Codec() {
    if (state.js8.module) return state.js8.module;
    if (state.js8.loadPromise) return state.js8.loadPromise;
    state.js8.loadError = '';
    setText('js8Status', 'Chargement du codec JS8…');
    state.js8.loadPromise = (async () => {
      const codec = await import('/js8-codec.mjs');
      const module = await codec.js8Init();
      state.js8.module = module;
      state.js8.codec = codec;
      state.js8.rxBuffer = new Float32Array(60 * 12000);
      state.js8.rxWritePos = 0;
      state.js8.rxPhase = 0;
      setText('js8Status', 'Codec JS8 prêt · RX');
      return module;
    })().catch((err) => {
      state.js8.loadError = err.message || String(err);
      state.js8.loadPromise = null;
      setText('js8Status', 'Codec JS8 indisponible : ' + state.js8.loadError);
      toast('JS8 : ' + state.js8.loadError, 'error', 5000);
      throw err;
    });
    return state.js8.loadPromise;
  }

  function feedJs8Audio(data) {
    const js8 = state.js8;
    if (!js8.open || !js8.module || !js8.rxBuffer || js8.txBusy) return;
    const sr = Number(state.audio.ctx?.sampleRate) || 48000;
    const ratio = sr / 12000;
    let pos = js8.rxPhase;
    const max = js8.rxBuffer.length;
    while (pos < data.length && js8.rxWritePos < max) {
      const i = Math.floor(pos);
      js8.rxBuffer[js8.rxWritePos++] = clamp(Number(data[i]) || 0, -1, 1);
      pos += ratio;
    }
    js8.rxPhase = Math.max(0, pos - data.length);
    if (js8.rxWritePos > max / 2) {
      js8.rxBuffer.copyWithin(0, js8.rxWritePos - max / 2, js8.rxWritePos);
      js8.rxWritePos = max / 2;
    }
  }

  function js8SlotInfo() {
    const period = js8Period();
    const now = Date.now() / 1000;
    const phase = now % period;
    return { period, phase, remaining: period - phase, index: Math.floor(now / period) };
  }

  function updateJs8Slot() {
    const info = js8SlotInfo();
    setText('js8Clock', `${Math.ceil(info.remaining)} s`);
    const bar = $('#js8Progress');
    if (bar) {
      bar.style.width = ((info.phase / info.period) * 100).toFixed(1) + '%';
      bar.classList.toggle('tx', !!state.js8.txBusy);
    }
    setText('js8SlotMode', JS8_SUBMODE_NAMES[state.js8.submode] || 'NORMAL');
  }

  function js8Tick() {
    const js8 = state.js8;
    if (!js8.open) return;
    updateJs8Slot();
    js8.chains = (js8.chains || []).filter((c) => Date.now() - c.at < 60000);
    if (Date.now() - (js8.lastStationSweep || 0) > 60000) {
      js8.lastStationSweep = Date.now();
      let changed = false;
      for (const [call, st] of js8.stations) if (Date.now() - (st.last || 0) > 10 * 60 * 1000) { js8.stations.delete(call); changed = true; }
      if (changed) renderJs8Stations();
    }
    const now = Date.now() / 1000;
    const ended = [];
    for (const sm of [0, 1, 2, 4, 8]) {
      const period = JS8_SUBMODES[sm];
      const idx = Math.floor(now / period);
      if (js8.lastSlot[sm] === undefined) { js8.lastSlot[sm] = idx; continue; }
      if (idx !== js8.lastSlot[sm]) {
        js8.lastSlot[sm] = idx;
        if (idx > 0) ended.push({ sm, period });
      }
    }
    if (ended.length && js8.module && !js8.txBusy && !state.snapshot?.radio?.ptt) {
      js8Decode(ended);
    }
    const txInfo = js8SlotInfo();
    // Référence PiRO/WFWEB : la source audio démarre à la frontière du
    // créneau ; les 500 ms de pré-roll du son placent la porteuse JS8
    // 500 ms APRÈS cette frontière. Ne pas soustraire le pré-roll.
    const preMs = Number(js8.codec?.getSubmode?.(js8.submode)?.prerollMs) || 500;
    const lead = Math.max(0.5, preMs / 1000 + 0.3);
    const nextIndex = txInfo.index + 1;
    if (js8.txQueue.length && !js8.txBusy && js8.module
        && txInfo.remaining <= lead && js8.lastTxSlot !== nextIndex) {
      js8.lastTxSlot = nextIndex;
      void fireJs8Tx(Math.max(0, txInfo.remaining));
    }
  }

  function js8Decode(ended) {
    const js8 = state.js8;
    if (!js8.module || !js8.rxBuffer || js8.rxWritePos < 1000 || js8.decoding) return;
    js8.decoding = true;
    try {
      if (js8.decoder) { try { js8.decoder.free(); } catch (_) {} }
      js8.decoder = js8.module.newDecoder(0);
      const samples = js8.rxBuffer.slice(0, js8.rxWritePos);
      js8.decoder.push(samples);
      const bits = { 0: 1, 1: 2, 2: 4, 4: 8, 8: 16 };
      let mask = 0, posA = 0, szA = 0, posB = 0, szB = 0, posC = 0, szC = 0, posE = 0, szE = 0, posI = 0, szI = 0;
      for (const m of ended) {
        const slotSamples = m.period * 12000;
        const sz = Math.min(js8.rxWritePos, slotSamples);
        const pos = Math.max(0, js8.rxWritePos - slotSamples);
        mask |= bits[m.sm];
        if (m.sm === 0) { posA = pos; szA = sz; }
        else if (m.sm === 1) { posB = pos; szB = sz; }
        else if (m.sm === 2) { posC = pos; szC = sz; }
        else if (m.sm === 4) { posE = pos; szE = sz; }
        else if (m.sm === 8) { posI = pos; szI = sz; }
      }
      js8.decoder.runModes(mask, posA, szA, posB, szB, posC, szC, posE, szE, posI, szI);
      let count = 0;
      for (;;) {
        const ev = js8.decoder.pop();
        if (!ev) break;
        if (ev.event === 'decoded') { count++; js8Ingest(ev); }
      }
      if (count) setText('js8RxState', `REÇU · ${count}`);
      else setText('js8RxState', 'SILENCE');
    } catch (err) {
      setText('js8RxState', 'ERREUR JS8');
      setText('js8Status', 'Décodage : ' + (err.message || err));
    } finally {
      js8.decoding = false;
    }
  }

  function maybeJs8AutoReply(from, text, snr) {
    const js8 = state.js8;
    if (!js8.autoAck || !from || from === '?' || from === cwCallSign()) return;
    const myCall = cwCallSign();
    if (!myCall) return;
    const m = String(text || '').match(/^([@A-Z0-9/]{2,})\s+(SNR\?|GRID\?|QSL\?|AGN\?|INFO\?)\s*$/i);
    if (!m) return;
    if (m[1].toUpperCase() !== myCall) return;
    const cmd = m[2].toUpperCase();
    const key = from + ':' + cmd;
    const now = Date.now();
    if (now - (js8.autoReplies.get(key) || 0) < 30000) return;
    let reply = '';
    if (cmd === 'SNR?') {
      const v = Math.max(-30, Math.min(30, Math.round(Number(snr) || 0)));
      reply = 'SNR ' + (v >= 0 ? '+' : '') + v;
    } else if (cmd === 'GRID?') {
      reply = 'GRID ' + (js8MyGrid() || '');
    } else if (cmd === 'QSL?') {
      reply = 'QSL';
    } else if (cmd === 'AGN?') {
      reply = js8.lastText || '';
    }
    if (!reply) return;
    js8.autoReplies.set(key, now);
    setTimeout(() => enqueueJs8Text(reply, { target: from, label: 'AUTO ' + cmd, auto: true }).catch(() => {}), 0);
  }

  function js8EmitMessage(from, text, snr, freq) {
    const js8 = state.js8;
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    js8.messages.push({ t: new Date().toISOString().slice(11, 19), from: from || '?', text: clean, snr: Number(snr) || 0, freq: Math.round(Number(freq) || 0), me: false });
    if (js8.messages.length > 250) js8.messages.splice(0, js8.messages.length - 250);
    renderJs8Messages();
  }

  function js8Ingest(d) {
    const js8 = state.js8;
    const raw = String(d.text || '');
    if (!raw.trim()) return;
    const m = raw.match(/^([@A-Z0-9/]{2,})\s*:\s*(.*)$/i);
    const from = (m ? m[1] : '?').toUpperCase();
    const payload = (m ? m[2] : raw).trim();
    const freq = Math.round(Number(d.freq) || 0);
    const snr = Number(d.snr) || 0;
    if (from !== '?') {
      const st = js8.stations.get(from) || { call: from, count: 0 };
      st.snr = snr || st.snr || 0;
      st.freq = freq || st.freq || 0;
      st.last = Date.now();
      st.count++;
      js8.stations.set(from, st);
    }
    const bits = Number(d.type) || 0;
    const first = !!(bits & 1), last = !!(bits & 2);
    if (first && last) {
      js8EmitMessage(from, payload, snr, freq);
      maybeJs8AutoReply(from, payload, snr);
    } else {
      let chain = js8.chains.find((c) => Math.abs(c.freq - freq) < 40 && Date.now() - c.at < 60000);
      if (first) {
        if (chain) chain.parts = [];
        else { chain = { freq, from, parts: [], at: Date.now() }; js8.chains.push(chain); }
        chain.from = from; chain.at = Date.now();
      }
      if (!chain) {
        chain = { freq, from, parts: [], at: Date.now() };
        js8.chains.push(chain);
      }
      if (payload) chain.parts.push(payload);
      chain.at = Date.now();
      if (last) {
        const text = chain.parts.join(' ');
        js8.chains = js8.chains.filter((c) => c !== chain);
        js8EmitMessage(chain.from || from, text, snr, freq);
        maybeJs8AutoReply(chain.from || from, text, snr);
      }
    }
    renderJs8Stations();
  }

  function renderJs8Messages() {
    const box = $('#js8Messages');
    if (!box) return;
    const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 8;
    box.textContent = '';
    if (!state.js8.messages.length) {
      const empty = document.createElement('div'); empty.className = 'js8-empty'; empty.textContent = i18nText('Aucun message JS8 reçu.'); box.appendChild(empty);
      return;
    }
    for (const m of state.js8.messages.slice(-200)) {
      const row = document.createElement('div');
      row.className = 'js8-entry' + (m.me ? ' me' : '') + (m.sys ? ' sys' : '');
      const time = document.createElement('span'); time.className = 'js8-time'; time.textContent = m.t;
      const body = document.createElement('span');
      const from = document.createElement('span'); from.className = 'js8-from'; from.textContent = (m.from || '?') + ' ';
      const txt = document.createElement('span'); txt.className = 'js8-text'; txt.textContent = m.text;
      body.append(from, txt);
      const meta = document.createElement('span'); meta.className = 'js8-meta';
      meta.textContent = m.me ? 'TX' : `${m.snr >= 0 ? '+' : ''}${m.snr || 0} dB`;
      row.append(time, body, meta);
      box.appendChild(row);
    }
    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  function renderJs8Stations() {
    const box = $('#js8Stations');
    if (!box) return;
    const list = [...state.js8.stations.values()].sort((a, b) => (b.last || 0) - (a.last || 0));
    setText('js8StationCount', String(list.length));
    box.textContent = '';
    if (!list.length) {
      const empty = document.createElement('div'); empty.className = 'js8-empty'; empty.textContent = i18nText('Aucune station.'); box.appendChild(empty);
      return;
    }
    for (const st of list) {
      const row = document.createElement('div'); row.className = 'js8-station' + (st.call === state.js8.target ? ' selected' : ''); row.dataset.call = st.call;
      const b = document.createElement('b'); b.textContent = st.call;
      const s = document.createElement('span'); s.textContent = `${st.snr >= 0 ? '+' : ''}${st.snr || 0} dB · ${st.freq || 0} Hz`;
      row.append(b, s); box.appendChild(row);
    }
  }

  function updateJs8Meta(S = state.snapshot) {
    if (!S) return;
    const freq = Number(S.radio.freq) || js8CallingForBand(state.js8.band);
    setText('js8Freq', fmtMhz(freq));
    setText('js8MyCall', (cwCallSign() || 'SANS INDICATIF') + ' · ' + (js8MyGrid() || 'SANS QRA'));
    const target = state.js8.target || '@ALLCALL';
    setText('js8Target', target);
    $('#js8Target')?.classList.toggle('directed', target !== '@ALLCALL');
    setText('js8ScopeState', S.scope?.trueData ? (S.scope.stale ? 'SCOPE PÉRIMÉ' : 'SCOPE RF CI-V') : 'SCOPE INDISPONIBLE');
    $$('#js8Filter button').forEach((b) => b.classList.toggle('active', Number(b.dataset.js8Filter) === state.js8.filter));
    updateJs8Slot();
    updateJs8TxUi();
  }

  function updateJs8TxUi() {
    const busy = !!state.js8.txBusy;
    const queued = state.js8.txQueue.length;
    const send = $('#js8Send'); if (send) send.disabled = busy;
    const stop = $('#js8Stop'); if (stop) stop.disabled = !busy;
    if (!busy) setText('js8TxState', queued ? `PRÊT · ${queued} TRAME(S)` : 'PRÊT');
  }

  function stopJs8ServerRx() {
    if (state.js8.serverTimer) { clearInterval(state.js8.serverTimer); state.js8.serverTimer = null; }
    state.js8.serverRx = false;
    state.js8.serverSeq = 0;
    state.js8.rxEpoch = (state.js8.rxEpoch || 0) + 1;
    api('/api/js8/rx/stop', {}).catch(() => {});
  }

  async function pollJs8ServerRx() {
    if (!state.js8.open) return;
    const epoch = state.js8.rxEpoch || 0;
    try {
      const data = await api('/api/js8/rx/status');
      if (epoch !== (state.js8.rxEpoch || 0)) return;
      const rx = data?.js8;
      if (!rx) return;
      if (rx.inputError) {
        state.js8.serverRx = false;
        setText('js8RxState', 'AUDIO RX SERVEUR INDISPONIBLE');
        setText('js8Status', rx.inputError);
        return;
      }
      const incoming = (rx.messages || []).filter((m) => m.seq > state.js8.serverSeq);
      if (incoming.length) {
        state.js8.serverSeq = incoming[incoming.length - 1].seq;
        for (const m of incoming) {
          js8Ingest({ text: m.text, freq: m.freq, snr: m.snr, type: m.bits, event: 'decoded' });
        }
      }
      if (rx.running && !rx.messages?.length) setText('js8RxState', 'EN ATTENTE · SERVEUR');
    } catch (err) {
      console.debug('[JS8 serveur]', err.message);
    }
  }

  async function startJs8ServerRx() {
    state.js8.serverRx = true;
    state.js8.serverSeq = 0;
    try {
      const data = await api('/api/js8/rx/start', {});
      if (data?.js8?.error) {
        state.js8.serverRx = false;
        setText('js8Status', 'JS8 RX serveur : ' + data.js8.error);
        return;
      }
      if (state.js8.serverTimer) clearInterval(state.js8.serverTimer);
      state.js8.serverTimer = setInterval(pollJs8ServerRx, 1000);
      void pollJs8ServerRx();
    } catch (err) {
      state.js8.serverRx = false;
      setText('js8Status', 'JS8 RX serveur : ' + err.message);
    }
  }

  async function openJs8Window() {
    if (state.js8.open) { closeJs8Window(); return; }
    if (state.cw.open) closeCwWindow({ restore: false });
    if (state.rtty.open) closeRttyWindow({ restore: false });
    if (state.sstv.open) closeSstvWindow({ restore: false });
    if (state.rade.open) closeRadeWindow({ restore: false });
    const S = state.snapshot;
    if (!S) return;
    const band = currentBandName(S);
    const freq = js8CallingForBand(band);
    state.js8.returnCtx = captureVoiceContext(S);
    rememberDigitalReturnContext(state.js8.returnCtx);
    state.js8.open = true;
    state.js8.band = band;
    state.js8.filter = JS8_DEFAULT_FILTER;
    state.js8.target = '@ALLCALL';
    state.js8.switchingUntil = Date.now() + 2500;
    state.js8.lastSlot = {}; state.js8.lastTxSlot = -1; state.js8.lastHbAt = 0;
    state.js8.messages = []; state.js8.stations = new Map(); state.js8.chains = [];
    state.js8.txQueue = [];
    const overlay = $('#js8Overlay');
    if (overlay) overlay.hidden = true;
    enterModeIntegrated('js8');
    const sub = $('#js8Submode'); if (sub) sub.value = String(state.js8.submode);
    const auto = $('#js8AutoAck'); if (auto) auto.checked = !!state.js8.autoAck;
    renderJs8Messages(); renderJs8Stations();
    updateJs8Meta(S);
    refreshAudioTap();
    resizeJs8Spectrum();
    setText('js8Status', 'Initialisation du codec JS8…');
    ensureJs8Codec().catch(() => {});
    if (!state.js8.timer) state.js8.timer = setInterval(js8Tick, 100);
    void startJs8ServerRx();
    void refreshJs8Inbox();
    if (state.js8.inboxTimer) clearInterval(state.js8.inboxTimer);
    state.js8.inboxTimer = setInterval(refreshJs8Inbox, 5000);
    await cmd('setMode', { value: modeForAudioData('JS8', 'USB') }, { silent: true });
    await cmd('setFreq', { value: freq, autoSideband: false }, { silent: true });
    await cmd('setFilter', { value: 1 }, { silent: true });
    await applyModeProfile('JS8');
    updateJs8Meta();
    toast(`JS8 ${modeForAudioData('JS8', 'USB')} — ${fmtMhz(freq)} MHz`, 'info', 2600);
  }

  function renderJs8Inbox() {
    const box = $('#js8InboxList');
    const count = $('#js8InboxCount');
    if (count) count.textContent = String(state.js8.inboxUnread || 0);
    if (!box) return;
    box.textContent = '';
    if (!state.js8.inbox.length) {
      const empty = document.createElement('div');
      empty.className = 'js8-empty';
      empty.textContent = 'Aucun message dans l’Inbox.';
      box.appendChild(empty);
      setText('js8InboxInfo', '0 message');
      return;
    }
    for (const m of state.js8.inbox) {
      const row = document.createElement('div');
      row.className = 'js8-inbox-item' + (m.read ? '' : ' unread');
      const from = document.createElement('span'); from.className = 'from'; from.textContent = m.from || '?';
      const text = document.createElement('span'); text.className = 'text'; text.textContent = m.text || '';
      const when = document.createElement('span'); when.className = 'when';
      when.textContent = m.at ? new Date(m.at).toLocaleTimeString() : '';
      const del = document.createElement('button'); del.className = 'del'; del.type = 'button'; del.textContent = 'SUPPR';
      del.addEventListener('click', async (e) => {
        e.stopPropagation();
        await api('/api/js8/inbox/delete', { id: m.id }).catch(() => {});
        await refreshJs8Inbox();
      });
      const meta = document.createElement('span');
      meta.append(from, document.createTextNode(' '), when);
      row.append(meta, text, del);
      row.addEventListener('click', async () => {
        if (!m.read) {
          await api('/api/js8/inbox/read', { id: m.id }).catch(() => {});
          await refreshJs8Inbox();
        }
      });
      box.appendChild(row);
    }
    setText('js8InboxInfo', `${state.js8.inbox.length} message(s) · ${state.js8.inboxUnread} non lu(s)`);
  }

  async function refreshJs8Inbox() {
    try {
      const data = await api('/api/js8/inbox');
      if (Array.isArray(data?.items)) {
        state.js8.inbox = data.items;
        state.js8.inboxUnread = Number(data.unread) || 0;
        renderJs8Inbox();
      }
    } catch (err) {
      console.debug('[JS8 inbox]', err.message);
    }
  }

  function openJs8Inbox() {
    const overlay = $('#js8InboxOverlay');
    if (overlay) {
      overlay.hidden = false;
      raiseFloatingWindow(overlay.querySelector('.floating-window'));
    }
    void refreshJs8Inbox();
    if (state.js8.inboxTimer) clearInterval(state.js8.inboxTimer);
    state.js8.inboxTimer = setInterval(refreshJs8Inbox, 5000);
  }

  function closeJs8Inbox() {
    const overlay = $('#js8InboxOverlay');
    if (overlay) overlay.hidden = true;
    if (state.js8.inboxTimer) { clearInterval(state.js8.inboxTimer); state.js8.inboxTimer = null; }
  }

  function closeJs8Window(options = {}) {
    if (!state.js8.open) return;
    const ctx = state.js8.returnCtx;
    const restore = options.restore !== false;
    stopJs8Tx(true);
    closeJs8Inbox();
    stopJs8ServerRx();
    state.js8.open = false;
    state.js8.txQueue = []; state.js8.prepared = null;
    if (state.js8.timer) { clearInterval(state.js8.timer); state.js8.timer = null; }
    if (state.js8.decoder) { try { state.js8.decoder.free(); } catch (_) {} state.js8.decoder = null; }
    const overlay = $('#js8Overlay'); if (overlay) overlay.hidden = true;
    leaveModeIntegrated('js8');
    refreshAudioTap();
    state.js8.returnCtx = null;
    forgetDigitalReturnContext();
    restoreModeAfterVoice(restore, ctx);
  }

  function syncJs8Window(S) {
    if (!state.js8.open || !S) return;
    const mode = String(S.radio.mode || '').toUpperCase();
    if (mode !== 'PKTUSB' && mode !== 'USB') {
      if (Date.now() >= (state.js8.switchingUntil || 0)) {
        state.js8.switchingUntil = Date.now() + 3000;
        cmd('setMode', { value: modeForAudioData('JS8', 'USB') }, { silent: true });
      }
      return;
    }
    updateJs8Meta(S);
  }

  function resizeJs8Spectrum() {
    if (!state.js8.open) return;
    const canvas = $('#js8Spectrum');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.js8.spectrumW = rect.width;
    state.js8.spectrumH = rect.height;
    state.js8.lastSpectrum = 0;
  }

  function drawJs8Spectrum(ts) {
    return drawSharedScope($('#js8Spectrum'), state.js8, ts);
  }

  function js8AddLocal(text, label = '') {
    state.js8.messages.push({ t: new Date().toISOString().slice(11, 19), from: cwCallSign() || 'MOI', text, me: true, snr: 0, freq: 0, sys: false });
    if (state.js8.messages.length > 250) state.js8.messages.shift();
    renderJs8Messages();
    if (label) setText('js8Status', label);
  }

  async function enqueueJs8Text(text, opts = {}) {
    const module = await ensureJs8Codec().catch(() => null);
    if (!module) return;
    const call = cwCallSign();
    const grid = js8MyGrid();
    if (!call || !grid) { toast('Renseignez l’indicatif et le QRA dans les paramètres.', 'error', 4000); return; }
    let frames;
    try {
      frames = module.pack(call, grid, opts.target || state.js8.target || '@ALLCALL', text, state.js8.submode);
    } catch (err) {
      toast('JS8 pack : ' + err.message, 'error', 5000); return;
    }
    if (!frames || !frames.length) { toast('JS8 : message non encodable.', 'error', 4000); return; }
    if (!opts.auto) state.js8.lastText = text;
    for (const f of frames) state.js8.txQueue.push({ ...f, baseHz: state.js8.baseHz });
    js8AddLocal(text, `${opts.label || 'Message'} prêt · ${frames.length} trame(s), en attente du créneau UTC.`);
    prepareJs8Audio();
    updateJs8TxUi();
  }

  function resample12k(samples, sampleRate) {
    if (Math.abs(sampleRate - 12000) < 1) return samples;
    const out = new Float32Array(Math.max(1, Math.round(samples.length * sampleRate / 12000)));
    const ratio = 12000 / sampleRate;
    for (let i = 0; i < out.length; i++) {
      const p = i * ratio, j = Math.floor(p), f = p - j;
      out[i] = (samples[j] || 0) * (1 - f) + (samples[Math.min(samples.length - 1, j + 1)] || 0) * f;
    }
    return out;
  }

  function prepareJs8Audio() {
    const js8 = state.js8;
    if (js8.txBusy || !js8.module || !js8.txQueue.length) { js8.prepared = null; return false; }
    const synth = js8.codec?.synthesize;
    if (!synth) return false;
    const frames = js8.txQueue.slice();
    const parts = [];
    for (const f of frames) {
      const tones = js8.module.encode(f.type, f.frame, js8.submode);
      if (!tones) continue;
      parts.push(synth(tones, { submode: js8.submode, baseHz: f.baseHz || js8.baseHz }));
    }
    if (!parts.length) { js8.prepared = null; return false; }
    const total = parts.reduce((n, p) => n + p.length, 0);
    const audio12 = new Float32Array(total);
    let off = 0;
    for (const p of parts) { audio12.set(p, off); off += p.length; }
    js8.prepared = { frames, audio12, duration: total / 12000 };
    setText('js8Status', `Message encodé · ${frames.length} trame(s), prêt pour le créneau UTC.`);
    return true;
  }

  async function fireJs8Tx(startInSec = 0) {
    const js8 = state.js8;
    const targetAt = performance.now() / 1000 + Math.max(0, Number(startInSec) || 0);
    if (js8.txBusy || !js8.txQueue.length || !js8.module) return;
    if (!js8.prepared && !prepareJs8Audio()) { updateJs8TxUi(); return; }
    const prepared = js8.prepared;
    const frames = prepared.frames;
    // PiRO émet une trame par créneau, avec PTT coupé entre deux trames.
    // X6200 associe ainsi l'en-tête MSG et la trame de texte au même message.
    const slotSamples = Math.round((js8.codec?.getSubmode?.(js8.submode)?.slotSeconds || 15) * 12000);
    const audio12 = prepared.audio12.slice(0, slotSamples);
    js8.txQueue = js8.txQueue.slice(1);
    js8.prepared = null;
    js8.txBusy = true;
    updateJs8TxUi();
    setText('js8TxState', 'ÉMISSION');
    setText('js8Status', `Émission de la trame 1/${frames.length}…`);
    let ctx = null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctx(); await ctx.resume();
      const audio = resample12k(audio12, ctx.sampleRate);
      const buf = ctx.createBuffer(1, audio.length, ctx.sampleRate);
      buf.copyToChannel(audio, 0);
      const source = ctx.createBufferSource(); source.buffer = buf;
      const gain = ctx.createGain(); gain.gain.value = 0.7;
      const txId = sstvTxDeviceId();
      let sink = null;
      let direct = false;
      // Chrome permet de router directement l'AudioContext vers le CODEC.
      // C'est indispensable pour JS8 : passer par un élément <audio> ajoute
      // une latence de MediaStream qui décale les trames du créneau UTC.
      if (!state.remoteAudio && txId && typeof ctx.setSinkId === 'function') {
        try {
          await ctx.setSinkId(txId);
          source.connect(gain);
          gain.connect(ctx.destination);
          direct = true;
        } catch (err) {
          console.debug('[JS8 TX] setSinkId direct indisponible : ' + err.message);
        }
      }
      if (!direct) {
        const dest = ctx.createMediaStreamDestination();
        source.connect(gain); gain.connect(dest);
        sink = $('#audioTxSink');
        if (state.remoteAudio) {
          attachStreamToRemoteBridge(dest.stream, ctx);
        } else {
          if (!sink) throw new Error('Sortie audio TX absente');
          sink.srcObject = dest.stream; sink.muted = false; sink.volume = 1;
          if (!txId) throw new Error('Sélectionnez la sortie TX du codec USB dans les réglages audio');
          if (!(await setSinkForElement(sink, txId))) throw new Error('Sortie TX du codec USB indisponible');
          await sink.play();
        }
      }
      const ok = await setRttyServerPtt(true);
      if (!ok || ok.ok === false) throw new Error(ok?.error || 'PTT refusé');
      js8.txCtx = ctx; js8.txNode = source; js8.txSink = sink;
      source.onended = () => { if (state.js8.txNode === source) stopJs8Tx(false, true); };
      source.start(ctx.currentTime + Math.max(0, targetAt - performance.now() / 1000));
      js8.txTimer = setInterval(() => {
        if (!state.js8.txBusy) return;
        const info = js8SlotInfo();
        setText('js8Status', `Émission · ${Math.ceil(info.remaining)} s avant le prochain créneau`);
      }, 200);
    } catch (err) {
      await setRttyServerPtt(false).catch(() => {});
      if (ctx) ctx.close().catch(() => {});
      js8.txBusy = false; js8.txCtx = null; js8.txNode = null; js8.txSink = null;
      js8.txQueue = [];
      updateJs8TxUi();
      setText('js8Status', err.message);
      toast('JS8 TX : ' + err.message, 'error', 4500);
    }
  }

  async function stopJs8Tx(silent = false, keepQueue = false) {
    const js8 = state.js8;
    if (js8.txTimer) { clearInterval(js8.txTimer); js8.txTimer = null; }
    try { js8.txNode?.stop(); } catch (_) {}
    try { await setRttyServerPtt(false); } catch (_) {}
    try { if (js8.txSink) { js8.txSink.pause(); js8.txSink.srcObject = null; } } catch (_) {}
    if (js8.txCtx) js8.txCtx.close().catch(() => {});
    js8.txNode = null; js8.txCtx = null; js8.txSink = null; js8.txBusy = false;
    if (!keepQueue) js8.txQueue = [];
    js8.prepared = null;
    if (!js8.txQueue.length) js8.lastTxSlot = -1;
    updateJs8TxUi();
    if (!silent) setText('js8Status', keepQueue && js8.txQueue.length ? 'Trame envoyée · en attente du prochain créneau.' : 'Émission JS8 terminée.');
  }

  function setJs8Target(call) {
    state.js8.target = String(call || '@ALLCALL').toUpperCase();
    if (!state.js8.txBusy) prepareJs8Audio();
    updateJs8Meta();
    renderJs8Stations();
  }

  function bindJs8Window() {
    bindModeSpectrumWheel('js8Spectrum');
    bindModeSpectrumDrag('js8Spectrum');
    bindModeFrequencyWheel('js8Freq');
    const overlay = $('#js8Overlay');
    if (!overlay) return;
    $('#js8Close')?.addEventListener('click', () => closeJs8Window());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeJs8Window(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !state.js8.open) return;
      const inbox = $('#js8InboxOverlay');
      if (inbox && !inbox.hidden) { e.stopImmediatePropagation(); closeJs8Inbox(); return; }
      closeJs8Window();
    }, true);
    $$('#js8Filter button').forEach((b) => b.addEventListener('click', async () => {
      state.js8.filter = clamp(Number(b.dataset.js8Filter) || JS8_DEFAULT_FILTER, 1, 3);
      await cmd('setFilter', { value: state.js8.filter }, { silent: true });
      updateJs8Meta();
    }));
    $('#js8Submode')?.addEventListener('change', (e) => {
      state.js8.submode = Number(e.target.value) || 0;
      state.js8.lastSlot = {}; state.js8.lastTxSlot = -1;
      if (!state.js8.txBusy) prepareJs8Audio();
      updateJs8Meta();
      setText('js8Status', 'RX serveur : tous les sous-modes — TX ' + (JS8_SUBMODE_NAMES[state.js8.submode] || '?') + '.');
    });
    $('#js8Offset')?.addEventListener('change', (e) => {
      state.js8.baseHz = clamp(Number(e.target.value) || 1500, 200, 2800);
      e.target.value = String(state.js8.baseHz);
      if (!state.js8.txBusy) prepareJs8Audio();
    });
    $('#js8Send')?.addEventListener('click', () => {
      const text = String($('#js8Text')?.value || '').trim();
      if (!text) { toast('Message JS8 vide.', 'warn'); return; }
      $('#js8Text').value = '';
      enqueueJs8Text(text);
    });
    $('#js8Stop')?.addEventListener('click', () => stopJs8Tx(false));
    $('#js8AutoAck')?.addEventListener('change', (e) => { state.js8.autoAck = !!e.target.checked; });
    $('#js8TargetClear')?.addEventListener('click', () => setJs8Target('@ALLCALL'));
    $('#js8Stations')?.addEventListener('click', (e) => {
      const row = e.target.closest('.js8-station');
      if (row?.dataset.call) setJs8Target(row.dataset.call);
    });
    $('#js8Cq')?.addEventListener('click', () => {
      const call = cwCallSign() || '';
      const text = `CQ CQ DE ${call} ${call} K`;
      const ta = $('#js8Text'); if (ta) ta.value = text;
    });
    $('#js8Hb')?.addEventListener('click', () => {
      const grid = js8MyGrid().slice(0, 4);
      state.js8.lastHbAt = Date.now();
      enqueueJs8Text(grid ? `@HB HEARTBEAT ${grid}` : '@HB HEARTBEAT', { target: '@HB', label: 'HB', auto: true });
    });
    $('#js8InboxBtn')?.addEventListener('click', openJs8Inbox);
    $('#js8InboxClose')?.addEventListener('click', closeJs8Inbox);
    $('#js8Msg')?.addEventListener('click', () => {
      if (!state.js8.target || state.js8.target === '@ALLCALL') {
        toast('Choisissez d’abord la station destinataire dans STATIONS.', 'warn', 3500);
        return;
      }
      const ta = $('#js8Text');
      if (ta) {
        ta.value = 'MSG ';
        ta.focus();
        ta.setSelectionRange(4, 4);
      }
      setText('js8Status', `Message MSG vers ${state.js8.target} : saisissez le texte après MSG.`);
    });
    $('#js8Snr')?.addEventListener('click', () => {
      if (!state.js8.target || state.js8.target === '@ALLCALL') { toast('Choisissez d’abord une station destinataire.', 'warn'); return; }
      enqueueJs8Text('SNR?', { target: state.js8.target, label: 'SNR?' });
    });
    $('#js8Grid')?.addEventListener('click', () => {
      if (!state.js8.target || state.js8.target === '@ALLCALL') { toast('Choisissez d’abord une station destinataire.', 'warn'); return; }
      enqueueJs8Text('GRID?', { target: state.js8.target, label: 'GRID?' });
    });
    $('#js8Spectrum')?.addEventListener('click', (e) => {
      const S = state.snapshot;
      if (!S || !state.js8.open) return;
      lockAutoFine(S);
      const rect = e.currentTarget.getBoundingClientRect();
      const center = Number(S.scope?.center || S.radio.freq);
      const span = Number(S.scope?.span || 50000);
      const hz = roundTuneHz(center - span / 2 + ((e.clientX - rect.left) / rect.width) * span, S);
      cmd('setFreq', { value: Math.max(30_000, hz), autoSideband: false });
    });
    window.addEventListener('resize', resizeJs8Spectrum);
    updateJs8TxUi();
  }

  // ------------------------------------------------------------------ RADE
  function radeCallingForBand(band) {
    return (RADE_BANDS[band] && RADE_BANDS[band][0]) || Number(state.snapshot?.radio?.freq) || 7_177_000;
  }

  function radeSidebandForBand(band, hz) {
    // RADE V2 utilise l'USB sur toutes les bandes (recommandation FreeDV).
    // RADE V1 conserve la convention phonie, avec 60 m en USB.
    if (state.rade.version === 'v2') return 'PKTUSB';
    if (band === '60m') return 'PKTUSB';
    return Number(hz) < 10_000_000 ? 'PKTLSB' : 'PKTUSB';
  }

  function radeIndicatorSideband(S) {
    if (!state.rade.open || !S?.radio) return '';
    const hz = Number(S.radio.freq) || 0;
    return radeSidebandForBand(bandForFrequency(hz), hz) === 'PKTUSB' ? 'USB' : 'LSB';
  }

  function radeFrequencyEntries(band) {
    const calls = RADE_BANDS[band] || [];
    const out = [];
    calls.forEach((hz, ci) => {
      const callTag = ci === 0 ? 'DÉFAUT' : `APPEL ${ci + 1}`;
      out.push({ kind: 'call', hz, tag: callTag, group: ci + 1 });
      for (const off of RADE_QSY_OFFSETS) {
        out.push({ kind: 'qsy', hz: hz - off * 1000, tag: `−${off} kHz${ci ? ` · APPEL ${ci + 1}` : ''}`, group: ci + 1 });
        out.push({ kind: 'qsy', hz: hz + off * 1000, tag: `+${off} kHz${ci ? ` · APPEL ${ci + 1}` : ''}`, group: ci + 1 });
      }
    });
    return out;
  }

  function populateRadeBands() {
    const sel = $('#radeBand');
    if (!sel) return;
    if (!sel.options.length) {
      sel.innerHTML = Object.keys(RADE_BANDS).map((b) => `<option value="${b}">${b}</option>`).join('');
    }
    sel.value = state.rade.band || RADE_DEFAULT_BAND;
  }

  function renderRadeFrequencies(force = false) {
    if (!state.rade.open) return;
    const S = state.snapshot;
    const band = state.rade.band || RADE_DEFAULT_BAND;
    const freq = Number(S?.radio?.freq) || radeCallingForBand(band);
    if (!force && state.rade.renderedBand === band && state.rade.renderedFreq === freq) return;
    state.rade.renderedBand = band;
    state.rade.renderedFreq = freq;
    populateRadeBands();
    const calls = RADE_BANDS[band] || [];
    setText('radeDefault', calls.length > 1
      ? `DÉFAUT : APPEL 1 (${calls.length} APPELS)`
      : 'DÉFAUT : APPEL 1');
    const box = $('#radeFreqList');
    if (!box) return;
    box.textContent = '';
    for (const e of radeFrequencyEntries(band)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rade-freq-btn ' + e.kind + (Math.abs(freq - e.hz) < 50 ? ' current' : '');
      btn.dataset.hz = String(e.hz);
      btn.dataset.band = band;
      const kind = document.createElement('span'); kind.className = 'rade-freq-kind'; kind.textContent = e.kind === 'call' ? `APPEL ${e.group}` : 'QSY';
      const hz = document.createElement('span'); hz.className = 'rade-freq-hz'; hz.textContent = `${fmtMhz(e.hz)} MHz`;
      const tag = document.createElement('span'); tag.className = 'rade-freq-tag'; tag.textContent = e.tag;
      btn.append(kind, hz, tag);
      box.appendChild(btn);
    }
  }

  async function tuneRadeFrequency(hz, band, quiet = false) {
    if (!state.rade.open || !(hz > 0)) return;
    state.rade.band = band || state.rade.band;
    state.rade.freq = hz;
    const side = radeSidebandForBand(band || bandForFrequency(hz), hz);
    state.rade.modeRequested = side;
    state.rade.modeRequestedAt = Date.now();
    await cmd('setMode', { value: side, width: state.rade.width || RADE_FILTER_WIDTHS[0] }, { silent: true });
    await cmd('setFreq', { value: hz, autoSideband: false }, { silent: true });
    updateRadeMeta();
    renderRadeFrequencies(true);
    const custom = $('#radeCustomFreq'); if (custom) custom.value = fmtMhz(hz);
    if (state.rade.enabled) radeReporterCall('/api/reporter/freq', { freq: hz });
    const entry = radeFrequencyEntries(state.rade.band).find((e) => e.hz === hz);
    if (!quiet) toast(`${entry?.kind === 'qsy' ? 'QSY' : 'APPEL'} ${fmtMhz(hz)} MHz`, 'info', 1800);
  }

  function parseRadeFrequency(raw) {
    let s = String(raw || '').trim().replace(/\s+/g, '').replace(/,/g, '.');
    s = s.replace(/mhz$/i, '').replace(/khz$/i, '').replace(/hz$/i, '');
    if (!s || !/^[0-9.]+$/.test(s)) return null;
    const dots = (s.match(/\./g) || []).length;
    let hz;
    if (dots > 1) {
      // 14.236.000 -> 14236000
      hz = Number(s.replace(/\./g, ''));
    } else if (dots === 1) {
      const f = Number(s);
      if (!Number.isFinite(f)) return null;
      hz = f < 1000 ? f * 1e6 : f < 100000 ? f * 1e3 : f;
    } else {
      const n = Number(s);
      if (!Number.isFinite(n)) return null;
      hz = n < 1000 ? n * 1e6 : n < 100000 ? n * 1e3 : n;
    }
    hz = Math.round(hz);
    return hz >= 100_000 && hz <= 60_000_000 ? hz : null;
  }

  async function applyRadeCustomFrequency() {
    const input = $('#radeCustomFreq');
    const hz = parseRadeFrequency(input?.value);
    if (!hz) { toast('Fréquence RADE invalide (ex. 14.236).', 'error', 3500); return; }
    const band = currentBandName({ radio: { freq: hz } });
    await tuneRadeFrequency(hz, band);
    input.value = fmtMhz(hz);
  }

  // Le message FreeDV reste affiché et mémorisé d'une session à l'autre.
  // CLEAR l'efface explicitement (y compris sur FreeDV Reporter s'il est actif).
  const RADE_MESSAGE_KEY = 'shackcore.rade.message';
  const DIGITAL_RETURN_KEY = 'shackcore.digitalReturnCtx';

  // Le mode DATA est transitoire : il appartient à la fenêtre JS8/RADE ouverte.
  // On mémorise le contexte de voix précédent pour le restaurer si la page est
  // rechargée ou si la session se reconnecte alors que la radio est en DATA.
  function rememberDigitalReturnContext(ctx) {
    if (!ctx) return;
    const mode = String(ctx.mode || '').toUpperCase();
    if (!VOICE_MODES.has(mode)) return;
    const payload = {
      mode,
      filter: Number(ctx.filter) || 1,
      width: Number(ctx.width) || 2400,
      freq: Number(ctx.freq) || 14_074_000,
    };
    try { localStorage.setItem(DIGITAL_RETURN_KEY, JSON.stringify(payload)); } catch (_) {}
  }

  function forgetDigitalReturnContext() {
    try { localStorage.removeItem(DIGITAL_RETURN_KEY); } catch (_) {}
  }

  function loadDigitalReturnContext() {
    try {
      const raw = localStorage.getItem(DIGITAL_RETURN_KEY);
      if (!raw) return null;
      const ctx = JSON.parse(raw);
      const mode = String(ctx?.mode || '').toUpperCase();
      if (!VOICE_MODES.has(mode)) return null;
      return {
        mode,
        filter: Number(ctx.filter) || 1,
        width: Number(ctx.width) || 2400,
        freq: Number(ctx.freq) || 14_074_000,
      };
    } catch (_) {
      return null;
    }
  }

  function loadRadeMessage() {
    try {
      const saved = localStorage.getItem(RADE_MESSAGE_KEY);
      if (saved !== null) {
        const value = String(saved).slice(0, 200);
        // Ancienne valeur d'anonymisation : ne jamais réafficher RADEV1/V2.
        state.rade.message = (value === 'RADEV1' || value === 'RADEV2') ? '' : value;
      }
    } catch (_) {}
  }

  function saveRadeMessage() {
    try { localStorage.setItem(RADE_MESSAGE_KEY, state.rade.message || ''); } catch (_) {}
  }

  function setRadeMessage(value, options = {}) {
    state.rade.message = String(value || '').slice(0, 200);
    const input = $('#radeMessage');
    if (input && input.value !== state.rade.message) input.value = state.rade.message;
    if (options.persist !== false) saveRadeMessage();
  }

  function updateRadeTxUi() {
    const guest = isGuest();
    if (guest) state.rade.rxOnly = true;
    const enabled = !!state.rade.enabled;
    const ptt = !!state.rade.pttActive;
    const enable = $('#radeEnable'); if (enable) enable.disabled = !!state.rade.loading;
    const rxBtn = $('#radeRxOnly');
    if (rxBtn) {
      rxBtn.classList.toggle('on', guest || !!state.rade.rxOnly);
      rxBtn.setAttribute('aria-pressed', (guest || state.rade.rxOnly) ? 'true' : 'false');
      rxBtn.disabled = guest;
      rxBtn.textContent = guest ? authT('rxOnlyForced') : (state.rade.rxOnly ? 'DÉSACTIVER RX ONLY' : 'ACTIVER RX ONLY');
    }
    const cqActive = !!state.rade.cq?.active;
    const cqBtn = $('#radeCq');
    if (cqBtn) {
      cqBtn.disabled = !cqActive && (ptt || state.cqRec.phase !== 'idle');
      const cqLabel = $('#radeCqLabel');
      if (cqLabel) cqLabel.textContent = cqActive ? 'CQ · STOP' : 'CQ';
      cqBtn.classList.toggle('on', cqActive);
    }
    const keyerBtn = $('#radeKeyer');
    if (keyerBtn) keyerBtn.disabled = ptt || cqActive || state.cqRec.phase !== 'idle';
    const cqState = $('#radeCqState');
    if (cqState) {
      const loaded = !!state.rade.cq?.loadedName;
      cqState.textContent = loaded ? 'Chargé' : 'Vide';
      cqState.classList.toggle('loaded', loaded);
      cqState.title = loaded ? state.rade.cq.loadedName : 'Aucun message CQ chargé';
    }
    setText('radeRxState', !enabled ? 'INACTIF' : state.rade.monitor ? 'ÉCOUTE ANALOGIQUE' : 'AUDIO RX');
    const mon = $('#radeMonitor'); if (mon) { mon.disabled = !enabled; mon.textContent = state.rade.monitor ? 'MONITOR · ON' : 'ÉCOUTE ANALOGIQUE'; mon.classList.toggle('on', !!state.rade.monitor); }
    if (enable) {
      enable.textContent = enabled ? 'RADE ACTIF' : `ACTIVER RADE ${state.rade.version === 'v2' ? 'V2' : 'V1'}`;
      enable.classList.toggle('on', enabled);
      enable.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
    setText('radeSync', enabled ? (state.rade.sync ? 'OUI' : 'NON') : '—');
    setText('radeSnr', enabled && state.rade.sync ? `${state.rade.snr >= 0 ? '+' : ''}${state.rade.snr.toFixed(1)} dB` : '—');
    setText('radeFreqOffset', enabled ? `${state.rade.freqOffset >= 0 ? '+' : ''}${state.rade.freqOffset.toFixed(1)} Hz` : '—');
    setText('radeCallsign', state.rade.callsign || '—');
    updateCqRecordUi();
  }

  async function syncRadeMessage() {
    let server = null;
    try {
      const res = await api('/api/rade/message');
      server = String(res.message ?? '').slice(0, 200);
    } catch (_) { return; }
    if (server === 'RADEV1' || server === 'RADEV2') server = '';
    let local = null;
    try { local = localStorage.getItem(RADE_MESSAGE_KEY); } catch (_) {}
    if (local === 'RADEV1' || local === 'RADEV2') local = '';
    // Migration : si le serveur est vide et que le navigateur possède déjà un
    // message personnalisé, on conserve le message du navigateur.
    if (local !== null && local !== server && server === '') {
      setRadeMessage(local);
      try { await api('/api/rade/message', { message: local }); } catch (_) {}
      return;
    }
    setRadeMessage(server);
    if (server === '' && local === null) {
      try { await api('/api/rade/message', { message: '' }); } catch (_) {}
    }
  }

  function updateRadeVersionUi() {
    const v2 = state.rade.version === 'v2';
    if (state.rade.renderedVersion === (v2 ? 'v2' : 'v1')) return;
    state.rade.renderedVersion = v2 ? 'v2' : 'v1';
    const name = v2 ? 'RADEv2' : 'RADEv1';
    setText('radeKicker', `VOIX NUMÉRIQUE · RADE ${v2 ? 'V2' : 'V1'}`);
    setText('radeTitle', `FreeDV ${name}`);
    setText('radeFreqTitle', `FRÉQUENCES QSY RADE ${v2 ? 'V2' : 'V1'}`);
    setText('radeFooterVersion', `RADE ${v2 ? 'V2' : 'V1'} · LPCNet/FARGAN · WebAssembly`);
    setText('radeHelpKicker', `GUIDE OPÉRATEUR · FREEDV RADE ${v2 ? 'V2' : 'V1'}`);
    setText('radeHelpTitle', `Aide FreeDV ${name}`);
    const switchBtn = $('#radeSwitch');
    if (switchBtn) {
      switchBtn.textContent = v2 ? 'PASSER EN RADEv1' : 'PASSER EN RADEv2';
      switchBtn.title = v2 ? 'Passer en FreeDV RADEv1' : 'Passer en FreeDV RADEv2';
    }
    setText('radeHelpFooter', `FreeDV · RADE ${v2 ? 'V2' : 'V1'} · documentation opérateur`);
    const help = $('#radeHelp');
    if (help) help.title = `Aide FreeDV ${name}`;
    // V2 : 14 porteuses OFDM, 1062–1875 Hz, +/-31,25 Hz de correction.
    RADE_SPECTRUM_LAYOUT.rx.bandLow = v2 ? 1062 : 750;
    RADE_SPECTRUM_LAYOUT.rx.bandHigh = v2 ? 1875 : 2200;
    RADE_SPECTRUM_LAYOUT.rx.bandLabel = v2 ? 'RADE V2 1062–1875 Hz' : 'RADE V1 750–2200 Hz';
    setRadePanelText('radeRxSpecDetail', v2 ? '0–4 kHz · RADE V2 1062–1875' : '0–4 kHz · RADE 750–2200');
  }

  function updateRadeIntegratedTitle() {
    if (state.modeIntegrated !== 'rade') return;
    const v2 = state.rade.version === 'v2';
    setText('modeIntKicker', `VOIX NUMÉRIQUE · RADE ${v2 ? 'V2' : 'V1'}`);
    setText('modeIntTitle', v2 ? 'RADEv2' : 'RADEv1');
  }

  function updateRadeMeta(S = state.snapshot) {
    if (!S) return;
    const freq = Number(S.radio.freq) || radeCallingForBand(state.rade.band);
    updateRadeVersionUi();
    setText('radeFreq', fmtMhz(freq));
    $$('#radeFilter button').forEach((b) => b.classList.toggle('active', Number(b.dataset.radeFilter) === state.rade.filter));
    renderRadeFrequencies();
    updateRadeTxUi();
  }

  class RadeWorkerModem extends EventTarget {
    constructor() {
      super();
      this._version = 'v1';
      this._eooId = 0;
      this._pendingEoo = new Map();
      this._worker = new Worker('/rade-worker.js', { type: 'module' });
      this._worker.addEventListener('message', (event) => {
        const message = event.data || {};
        if (message.type === 'statsUpdate') {
          this.dispatchEvent(new CustomEvent('statsUpdate', { detail: message.detail || {} }));
        } else if (message.type === 'rxSpeech') {
          const samples = message.samples instanceof Int16Array ? message.samples : new Int16Array(message.samples || []);
          this.dispatchEvent(new CustomEvent('rxSpeech', { detail: { samples } }));
        } else if (message.type === 'txReady') {
          const samples = message.samples instanceof Int16Array ? message.samples : new Int16Array(message.samples || []);
          this.dispatchEvent(new CustomEvent('txReady', { detail: { samples } }));
        } else if (message.type === 'rxCallsign') {
          this.dispatchEvent(new CustomEvent('rxCallsign', { detail: { callsign: String(message.callsign || '') } }));
        } else if (message.type === 'eoo') {
          const pending = this._pendingEoo.get(message.id);
          if (!pending) return;
          this._pendingEoo.delete(message.id);
          const samples = message.samples instanceof Int16Array ? message.samples : new Int16Array(message.samples || []);
          if (message.error) pending.reject(new Error(message.error));
          else pending.resolve(samples);
        } else if (message.type === 'initError') {
          this.dispatchEvent(new CustomEvent('workerError', { detail: { message: String(message.error || 'RADE worker init failed') } }));
        }
      });
      this._worker.addEventListener('error', (event) => {
        const message = event.message || 'RADE worker error';
        this.dispatchEvent(new CustomEvent('workerError', { detail: { message } }));
        for (const pending of this._pendingEoo.values()) pending.reject(new Error(message));
        this._pendingEoo.clear();
      });
    }

    async init(rate, version = 'v1', callsign = '') {
      this._version = version === 'v2' ? 'v2' : 'v1';
      await new Promise((resolve, reject) => {
        const cleanup = () => {
          this._worker.removeEventListener('message', onMessage);
          this._worker.removeEventListener('error', onError);
        };
        const onMessage = (event) => {
          const message = event.data || {};
          if (message.type === 'ready') { cleanup(); resolve(); }
          else if (message.type === 'initError') { cleanup(); reject(new Error(message.error || 'RADE worker init failed')); }
        };
        const onError = (event) => { cleanup(); reject(new Error(event.message || 'RADE worker error')); };
        this._worker.addEventListener('message', onMessage);
        this._worker.addEventListener('error', onError);
        this._worker.postMessage({ type: 'init', rate, version: this._version, callsign });
      });
      return this;
    }

    setTxCallsign(callsign) {
      this._worker.postMessage({ type: 'setCallsign', callsign: String(callsign || '') });
    }

    processRx(samples) {
      if (!samples?.length) return;
      const data = samples instanceof Int16Array ? samples : new Int16Array(samples);
      this._worker.postMessage({ type: 'rx', data }, [data.buffer]);
    }

    processTx(samples) {
      if (!samples?.length) return;
      const data = samples instanceof Int16Array ? samples : new Int16Array(samples);
      this._worker.postMessage({ type: 'tx', data }, [data.buffer]);
    }

    generateEooAudio() {
      return new Promise((resolve, reject) => {
        const id = ++this._eooId;
        this._pendingEoo.set(id, { resolve, reject });
        this._worker.postMessage({ type: 'eoo', id });
      });
    }

    close() {
      try { this._worker.postMessage({ type: 'close' }); } catch (_) {}
      try { this._worker.terminate(); } catch (_) {}
      for (const pending of this._pendingEoo.values()) pending.reject(new Error('RADE worker closed'));
      this._pendingEoo.clear();
    }
  }

  function attachRadeModemEvents(modem) {
    modem.addEventListener('statsUpdate', (ev) => {
      const d = ev.detail || {};
      state.rade.sync = !!d.sync;
      state.rade.snr = Number(d.snr) || 0;
      state.rade.freqOffset = Number(d.freqOffset) || 0;
      updateRadeTxUi();
    });
    modem.addEventListener('rxCallsign', (ev) => {
      state.rade.callsign = String(ev.detail?.callsign || '').toUpperCase();
      if (state.rade.callsign) {
        if (state.rade.enabled) radeReporterCall('/api/reporter/rx', { callsign: state.rade.callsign, snr: state.rade.snr });
      }
      updateRadeTxUi();
    });
    modem.addEventListener('rxSpeech', (ev) => playRadeSpeech(ev.detail?.samples));
    modem.addEventListener('txReady', (ev) => {
      if (ev.detail?.samples?.length) state.rade.txQueue.push(ev.detail.samples);
    });
    modem.addEventListener('workerError', (ev) => {
      console.warn('[rade] ' + (ev.detail?.message || 'erreur du worker'));
    });
  }

  async function ensureRadeModem() {
    const version = state.rade.version === 'v2' ? 'v2' : 'v1';
    if (state.rade.modem && state.rade.modem._version === version) return state.rade.modem;
    if (state.rade.modem) {
      try { state.rade.modem.close(); } catch (_) {}
      state.rade.modem = null;
    }
    if (state.rade.loading) return null;
    state.rade.loading = true;
    const rate = Number(state.audio.ctx?.sampleRate) || 48000;
    const call = cwCallSign() || '';
    try {
      let modem = null;
      if (typeof Worker === 'function') {
        try {
          modem = new RadeWorkerModem();
          await modem.init(rate, version, call);
        } catch (err) {
          console.warn('[rade] Worker indisponible, repli thread principal :', err?.message || err);
          try { modem?.close(); } catch (_) {}
          modem = null;
        }
      }
      if (!modem) {
        const { RadeModem } = await import('/rade-modem.js');
        modem = version === 'v2' ? await RadeModem.createV2() : await RadeModem.create();
        modem.init(rate);
        modem.setTxCallsign(call);
      }
      attachRadeModemEvents(modem);
      state.rade.modem = modem;
      state.rade.loading = false;
      return modem;
    } catch (err) {
      state.rade.loading = false;
      toast('RADE : ' + (err.message || err), 'error', 5000);
      return null;
    }
  }

  function feedRadeRx(data) {
    const rade = state.rade;
    if (!rade.modem || !rade.enabled) return;
    const n = data.length;
    const i16 = new Int16Array(n);
    for (let i = 0; i < n; i++) i16[i] = Math.max(-32768, Math.min(32767, Math.round(data[i] * 32767)));
    try { rade.modem.processRx(i16); } catch (_) {}
  }

  function playRadeSpeech(samples) {
    const ctx = state.audio.ctx;
    if (!samples || !samples.length || !ctx || !state.rade.rxGain) return;
    const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    const out = buf.getChannelData(0);
    for (let i = 0; i < samples.length; i++) out[i] = Math.max(-1, Math.min(1, samples[i] / 32768));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(state.rade.rxGain);
    const when = Math.max(ctx.currentTime + 0.02, state.rade.nextPlay || 0);
    src.start(when);
    state.rade.nextPlay = when + buf.duration;
  }

  function setupRadeAudio() {
    try {
    const rade = state.rade;
    const rx = state.audio;
    const tx = state.txAudio;
    if (!rx.active || !rx.ctx || !tx.active || !tx.ctx) {
      toast('RADE : audio RX/TX indisponible.', 'warn', 3500);
      return false;
    }
    // Mute raw radio audio: RADE will play synthesized speech instead.
    try { rx.inputAnalyser.disconnect(rx.outputGainNode); rade.rawRxConnected = false; } catch (_) {}
    rade.rxGain = rx.ctx.createGain();
    rade.monitor = false;
    rade.rxGain.gain.value = pcOutputGain();
    // Passer par l'analyseur de sortie permet au bargraphe RADE (et au
    // bargraphe PC de l'écran principal) de suivre la voix synthétisée.
    rade.rxGain.connect(rx.outputAnalyser);
    rade.nextPlay = 0;

    // Disconnect raw mic -> TX output; the modem output drives the gate.
    // En audio distant, la voie brute passe par le processeur WebSocket
    // (tx.remoteProcessor), pas par outputGainNode : il faut couper ce
    // chemin-là, sinon voix et modem sont mélangés sur le même socket.
    const rawTxTarget = tx.voiceChain?.input || tx.remoteProcessor || tx.outputGainNode;
    if (tx.inputAnalyser && rawTxTarget) {
      try { tx.inputAnalyser.disconnect(rawTxTarget); } catch (_) {}
      rade.rawTxConnected = false;
    }
    const micNode = tx.ctx.createScriptProcessor(1024, 1, 1);
    const silent = tx.ctx.createGain(); silent.gain.value = 0;
    tx.inputGainNode.connect(micNode);
    micNode.connect(silent); silent.connect(tx.ctx.destination);
    micNode.onaudioprocess = (ev) => {
      if (!rade.enabled || !rade.modem || !(state.pttDown || state.snapshot?.radio?.ptt)) return;
      const f = ev.inputBuffer.getChannelData(0);
      const i16 = new Int16Array(f.length);
      for (let i = 0; i < f.length; i++) i16[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767)));
      try { rade.modem.processTx(i16); } catch (_) {}
    };
    const outNode = tx.ctx.createScriptProcessor(1024, 1, 1);
    const zero = tx.ctx.createConstantSource();
    zero.offset.value = 0;
    zero.connect(outNode);
    zero.start();
    if (tx.remoteProcessor) outNode.connect(tx.remoteProcessor);
    else if (state.remoteAudio) attachNodeToRemoteBridge(outNode, tx.ctx);
    else outNode.connect(tx.outputGainNode);
    outNode.onaudioprocess = (ev) => {
      const out = ev.outputBuffer.getChannelData(0);
      out.fill(0);
      let o = 0;
      while (o < out.length && rade.txQueue.length) {
        const head = rade.txQueue[0];
        const n = Math.min(out.length - o, head.length);
        for (let i = 0; i < n; i++) out[o + i] = head[i] / 32768;
        o += n;
        if (n === head.length) rade.txQueue.shift();
        else rade.txQueue[0] = head.subarray(n);
      }
    };
    rade.micNode = micNode; rade.outNode = outNode; rade.silentNode = silent; rade.zeroNode = zero;
    return true;
    } catch (err) {
      toast('RADE audio : ' + (err.message || err), 'error', 4500);
      teardownRadeAudio();
      return false;
    }
  }

  function setRadeMonitor(on) {
    const rade = state.rade;
    if (!rade.enabled) return;
    const rx = state.audio;
    rade.monitor = !!on;
    if (rade.monitor) {
      if (!rade.rawRxConnected && rx.inputAnalyser && rx.outputGainNode) {
        try { rx.inputAnalyser.connect(rx.outputGainNode); rade.rawRxConnected = true; } catch (_) {}
      }
      if (rx.outputGainNode && rx.ctx) {
        rx.outputGainNode.gain.setTargetAtTime(pcOutputGain(), rx.ctx.currentTime, 0.02);
      }
      if (rade.rxGain) rade.rxGain.gain.setTargetAtTime(0, rx.ctx?.currentTime || 0, 0.02);
    } else {
      if (rade.rawRxConnected && rx.inputAnalyser && rx.outputGainNode) {
        try { rx.inputAnalyser.disconnect(rx.outputGainNode); rade.rawRxConnected = false; } catch (_) {}
      }
      if (rade.rxGain) rade.rxGain.gain.setTargetAtTime(pcOutputGain(), rx.ctx?.currentTime || 0, 0.02);
    }
    updateRadeTxUi();
  }

  function teardownRadeAudio() {
    const rade = state.rade;
    const rx = state.audio;
    const tx = state.txAudio;
    if (rade.pttActive) { rade.pttActive = false; setPtt(false); }
    if (rade.eooTimer) { clearTimeout(rade.eooTimer); rade.eooTimer = null; }
    try { rade.micNode?.disconnect(); } catch (_) {}
    try { rade.outNode?.disconnect(); } catch (_) {}
    try { rade.silentNode?.disconnect(); } catch (_) {}
    try { rade.zeroNode?.stop(); rade.zeroNode?.disconnect(); } catch (_) {}
    rade.zeroNode = null;
    if (rade.micNode) { try { tx.inputGainNode?.disconnect(rade.micNode); } catch (_) {} }
    if (rade.rxGain) { try { rade.rxGain.disconnect(); } catch (_) {} }
    rade.micNode = null; rade.outNode = null; rade.silentNode = null; rade.rxGain = null;
    rade.txQueue = []; rade.nextPlay = 0;
    rade.monitor = false;
    if (!rade.rawRxConnected && rx.inputAnalyser && rx.outputGainNode) {
      try { rx.inputAnalyser.connect(rx.outputGainNode); } catch (_) {}
      rade.rawRxConnected = true;
    }
    const rawTxTarget = tx.voiceChain?.input || tx.remoteProcessor || tx.outputGainNode;
    if (!rade.rawTxConnected && tx.inputAnalyser && rawTxTarget) {
      try { tx.inputAnalyser.connect(rawTxTarget); } catch (_) {}
      rade.rawTxConnected = true;
    }
    if (state.audio.active) applyAudioGains();
  }

  // ------------------------------------------------ spectres RADE V1 (TX/RX)
  // Deux analyseurs dédiés sont branchés sur les nœuds d'entrée micro et RX.
  // Ils sont tirés par un gain nul vers la sortie, ce qui garantit que le
  // spectre continue d'être calculé même quand la chaîne RADE déconnecte le
  // chemin audio brut (inputAnalyser -> outputGainNode).
  const RADE_SPECTRUM_LAYOUT = {
    mic: {
      fftSize: 2048, maxHz: 8000, bandLow: 300, bandHigh: 3400,
      bandLabel: 'VOIX 300–3400 Hz', color: '#ffb03a', rgb: '255,176,58',
    },
    rx: {
      fftSize: 4096, maxHz: 4000, bandLow: 750, bandHigh: 2200, rxFloorDb: -100,
      bandLabel: 'RADE V1 750–2200 Hz', color: '#63e7ff', rgb: '99,231,255',
    },
  };

  function destroyRadeSpectrumTap(tap) {
    if (!tap) return;
    try { tap.source.disconnect(tap.analyser); } catch (_) {}
    try { tap.analyser.disconnect(); } catch (_) {}
    try { tap.sink.disconnect(); } catch (_) {}
  }

  function releaseRadeSpectra() {
    const sp = state.rade.spectra;
    const r = sp ? sp.rx : null;
    const m = sp ? sp.mic : null;
    if (r) { destroyRadeSpectrumTap(r); sp.rx = null; }
    if (m) { destroyRadeSpectrumTap(m); sp.mic = null; }
    if (sp) sp.lastDraw = 0;
  }

  function makeRadeSpectrumTap(source, ctx, fftSize) {
    const analyser = ctx.createAnalyser();
    analyser.fftSize = fftSize;
    analyser.smoothingTimeConstant = 0;
    const sink = ctx.createGain();
    sink.gain.value = 0;
    source.connect(analyser);
    analyser.connect(sink);
    sink.connect(ctx.destination);
    const tap = {
      source, ctx, analyser, sink, fftSize,
      data: new Float32Array(fftSize), avg: null, peak: null,
    };
    return tap;
  }

  function ensureRadeSpectra() {
    const sp = state.rade.spectra;
    if (!sp) return;
    const rx = state.audio;
    const tx = state.txAudio;
    if (sp.rx && (!rx.active || sp.rx.ctx !== rx.ctx)) { destroyRadeSpectrumTap(sp.rx); sp.rx = null; }
    if (sp.mic && (!tx.active || sp.mic.ctx !== tx.ctx)) { destroyRadeSpectrumTap(sp.mic); sp.mic = null; }
    if (!sp.rx && rx.active && rx.ctx && rx.inputGainNode) {
      sp.rx = makeRadeSpectrumTap(rx.inputGainNode, rx.ctx, RADE_SPECTRUM_LAYOUT.rx.fftSize);
    }
    if (!sp.mic && tx.active && tx.ctx && tx.inputGainNode) {
      sp.mic = makeRadeSpectrumTap(tx.inputGainNode, tx.ctx, RADE_SPECTRUM_LAYOUT.mic.fftSize);
    }
  }

  function setRadePanelText(id, text) {
    const el = document.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  }

  function setRadePill(id, verdict) {
    const el = document.getElementById(id);
    if (!el) return;
    const cls = 'rade-spec-pill ' + (verdict?.level || 'idle');
    if (el.className !== cls) el.className = cls;
    const label = verdict?.label || '—';
    if (el.textContent !== label) el.textContent = label;
  }

  function drawRadeSpectrumPlaceholder(g, W, H, title, hint) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(95,180,195,.75)';
    g.font = '600 8px "Barlow Condensed", sans-serif';
    g.fillText(title, W / 2, H / 2 - 6);
    g.font = '6px "DejaVu Sans Mono", monospace';
    g.fillStyle = 'rgba(80,140,150,.55)';
    g.fillText(hint, W / 2, H / 2 + 7);
  }

  // Dessine le cadre, la grille et la courbe d'un des deux spectromètres.
  // Retourne le spectre calculé (ou null si le canvas n'est pas mesurable).
  function drawRadeSpectrumFrame(kind, tap) {
    const cfg = RADE_SPECTRUM_LAYOUT[kind];
    const RS = window.RadeSpectrum;
    const canvas = document.getElementById(kind === 'mic' ? 'radeMicSpectrum' : 'radeRxSpectrum');
    if (!canvas || !RS) return null;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(W * dpr));
    const ph = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#02070a';
    g.fillRect(0, 0, W, H);

    const desktopLabels = document.body.classList.contains('desktop-shell');
    const axisH = desktopLabels ? 17 : 16;
    const plotH = Math.max(18, H - axisH);
    const floorDb = RS.SPEC.spectrumFloorDb;
    const yFor = (db) => plotH - clamp((db - floorDb) / (0 - floorDb), 0, 1) * plotH;
    const xFor = (hz) => clamp((hz / cfg.maxHz) * W, 0, W);
    const freqStep = kind === 'mic' ? 2000 : 1000;

    // Bande utile (voix pour le micro, OFDM RADE V1 pour la réception).
    const bx0 = xFor(cfg.bandLow);
    const bx1 = xFor(cfg.bandHigh);
    g.fillStyle = `rgba(${cfg.rgb},.08)`;
    g.fillRect(bx0, 0, Math.max(1, bx1 - bx0), plotH);
    g.strokeStyle = `rgba(${cfg.rgb},.42)`;
    g.lineWidth = 1;
    g.setLineDash([3, 3]);
    g.beginPath();
    g.moveTo(Math.round(bx0) + .5, 0); g.lineTo(Math.round(bx0) + .5, plotH);
    g.moveTo(Math.round(bx1) + .5, 0); g.lineTo(Math.round(bx1) + .5, plotH);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = `rgba(${cfg.rgb},.62)`;
    g.font = `${desktopLabels ? 9 : 8}px "DejaVu Sans Mono", monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText(cfg.bandLabel, (bx0 + bx1) / 2, 2);

    // Grilles orange comme le spectre principal ; les libellés sont tracés
    // après la trace pour rester lisibles.
    for (let db = -20; db >= floorDb + 1; db -= 20) {
      const y = yFor(db);
      g.strokeStyle = 'rgba(255,176,58,.12)';
      g.beginPath(); g.moveTo(0, Math.round(y) + .5); g.lineTo(W, Math.round(y) + .5); g.stroke();
    }
    for (let hz = 0; hz <= cfg.maxHz; hz += freqStep) {
      const x = xFor(hz);
      g.strokeStyle = 'rgba(255,176,58,.12)';
      g.beginPath(); g.moveTo(Math.round(x) + .5, 0); g.lineTo(Math.round(x) + .5, plotH); g.stroke();
    }

    const drawRadeAxes = () => {
      const freqSize = desktopLabels ? 11 : 10;
      const dbValues = [];
      for (let db = 0; db > floorDb; db -= 20) dbValues.push(db);
      const dbSize = Math.min(desktopLabels ? 9 : 8, Math.max(7, Math.floor((plotH - 4) / Math.max(1, dbValues.length))));
      g.strokeStyle = 'rgba(2,7,10,.88)';
      g.fillStyle = '#ffb03a';
      g.lineWidth = 2.5;
      g.font = `600 ${dbSize}px "DejaVu Sans Mono", monospace`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      const dbTop = dbSize / 2 + 2;
      const dbBottom = Math.max(dbTop, plotH - dbSize / 2 - 2);
      dbValues.forEach((db) => {
        const ly = clamp(yFor(db), dbTop, dbBottom);
        const label = db + ' dB';
        g.strokeText(label, 2, ly);
        g.fillText(label, 2, ly);
      });
      g.font = `600 ${freqSize}px "DejaVu Sans Mono", monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      for (let hz = 0; hz <= cfg.maxHz; hz += freqStep) {
        const x = xFor(hz);
        const label = hz === 0 ? '0' : (hz / 1000) + 'k';
        const lx = clamp(x, 4, W - 4);
        g.strokeText(label, lx, H - 1);
        g.fillText(label, lx, H - 1);
      }
      g.lineWidth = 1;
    };

    if (!tap) {
      drawRadeSpectrumPlaceholder(
        g, W, H,
        kind === 'mic' ? 'MICRO INACTIF' : 'AUDIO RX INACTIF',
        kind === 'mic' ? 'ACTIVEZ RADE POUR OUVRIR LA VOIE TX' : 'ACTIVEZ RADE POUR OUVRIR LA VOIE RX'
      );
      drawRadeAxes();
      return null;
    }

    tap.analyser.getFloatTimeDomainData(tap.data);
    const spec = RS.computeSpectrum(tap.data, tap.ctx.sampleRate, cfg.fftSize);
    if (!tap.avg || tap.avg.length !== spec.half) {
      tap.avg = new Float32Array(spec.half);
      tap.peak = new Float32Array(spec.half);
      tap.avg.fill(floorDb);
      tap.peak.fill(floorDb);
    }
    const maxBin = Math.min(spec.half - 1, Math.floor(cfg.maxHz / spec.binHz));

    // Mise à jour des rémanences (attaque rapide, retombée lente).
    for (let k = 1; k <= maxBin; k++) {
      const v = spec.db[k];
      tap.avg[k] = v > tap.avg[k] ? tap.avg[k] + (v - tap.avg[k]) * 0.6 : tap.avg[k] + (v - tap.avg[k]) * 0.18;
      tap.peak[k] = v >= tap.peak[k] ? v : Math.max(floorDb, tap.peak[k] - 0.9);
    }

    // Crête maintenue.
    g.beginPath();
    for (let k = 1; k <= maxBin; k++) {
      const x = (k / maxBin) * W;
      const y = yFor(tap.peak[k]);
      if (k === 1) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokeStyle = `rgba(${cfg.rgb},.28)`;
    g.lineWidth = 0.7;
    g.stroke();

    // Courbe lissée + remplissage.
    const grad = g.createLinearGradient(0, 0, 0, plotH);
    grad.addColorStop(0, `rgba(${cfg.rgb},.34)`);
    grad.addColorStop(.6, `rgba(${cfg.rgb},.10)`);
    grad.addColorStop(1, `rgba(${cfg.rgb},.01)`);
    g.beginPath();
    g.moveTo(0, plotH);
    for (let k = 1; k <= maxBin; k++) g.lineTo((k / maxBin) * W, yFor(tap.avg[k]));
    g.lineTo(W, plotH);
    g.closePath();
    g.fillStyle = grad;
    g.fill();

    g.beginPath();
    for (let k = 1; k <= maxBin; k++) {
      const x = (k / maxBin) * W;
      const y = yFor(tap.avg[k]);
      if (k === 1) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokeStyle = cfg.color;
    g.lineWidth = 1.1;
    g.shadowColor = `rgba(${cfg.rgb},.45)`;
    g.shadowBlur = 5;
    g.stroke();
    g.shadowBlur = 0;
    drawRadeAxes();

    return spec;
  }

  // Palette waterfall commune : arc-en-ciel très contrasté, inspiré des
  // waterfalls de réception HF. Le bas de l'échelle reste bleu foncé, les
  // signaux moyens virent au cyan/vert, les signaux forts au jaune/rouge.
  const WATERFALL_COLOR_STOPS = [
    [0.00, 0, 0, 8],
    [0.08, 0, 0, 48],
    [0.18, 0, 20, 120],
    [0.28, 0, 58, 200],
    [0.38, 0, 112, 255],
    [0.47, 0, 190, 255],
    [0.55, 0, 235, 210],
    [0.62, 0, 245, 110],
    [0.68, 35, 250, 30],
    [0.75, 175, 255, 0],
    [0.81, 255, 220, 0],
    [0.87, 255, 140, 0],
    [0.93, 248, 100, 32],
    [0.98, 238, 80, 50],
    [1.00, 230, 70, 58],
  ];

  function waterfallColorAt(t, stops = WATERFALL_COLOR_STOPS) {
    const x = clamp(Number(t) || 0, 0, 1);
    let i = 1;
    while (i < stops.length - 1 && x > stops[i][0]) i++;
    const a = stops[i - 1], b = stops[i];
    const f = (x - a[0]) / Math.max(1e-6, b[0] - a[0]);
    return [
      Math.round(a[1] + (b[1] - a[1]) * f),
      Math.round(a[2] + (b[2] - a[2]) * f),
      Math.round(a[3] + (b[3] - a[3]) * f),
    ];
  }

  // Étalement de contraste commun : le plancher de bruit reste bleu profond et
  // les signaux utiles montent plus vite vers le vert, le jaune et le rouge.
  const WATERFALL_BLACK_LEVEL = 0.0;
  const WATERFALL_WHITE_LEVEL = 0.32;

  function waterfallContrast(t) {
    return clamp((Number(t) - WATERFALL_BLACK_LEVEL) / (WATERFALL_WHITE_LEVEL - WATERFALL_BLACK_LEVEL), 0, 1);
  }

  function drawRadeMicEnvelope(tap) {
    const canvas = document.getElementById('radeMicSpectrum');
    if (!canvas) return null;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(W * dpr));
    const ph = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#02070a';
    g.fillRect(0, 0, W, H);
    const axisH = 11;
    const plotH = Math.max(18, H - axisH);
    const mid = plotH / 2;
    const color = '#ffb03a';

    if (!tap) {
      drawRadeSpectrumPlaceholder(g, W, H, 'MICRO INACTIF', 'ACTIVEZ RADE POUR OUVRIR LA VOIE TX');
      return null;
    }

    // Ligne zéro et échelle d'amplitude.
    g.strokeStyle = 'rgba(255,176,58,.18)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, Math.round(mid) + .5); g.lineTo(W, Math.round(mid) + .5); g.stroke();
    g.font = '6px "DejaVu Sans Mono", monospace';
    g.fillStyle = 'rgba(130,190,200,.7)';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('+1', 2, 4);
    g.fillText('0', 2, mid);
    g.fillText('-1', 2, plotH - 4);

    tap.analyser.getFloatTimeDomainData(tap.data);
    const data = tap.data;
    // Le fader GAIN MICRO USB (MICGAIN) agit en aval du tap navigateur :
    // on applique le même facteur à l'affichage pour que l'enveloppe et les
    // niveaux suivent réellement le réglage de l'écran principal.
    const displayGain = clamp(Number(displayLevel('MICGAIN',
      state.snapshot?.levels?.MICGAIN ?? state.snapshot?.radio?.micGain ?? 1)), 0, 1);
    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i] * displayGain;
      const a = Math.abs(v);
      if (a > peak) peak = a;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / data.length);
    const db = (v) => v > 0 ? 20 * Math.log10(v) : -100;
    const rmsDb = db(rms);
    const peakDb = db(peak);

    // Enveloppe de modulation : maximum absolu par colonne, haut et bas.
    g.beginPath();
    for (let x = 0; x < W; x++) {
      const i0 = Math.floor((x / W) * data.length);
      const i1 = Math.max(i0 + 1, Math.floor(((x + 1) / W) * data.length));
      let env = 0;
      for (let i = i0; i < i1; i++) env = Math.max(env, Math.abs(data[i] * displayGain));
      const y = clamp(env, 0, 1) * (plotH / 2 - 2);
      if (x === 0) g.moveTo(x, mid - y); else g.lineTo(x, mid - y);
    }
    for (let x = W - 1; x >= 0; x--) {
      const i0 = Math.floor((x / W) * data.length);
      const i1 = Math.max(i0 + 1, Math.floor(((x + 1) / W) * data.length));
      let env = 0;
      for (let i = i0; i < i1; i++) env = Math.max(env, Math.abs(data[i] * displayGain));
      const y = clamp(env, 0, 1) * (plotH / 2 - 2);
      g.lineTo(x, mid + y);
    }
    g.closePath();
    g.fillStyle = 'rgba(255,176,58,.18)';
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 1;
    g.shadowColor = 'rgba(255,176,58,.5)';
    g.shadowBlur = 4;
    g.stroke();
    g.shadowBlur = 0;

    g.fillStyle = 'rgba(130,190,200,.65)';
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    g.fillText('ENVELOPPE MICRO', W / 2, H - 1);

    return { rmsDb, peakDb };
  }

  function drawRadeSpectra(ts) {
    if (!state.rade.open) return;
    const sp = state.rade.spectra;
    if (!sp || ts - sp.lastDraw < 90) return;
    sp.lastDraw = ts;
    const RS = window.RadeSpectrum;
    if (!RS) return;
    ensureRadeSpectra();

    // Voie micro (TX) : enveloppe de modulation, pas un spectre.
    const micEnv = drawRadeMicEnvelope(sp.mic);
    if (micEnv) {
      const verdict = RS.classifyMic(micEnv.rmsDb, micEnv.peakDb);
      setRadePill('radeMicSpecVerdict', verdict);
      setRadePanelText('radeMicSpecLevel', RS.formatDbfs(micEnv.rmsDb));
      setRadePanelText('radeMicSpecDetail', `RMS ${RS.formatDbfs(micEnv.rmsDb)} · crête ${RS.formatDbfs(micEnv.peakDb, 0)}`);
    } else {
      setRadePill('radeMicSpecVerdict', { level: 'idle', label: 'MICRO INACTIF' });
      setRadePanelText('radeMicSpecLevel', '—');
      setRadePanelText('radeMicSpecDetail', 'enveloppe · niveau');
    }

    // Voie reçue (RX).
    const rxSpec = drawRadeSpectrumFrame('rx', sp.rx);
    if (rxSpec) {
      const bandSnr = RS.estimateBandSnr(rxSpec, sp.rx.ctx.sampleRate);
      const sync = !!state.rade.sync;
      const verdict = RS.classifyRx({
        enabled: !!state.rade.enabled,
        sync,
        snrDb: Number(state.rade.snr),
        offsetHz: Number(state.rade.freqOffset),
        bandSnrDb: bandSnr,
      });
      setRadePill('radeRxSpecVerdict', verdict);
      if (state.rade.enabled && sync) {
        const offset = Number(state.rade.freqOffset) || 0;
        setRadePanelText('radeRxSpecLevel', `SNR ${RS.formatDb(state.rade.snr, 1)}`);
        setRadePanelText('radeRxSpecDetail', `Δ ${offset >= 0 ? '+' : ''}${offset.toFixed(1)} Hz · ${state.rade.version === 'v2' ? '1062–1875' : '750–2200'}`);
      } else if (bandSnr >= 3) {
        setRadePanelText('radeRxSpecLevel', `S/B ${RS.formatDb(bandSnr, 0)}`);
        setRadePanelText('radeRxSpecDetail', `0–4 kHz · ${state.rade.version === 'v2' ? 'RADE V2 1062–1875' : 'RADE 750–2200'}`);
      } else {
        setRadePanelText('radeRxSpecLevel', '—');
        setRadePanelText('radeRxSpecDetail', `0–4 kHz · ${state.rade.version === 'v2' ? 'RADE V2 1062–1875' : 'RADE 750–2200'}`);
      }
    } else {
      setRadePill('radeRxSpecVerdict', { level: 'idle', label: 'AUDIO RX INACTIF' });
      setRadePanelText('radeRxSpecLevel', '—');
      setRadePanelText('radeRxSpecDetail', `0–4 kHz · ${state.rade.version === 'v2' ? 'RADE V2 1062–1875' : 'RADE 750–2200'}`);
    }
  }

  async function radeReporterCall(path, body) {
    try { return await api(path, body); } catch (_) { return null; }
  }

  async function registerRadeReporter() {
    if (isGuest()) {
      // FreeDV Reporter refuse l'indicatif générique « SWL » comme station
      // émettrice. Le profil SWL consulte donc uniquement la liste publique.
      return;
    }
    const call = cwCallSign();
    const grid = js8MyGrid();
    if (!call || !grid) {
      toast('FreeDV Reporter : indicatif/QRA manquants.', 'warn', 3500);
      return;
    }
    const freq = Number(state.rade.freq) || Number(state.snapshot?.radio?.freq) || radeCallingForBand(state.rade.band);
    const res = await radeReporterCall('/api/reporter/register', { callsign: call, grid, freq, message: state.rade.message || '', mode: state.rade.version === 'v2' ? 'RADEV2' : 'RADEV1', rxOnly: !!state.rade.rxOnly });
    if (res && res.ok !== false) {
      if (state.rade.enabled) radeReporterCall('/api/reporter/tx', { transmitting: !!state.rade.pttActive });
    }
  }

  async function enableRade() {
    if (!state.rade.open) return;
    if (state.rade.enabled) return;
    setText('radeEnable', 'CHARGEMENT…');
    if (!state.audio.active) await enableAudio({ auto: true });
    if (!state.rade.open) { updateRadeTxUi(); return; }
    if (!state.audio.active) { toast('RADE : audio RX indisponible.', 'warn', 3500); updateRadeTxUi(); return; }
    if (!state.txAudio.active) await enableTxAudio({ auto: true, rade: true });
    if (!state.rade.open) { updateRadeTxUi(); return; }
    if (!state.txAudio.active) { toast('RADE : audio TX indisponible.', 'warn', 3500); updateRadeTxUi(); return; }
    const modem = await ensureRadeModem();
    if (!state.rade.open || !modem) { updateRadeTxUi(); return; }
    state.rade.enabled = true;
    if (!setupRadeAudio()) { state.rade.enabled = false; updateRadeTxUi(); return; }
    modem.setTxCallsign(cwCallSign() || '');
    updateRadeTxUi();
    refreshAudioTap();
    registerRadeReporter();
  }

  function disableRade() {
    if (!state.rade.enabled && !state.rade.pttActive) return;
    const wasEnabled = state.rade.enabled;
    state.rade.enabled = false;
    state.rade.monitor = false;
    stopRadeCq(false);
    teardownRadeAudio();
    if (wasEnabled) radeReporterCall('/api/reporter/unregister', {});
    updateRadeTxUi();
  }

  function announceRadeRxOnly() {
    toast('RX ONLY actif : émission bloquée.', 'warn', 2200);
    const btn = $('#radeRxOnly');
    if (btn) { btn.classList.add('blocked'); setTimeout(() => btn.classList.remove('blocked'), 900); }
  }

  function beginRadeTxState() {
    if (state.rade.eooTimer) clearTimeout(state.rade.eooTimer);
    state.rade.eooTimer = null;
    state.rade.pttActive = true;
    state.rade.txQueue = [];
    state.rade.modem?.setTxCallsign(cwCallSign() || '');
  }

  function radePttDown() {
    if (!state.rade.enabled) return;
    if (state.rade.rxOnly) { announceRadeRxOnly(); return; }
    beginRadeTxState();
    setPtt(true);
    radeReporterCall('/api/reporter/tx', { transmitting: true });
    updateRadeTxUi();
  }

  async function radePttUp() {
    if (!state.rade.pttActive) return;
    state.rade.pttActive = false;
    const modem = state.rade.modem;
    let eoo = null;
    if (modem) {
      try { eoo = await modem.generateEooAudio(); } catch (_) {}
    }
    // Une nouvelle émission a pu démarrer pendant la génération du Worker.
    if (state.rade.pttActive) return;
    let tail = 0;
    if (eoo?.length) {
      state.rade.txQueue.push(eoo);
      tail = eoo.length / (Number(state.audio.ctx?.sampleRate) || 48000);
    }
    const wait = Math.max(80, tail * 1000 + 100);
    if (state.rade.eooTimer) clearTimeout(state.rade.eooTimer);
    state.rade.eooTimer = setTimeout(() => {
      state.rade.eooTimer = null;
      setPtt(false);
      radeReporterCall('/api/reporter/tx', { transmitting: false });
      updateRadeTxUi();
    }, wait);
    updateRadeTxUi();
  }

  const CQ_DB_NAME = 'shackcore-cq';
  const CQ_DB_STORE = 'files';
  const CQ_RECORD_MAX_SECONDS = 45;
  const CQ_RECORD_STOP_MARGIN_MS = 200;
  let cqDbPromise = null;

  function openCqDb() {
    if (cqDbPromise) return cqDbPromise;
    cqDbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB indisponible')); return; }
      const req = indexedDB.open(CQ_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CQ_DB_STORE)) db.createObjectStore(CQ_DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB indisponible'));
    });
    return cqDbPromise;
  }

  async function cqDbGet() {
    const db = await openCqDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(CQ_DB_STORE, 'readonly');
      const req = tx.objectStore(CQ_DB_STORE).get('current');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function cqDbPut(record) {
    const db = await openCqDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(CQ_DB_STORE, 'readwrite');
      tx.objectStore(CQ_DB_STORE).put(record, 'current');
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function cqDbClear() {
    const db = await openCqDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(CQ_DB_STORE, 'readwrite');
      tx.objectStore(CQ_DB_STORE).delete('current');
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  function formatCqRecordClock(seconds) {
    const total = Math.max(0, Math.min(CQ_RECORD_MAX_SECONDS, Math.floor(Number(seconds) || 0)));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  function cqRecordFileName() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `CQ-voice-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.mp3`;
  }

  function setCqRecordStatus(text, kind = '') {
    const el = $('#cqRecordState');
    if (!el) return;
    const value = String(text ?? '');
    if (el.textContent !== value) el.textContent = value;
    el.classList.toggle('live', kind === 'live');
    el.classList.toggle('error', kind === 'error');
    el.classList.toggle('ok', kind === 'ok');
    if (kind !== 'error') el.title = '';
  }

  function updateCqRecordUi() {
    const rec = state.cqRec;
    const recording = rec.phase === 'recording';
    const converting = rec.phase === 'converting';
    const idle = rec.phase === 'idle';
    const btn = $('#cqRecordCq');
    if (btn) {
      btn.disabled = isGuest() || (idle && (!!state.rade.pttActive || !!state.rade.cq?.active)) || converting;
      btn.classList.toggle('recording', recording);
      btn.classList.toggle('converting', converting);
      btn.setAttribute('aria-pressed', recording ? 'true' : 'false');
    }
    const key = recording ? 'ARRÊTER' : converting ? 'CONVERSION…' : 'ENREGISTRER CQ';
    if (key !== rec.uiKey) {
      rec.uiKey = key;
      const label = $('#cqRecordLabel');
      if (label) label.textContent = key;
      if (btn) btn.title = recording ? 'ARRÊTER' : converting ? 'CONVERSION…' : 'Enregistrer un CQ au microphone (45 s max)';
    }
    const locked = !idle;
    for (const sel of ['#cqLocalFile', '#cqRefresh', '#cqLoadedPlay', '#cqLoadedClear']) {
      const el = $(sel);
      if (el) el.disabled = locked;
    }
  }

  function clearCqRecordTimers() {
    const rec = state.cqRec;
    if (rec.tick) { clearInterval(rec.tick); rec.tick = null; }
    if (rec.autoStop) { clearTimeout(rec.autoStop); rec.autoStop = null; }
  }

  function releaseCqRecordStream() {
    const rec = state.cqRec;
    if (rec.stream) {
      if (rec.ownsStream) {
        try { rec.stream.getTracks().forEach((track) => track.stop()); } catch (_) {}
      }
      rec.stream = null;
    }
    rec.ownsStream = false;
  }

  function updateCqRecordingClock() {
    const rec = state.cqRec;
    if (rec.phase !== 'recording') return;
    const elapsed = Math.min(CQ_RECORD_MAX_SECONDS, (Date.now() - rec.startedAt) / 1000);
    setCqRecordStatus(`REC ${formatCqRecordClock(elapsed)} / ${formatCqRecordClock(CQ_RECORD_MAX_SECONDS)}`, 'live');
  }

  async function startCqRecording() {
    const rec = state.cqRec;
    if (rec.phase !== 'idle' || isGuest()) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCqRecordStatus('Capture microphone non disponible (HTTP non sécurisé ?).', 'error');
      return;
    }
    if (!window.MediaRecorder) {
      setCqRecordStatus('Enregistreur audio non pris en charge par ce navigateur.', 'error');
      return;
    }
    if (state.rade.pttActive || state.rade.cq?.active) return;
    try {
      const micId = $('#audioMicDevice')?.value || state.txAudio.micId || '';
      const constraints = {
        audio: {
          ...(micId ? { deviceId: { exact: micId } } : {}),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        if (!micId || !/Overconstrained|NotFound|DevicesNotFound|NotReadable/i.test(err.name || '')) throw err;
        const fallback = { ...constraints, audio: { ...constraints.audio } };
        delete fallback.audio.deviceId;
        stream = await navigator.mediaDevices.getUserMedia(fallback);
      }
      grantAudioConsent();
      if (!state.cqOpen) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      rec.stream = stream;
      rec.ownsStream = true;
      const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
      const mime = types.find((t) => window.MediaRecorder.isTypeSupported?.(t)) || '';
      const options = mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : { audioBitsPerSecond: 64000 };
      const recorder = new MediaRecorder(stream, options);
      rec.mediaRecorder = recorder;
      const isCurrent = () => state.cqRec.mediaRecorder === recorder;
      rec.chunks = [];
      rec.mime = recorder.mimeType || mime || 'audio/webm';
      rec.startedAt = Date.now();
      rec.phase = 'recording';
      rec.aborted = false;
      recorder.ondataavailable = (e) => { if (isCurrent() && e.data && e.data.size) rec.chunks.push(e.data); };
      recorder.onerror = (e) => {
        if (!isCurrent()) return;
        const detail = e?.error?.message || '';
        toast('Erreur enregistreur : ' + (detail || 'inconnue'), 'error', 5000);
        rec.phase = 'idle';
        clearCqRecordTimers();
        releaseCqRecordStream();
        rec.mediaRecorder = null;
        rec.chunks = [];
        setCqRecordStatus('Erreur enregistreur :', 'error');
        const el = $('#cqRecordState'); if (el) el.title = detail;
        updateCqRecordUi();
        updateRadeTxUi();
      };
      recorder.onstop = () => {
        if (!isCurrent()) return;
        finalizeCqRecording().catch((err) => failCqRecording(err));
      };
      recorder.start(1000);
      rec.tick = setInterval(updateCqRecordingClock, 200);
      rec.autoStop = setTimeout(() => stopCqRecording(), Math.max(1, CQ_RECORD_MAX_SECONDS * 1000 - CQ_RECORD_STOP_MARGIN_MS));
      updateCqRecordUi();
      updateRadeTxUi();
      updateCqRecordingClock();
    } catch (err) {
      const detail = err?.message || String(err || '');
      toast('Enregistrement impossible : ' + detail, 'error', 5000);
      rec.phase = 'idle';
      rec.mediaRecorder = null;
      rec.chunks = [];
      clearCqRecordTimers();
      releaseCqRecordStream();
      setCqRecordStatus('Enregistrement impossible :', 'error');
      const el = $('#cqRecordState'); if (el) el.title = detail;
      updateCqRecordUi();
      updateRadeTxUi();
    }
  }

  function stopCqRecording() {
    const rec = state.cqRec;
    if (rec.phase !== 'recording') return;
    rec.phase = 'converting';
    clearCqRecordTimers();
    setCqRecordStatus('CONVERSION…', 'live');
    updateCqRecordUi();
    updateRadeTxUi();
    try {
      rec.mediaRecorder?.stop();
    } catch (err) {
      failCqRecording(err);
    }
  }

  function abortCqRecording() {
    const rec = state.cqRec;
    if (rec.phase === 'recording') {
      rec.aborted = true;
      rec.phase = 'idle';
      clearCqRecordTimers();
      try { rec.mediaRecorder?.stop(); } catch (_) {}
      rec.mediaRecorder = null;
      rec.chunks = [];
      releaseCqRecordStream();
      setCqRecordStatus('', '');
      updateCqRecordUi();
      updateRadeTxUi();
    }
  }

  async function convertCqRecording(blob) {
    const res = await fetch('/api/recorder/convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-ShackCore-Tab': authTabId() },
      body: blob,
    });
    if (!res.ok) {
      let msg = 'Conversion MP3 impossible.';
      try { const data = await res.json(); msg = data.error || msg; } catch (_) {}
      throw new Error(msg);
    }
    return res.blob();
  }

  async function decodeCqRecordingDuration(bytes) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return 0;
    const ctx = new Ctx();
    try {
      const buffer = await ctx.decodeAudioData(bytes.slice(0));
      return buffer.duration;
    } finally {
      try { await ctx.close(); } catch (_) {}
    }
  }

  async function finalizeCqRecording() {
    const rec = state.cqRec;
    if (rec.phase !== 'converting') return;
    const chunks = rec.chunks.slice();
    const mime = rec.mime || 'audio/webm';
    const elapsed = (Date.now() - rec.startedAt) / 1000;
    rec.chunks = [];
    rec.mediaRecorder = null;
    clearCqRecordTimers();
    releaseCqRecordStream();
    if (rec.aborted) {
      rec.phase = 'idle';
      updateCqRecordUi();
      updateRadeTxUi();
      return;
    }
    const blob = new Blob(chunks, { type: mime });
    if (!blob.size) {
      rec.phase = 'idle';
      setCqRecordStatus('Enregistrement vide : aucun audio capturé.', 'error');
      updateCqRecordUi();
      updateRadeTxUi();
      return;
    }
    try {
      const mp3 = await convertCqRecording(blob);
      const bytes = await mp3.arrayBuffer();
      let duration = elapsed;
      const decoded = await decodeCqRecordingDuration(bytes);
      if (decoded > 0) duration = decoded;
      if (duration > 45.05) {
        const error = new Error(`durée ${duration.toFixed(1)} s`);
        error.cqTooLong = true;
        error.cqDuration = duration;
        throw error;
      }
      const name = cqRecordFileName();
      await commitRadeCq({ name, type: 'audio/mpeg', bytes, duration, buffer: null, upload: true });
      rec.phase = 'idle';
      setCqRecordStatus('CQ vocal enregistré.', 'ok');
      updateCqRecordUi();
      updateRadeTxUi();
    } catch (err) {
      failCqRecording(err);
    }
  }

  function failCqRecording(err) {
    const rec = state.cqRec;
    rec.phase = 'idle';
    rec.mediaRecorder = null;
    rec.chunks = [];
    clearCqRecordTimers();
    releaseCqRecordStream();
    if (err?.cqTooLong) {
      const seconds = Number(err.cqDuration) || 0;
      const msg = `CQ refusé : durée ${seconds.toFixed(1)} s (maximum 45 s).`;
      toast(msg, 'error', 5000);
      setCqRecordStatus(msg, 'error');
    } else {
      const detail = err?.message || String(err || '');
      toast('Conversion MP3 impossible : ' + detail, 'error', 5000);
      setCqRecordStatus('Conversion MP3 impossible :', 'error');
      const el = $('#cqRecordState'); if (el) el.title = detail;
    }
    updateCqRecordUi();
    updateRadeTxUi();
  }

  function renderCqLoaded() {
    const cq = state.rade.cq;
    const box = $('#cqLoaded');
    const name = $('#cqLoadedName');
    const loaded = !!cq?.loadedName;
    const pick = $('#radeCqPick');
    if (pick) pick.hidden = !loaded;
    if (box) box.hidden = !loaded;
    if (name) name.textContent = loaded ? cq.loadedName : '—';
    const label = $('#radeCqState');
    if (label) {
      label.textContent = loaded ? 'Chargé' : 'Vide';
      label.classList.toggle('loaded', loaded);
      label.title = loaded ? cq.loadedName : 'Aucun message CQ chargé';
    }
  }

  async function restoreRadeCq() {
    try {
      const rec = await cqDbGet();
      if (!rec || !rec.bytes || !rec.name) return;
      const cq = state.rade.cq;
      cq.loadedName = rec.name;
      cq.loadedType = rec.type || '';
      cq.bytes = rec.bytes;
      cq.duration = Number(rec.duration) || 0;
      cq.buffer = null;
      renderCqLoaded();
      updateRadeTxUi();
    } catch (_) {}
  }

  async function saveCqToServer(name, bytes, type = 'audio/mpeg') {
    const res = await fetch('/api/cq/save', {
      method: 'POST',
      headers: {
        'Content-Type': type || 'audio/mpeg',
        'X-File-Name': encodeURIComponent(String(name || 'CQ.mp3')),
        'X-ShackCore-Tab': authTabId(),
      },
      body: bytes,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (state.cqOpen) void refreshCqFiles();
    return data.name;
  }

  async function migrateLegacyCqToServer() {
    if (state.auth.role !== 'owner') return;
    try {
      const rec = await cqDbGet();
      if (!rec || !rec.bytes || !rec.name) return;
      if (rec.serverMigrated === true) return;
      const list = await api('/api/cq/files');
      const files = Array.isArray(list?.files) ? list.files : [];
      if (files.some((f) => f.name === rec.name)) {
        rec.serverMigrated = true;
        await cqDbPut(rec);
        return;
      }
      await saveCqToServer(rec.name, rec.bytes, rec.type || 'audio/mpeg');
      rec.serverMigrated = true;
      await cqDbPut(rec);
    } catch (_) {
      // Migration facultative : le CQ reste disponible dans le stockage
      // local du navigateur si le serveur n'est pas joignable.
    }
  }

  async function ensureCqBuffer() {
    const cq = state.rade.cq;
    if (cq.buffer) return cq.buffer;
    if (!cq.bytes || !state.txAudio.active || !state.txAudio.ctx) return null;
    const buffer = await state.txAudio.ctx.decodeAudioData(cq.bytes.slice(0));
    if (buffer.duration > 45.05) throw new Error(`durée ${buffer.duration.toFixed(1)} s > 45 s`);
    cq.buffer = buffer;
    cq.duration = buffer.duration;
    return buffer;
  }

  async function playLoadedCq() {
    if (state.cqRec.phase !== 'idle') return;
    if (!state.rade.enabled) {
      await enableRade();
      if (!state.rade.enabled) return;
    }
    if (state.rade.pttActive) { toast('PTT déjà actif.', 'warn'); return; }
    try {
      const buffer = await ensureCqBuffer();
      if (!buffer) { toast('Aucun fichier CQ chargé.', 'warn'); return; }
      closeCqWindow();
      startRadeCq(buffer);
    } catch (err) {
      toast('CQ chargé illisible : ' + (err.message || err), 'error', 4500);
    }
  }

  async function clearRadeCq() {
    if (state.rade.cq.active) stopRadeCq(true);
    try { await cqDbClear(); } catch (_) {}
    const cq = state.rade.cq;
    cq.loadedName = '';
    cq.loadedType = '';
    cq.bytes = null;
    cq.buffer = null;
    cq.duration = 0;
    renderCqLoaded();
    updateRadeTxUi();
    toast('Fichier CQ effacé.', 'info', 1800);
  }

  async function refreshCqFiles() {
    renderCqLoaded();
    const box = $('#cqFiles');
    if (!box) return;
    box.innerHTML = '<div class="cq-empty">Chargement des fichiers CQ…</div>';
    try {
      const res = await api('/api/cq/files');
      const hint = $('#cqFolderHint');
      if (hint && res.dir) hint.title = res.dir;
      const files = Array.isArray(res.files) ? res.files : [];
      if (!files.length) {
        box.innerHTML = '<div class="cq-empty">Aucun MP3 ou WAV dans CQ/tx.<br>Utilisez « AJOUTER DEPUIS LE PC… » pour importer un fichier dans CQ/tx.</div>';
        return;
      }
      box.textContent = '';
      for (const f of files) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cq-file';
        const name = document.createElement('span');
        name.className = 'cq-file-name';
        name.textContent = f.name;
        const size = document.createElement('span');
        size.className = 'cq-file-size';
        size.textContent = f.size ? (f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' Mo' : Math.round(f.size / 1024) + ' ko') : '';
        btn.append(name, size);
        btn.addEventListener('click', () => chooseCqUrl(f.name, f.url));
        box.appendChild(btn);
      }
    } catch (err) {
      box.innerHTML = '<div class="cq-empty">Dossier média CQ/tx indisponible : ' + String(err.message || err).replace(/[<>&]/g, '') + '</div>';
    }
  }

  function openCqWindow() {
    const overlay = $('#cqOverlay');
    if (!overlay) return;
    containMediaOverlay(overlay, '#radeOverlay');
    state.cqOpen = true;
    overlay.hidden = false;
    raiseFloatingWindow(overlay.querySelector('.floating-window'));
    if (state.cqRec.phase === 'idle') setCqRecordStatus('', '');
    updateCqRecordUi();
    refreshCqFiles();
  }

  function closeCqWindow() {
    if (!state.cqOpen) return;
    abortCqRecording();
    state.cqOpen = false;
    const overlay = $('#cqOverlay');
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('cw-open');
  }

  async function chooseCqUrl(name, url) {
    if (state.cqRec.phase !== 'idle') return;
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      const file = new File([blob], name, { type: blob.type || 'audio/mpeg' });
      await loadRadeCq(file);
    } catch (err) {
      toast('CQ MP3/WAV : ' + (err.message || err), 'error', 4500);
    }
  }

  async function commitRadeCq({ name, type, bytes, duration, buffer = null, upload = false }) {
    const cq = state.rade.cq;
    cq.buffer = buffer;
    cq.loadedName = name;
    cq.loadedType = type || 'audio/mpeg';
    cq.bytes = bytes;
    cq.duration = Number(duration) || 0;
    renderCqLoaded();
    updateRadeTxUi();
    try {
      await cqDbPut({
        name: cq.loadedName,
        type: cq.loadedType,
        duration: cq.duration,
        bytes: bytes.slice(0),
        savedAt: Date.now(),
      });
    } catch (err) {
      toast('CQ chargé pour cette session, mais non mémorisé : ' + (err.message || err), 'warn', 5000);
    }
    if (upload && state.auth.role === 'owner') {
      try {
        await saveCqToServer(name, bytes, type || 'audio/mpeg');
        const rec = await cqDbGet();
        if (rec?.name === name) await cqDbPut({ ...rec, serverMigrated: true });
      } catch (err) {
        toast('CQ chargé localement, mais non copié dans CQ/tx : ' + (err.message || err), 'warn', 5000);
      }
    }
  }

  async function loadRadeCq(file, { upload = true } = {}) {
    if (state.cqRec.phase !== 'idle') return;
    if (!/\.(mp3|wav)$/i.test(file.name) && !/mpeg|mp3|wav|x-wav/i.test(file.type || '')) {
      toast('Fichier CQ : MP3 ou WAV attendu.', 'error');
      return;
    }
    if (!state.rade.enabled) {
      await enableRade();
      if (!state.rade.enabled) return;
    }
    if (!state.txAudio.active || !state.txAudio.ctx) {
      toast('Voie micro TX indisponible pour le CQ.', 'warn');
      return;
    }
    toast('Décodage du CQ (MP3/WAV)…', 'info', 1800);
    try {
      const raw = await file.arrayBuffer();
      const buffer = await state.txAudio.ctx.decodeAudioData(raw.slice(0));
      if (buffer.duration > 45.05) {
        toast(`CQ refusé : durée ${buffer.duration.toFixed(1)} s (maximum 45 s).`, 'error', 5000);
        return;
      }
      await commitRadeCq({ name: file.name, type: file.type || 'audio/mpeg', bytes: raw.slice(0), duration: buffer.duration, buffer, upload });
      startRadeCq(buffer);
      closeCqWindow();
    } catch (err) {
      toast('CQ MP3/WAV illisible : ' + (err.message || err), 'error', 4500);
    }
  }

  function startRadeCq(buffer) {
    const rade = state.rade;
    if (rade.rxOnly) { announceRadeRxOnly(); return; }
    const tx = state.txAudio;
    if (!rade.enabled || !tx.active || !tx.ctx) return;
    if (rade.cq.active) stopRadeCq(false);
    if (rade.pttActive) { toast('PTT déjà actif.', 'warn'); return; }
    const ctx = tx.ctx;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    source.connect(gain);
    gain.connect(tx.inputGainNode);
    // Le micro est coupé pendant le CQ ; il sera rebranché à la fin.
    try { tx.source?.disconnect(tx.inputGainNode); } catch (_) {}
    rade.cq.active = true;
    rade.cq.source = source;
    rade.cq.gain = gain;
    rade.cq.timer = null;
    radePttDown();
    source.onended = () => stopRadeCq(true);
    source.start(ctx.currentTime + 0.06);
    const limit = Math.min(45_000, Math.ceil(buffer.duration * 1000)) + 800;
    rade.cq.timer = setTimeout(() => stopRadeCq(true), limit);
    updateRadeTxUi();
    toast('CQ en cours…', 'info', 2500);
  }

  function stopRadeCq(finishTx = true) {
    const cq = state.rade.cq;
    if (!cq || !cq.active) return;
    cq.active = false;
    if (cq.timer) { clearTimeout(cq.timer); cq.timer = null; }
    const source = cq.source;
    if (source) {
      source.onended = null;
      try { source.stop(); } catch (_) {}
      try { source.disconnect(); } catch (_) {}
    }
    if (cq.gain) { try { cq.gain.disconnect(); } catch (_) {} }
    cq.source = null;
    cq.gain = null;
    const tx = state.txAudio;
    if (tx.active && tx.source && tx.inputGainNode) {
      try { tx.source.connect(tx.inputGainNode); } catch (_) {}
    }
    if (finishTx && state.rade.pttActive) radePttUp();
    updateRadeTxUi();
  }

  async function setRadeRxOnly(value) {
    if (isGuest()) {
      state.rade.rxOnly = true;
      updateRadeTxUi();
      return;
    }
    const next = !!value;
    if (next === state.rade.rxOnly) return;
    if (next && state.rade.pttActive) radePttUp();
    state.rade.rxOnly = next;
    updateRadeTxUi();
    if (state.rade.enabled) {
      await radeReporterCall('/api/reporter/rxonly', { rxOnly: next });
    }
    if (next) {
      toast('RX ONLY actif — émission bloquée.', 'warn', 2200);
    } else {
    }
  }

  async function switchRadeVersion() {
    if (!state.rade.open) return;
    const target = state.rade.version === 'v2' ? 'v1' : 'v2';
    await openRadeWindow(target);
  }


  // ------------------------------------------------------------- Mercury 1.9.28
  function renderMercuryLog(status) {
    const box = $('#mercuryLog');
    if (!box) return;
    const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.replaceChildren();
    const messages = Array.isArray(status?.messages) ? status.messages : [];
    if (!messages.length) {
      const empty = document.createElement('div');
      empty.className = 'mercury-msg sys';
      empty.innerHTML = `<time>—</time><span class="dir">SYS</span><span class="txt">${i18nText('Aucun échange Mercury.')}</span>`;
      box.appendChild(empty);
    } else {
      for (const m of messages) {
        const row = document.createElement('div');
        row.className = 'mercury-msg ' + (m.dir === 'tx' ? 'tx' : m.dir === 'rx' ? 'rx' : 'sys');
        const time = document.createElement('time');
        time.textContent = String(m.at || '').slice(11, 19);
        const dir = document.createElement('span');
        dir.className = 'dir';
        dir.textContent = m.dir === 'tx' ? 'TX' : m.dir === 'rx' ? 'RX' : 'SYS';
        const text = document.createElement('span');
        text.className = 'txt';
        text.textContent = m.text || '';
        row.append(time, dir, text);
        box.appendChild(row);
      }
    }
    if (stick) box.scrollTop = box.scrollHeight;
    const log = $('#mercuryEngineLog');
    if (log) {
      const lines = Array.isArray(status?.log) ? status.log : [];
      log.textContent = lines.join('\n');
    }
  }

  function renderMercuryStatus(status = state.mercury.status) {
    const S = status || {};
    const running = !!S.running;
    const starting = !!S.starting;
    const connected = !!S.connected;
    const busy = !!state.mercury.busy;
    const open = !!state.mercury.open;
    const head = $('#mercuryHeadState');
    const led = $('#mercuryHeadLed');
    if (led) led.classList.toggle('on', running);
    if (head) head.textContent = starting ? 'DÉMARRAGE…' : running ? (connected ? 'LIEN ARQ' : 'MOTEUR PRÊT') : 'MOTEUR ARRÊTÉ';
    setText('mercurySessionState', connected ? 'CONNECTÉ' : running ? (S.listening ? 'ÉCOUTE' : 'PRÊT') : 'ARRÊTÉ');
    setText('mercuryEngine', starting ? 'DÉMARRAGE…' : running ? `MERCURY ${S.version || '1.9.28'}` : (state.mercury.error ? 'ERREUR' : 'ARRÊTÉ'));
    setText('mercuryLink', connected ? 'CONNECTÉ' : running ? (S.listening ? 'ÉCOUTE' : 'INACTIF') : 'HORS LIGNE');
    setText('mercuryPeerView', connected ? (S.peer || '—') : '—');
    setText('mercuryBwView', S.bandwidth ? `${S.bandwidth} Hz` : '—');
    setText('mercurySnr', S.sn ?? '—');
    setText('mercuryBitrate', S.bitrate ? `${S.bitrate} bit/s` : '—');
    setText('mercuryPtt', S.ptt ? 'ÉMISSION' : running ? 'REPOS' : '—');
    setText('mercuryBuffer', running ? `${Number(S.buffer) || 0} o` : '—');
    setText('mercuryLogState', connected ? 'SESSION ARQ' : running ? 'ÉCOUTE' : 'HORS LIGNE');
    setText('mercuryHint', state.mercury.error || S.error || (running ? 'Prêt pour une session ARQ Mercury.' : 'Démarrez le moteur pour ouvrir le TNC Mercury.'));
    const startBtn = $('#mercuryStart');
    if (startBtn) {
      startBtn.textContent = starting || busy ? 'DÉMARRAGE…' : running ? 'MOTEUR DÉMARRÉ' : 'DÉMARRER MERCURY';
      startBtn.disabled = !open || running || starting || busy;
      startBtn.classList.toggle('working', starting || busy);
    }
    const stopBtn = $('#mercuryStop');
    if (stopBtn) stopBtn.disabled = !running || busy;
    const connectBtn = $('#mercuryConnect');
    if (connectBtn) connectBtn.disabled = !running || connected || busy;
    const discBtn = $('#mercuryDisconnect');
    if (discBtn) discBtn.disabled = !connected || busy;
    const listenBtn = $('#mercuryListen');
    if (listenBtn) {
      listenBtn.disabled = !running || busy;
      listenBtn.textContent = S.listening ? 'ÉCOUTE ON' : 'ÉCOUTE OFF';
      listenBtn.classList.toggle('active', !!S.listening);
    }
    const cqBtn = $('#mercuryCq');
    if (cqBtn) cqBtn.disabled = !running || busy;
    const sendBtn = $('#mercurySend');
    if (sendBtn) sendBtn.disabled = !connected || busy;
    const abortBtn = $('#mercuryAbort');
    if (abortBtn) abortBtn.disabled = !connected || busy;
    const text = $('#mercuryText');
    if (text) text.disabled = !connected || busy;
    const bw = $('#mercuryBandwidth');
    if (bw) {
      bw.disabled = !running || busy;
      if (S.bandwidth) bw.value = String(S.bandwidth);
    }
    const peer = $('#mercuryPeer');
    if (peer) peer.disabled = !running || busy;
    const clear = $('#mercuryClear');
    if (clear) clear.disabled = busy;
    renderMercuryLog(S);
    const freq = $('#mercuryFreq');
    if (freq && state.snapshot?.radio) {
      freq.textContent = fmtHz(roundTuneHz(state.snapshot.radio.freq, state.snapshot));
      setText('mercuryVfoLabel', state.snapshot.radio.vfo === 'B' ? 'VFO B' : 'VFO A');
    }
  }

  async function fetchMercuryStatus() {
    const epoch = state.mercury.rxEpoch || 0;
    try {
      const data = await api('/api/mercury/status');
      if (epoch !== (state.mercury.rxEpoch || 0)) return state.mercury.status;
      if (data?.mercury) {
        state.mercury.status = data.mercury;
        state.mercury.started = !!data.mercury.running;
        if (data.mercury.error) state.mercury.error = data.mercury.error;
        else if (data.mercury.running) state.mercury.error = '';
      }
    } catch (err) {
      state.mercury.error = err.message;
    }
    if (state.mercury.open) renderMercuryStatus();
    return state.mercury.status;
  }

  function startMercuryPolling() {
    stopMercuryPolling();
    fetchMercuryStatus();
    state.mercury.timer = setInterval(() => {
      if (state.mercury.open) fetchMercuryStatus();
    }, 900);
  }

  function stopMercuryPolling() {
    if (state.mercury.timer) clearInterval(state.mercury.timer);
    state.mercury.timer = null;
  }

  async function openMercuryWindow() {
    state.mercury.open = true;
    const overlay = $('#mercuryOverlay');
    if (overlay) overlay.hidden = true;
    enterModeIntegrated('mercury');
    renderMercuryStatus();
    startMercuryPolling();
    await cmd('setMode', { value: modeForAudioData('MERCURY', 'USB') }, { silent: true }).catch(() => {});
    await applyModeProfile('MERCURY');
    if (state.snapshot) renderModeButtons(state.snapshot);
  }

  function closeMercuryWindow(options = {}) {
    const overlay = $('#mercuryOverlay');
    if (overlay) overlay.hidden = true;
    leaveModeIntegrated('mercury');
    state.mercury.open = false;
    stopMercuryPolling();
    if (state.snapshot) renderModeButtons(state.snapshot);
    if (options.stopEngine !== false) {
      api('/api/mercury', { action: 'stop' })
        .then(() => applyDefaultProfile())
        .catch(() => {});
      state.mercury.status = null;
    }
  }

  async function mercuryAction(action, payload = {}) {
    if (state.mercury.busy) return null;
    state.mercury.busy = true;
    state.mercury.error = '';
    renderMercuryStatus();
    try {
      const data = await api('/api/mercury', { action, ...payload });
      if (data?.mercury) state.mercury.status = data.mercury;
      state.mercury.started = !!data?.mercury?.running;
      if (action === 'start') {
        await cmd('setMode', { value: modeForAudioData('MERCURY', 'USB') }, { silent: true }).catch(() => {});
        await applyModeProfile('MERCURY');
      } else if (action === 'stop') {
        void restoreModeProfile().then(() => applyDefaultProfile());
      }
      return data;
    } catch (err) {
      state.mercury.error = err.message;
      toast('Mercury : ' + err.message, 'error');
      return null;
    } finally {
      state.mercury.busy = false;
      renderMercuryStatus();
    }
  }

  function bindMercuryWindow() {
    bindModeFrequencyWheel('mercuryFreq');
    const overlay = $('#mercuryOverlay');
    if (!overlay) return;
    $('#mercuryClose')?.addEventListener('click', () => closeMercuryWindow());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeMercuryWindow(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.mercury.open) closeMercuryWindow();
    });
    $('#mercuryStart')?.addEventListener('click', () => mercuryAction('start'));
    $('#mercuryStop')?.addEventListener('click', () => mercuryAction('stop'));
    $('#mercuryConnect')?.addEventListener('click', () => {
      const call = String($('#mercuryPeer')?.value || '').trim().toUpperCase();
      if (!call) { toast('Saisissez l’indicatif du correspondant.', 'warn'); return; }
      mercuryAction('connect', { call });
    });
    $('#mercuryDisconnect')?.addEventListener('click', () => mercuryAction('disconnect'));
    $('#mercuryAbort')?.addEventListener('click', () => mercuryAction('disconnect'));
    $('#mercuryListen')?.addEventListener('click', () => {
      const on = !state.mercury.status?.listening;
      mercuryAction('listen', { on });
    });
    $('#mercuryCq')?.addEventListener('click', () => mercuryAction('cq'));
    $('#mercuryBandwidth')?.addEventListener('change', (e) => mercuryAction('bandwidth', { value: e.target.value }));
    $('#mercuryClear')?.addEventListener('click', () => {
      state.mercury.rxEpoch = (state.mercury.rxEpoch || 0) + 1;
      if (state.mercury.status) {
        state.mercury.status = { ...state.mercury.status, messages: [] };
        renderMercuryStatus();
      }
      void mercuryAction('clear');
    });
    $('#mercuryCopyLog')?.addEventListener('click', async () => {
      const log = $('#mercuryEngineLog');
      const text = String(log?.textContent || '').trim();
      if (!text) {
        setText('mercuryCopyState', 'Journal vide');
        return;
      }
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (_) {}
      if (!copied) {
        try {
          const area = document.createElement('textarea');
          area.value = text;
          area.setAttribute('readonly', '');
          area.style.position = 'fixed';
          area.style.left = '-9999px';
          document.body.appendChild(area);
          area.select();
          copied = document.execCommand('copy');
          area.remove();
        } catch (_) {}
      }
      setText('mercuryCopyState', copied ? 'Copié' : 'Copie impossible : sélectionnez le texte');
      setTimeout(() => setText('mercuryCopyState', ''), 3500);
    });
    const send = () => {
      const text = String($('#mercuryText')?.value || '').trim();
      if (!text) return;
      mercuryAction('send', { text }).then((data) => {
        if (data?.ok) $('#mercuryText').value = '';
      });
    };
    $('#mercurySend')?.addEventListener('click', send);
    $('#mercuryText')?.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); }
    });
  }


  // ------------------------------------------------------------- Enregistreur
  function recorderFileName() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `ShackCore_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.mp3`;
  }

  function updateRecorderUi() {
    const btn = $('#recorderBtn');
    if (!btn) return;
    const rec = state.recorder;
    btn.classList.toggle('recording', !!rec.recording);
    btn.classList.toggle('converting', !!rec.busy);
    btn.setAttribute('aria-pressed', rec.recording ? 'true' : 'false');
    btn.title = rec.busy
      ? 'Conversion MP3 en cours…'
      : rec.recording
        ? 'Arrêter et enregistrer le fichier'
        : 'Enregistrer l’audio en cours';
    const label = btn.querySelector('.rec-label');
    if (label) label.textContent = rec.busy ? 'CONVERSION…' : rec.recording ? 'ARRÊTER' : 'ENREGISTREUR';
  }

  async function startRecorder() {
    const rec = state.recorder;
    if (rec.recording || rec.busy) return;
    if (!window.MediaRecorder) { toast('Enregistreur audio non pris en charge par ce navigateur.', 'error'); return; }
    const ctx = state.audio?.ctx;
    const source = state.audio?.outputAnalyser;
    if (!ctx || !source) {
      toast('Activez d’abord l’audio RX pour enregistrer.', 'warn', 3500);
      return;
    }
    try { if (ctx.state === 'suspended') await ctx.resume(); } catch (_) {}
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    let mediaRecorder;
    try {
      mediaRecorder = new MediaRecorder(source.stream ? source.stream : (() => {
        const dest = ctx.createMediaStreamDestination();
        source.connect(dest);
        rec.dest = dest;
        return dest.stream;
      })(), mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : { audioBitsPerSecond: 64000 });
    } catch (err) {
      toast('Enregistrement impossible : ' + err.message, 'error');
      return;
    }
    rec.mediaRecorder = mediaRecorder;
    rec.chunks = [];
    rec.mime = mediaRecorder.mimeType || mime || 'audio/webm';
    rec.startedAt = Date.now();
    mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
    mediaRecorder.onerror = (e) => { toast('Erreur enregistreur : ' + (e.error?.message || 'inconnue'), 'error'); };
    mediaRecorder.onstop = () => { stopRecorderAndConvert().catch((err) => { state.recorder.busy = false; updateRecorderUi(); toast('Enregistreur : ' + err.message, 'error'); }); };
    try { mediaRecorder.start(1000); } catch (err) {
      toast('Démarrage enregistrement impossible : ' + err.message, 'error');
      return;
    }
    rec.recording = true;
    updateRecorderUi();
    toast('Enregistrement audio démarré.', 'info', 2200);
  }

  async function stopRecorder() {
    const rec = state.recorder;
    if (!rec.recording || !rec.mediaRecorder) return;
    rec.recording = false;
    rec.busy = true;
    updateRecorderUi();
    try { rec.mediaRecorder.stop(); } catch (_) {
      rec.busy = false;
      updateRecorderUi();
    }
  }

  async function saveRecorderMp3(blob, name) {
    const res = await fetch('/api/recorder/save', {
      method: 'POST',
      headers: {
        'Content-Type': 'audio/mpeg',
        'X-File-Name': encodeURIComponent(name),
        'X-ShackCore-Tab': authTabId(),
      },
      body: blob,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data.name;
  }

  async function stopRecorderAndConvert() {
    const rec = state.recorder;
    const blob = new Blob(rec.chunks, { type: rec.mime || 'audio/webm' });
    rec.chunks = [];
    rec.mediaRecorder = null;
    if (rec.dest && state.audio?.outputAnalyser) {
      try { state.audio.outputAnalyser.disconnect(rec.dest); } catch (_) {}
    }
    rec.dest = null;
    if (!blob.size) {
      rec.busy = false;
      updateRecorderUi();
      toast('Enregistrement vide : aucun audio capturé.', 'warn');
      return;
    }
    toast('Conversion MP3 mono en cours…', 'info', 2500);
    const res = await fetch('/api/recorder/convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-ShackCore-Tab': authTabId() },
      body: blob,
    });
    if (!res.ok) {
      let msg = 'Conversion MP3 impossible.';
      try { const data = await res.json(); msg = data.error || msg; } catch (_) {}
      throw new Error(msg);
    }
    const mp3 = await res.blob();
    const name = recorderFileName();
    let serverName = '';
    let serverError = null;
    if (state.auth.role === 'owner') {
      try { serverName = await saveRecorderMp3(mp3, name); }
      catch (err) { serverError = err; }
    }
    if (serverName) {
      toast('Enregistrement sauvegardé dans RECORDER/rx : ' + serverName, 'info', 5000);
      if (state.settingsOpen && state.settingsTab === 'media') void refreshMediaRecordings();
    } else {
      // Secours exceptionnel : le stockage central est prioritaire, mais un
      // échec serveur ne doit pas faire perdre l'audio capturé.
      const url = URL.createObjectURL(mp3);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      const detail = serverError?.message || (state.auth.role === 'owner' ? 'copie serveur impossible' : 'profil non propriétaire');
      toast('Enregistrement sauvegardé localement par secours : ' + detail, 'warn', 6000);
    }
    rec.busy = false;
    updateRecorderUi();
  }


  // ------------------------------------------------------------- Diffusion
  function updateDiffusionUi() {
    const d = state.diffusion;
    const btn = $('#diffusionBtn');
    const stop = $('#diffusionStop');
    if (btn) {
      btn.disabled = d.busy || d.running;
      btn.textContent = d.busy ? 'ENVOI…' : 'DIFFUSION';
      btn.classList.toggle('active', !!d.running);
      btn.title = d.running ? `Diffusion en cours : ${d.name || 'fichier audio'}` : 'Diffuser un fichier WAV ou MP3 en émission';
    }
    if (stop) stop.disabled = !d.running || d.busy;
  }

  async function refreshDiffusionStatus() {
    try {
      const res = await api('/api/diffusion/status');
      if (res?.diffusion) {
        state.diffusion.running = !!res.diffusion.running;
        state.diffusion.name = res.diffusion.name || '';
        if (res.diffusion.error) state.diffusion.error = res.diffusion.error;
        else if (res.diffusion.running) state.diffusion.error = '';
      }
    } catch (_) {}
    updateDiffusionUi();
  }

  function diffusionFileUrl(name, download = false) {
    const query = new URLSearchParams({ name: String(name || ''), tab: authTabId() });
    if (download) query.set('download', '1');
    return `/api/diffusion/file?${query.toString()}`;
  }

  function updateDiffusionLibraryHeader() {
    const total = Number(state.diffusion.total) || 0;
    setText('diffusionCount', `${total} fichier${total > 1 ? 's' : ''}`);
    setText('diffusionInfo', state.diffusion.dir ? `Dossier : ${state.diffusion.dir}` : 'Chargement…');
  }

  function renderDiffusionLibrary() {
    const grid = $('#diffusionGrid');
    if (!grid) return;
    const files = state.diffusion.files || [];
    updateDiffusionLibraryHeader();
    if (!files.length) {
      grid.innerHTML = '<div class="sstv-gallery-empty"><b>AUCUN AUDIO À DIFFUSER</b>Importez un fichier WAV ou MP3 dans DIFFUSION/tx.</div>';
      return;
    }
    grid.innerHTML = files.map((file, index) => {
      const name = esc(file.name);
      const src = diffusionFileUrl(file.name);
      const download = diffusionFileUrl(file.name, true);
      return `<article class="sstv-gallery-card">
        <div class="audio-preview-card"><audio controls preload="none" src="${esc(src)}"></audio></div>
        <div class="sstv-gallery-meta">
          <span class="sstv-gallery-name" title="${name}">${name}</span>
          <span class="sstv-gallery-date">${esc(sstvGalleryDate(file.mtime))} · ${sstvGallerySize(file.size)}</span>
        </div>
        <div class="sstv-gallery-actions">
          <button class="cw-mini" type="button" data-diffusion-open="${name}">UTILISER</button>
          <a class="cw-mini" href="${esc(download)}" download="${name}">TÉLÉCHARGER</a>
          <button class="cw-mini sstv-gallery-delete" type="button" data-diffusion-delete="${index}">SUPPRIMER</button>
        </div>
      </article>`;
    }).join('');
  }

  async function refreshDiffusionFiles() {
    if (state.diffusion.loading) return;
    state.diffusion.loading = true;
    const button = $('#diffusionRefresh');
    if (button) button.disabled = true;
    try {
      const data = await api('/api/diffusion/files');
      state.diffusion.files = Array.isArray(data?.files) ? data.files : [];
      state.diffusion.total = Number(data?.total) || state.diffusion.files.length;
      state.diffusion.dir = String(data?.dir || '');
      renderDiffusionLibrary();
    } catch (err) {
      state.diffusion.files = [];
      state.diffusion.total = 0;
      setText('diffusionCount', '0 fichier');
      setText('diffusionInfo', '—');
      const grid = $('#diffusionGrid');
      if (grid) grid.innerHTML = `<div class="sstv-gallery-empty"><b>BIBLIOTHÈQUE DIFFUSION INDISPONIBLE</b>${esc(err.message || 'Erreur de lecture.')}</div>`;
    } finally {
      state.diffusion.loading = false;
      if (button) button.disabled = false;
    }
  }

  function openDiffusionLibrary() {
    if (state.diffusion.running || state.diffusion.busy) {
      toast('Arrêtez la diffusion en cours avant d’ouvrir la bibliothèque.', 'warn', 3000);
      return;
    }
    const overlay = $('#diffusionOverlay');
    if (!overlay) return;
    containMediaOverlay(overlay, '#screen');
    state.diffusion.libraryOpen = true;
    overlay.hidden = false;
    renderDiffusionLibrary();
    void refreshDiffusionFiles();
  }

  function closeDiffusionLibrary() {
    state.diffusion.libraryOpen = false;
    const overlay = $('#diffusionOverlay');
    if (overlay) overlay.hidden = true;
  }

  async function startDiffusionStored(name) {
    if (!name) return;
    const d = state.diffusion;
    if (d.running || d.busy) return;
    d.busy = true;
    d.error = '';
    updateDiffusionUi();
    try {
      const data = await api('/api/diffusion/start-file', { name });
      d.running = !!data.diffusion?.running;
      d.name = data.diffusion?.name || name;
      closeDiffusionLibrary();
      toast('Diffusion en cours : ' + d.name, 'info', 3500);
    } catch (err) {
      d.error = err.message;
      toast('Diffusion impossible : ' + err.message, 'error', 5000);
    } finally {
      d.busy = false;
      updateDiffusionUi();
      refreshDiffusionStatus();
    }
  }

  async function importDiffusionAudio(file) {
    if (!file) return;
    const d = state.diffusion;
    if (d.importing || d.running || d.busy) return;
    if (!/\.(wav|mp3)$/i.test(file.name || '')) {
      toast('Diffusion : fichier WAV ou MP3 attendu.', 'error');
      return;
    }
    d.importing = true;
    setText('diffusionInfo', `Import de ${file.name}…`);
    try {
      const res = await fetch('/api/media/import?target=diffusion', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
          'X-ShackCore-Tab': authTabId(),
        },
        body: file,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      await refreshDiffusionFiles();
      await startDiffusionStored(data.name);
    } catch (err) {
      setText('diffusionInfo', 'Import impossible : ' + (err.message || err));
      toast('Import audio de diffusion impossible : ' + (err.message || err), 'error', 4500);
    } finally {
      d.importing = false;
    }
  }

  async function deleteDiffusionFile(index) {
    const file = (state.diffusion.files || [])[index];
    if (!file) return;
    if (state.diffusion.running && state.diffusion.name === file.name) {
      toast('Arrêtez la diffusion avant de supprimer ce fichier.', 'warn', 3000);
      return;
    }
    if (!window.confirm(`Supprimer définitivement l’audio « ${file.name} » ?`)) return;
    try {
      await api('/api/diffusion/delete', { name: file.name });
      toast('Audio de diffusion supprimé', 'info', 2200);
      await refreshDiffusionFiles();
    } catch (err) {
      toast('Suppression audio impossible : ' + (err.message || err), 'error', 4000);
    }
  }

  async function stopDiffusion() {
    const d = state.diffusion;
    if (!d.running || d.busy) return;
    d.busy = true;
    updateDiffusionUi();
    try {
      const res = await api('/api/diffusion/stop', {});
      d.running = !!res?.diffusion?.running;
      d.name = '';
      toast('Diffusion arrêtée.', 'info', 2200);
    } catch (err) {
      toast('Arrêt diffusion : ' + err.message, 'error', 4000);
    } finally {
      d.busy = false;
      updateDiffusionUi();
      refreshDiffusionStatus();
    }
  }

  function bindDiffusion() {
    $('#diffusionBtn')?.addEventListener('click', openDiffusionLibrary);
    $('#diffusionStop')?.addEventListener('click', stopDiffusion);
    $('#diffusionFile')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0] || null;
      e.target.value = '';
      if (file) void importDiffusionAudio(file);
    });
    $('#diffusionClose')?.addEventListener('click', closeDiffusionLibrary);
    $('#diffusionRefresh')?.addEventListener('click', () => void refreshDiffusionFiles());
    $('#diffusionImport')?.addEventListener('click', () => $('#diffusionFile')?.click());
    $('#diffusionOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeDiffusionLibrary(); });
    {
      const overlay = $('#diffusionOverlay');
      const win = overlay?.querySelector('.diffusion-library-window');
      if (overlay && win) {
        overlay.addEventListener('dragover', (e) => { e.preventDefault(); win.classList.add('drop-active'); });
        overlay.addEventListener('dragleave', (e) => { if (!win.contains(e.relatedTarget)) win.classList.remove('drop-active'); });
        overlay.addEventListener('drop', (e) => {
          e.preventDefault();
          win.classList.remove('drop-active');
          const file = e.dataTransfer?.files?.[0];
          if (file) void importDiffusionAudio(file);
        });
      }
    }
    $('#diffusionGrid')?.addEventListener('click', (e) => {
      const remove = e.target.closest?.('[data-diffusion-delete]');
      if (remove) { e.preventDefault(); void deleteDiffusionFile(Number(remove.dataset.diffusionDelete)); return; }
      const open = e.target.closest?.('[data-diffusion-open]');
      if (open) { e.preventDefault(); void startDiffusionStored(String(open.dataset.diffusionOpen)); }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.diffusion.libraryOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeDiffusionLibrary();
      }
    });
    state.diffusion.timer = setInterval(refreshDiffusionStatus, 1200);
    refreshDiffusionStatus();
    updateDiffusionUi();
  }

  function bindRecorder() {
    $('#recorderBtn')?.addEventListener('click', () => {
      if (state.recorder.recording) stopRecorder();
      else if (!state.recorder.busy) startRecorder();
    });
    updateRecorderUi();
  }

  async function openRadeWindow(version = 'v1', options = {}) {
    const wanted = version === 'v2' ? 'v2' : 'v1';
    let restartModem = false;
    if (state.rade.open) {
      if (state.rade.version === wanted) { closeRadeWindow(); return; }
      // Une bascule V1/V2 coupe forcément le modem. Si l'opérateur l'avait
      // activé, on le relance automatiquement dans le nouveau mode après
      // l'ouverture de la fenêtre.
      restartModem = !!state.rade.enabled;
      closeRadeWindow({ restore: false });
    }
    if (state.reporter.open) closeReporterWindow();
    if (state.cw.open) closeCwWindow({ restore: false });
    if (state.rtty.open) closeRttyWindow({ restore: false });
    if (state.sstv.open) closeSstvWindow({ restore: false });
    if (state.js8.open) closeJs8Window({ restore: false });
    const S = state.snapshot;
    if (!S) return;
    // La voie RX doit être disponible dès l'ouverture de RADE, même
    // avant l'activation du modem : waterfall et spectre restent vivants.
    if (!state.audio.active) {
      // Ne pas bloquer l'ouverture de la page RADE sur une demande de
      // permission audio : l'interface s'affiche immédiatement.
      enableAudio({ auto: true }).catch(() => {});
    }
    ensureRadeSpectra();
    // Une sélection RADE part sur la fréquence d'appel par défaut de la
    // bande courante. Le 40 m / 7,177 MHz reste le repli pour les bandes
    // sans fréquence RADE définie (30 m, 6 m). Un clic FreeDV Reporter
    // passe explicitement band/freq pour rester sur la station choisie.
    const currentBand = currentBandName(S);
    const band = options.band || (RADE_BANDS[currentBand] ? currentBand : RADE_DEFAULT_BAND);
    const freq = Number(options.freq) > 0 ? Number(options.freq) : radeCallingForBand(band);
    state.rade.returnCtx = captureVoiceContext(S);
    rememberDigitalReturnContext(state.rade.returnCtx);
    state.rade.version = wanted;
    state.rade.open = true;
    state.rade.band = band;
    state.rade.freq = freq;
    state.rade.filter = RADE_DEFAULT_FILTER;
    state.rade.width = RADE_FILTER_WIDTHS[RADE_DEFAULT_FILTER - 1];
    state.rade.switchingUntil = Date.now() + 2500;
    state.rade.enabled = false;
    state.rade.sync = false; state.rade.callsign = '';
    updateRadeVersionUi();
    const overlay = $('#radeOverlay');
    if (overlay) overlay.hidden = true;
    enterModeIntegrated('rade');
    updateRadeIntegratedTitle();
    state.rade.spectra.lastDraw = 0;
    // Affiche immédiatement les panneaux RX et micro, avant même le premier audio.
    drawRadeMicEnvelope(null);
    updateRadeMeta(S);
    refreshAudioTap();
    const side = radeSidebandForBand(band, freq);
    state.rade.modeRequested = side;
    state.rade.modeRequestedAt = Date.now();
    await cmd('setMode', { value: side, width: state.rade.width }, { silent: true });
    await cmd('setFreq', { value: freq, autoSideband: false }, { silent: true });
    await cmd('setFilter', { value: 1 }, { silent: true });
    await applyModeProfile(wanted === 'v2' ? 'RADE2' : 'RADE1');
    // Le profil RADE applique 3000 Hz ; on le garantit aussi si les profils
    // automatiques sont désactivés ou si le poste ignore la largeur du profil.
    await cmd('setWidth', { value: state.rade.width }, { silent: true });
    renderRadeFrequencies(true);
    const custom = $('#radeCustomFreq'); if (custom) custom.value = fmtMhz(freq);
    const msgInput = $('#radeMessage'); if (msgInput) msgInput.value = state.rade.message || '';
    updateRadeMeta();
    if (restartModem) {
      await enableRade();
    } else {
    }
  }

  function closeRadeWindow(options = {}) {
    if (!state.rade.open) return;
    if (state.radeHelpOpen) closeRadeHelp();
    if (state.cqOpen) closeCqWindow();
    if (state.reporter.open) closeReporterWindow();
    const ctx = state.rade.returnCtx;
    const restore = options.restore !== false;
    disableRade();
    releaseRadeSpectra();
    state.rade.open = false;
    const overlay = $('#radeOverlay');
    if (overlay && document.activeElement && overlay.contains(document.activeElement)) document.activeElement.blur();
    if (overlay) overlay.hidden = true;
    leaveModeIntegrated('rade');
    refreshAudioTap();
    state.rade.returnCtx = null;
    forgetDigitalReturnContext();
    restoreModeAfterVoice(restore, ctx);
  }

  function syncRadeWindow(S) {
    if (!state.rade.open || !S) return;
    const mode = String(S.radio.mode || '').toUpperCase();
    const freq = Number(S.radio.freq) || 0;
    if (freq > 0 && Number(state.rade.freq) !== freq) {
      state.rade.freq = freq;
      state.rade.band = bandForFrequency(freq);
      if (state.rade.enabled) radeReporterCall('/api/reporter/freq', { freq });
    }
    const expected = radeSidebandForBand(state.rade.band, freq);
    if (mode !== expected) {
      // RADE V1/V2 exige le mode DATA : on le rétablit immédiatement si le
      // sideband attendu change (bande, VFO, commande CAT ou main). Un même
      // sideband n'est redemandé qu'après un délai pour éviter les rafales.
      if (state.rade.modeRequested !== expected
          || Date.now() - (state.rade.modeRequestedAt || 0) > 2000) {
        state.rade.modeRequested = expected;
        state.rade.modeRequestedAt = Date.now();
        cmd('setMode', { value: expected, width: state.rade.width || RADE_FILTER_WIDTHS[0] }, { silent: true });
      }
      updateRadeMeta(S);
      return;
    }
    updateRadeMeta(S);
  }

  const MODE_HELP_COMMON = `
        <section><h3>Écran, VFO et outils communs</h3><dl>
          <dt>VFO et pas de 10 Hz</dt><dd>Sans RIT/XIT, la fréquence VFO est verrouillée sur une grille de 100 Hz : elle se termine par 0, par exemple 14.076.50. Le pas de 10 Hz reste grisé dans le sélecteur. Il redevient disponible avec RIT ou XIT actif, ou temporairement après un auto-calage. Le premier réglage manuel de fréquence réactive le verrou 100 Hz et remet la fréquence sur la grille. La molette sur la fréquence du mode règle le VFO.</dd>
          <dt>RIT / XIT et auto-calage</dt><dd>Les boutons RIT et XIT de l’écran principal activent les décalages : le RIT décale la réception et le XIT l’émission, sans changer la fréquence du VFO. L’auto-calage du scope, le centrage CW/RTTY et l’AFC peuvent viser une fréquence fine par pas de 10 Hz ; ils lèvent alors temporairement le verrou 100 Hz.</dd>
          <dt>AGC</dt><dd>Le bouton AGC de l’écran principal affiche AGC-F, AGC-M, AGC-S ou AGC-O. Trois petits voyants verts empilés indiquent le mode actif : FAST en haut, MID au milieu, SLOW en bas.</dd>
          <dt>Fenêtres de mode</dt><dd>Le panneau du mode s’affiche dans l’écran du transceiver, avec son propre défilement. L’interface principale reste utilisable ; les fenêtres LOG, MACROS et AIDE sont flottantes et déplaçables.</dd>
          <dt>LOG / MACROS / AIDE</dt><dd>LOG ouvre le journal QSO. MACROS ouvre l’éditeur de macros du mode lorsqu’il en dispose. AIDE ouvre ce guide. Ces actions sont placées dans la barre d’outils du mode.</dd>
          <dt>Macros du mode</dt><dd>Les boutons de la rangée de macros insèrent le texte configuré dans la zone d’émission du mode. Ils n’apparaissent que si des macros sont définies.</dd>
          <dt>Sous-fenêtres</dt><dd>JS8 Inbox et FreeDV Reporter s’ouvrent en fenêtres flottantes, déplaçables et non bloquantes ; la fenêtre CQ de RADE reste dans la zone RADE. Elles se ferment avec leur croix ou la touche Échap.</dd>
          <dt>Fermer</dt><dd>La croix de l’en-tête ferme la fenêtre du mode et restaure le contexte précédent.</dd>
        </dl></section>`;

  const MODE_HELP = {
    cw: {
      kicker: 'MODE MORSE · GUIDE OPÉRATEUR',
      title: 'Aide CW',
      html: `
        <section><h3>Qu’est-ce que le CW ?</h3>
        <p>Le <b>CW</b> (télégraphie Morse) transmet le texte par des points et des traits, en tout ou rien. Le poste possède un <b>keyer interne</b> ; l’application lui envoie le texte par CAT et le poste effectue la manipulation. Le décodage se fait localement dans le navigateur, à partir de l’audio RX.</p></section>
        <section><h3>Réglages</h3><dl>
          <dt>Bande / fréquence</dt><dd>Choisir une fréquence d’appel CW ou accorder le VFO sur une station.</dd>
          <dt>FIL1 / FIL2 / FIL3</dt><dd>Filtres CW du poste, du plus large au plus étroit. <b>FIL1</b> est sélectionné par défaut : c'est le plus tolérant et celui qui donne le meilleur décodage tant que le signal n'est pas parfaitement centré. Un filtre plus étroit améliore le rapport S/B mais peut décaler la tonalité perçue.</dd>
          <dt>Ton / WPM / Pitch</dt><dd>Le décodeur affiche la tonalité détectée, la vitesse estimée et la fréquence de battement cible (600 Hz par défaut). Le pavé de tuning indique s’il faut monter ou descendre le VFO.</dd>
          <dt>Vitesse d’émission</dt><dd>De 10 à 40 WPM. La vitesse doit rester proche de celle du correspondant.</dd>
          <dt>AUTO</dt><dd>Lance le centrage automatique du VFO sur le signal CW. Les corrections se font par pas de 10 Hz et peuvent débloquer temporairement cette précision sans RIT/XIT.</dd>
          <dt>COPIER / EFFACER</dt><dd>Copie le texte décodé dans le presse-papiers ou vide la zone de décodage.</dd>
          <dt>Message TX</dt><dd>Jusqu’à 300 caractères. L’estimation et le compteur sont affichés avant l’envoi.</dd>
          <dt>MULTI</dt><dd>Active un second décodeur DeepCW sur un autre ton CW. SCAN choisit le second pic détecté ; le 2e ton peut aussi être saisi entre 400 et 1200 Hz.</dd>
          <dt>ENVOYER / STOP</dt><dd>Transmet le texte avec le keyer du poste ; STOP interrompt la manipulation.</dd>
        </dl></section>
        <section><h3>Exploitation</h3><ol>
          <li>Accorder le signal pour que la tonalité soit proche de <b>600 Hz</b> et le curseur centré.</li>
          <li>Vérifier la vitesse estimée ; régler l’émission sur la même vitesse.</li>
          <li>Écouter avant d’appeler, puis envoyer par exemple <code>CQ CQ DE F1FQN K</code>.</li>
          <li>Surveiller le texte décodé, le ton et le niveau audio ; utiliser COPIER ou EFFACER pour gérer le LOG.</li>
        </ol></section>
        <section><h3>Bons réflexes</h3><ul>
          <li>Un filtre trop étroit peut « sonner » et faire perdre le signal : revenir à FIL1 en cas de doute.</li>
          <li>Ne pas transmettre sur une fréquence occupée ; le CW est un mode à écoute préalable.</li>
          <li>Respecter le plan de bandes et la puissance autorisée.</li>
        </ul></section>`,
    },
    rtty: {
      kicker: 'MODE RTTY · GUIDE OPÉRATEUR',
      title: 'Aide RTTY',
      html: `
        <section><h3>Qu’est-ce que le RTTY ?</h3>
        <p>Le <b>RTTY</b> est un mode téléscripteur historique : le texte est codé en <b>Baudot ITA2</b> (5 bits, start/stop) et transmis en <b>AFSK</b> par deux tonalités, mark et space. La norme courante est <b>45,45 bauds</b> avec un shift de <b>170 Hz</b>. Les réglages VITESSE et SHIFT permettent aussi de recevoir les émissions étendues, jusqu’à 300 Bd et 850 Hz. DeepRTTY reste réservé au 45,45 Bd / 170 Hz. Le poste émet l’AFSK par son CODEC USB ; le décodage est local.</p></section>
        <section><h3>Réglages</h3><dl>
          <dt>Bande / fréquence</dt><dd>Fréquences d’appel RTTY par bande ; le VFO se règle sur la fréquence du signal.</dd>
          <dt>FIL1 / FIL2 / FIL3</dt><dd>Filtres du poste ; FIL1 est le plus large et sélectionné par défaut pour le RTTY. Sa largeur s’élargit automatiquement pour les shifts étendus.</dd>
          <dt>Spectre / tuning</dt><dd>Le marqueur mark/space doit être centré sur la cible (le centre audio sélectionné dans le canal). Le bouton AUTO centre ponctuellement le VFO ; AFC suit la dérive en continu avec des corrections lentes.</dd>
          <dt>VITESSE / SHIFT</dt><dd>Débit de 45,45 à 300 Bd et écart mark/space de 170 à 850 Hz. Le décodeur classique et le décodeur serveur s’adaptent ; DeepRTTY n’est actif qu’en 45,45 Bd / 170 Hz.</dd>
          <dt>PROFIL</dt><dd>FLAT, FLUTTER, SELECTIVE, SPREAD ou AUTO : choisit le traitement de démodulation adapté au fading. Le mode AUTO combine normalisation des deux tons et seuil adaptatif.</dd>
          <dt>SECOURS</dt><dd>Un second décodeur, avec un profil différent, s’affiche sous le décodeur principal. Il sert de comparaison lorsque le fading sélectif perturbe un des deux tons.</dd>
          <dt>CALL</dt><dd>Dernier indicatif repéré dans le texte décodé ; un clic ouvre le LOG avec les champs préremplis.</dd>
          <dt>ALERTE CALL</dt><dd>Signale par un court bip et le clignotement du bouton CALL l’apparition d’un nouvel indicatif. Désactivée par défaut.</dd>
          <dt>SENS USB / LSB</dt><dd>Convention : LSB sous 10 MHz, USB au-dessus. Le sens doit correspondre à celui du correspondant.</dd>
          <dt>INVERSER</dt><dd>Inverse mark et space si le texte décodé est illisible alors que le signal est net.</dd>
          <dt>AUTO (centre)</dt><dd>Détecte automatiquement la fréquence audio centrale du signal RTTY à partir de la réception.</dd>
          <dt>COPIER / EFFACER</dt><dd>Copie le texte décodé ou vide la zone de décodage ; le décodeur SECOURS possède son propre bouton COPIER.</dd>
          <dt>DIDDLE 5 s</dt><dd>Envoie une courte séquence de diddle RY pour maintenir la synchronisation.</dd>
          <dt>Message TX</dt><dd>Jusqu’à 300 caractères ; l’estimation de durée est affichée.</dd>
          <dt>ENVOYER / STOP</dt><dd>Envoie l’AFSK par le CODEC USB ; STOP coupe l’émission.</dd>
        </dl></section>
        <section><h3>Exploitation</h3><ol>
          <li>Accorder le signal, vérifier le sens et éventuellement inverser.</li>
          <li>Laisser le décodeur se stabiliser, puis lire les indicateurs de ligne et de tonalité.</li>
          <li>Appeler avec l’indicatif, attendre la réponse et adapter la vitesse si nécessaire.</li>
          <li>Comparer le décodeur principal et le SECOURS, puis changer de PROFIL si nécessaire.</li>
          <li>Utiliser COPIER pour conserver un échange et EFFACER pour repartir proprement.</li>
        </ol></section>
        <section><h3>Bons réflexes</h3><ul>
          <li>Le RTTY est un mode à écoute préalable : vérifier que la fréquence est libre.</li>
          <li>Un shift incorrect ou un sens inversé donne du texte aléatoire.</li>
          <li>Éviter les filtres trop étroits si le signal est instable.</li>
        </ul></section>`,
    },
    sstv: {
      kicker: 'MODE IMAGE · GUIDE OPÉRATEUR',
      title: 'Aide SSTV',
      html: `
        <section><h3>Qu’est-ce que la SSTV ?</h3>
        <p>La <b>SSTV</b> (Slow Scan Television) transmet des images fixes dans un canal audio étroit, par modulation de fréquences audio. Elle est très utilisée en HF, notamment sur 14,230 MHz et 7,171 MHz. Le mode doit être identique à celui de l’émetteur pour que l’image se synchronise.</p></section>
        <section><h3>Réglages</h3><dl>
          <dt>Mode SSTV</dt><dd>Scottie, Martin, Robot, PD… Choisir le mode annoncé par le correspondant. Les durées vont d’environ 36 s à plusieurs minutes.</dd>
          <dt>SENS USB / LSB</dt><dd>Convention habituelle : LSB sous 10 MHz, USB au-dessus. Un mauvais sens donne une image inversée ou brouillée.</dd>
          <dt>FIL1 / FIL2 / FIL3</dt><dd>Filtres du poste ; FIL1 est le plus large et adapté à la SSTV.</dd>
          <dt>SLANT</dt><dd>Corrige l’inclinaison horizontale de l’image reçue.</dd>
          <dt>AUTO-SAUVEGARDE</dt><dd>Enregistre automatiquement les images reçues sur le serveur ; l’état ON/OFF est mémorisé.</dd>
          <dt>GALERIE SSTV</dt><dd>Ouvre les images PNG enregistrées sur le serveur : vignettes, aperçu, navigation précédent/suivant et téléchargement. Le propriétaire peut les supprimer ; le SWL ne voit que les images reçues pendant sa session.</dd>
          <dt>ID CW après image</dt><dd>Émet l’indicatif en CW à la fin de l’image transmise.</dd>
          <dt>Spectre RF</dt><dd>Affiche le signal reçu et aide à accorder le VFO.</dd>
          <dt>Image reçue</dt><dd>La progression, le mode détecté et l’état audio sont affichés pendant la réception.</dd>
          <dt>CHOISIR IMAGE / MIRE</dt><dd>Ouvre la bibliothèque \`SSTV/tx\` ; l’import copie une image locale PNG, JPEG ou WebP dans ce dossier. MIRE génère une mire de test avant l’émission.</dd>
          <dt>GABARITS ET RETOUCHE</dt><dd>Choisit un modèle d’incrustation (indicatif, indicatif + QRA, bandeau info, cadre, CQ), un texte libre, une rotation, un zoom et un cadrage avant l’émission.</dd>
          <dt>ENVOYER / STOP</dt><dd>Transmet l’image dans le mode choisi ; STOP interrompt l’émission.</dd>
          <dt>ENREGISTRER L’IMAGE REÇUE</dt><dd>Enregistre l’image décodée sur le serveur ; elle apparaît ensuite dans la galerie.</dd>
        </dl></section>
        <section><h3>Exploitation</h3><ol>
          <li>Accorder le signal, puis attendre le début d’une image pour identifier le mode.</li>
          <li>Laisser la réception se terminer ; ne pas changer de fréquence pendant le balayage.</li>
          <li>Pour émettre, choisir une image, vérifier le mode et le sens, puis envoyer.</li>
          <li>Annoncer le mode utilisé ; une image SSTV peut durer plusieurs dizaines de secondes.</li>
        </ol></section>
        <section><h3>Bons réflexes</h3><ul>
          <li>Écouter avant d’émettre : une image en cours ne doit pas être interrompue.</li>
          <li>La SSTV ne comporte pas de correction d’erreur : préférer une image simple et un signal stable.</li>
          <li>Respecter les fréquences d’appel et le plan de bandes.</li>
        </ul></section>`,
    },
    js8: {
      kicker: 'MODE NUMÉRIQUE · GUIDE OPÉRATEUR',
      title: 'Aide JS8',
      html: `
        <section><h3>Qu’est-ce que JS8 ?</h3>
        <p><b>JS8</b> est un mode de messagerie HF dérivé de FT8, utilisant une modulation <b>8-FSK</b> et un codage <b>LDPC(174,87)</b>. Les transmissions sont synchronisées sur des <b>créneaux UTC</b>. JS8 permet des messages courts, des appels CQ, des heartbeats (HB) et des échanges dirigés, avec une cadence plus lente mais une meilleure sensibilité que la voix.</p></section>
        <section><h3>Réglages</h3><dl>
          <dt>Mode</dt><dd>Normal 15 s, Fast 10 s, JS8 40 6 s, Slow 30 s, JS8 60 4 s. Le mode doit être commun aux stations ; Normal est le plus courant. Le serveur surveille les cinq sous-modes en réception ; seul le sous-mode choisi sert à l’émission.</dd>
          <dt>FIL1 / FIL2 / FIL3</dt><dd><b>FIL1</b>, le plus large, est sélectionné par défaut conformément aux recommandations JS8 (environ 3 kHz). Les filtres plus étroits peuvent être utiles en présence de stations proches.</dd>
          <dt>Offset</dt><dd>Fréquence audio d’émission, par défaut 1500 Hz. Elle doit rester dans le canal USB et être libre.</dd>
          <dt>Indicatif / QRA</dt><dd>Utilisés pour l’identification et les réponses automatiques.</dd>
          <dt>CQ / HB / SNR? / GRID?</dt><dd>Insèrent les messages types : appel général, heartbeat, demande de SNR ou de locator.</dd>
          <dt>MSG</dt><dd>Prépare un message dirigé vers la station sélectionnée.</dd>
          <dt>INBOX</dt><dd>Ouvre la boîte des messages JS8 dirigés reçus.</dd>
          <dt>TOUS</dt><dd>Réinitialise le destinataire sur @ALLCALL.</dd>
          <dt>AUTO ACK</dt><dd>Répond automatiquement aux demandes de répétition ou d’accusé de réception.</dd>
          <dt>DEST</dt><dd>Destinataire du message : @ALLCALL pour tous, ou une station précise.</dd>
          <dt>Message TX</dt><dd>Jusqu’à 1200 caractères ; le texte est découpé en trames si nécessaire.</dd>
          <dt>ENVOYER / STOP</dt><dd>Programme l’émission sur le prochain créneau UTC ; STOP vide la file d’émission.</dd>
        </dl></section>
        <section><h3>Exploitation</h3><ol>
          <li>Se placer en USB sur une fréquence d’appel JS8 et vérifier que l’offset est libre.</li>
          <li>Choisir le mode, attendre le début d’un créneau, puis appeler CQ ou répondre à une station.</li>
          <li>Surveiller la liste des stations, le journal des messages et la barre de créneau.</li>
          <li>Les messages peuvent être acquittés automatiquement ; vérifier néanmoins les réponses.</li>
        </ol></section>
        <section><h3>Bons réflexes</h3><ul>
          <li>Respecter la synchronisation UTC : une émission commence au début du créneau.</li>
          <li>Ne pas transmettre sur un offset déjà occupé.</li>
          <li>Un SNR faible peut rester décodable grâce au LDPC ; la patience est souvent plus efficace que la puissance.</li>
        </ul></section>`,
    },
    mercury: {
      kicker: 'MODE HF · GUIDE OPÉRATEUR',
      title: 'Aide Mercury',
      html: `
        <section><h3>Qu’est-ce que Mercury ?</h3>
        <p><b>Mercury 1.9.28</b> est un modem HF open source développé par <b>Rhizomatica</b> dans le projet HERMES. Il transforme une radio SSB en <b>lien de données ARQ</b> : le modem gère la forme d’onde OFDM/MFSK, la correction d’erreur, les retransmissions et le PTT, puis présente le résultat comme une simple connexion TCP.</p>
        <p>Mercury n’est pas JS8Call : JS8Call est une messagerie faible signal avec trames et relais ; Mercury est un <b>transport fiable point-à-point</b>, adapté aux messages, fichiers et applications comme Winlink ou Reticulum.</p></section>
        <section><h3>Réglages</h3><dl>
          <dt>Moteur</dt><dd><b>DÉMARRER MERCURY</b> lance le moteur 1.9.28 sur le serveur, avec l’audio PulseAudio du CODEC USB et le PTT via rigctld. Le moteur reste local au serveur : le navigateur ne fait que piloter le TNC.</dd>
          <dt>DÉMARRER / ARRÊTER</dt><dd>Démarre ou arrête complètement le moteur Mercury.</dd>
          <dt>EFFACER / COPIER LE JOURNAL</dt><dd>Vide le journal ARQ affiché ou copie le journal détaillé du moteur.</dd>
          <dt>Largeur de lien</dt><dd><b>2300 Hz</b> est la largeur normale. <b>500 Hz</b> est plus étroite et plus lente mais adaptée aux canaux étroits. <b>2750 Hz</b> utilise la même échelle que 2300 Hz avec les modes large bande.</dd>
          <dt>Écoute</dt><dd><b>ÉCOUTE ON</b> accepte les appels ARQ entrants. <b>ÉCOUTE OFF</b> n’accepte plus de connexion, sans arrêter le moteur.</dd>
          <dt>Destinataire / CONNECTER</dt><dd>Indicatif de la station à appeler. Mercury émet les trames CALL et attend l’ACCEPT ; l’état passe à <b>CONNECTÉ</b> lorsque la session ARQ est établie.</dd>
          <dt>CQ</dt><dd>Émet une trame CQ Mercury courte, sans ouvrir de session.</dd>
          <dt>Message</dt><dd>Le texte est envoyé sur le canal de données ARQ. Il est découpé et retransmis automatiquement jusqu’à réception correcte.</dd>
          <dt>COUPER</dt><dd>Termine la session en cours. Le moteur peut rester démarré et continuer à écouter.</dd>
          <dt>ARRÊTER</dt><dd>Arrête complètement le moteur Mercury et libère l’audio et le PTT.</dd>
        </dl></section>
        <section><h3>Exploitation</h3><ol>
          <li>Se placer en <b>USB</b> sur la fréquence du correspondant et vérifier que le canal est libre.</li>
          <li>Démarrer Mercury, vérifier que le moteur est prêt et que l’écoute est active.</li>
          <li>Saisir l’indicatif du correspondant, puis <b>CONNECTER</b>.</li>
          <li>Attendre l’état <b>CONNECTÉ</b> et le début de session avant d’envoyer le message.</li>
          <li>Surveiller le PTT, le buffer TX, le débit et le SNR ; ne pas changer de fréquence pendant une session.</li>
        </ol></section>
        <section><h3>Bons réflexes</h3><ul>
          <li>Mercury est un mode à écoute préalable : ne pas appeler sur une fréquence occupée.</li>
          <li>Le PTT passe par <b>rigctld</b> : si le CAT est arrêté, le moteur ne peut pas émettre.</li>
          <li>La version 1.9.28 est stricte : les deux stations doivent utiliser une version compatible.</li>
          <li>Respecter la licence GPL-3.0-or-later et le plan de bandes.</li>
        </ul></section>`,
    },
  };

  function openModeHelp(mode) {
    const data = MODE_HELP[mode];
    const overlay = $('#modeHelpOverlay');
    if (!data || !overlay) return;
    state.modeHelpOpen = mode;
    setText('modeHelpKicker', data.kicker);
    setText('modeHelpTitle', data.title);
    const body = $('#modeHelpBody');
    if (body) { body.innerHTML = data.html + MODE_HELP_COMMON; body.scrollTop = 0; }
    overlay.hidden = false;
    raiseFloatingWindow(overlay.querySelector('.floating-window'));
  }

  function closeModeHelp() {
    if (!state.modeHelpOpen) return;
    state.modeHelpOpen = null;
    const overlay = $('#modeHelpOverlay');
    if (overlay) overlay.hidden = true;
  }

  function bindModeHelp() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode-help]');
      if (btn) openModeHelp(btn.dataset.modeHelp);
    });
    $('#modeHelpClose')?.addEventListener('click', () => closeModeHelp());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.modeHelpOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeModeHelp();
      }
    }, true);
  }

  function openRadeHelp() {
    const overlay = $('#radeHelpOverlay');
    if (!overlay) return;
    state.radeHelpOpen = true;
    overlay.hidden = false;
    const body = overlay.querySelector('.rade-help-body');
    if (body) body.scrollTop = 0;
    raiseFloatingWindow(overlay.querySelector('.floating-window'));
  }

  function closeRadeHelp() {
    if (!state.radeHelpOpen) return;
    state.radeHelpOpen = false;
    const overlay = $('#radeHelpOverlay');
    if (overlay) overlay.hidden = true;
  }

  function bindRadeWindow() {
    const overlay = $('#radeOverlay');
    if (!overlay) return;
    $('#radeClose')?.addEventListener('click', () => closeRadeWindow());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeRadeWindow(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (state.cqOpen) { closeCqWindow(); return; }
      if (state.reporter.open) return;
      if (state.radeHelpOpen) { closeRadeHelp(); return; }
      if (state.rade.open) closeRadeWindow();
    });
    $('#radeSwitch')?.addEventListener('click', () => switchRadeVersion());
    $('#radeHelp')?.addEventListener('click', () => openRadeHelp());
    $('#radeHelpClose')?.addEventListener('click', () => closeRadeHelp());
    $('#radeHelpOverlay')?.addEventListener('click', (e) => { if (e.target === $('#radeHelpOverlay')) closeRadeHelp(); });
    $$('#radeFilter button').forEach((b) => b.addEventListener('click', async () => {
      state.rade.filter = clamp(Number(b.dataset.radeFilter) || RADE_DEFAULT_FILTER, 1, 3);
      state.rade.width = RADE_FILTER_WIDTHS[state.rade.filter - 1];
      await cmd('setFilter', { value: state.rade.filter }, { silent: true });
      await cmd('setWidth', { value: state.rade.width }, { silent: true });
      updateRadeMeta();
    }));
    $('#radeEnable')?.addEventListener('click', () => {
      if (state.rade.enabled) disableRade();
      else enableRade();
    });
    $('#radeRxOnly')?.addEventListener('click', () => setRadeRxOnly(!state.rade.rxOnly));
    $('#radeBand')?.addEventListener('change', (e) => {
      const band = e.target.value;
      const hz = radeCallingForBand(band);
      tuneRadeFrequency(hz, band);
    });
    $('#radeFreqList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.rade-freq-btn');
      if (!btn) return;
      tuneRadeFrequency(Number(btn.dataset.hz), btn.dataset.band);
    });
    $('#radeGo')?.addEventListener('click', () => applyRadeCustomFrequency());
    $('#radeCustomFreq')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyRadeCustomFrequency(); } });
    $('#radeCq')?.addEventListener('click', async () => {
      if (state.rade.cq.active) { stopRadeCq(true); return; }
      if (state.rade.rxOnly) { announceRadeRxOnly(); return; }
      if (state.rade.pttActive) { toast('PTT déjà actif.', 'warn'); return; }
      if (state.rade.cq.loadedName) {
        await playLoadedCq();
        return;
      }
      openCqWindow();
    });
    $('#radeKeyer')?.addEventListener('click', () => {
      if (!state.rade.cq.active) openCqWindow();
    });
    $('#radeCqPick')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!state.rade.cq.active) openCqWindow();
    });
    $('#radeCqFile')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      await loadRadeCq(file);
    });
    $('#cqClose')?.addEventListener('click', () => closeCqWindow());
    $('#cqOverlay')?.addEventListener('click', (e) => { if (e.target === $('#cqOverlay')) closeCqWindow(); });
    {
      const cqOverlay = $('#cqOverlay');
      const cqWindow = cqOverlay?.querySelector('.cq-window');
      if (cqOverlay && cqWindow) {
        cqOverlay.addEventListener('dragover', (e) => { e.preventDefault(); cqWindow.classList.add('drop-active'); });
        cqOverlay.addEventListener('dragleave', (e) => { if (!cqWindow.contains(e.relatedTarget)) cqWindow.classList.remove('drop-active'); });
        cqOverlay.addEventListener('drop', (e) => {
          e.preventDefault();
          cqWindow.classList.remove('drop-active');
          const file = e.dataTransfer?.files?.[0];
          if (file) void loadRadeCq(file);
        });
      }
    }
    $('#cqRefresh')?.addEventListener('click', () => refreshCqFiles());
    $('#cqLocalFile')?.addEventListener('click', () => $('#radeCqFile')?.click());
    $('#cqRecordCq')?.addEventListener('click', () => {
      if (state.cqRec.phase === 'recording') stopCqRecording();
      else if (state.cqRec.phase === 'idle') void startCqRecording();
    });
    $('#cqLoadedPlay')?.addEventListener('click', () => playLoadedCq());
    $('#cqLoadedClear')?.addEventListener('click', () => clearRadeCq());
    $('#radeMonitor')?.addEventListener('click', () => setRadeMonitor(!state.rade.monitor));
    let msgTimer = null;
    $('#radeMessage')?.addEventListener('input', (e) => {
      setRadeMessage(e.target.value);
      if (msgTimer) clearTimeout(msgTimer);
      msgTimer = setTimeout(() => {
        api('/api/rade/message', { message: state.rade.message }).catch(() => {});
        if (state.rade.enabled) radeReporterCall('/api/reporter/message', { message: state.rade.message });
      }, 400);
    });
    $('#radeMessageClear')?.addEventListener('click', () => {
      if (msgTimer) clearTimeout(msgTimer);
      setRadeMessage('');
      api('/api/rade/message', { message: '' }).catch(() => {});
      $('#radeMessage')?.focus();
      if (state.rade.enabled) radeReporterCall('/api/reporter/message', { message: '' });
      toast('Message FreeDV effacé', 'info', 1600);
    });
    updateRadeTxUi();
  }

  // ------------------------------------------------------- FreeDV Reporter
  function reporterSnr(st) {
    const v = st.heardSnr ?? st.snr;
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  const REPORTER_CONTINENT_KEY = 'shackcore.reporter.continent';

  function reporterContinentStorageKey() {
    return state.rade.version === 'v2' ? `${REPORTER_CONTINENT_KEY}.v2` : REPORTER_CONTINENT_KEY;
  }

  function restoreReporterContinent() {
    const sel = $('#reporterContinent');
    if (!sel) return;
    let raw = null;
    try { raw = localStorage.getItem(reporterContinentStorageKey()); } catch (_) {}
    // En RADEV2, l'Europe est le filtre par défaut tant que l'opérateur
    // n'a pas mémorisé un autre choix.
    // L'Europe est le continent par défaut des deux modes RADE ; un choix
    // mémorisé, y compris « TOUS » (chaîne vide), reste prioritaire.
    let value = raw === null ? 'Europe' : raw;
    if (![...sel.options].some((o) => o.value === value)) value = 'Europe';
    sel.value = value;
  }

  function saveReporterContinent() {
    const sel = $('#reporterContinent');
    if (!sel) return;
    try { localStorage.setItem(reporterContinentStorageKey(), sel.value || ''); } catch (_) {}
  }

  function renderReporter() {
    const box = $('#reporterRows');
    if (!box) return;
    const continent = $('#reporterContinent')?.value || '';
    const all = state.reporter.stations || [];
    const rows = (continent ? all.filter((st) => st.continent === continent) : all).slice();
    // Sans filtre, on privilégie les stations en cours de communication :
    // TX d'abord, puis celles qui sont en QSO (indicatif reçu connu).
    rows.sort((a, b) => {
      const rank = (s) => s.status === 'TX' ? 0 : s.rxCallsign ? 1 : 2;
      const dr = rank(a) - rank(b);
      if (dr) return dr;
      const sa = reporterSnr(a), sb = reporterSnr(b);
      return (sb ?? -999) - (sa ?? -999) || String(a.callsign || '').localeCompare(String(b.callsign || ''));
    });
    setText('reporterCount', String(rows.length));
    setText('reporterConnected', state.reporter.connected ? 'EN LIGNE' : 'HORS LIGNE');
    setText('reporterStatus', state.reporter.error
      ? state.reporter.error
      : state.reporter.connected ? `Live · ${all.length} station(s), ${rows.length} affichée(s)` : 'Connexion à qso.freedv.org…');
    box.textContent = '';
    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td'); td.colSpan = 11; td.className = 'reporter-empty';
      td.textContent = all.length ? 'Aucune station compatible avec ce seuil.' : 'Aucune station reçue.';
      tr.appendChild(td); box.appendChild(tr); return;
    }
    const now = Date.now();
    for (const st of rows) {
      const tr = document.createElement('tr');
      const cells = [];
      const call = document.createElement('td');
      call.className = 'rep-call' + (st.freqMHz ? ' reporter-target' : '');
      call.textContent = st.callsign || '—';
      if (st.freqMHz) {
        call.dataset.freq = String(st.freqMHz);
        call.dataset.call = st.callsign || '';
        call.dataset.reporterMode = String(st.mode || '').toUpperCase();
        call.title = 'Aller à ' + st.callsign + ' · ' + Number(st.freqMHz).toFixed(4) + ' MHz' + (st.mode ? ' · ' + st.mode : '');
      }
      cells.push(call);
      const grid = document.createElement('td'); grid.textContent = st.grid || '—'; grid.title = st.continent || ''; cells.push(grid);
      const mhz = document.createElement('td'); mhz.textContent = st.freqMHz ? Number(st.freqMHz).toFixed(4) : '—'; cells.push(mhz);
      const mode = document.createElement('td'); mode.textContent = st.mode || '—'; cells.push(mode);
      const status = document.createElement('td'); status.className = st.status === 'TX' ? 'rep-tx' : ''; status.textContent = st.status || '—'; cells.push(status);
      const snr = document.createElement('td'); snr.className = 'rep-snr';
      const sv = reporterSnr(st);
      snr.textContent = sv === null ? '—' : `${sv >= 0 ? '+' : ''}${sv} dB`;
      cells.push(snr);
      const rx = document.createElement('td'); rx.textContent = st.rxCallsign || st.heardBy || '—'; cells.push(rx);
      const msg = document.createElement('td'); msg.textContent = st.message || ''; msg.title = st.message || ''; cells.push(msg);
      const version = document.createElement('td'); version.className = 'rep-version'; version.textContent = st.version || '—'; version.title = st.version || ''; cells.push(version);
      const upd = document.createElement('td');
      const age = st.lastUpdate ? Math.max(0, Math.round((now - st.lastUpdate) / 1000)) : null;
      upd.textContent = age === null ? '—' : age < 60 ? `${age} s` : `${Math.round(age / 60)} min`;
      cells.push(upd);
      const qsoCell = document.createElement('td');
      if (st.callsign) {
        const qso = document.createElement('button');
        qso.type = 'button';
        qso.className = 'cw-mini reporter-qso';
        qso.textContent = 'LOG';
        qso.dataset.call = st.callsign;
        qso.dataset.grid = st.grid || '';
        qso.dataset.freq = st.freqMHz ? String(st.freqMHz) : '';
        qso.title = `Ouvrir le LOG pour ${st.callsign}`;
        qsoCell.appendChild(qso);
      }
      cells.push(qsoCell);
      tr.append(...cells); box.appendChild(tr);
    }
  }

  async function refreshReporter() {
    if (!state.reporter.open) return;
    try {
      const data = await api('/api/reporter/stations');
      state.reporter.stations = Array.isArray(data.stations) ? data.stations : [];
      state.reporter.connected = !!data.connected;
      state.reporter.error = data.error || '';
      state.reporter.updatedAt = data.updatedAt || Date.now();
      renderReporter();
    } catch (err) {
      state.reporter.connected = false;
      state.reporter.error = err.message || String(err);
      renderReporter();
    }
  }

  async function openReporterWindow() {
    if (state.reporter.open) { closeReporterWindow(); return; }
    const overlay = $('#reporterOverlay');
    if (!overlay) return;
    state.reporter.open = true;
    state.reporter.error = '';
    restoreReporterContinent();
    overlay.hidden = false;
    raiseFloatingWindow(overlay.querySelector('.floating-window'));
    renderReporter();
    try { await api('/api/reporter/start', {}); } catch (err) { state.reporter.error = err.message || String(err); }
    await refreshReporter();
    if (state.reporter.timer) clearInterval(state.reporter.timer);
    state.reporter.timer = setInterval(refreshReporter, 1500);
  }

  async function closeReporterWindow() {
    if (!state.reporter.open) return;
    state.reporter.open = false;
    if (state.reporter.timer) { clearInterval(state.reporter.timer); state.reporter.timer = null; }
    const overlay = $('#reporterOverlay'); if (overlay) overlay.hidden = true;
    document.body.classList.remove('cw-open');
    try { await api('/api/reporter/stop', {}); } catch (_) {}
  }

  async function gotoReporterStation(cell) {
    const mhz = Number(cell?.dataset?.freq);
    const call = String(cell?.dataset?.call || '');
    if (!(mhz > 0)) { toast('Cette station n’a pas de fréquence connue.', 'warn'); return; }
    const hz = Math.round(mhz * 1e6);
    const reporterMode = String(cell?.dataset?.reporterMode || '').toUpperCase();
    const wantedVersion = reporterMode === 'RADEV2' ? 'v2' : reporterMode === 'RADEV1' ? 'v1' : state.rade.version;
    const band = currentBandName({ radio: { freq: hz } });
    // Retour sur la page RADE, pas sur l'écran principal.
    if (state.reporter.open) closeReporterWindow();
    if (!state.rade.open || state.rade.version !== wantedVersion) {
      // Ouvre RADE, ou bascule V1/V2 si l'indicatif cliqué utilise l'autre
      // version, en conservant la fréquence et la bande de la station.
      await openRadeWindow(wantedVersion, { band, freq: hz });
    } else {
      await tuneRadeFrequency(hz, band, true);
    }
    state.rade.sync = false;
    updateRadeTxUi();
    toast(`${call || 'Station'} · ${Number(mhz).toFixed(4)} MHz sur ${wantedVersion === 'v2' ? 'RADEv2' : 'RADEv1'}`, 'info', 2800);
  }

  function openReporterQso(button) {
    const freq = Number(button?.dataset?.freq) || 0;
    const hz = freq ? Math.round(freq * 1e6) : Number(state.snapshot?.radio?.freq) || 0;
    const call = String(button?.dataset?.call || '').toUpperCase();
    if (!call) return;
    void openLogWindow({
      call,
      grid: String(button?.dataset?.grid || '').toUpperCase(),
      freq: freq || null,
      band: hz ? bandForFrequency(hz) : '',
      mode: state.rade.version === 'v2' ? 'RADEv2' : 'RADEv1',
      rstSent: '59',
      rstRcvd: '59',
    });
  }

  function bindReporterWindow() {
    const overlay = $('#reporterOverlay');
    if (!overlay) return;
    $('#reporterClose')?.addEventListener('click', () => closeReporterWindow());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeReporterWindow(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.reporter.open) closeReporterWindow(); });
    $('#reporterContinent')?.addEventListener('change', () => {
      saveReporterContinent();
      renderReporter();
    });
    $('#reporterRefresh')?.addEventListener('click', refreshReporter);
    $('#reporterRows')?.addEventListener('click', (e) => {
      const qso = e.target.closest('.reporter-qso');
      if (qso) { e.stopPropagation(); openReporterQso(qso); return; }
      const cell = e.target.closest('.reporter-target');
      if (cell) gotoReporterStation(cell);
    });
    $('#radeReporter')?.addEventListener('click', () => openReporterWindow());
  }

  function resizeSstvSpectrum() {
    if (!state.sstv.open) return;
    const canvas = $('#sstvSpectrum');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.sstv.spectrumW = rect.width;
    state.sstv.spectrumH = rect.height;
    state.sstv.lastSpectrum = 0;
  }

  function drawSstvSpectrum(ts) {
    return drawSharedScope($('#sstvSpectrum'), state.sstv, ts);
    if (ts - (state.sstv.lastSpectrum || 0) < 90) return;
    state.sstv.lastSpectrum = ts;
    const canvas = $('#sstvSpectrum');
    const S = state.snapshot;
    if (!canvas || !S) return;
    const W = state.sstv.spectrumW || canvas.clientWidth;
    const H = state.sstv.spectrumH || canvas.clientHeight;
    if (!W || !H) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#02070a'; ctx.fillRect(0, 0, W, H);
    const center = Number(S.scope?.center || S.radio.freq);
    const span = Number(S.scope?.span || 50000);
    const bins = S.scope?.bins;
    const trueData = !!S.scope?.trueData && Array.isArray(bins) && bins.length > 8;
    const min = Number(S.scope?.minStrength ?? -80);
    const max = Number(S.scope?.maxStrength ?? 0);
    const axisH = 18, plotBottom = Math.max(24, H - axisH);
    ctx.strokeStyle = 'rgba(45, 130, 145, .18)'; ctx.lineWidth = 1;
    ctx.font = '7px "DejaVu Sans Mono", monospace'; ctx.textBaseline = 'bottom';
    for (let i = 0; i <= 5; i++) {
      const x = (i / 5) * W;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, plotBottom); ctx.stroke();
      const hz = center - span / 2 + (span * i) / 5;
      ctx.fillStyle = '#ffb03a'; ctx.textAlign = i === 0 ? 'left' : i === 5 ? 'right' : 'center';
      ctx.fillText(fmtHz(hz), Math.max(3, Math.min(W - 3, x)), H - 4);
    }
    if (!trueData) {
      ctx.fillStyle = '#42636c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '12px "Barlow Condensed", sans-serif';
      ctx.fillText('SPECTRE RF INDISPONIBLE', W / 2, plotBottom / 2);
      return;
    }
    const yFor = (v) => plotBottom * (1 - clamp((v - min) / Math.max(1e-6, max - min), 0, 1));
    ctx.beginPath(); ctx.moveTo(0, plotBottom);
    bins.forEach((v, i) => ctx.lineTo((i / (bins.length - 1)) * W, yFor(v)));
    ctx.lineTo(W, plotBottom); ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(90, 230, 255, .55)'); grad.addColorStop(.7, 'rgba(25, 120, 150, .18)'); grad.addColorStop(1, 'rgba(4, 20, 26, .02)');
    ctx.fillStyle = grad; ctx.fill();
    ctx.beginPath(); bins.forEach((v, i) => { const x = (i / (bins.length - 1)) * W; const y = yFor(v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.strokeStyle = '#63e7ff'; ctx.lineWidth = 1.2;
    ctx.shadowColor = 'rgba(70,220,255,.45)'; ctx.shadowBlur = 6; ctx.stroke(); ctx.shadowBlur = 0;
    const marker = ((Number(S.radio.freq) - center) / span + .5) * W;
    if (marker >= 0 && marker <= W) {
      ctx.strokeStyle = 'rgba(255,176,58,.8)'; ctx.beginPath(); ctx.moveTo(marker, 0); ctx.lineTo(marker, plotBottom); ctx.stroke();
    }
    ctx.fillStyle = '#8fb9c2'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(`${Math.round(max)} dB`, 4, 4); ctx.fillText(`${Math.round(min)} dB`, 4, plotBottom - 10);
  }

  // --------------------------------------------------------------------- RTTY
  function rttyCallingForBand(band) {
    const table = stationCallingRegion() === 'US' ? RTTY_CALLING_US : RTTY_CALLING_EU;
    return table[band] || table['20m'];
  }

  function rttySidebandForFreq(hz) {
    const f = Number(hz) || 0;
    // 60 m est une exception RTTY : USB, comme la convention internationale
    // et la règle FCC sur cette bande.
    if (f >= 5_351_500 && f <= 5_406_500) return 'USB';
    if (window.RttyCodec?.sidebandForFreq) return window.RttyCodec.sidebandForFreq(f);
    return f < 10_000_000 ? 'LSB' : 'USB';
  }

  async function applyRttyFilterWidth(value = state.rtty.filter || RTTY_DEFAULT_FILTER) {
    const n = clamp(Math.trunc(Number(value)) || 1, 1, 3);
    state.rtty.filter = n;
    state.rtty.needsFilter = false;
    await cmd('setFilter', { value: n }, { silent: true });
    await cmd('setWidth', { value: rttyFilterWidth(n) }, { silent: true });
  }

  function rttyAltProfileFor(profile) {
    return String(profile || '').toLowerCase() === 'selective' ? 'flat' : 'selective';
  }

  function rttyProfileLabel(profile) {
    return window.RttyCodec?.RTTY_PROFILES?.[profile]?.label || String(profile || '').toUpperCase() || 'AUTO';
  }

  function updateRttyProfileUi() {
    const select = $('#rttyProfile');
    if (select) select.value = state.rtty.profile || 'auto';
    const deep = rttyDeepAvailable();
    setText('rttyProfileHint', `SECOURS ${rttyProfileLabel(rttyAltProfileFor(state.rtty.profile))} · ${deep ? 'DEEPRTTY' : 'CLASSIQUE'}`);
    const hint = $('#rttyProfileHint');
    if (hint) hint.title = deep
      ? 'DeepRTTY actif en 45,45 Bd / 170 Hz'
      : 'DeepRTTY réservé au 45,45 Bd / 170 Hz : décodeur classique actif';
  }

  function updateRttyAltDisplay(text, profile = rttyAltProfileFor(state.rtty.profile)) {
    const wrap = $('#rttyAltWrap');
    const el = $('#rttyAltDecoded');
    const label = $('#rttyAltProfile');
    if (label) label.textContent = rttyProfileLabel(profile);
    if (el) {
      el.textContent = text || '';
      el.scrollTop = el.scrollHeight;
    }
    if (wrap) wrap.hidden = !text;
  }

  function rttyCallBeep() {
    try {
      const ctx = state.audio.ctx;
      if (!ctx) return;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch (_) {}
  }

  function updateRttyCallDisplay(text) {
    const previous = state.rtty.lastCall;
    const call = guessCallFromText(text);
    const button = $('#rttyCall');
    state.rtty.lastCall = call;
    if (call && call !== previous && state.rtty.alert && state.rtty.open
        && Date.now() - (state.rtty.lastAlertAt || 0) > 10000) {
      state.rtty.lastAlertAt = Date.now();
      toast(`RTTY · indicatif ${call}`, 'info', 2400);
      rttyCallBeep();
      if (button) {
        button.classList.add('alert');
        setTimeout(() => button.classList.remove('alert'), 1800);
      }
    }
    if (!button) return;
    button.textContent = call ? `CALL ${call}` : 'CALL —';
    button.classList.toggle('has-call', !!call);
    button.title = call ? `Ouvrir le LOG avec ${call}` : 'Ouvrir le LOG RTTY';
  }

  const BAND_LIMITS = {
    '160m': [1_800_000, 2_000_000], '80m': [3_500_000, 4_000_000],
    '60m': [5_351_500, 5_366_500], '40m': [7_000_000, 7_300_000],
    '30m': [10_100_000, 10_150_000], '20m': [14_000_000, 14_350_000],
    '17m': [18_068_000, 18_168_000], '15m': [21_000_000, 21_450_000],
    '12m': [24_890_000, 24_990_000], '10m': [28_000_000, 29_700_000],
    '6m': [50_000_000, 54_000_000],
  };

  function bandForFrequency(hz) {
    const f = Number(hz) || 0;
    for (const [name, [lo, hi]] of Object.entries(BAND_LIMITS)) {
      if (f >= lo && f <= hi) return name;
    }
    // Hors bande : bande dont le centre est le plus proche.
    let best = '20m', dist = Infinity;
    for (const [name, [lo, hi]] of Object.entries(BAND_LIMITS)) {
      const d = Math.abs(f - (lo + hi) / 2);
      if (d < dist) { dist = d; best = name; }
    }
    return best;
  }

  function amateurBandForFrequency(hz) {
    const f = Number(hz) || 0;
    for (const [name, [lo, hi]] of Object.entries(BAND_LIMITS)) {
      if (f >= lo && f <= hi) return name;
    }
    return '';
  }

  function currentBandName(S = state.snapshot) {
    if (S?.radio?.band) return S.radio.band;
    return bandForFrequency(Number(S?.radio?.freq) || 0);
  }

  function cycleMainBandName(dir = 1) {
    const names = BANDS.map((b) => b[0]);
    const idx = names.indexOf(currentBandName(state.snapshot));
    return names[(Math.max(0, idx) + dir + names.length) % names.length];
  }

  function switchOpenModeBand(bandName) {
    if (state.rade.open && RADE_BANDS[bandName]) {
      void tuneRadeFrequency(radeCallingForBand(bandName), bandName);
      return true;
    }
    if (state.js8.open) {
      const width = Number(state.snapshot?.radio?.width) || 3000;
      void cmd('setMode', { value: modeForAudioData('JS8', 'USB'), width }, { silent: true });
      void cmd('setFreq', { value: js8CallingForBand(bandName), autoSideband: false }, { silent: true });
      return true;
    }
    return false;
  }

  // Les préférences d'affichage RTTY du SWL ne doivent pas écraser celles du
  // propriétaire, comme pour le profil audio.
  const RTTY_PREF_KEYS = {
    rttyBaud: 'shackcore.rttyBaud',
    rttyShift: 'shackcore.rttyShift',
    rttyCenter: 'shackcore.rttyCenter',
    rttyProfile: 'shackcore.rttyProfile',
    rttyCallAlert: 'shackcore.rttyCallAlert',
  };
  function rttyPrefKey(name) {
    return state.auth?.role === 'guest' ? `shackcore.guest.${name}` : (RTTY_PREF_KEYS[name] || `shackcore.${name}`);
  }

  function normalizeRttyBaud(value) {
    if (window.RttyCodec?.normalizeBaud) return window.RttyCodec.normalizeBaud(value);
    const n = Number(value);
    return RTTY_BAUD_RATES.find((v) => Math.abs(v - n) < 0.01) || RTTY_DEFAULT_BAUD;
  }

  function normalizeRttyShift(value) {
    if (window.RttyCodec?.normalizeShift) return window.RttyCodec.normalizeShift(value);
    const n = Number(value);
    return RTTY_SHIFT_HZ.find((v) => Math.abs(v - n) < 0.5) || RTTY_DEFAULT_SHIFT_HZ;
  }

  function rttyMarkHz() {
    return state.rtty.centerHz + Number(state.rtty.shiftHz) / 2;
  }

  function rttySpaceHz() {
    return state.rtty.centerHz - Number(state.rtty.shiftHz) / 2;
  }

  function rttyFilterWidth(value = state.rtty.filter) {
    const n = clamp(Math.trunc(Number(value)) || 1, 1, 3);
    const base = RTTY_FILTER_WIDTHS[n - 1] || RTTY_FILTER_WIDTHS[0];
    if (n !== 1) return base;
    const baud = normalizeRttyBaud(state.rtty.baud);
    const shift = normalizeRttyShift(state.rtty.shiftHz);
    // Le filtre le plus large doit contenir les deux tons et la modulation.
    return Math.max(base, Math.ceil(shift + Math.max(200, baud * 2)));
  }

  function rttyDeepAvailable() {
    return Math.abs(normalizeRttyBaud(state.rtty.baud) - 45.45) < 0.01
      && Math.abs(normalizeRttyShift(state.rtty.shiftHz) - 170) < 0.5;
  }

  function updateRttyRateUi() {
    const baud = normalizeRttyBaud(state.rtty.baud);
    const shift = normalizeRttyShift(state.rtty.shiftHz);
    state.rtty.baud = baud;
    state.rtty.shiftHz = shift;
    const baudSel = $('#rttyBaudSelect');
    if (baudSel) baudSel.value = String(baud);
    const shiftSel = $('#rttyShiftSelect');
    if (shiftSel) shiftSel.value = String(shift);
    setText('rttyBaud', `${baud} Bd · ${shift} Hz`);
    setText('rttyTuneTarget', `CIBLE ${Math.round(state.rtty.centerHz)} Hz`);
    const mark = Math.round(rttyMarkHz());
    const space = Math.round(rttySpaceHz());
    const footer = $('#rttyFooterAfsk');
    if (footer) footer.textContent = `AFSK ${mark}/${space} Hz · LSB < 10 MHz · USB ≥ 10 MHz`;
    $$('#rttyFilter button').forEach((b) => {
      const n = Number(b.dataset.rttyFilter) || 1;
      const width = rttyFilterWidth(n);
      b.title = n === 1
        ? `Filtre ${width} Hz, adapté au ${baud} Bd / ${shift} Hz`
        : `Filtre ${width} Hz`;
    });
  }

  function applyRttyRate() {
    const baud = normalizeRttyBaud(state.rtty.baud);
    const shift = normalizeRttyShift(state.rtty.shiftHz);
    state.rtty.decoder?.setBaud?.(baud);
    state.rtty.altDecoder?.setBaud?.(baud);
    state.rtty.decoder?.setTones?.(rttyMarkHz(), rttySpaceHz());
    state.rtty.altDecoder?.setTones?.(rttyMarkHz(), rttySpaceHz());
    if (state.rtty.serverRx) {
      api('/api/rtty/rx/rate', { baud, shiftHz: shift }).catch(() => {});
    }
    if (rttyDeepAvailable()) {
      if (state.rtty.deepWorker) configureDeepRtty();
      else if (state.rtty.open) startDeepRtty();
    } else {
      stopDeepRtty();
    }
    // Le changement de vitesse/shift repart sur un texte propre.
    const main = $('#rttyDecoded'); if (main) main.textContent = '';
    const alt = $('#rttyAltDecoded'); if (alt) alt.textContent = '';
    state.rtty.serverText = '';
    state.rtty.altText = '';
    state.rtty.rxEpoch = (state.rtty.rxEpoch || 0) + 1;
    updateRttyAltDisplay('');
    updateRttyCallDisplay('');
    updateRttyRateUi();
    updateRttyProfileUi();
  }

  function setRttyBaud(value) {
    const baud = normalizeRttyBaud(value);
    if (baud === state.rtty.baud) return;
    state.rtty.baud = baud;
    try { localStorage.setItem(rttyPrefKey('rttyBaud'), String(baud)); } catch (_) {}
    stopRttyAuto();
    applyRttyRate();
    if (state.rtty.open) void applyRttyFilterWidth(state.rtty.filter);
    updateRttyComposer();
    setText('rttyTxStatus', `RTTY ${baud} Bd · shift ${state.rtty.shiftHz} Hz`);
  }

  function setRttyShift(value) {
    const shift = normalizeRttyShift(value);
    if (shift === state.rtty.shiftHz) return;
    state.rtty.shiftHz = shift;
    try { localStorage.setItem(rttyPrefKey('rttyShift'), String(shift)); } catch (_) {}
    stopRttyAuto();
    applyRttyRate();
    if (state.rtty.open) void applyRttyFilterWidth(state.rtty.filter);
    setText('rttyTxStatus', `RTTY ${state.rtty.baud} Bd · shift ${shift} Hz`);
  }

  function bindRttyWindow() {
    bindModeSpectrumWheel('rttySpectrum');
    bindModeSpectrumDrag('rttySpectrum');
    bindModeFrequencyWheel('rttyFreq');
    const overlay = $('#rttyOverlay');
    if (!overlay) return;
    $('#rttyClose')?.addEventListener('click', () => closeRttyWindow());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeRttyWindow(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.rtty.open) closeRttyWindow();
    });
    $('#rttyClear')?.addEventListener('click', () => void clearRttyDecoded());
    $('#rttyCopy')?.addEventListener('click', async () => {
      const text = $('#rttyDecoded')?.textContent || '';
      if (!text) return;
      try { await navigator.clipboard.writeText(text); toast('Décodage RTTY copié', 'info', 1200); }
      catch (_) { toast('Copie du texte impossible', 'warn', 2200); }
    });
    $('#rttyMessage')?.addEventListener('input', updateRttyComposer);
    $$('#rttyFilter button').forEach((b) => b.addEventListener('click', () => setRttyFilter(Number(b.dataset.rttyFilter))));
    $('#rttyAuto')?.addEventListener('click', toggleRttyAuto);
    $('#rttyAfc')?.addEventListener('click', toggleRttyAfc);
    $('#rttyProfile')?.addEventListener('change', (e) => setRttyProfile(e.target.value));
    $('#rttyBaudSelect')?.addEventListener('change', (e) => setRttyBaud(e.target.value));
    $('#rttyShiftSelect')?.addEventListener('change', (e) => setRttyShift(e.target.value));
    $('#rttyAltCopy')?.addEventListener('click', async () => {
      const text = $('#rttyAltDecoded')?.textContent || '';
      if (!text) return;
      try { await navigator.clipboard.writeText(text); toast('Décodage RTTY de secours copié', 'info', 1400); }
      catch (_) { toast('Copie du texte impossible', 'warn', 2200); }
    });
    try {
      const savedProfile = localStorage.getItem(rttyPrefKey('rttyProfile'));
      if (savedProfile) state.rtty.profile = window.RttyCodec?.normalizeProfile?.(savedProfile) || state.rtty.profile;
      state.rtty.alert = localStorage.getItem(rttyPrefKey('rttyCallAlert')) === '1';
      const savedBaud = localStorage.getItem(rttyPrefKey('rttyBaud'));
      if (savedBaud !== null) state.rtty.baud = normalizeRttyBaud(savedBaud);
      const savedShift = localStorage.getItem(rttyPrefKey('rttyShift'));
      if (savedShift !== null) state.rtty.shiftHz = normalizeRttyShift(savedShift);
    } catch (_) {}
    const alertBox = $('#rttyCallAlert');
    if (alertBox) {
      alertBox.checked = !!state.rtty.alert;
      alertBox.addEventListener('change', () => {
        state.rtty.alert = !!alertBox.checked;
        try { localStorage.setItem(rttyPrefKey('rttyCallAlert'), state.rtty.alert ? '1' : '0'); } catch (_) {}
      });
    }
    updateRttyProfileUi();
    updateRttyRateUi();
    $('#rttySideband')?.addEventListener('change', (e) => setRttySideband(e.target.value));
    $('#rttyReverse')?.addEventListener('change', (e) => setRttyReverse(e.target.checked));
    $('#rttyCenter')?.addEventListener('change', (e) => setRttyCenter(Number(e.target.value)));
    $('#rttyAutoCenter')?.addEventListener('click', () => void autoDetectRttyCenter());
    $('#rttySend')?.addEventListener('click', () => sendRttyMessage());
    $('#rttyDiddle')?.addEventListener('click', () => sendRttyDiddle());
    $('#rttyStop')?.addEventListener('click', () => stopRttyTx());
    $('#rttySpectrum')?.addEventListener('click', (e) => {
      const S = state.snapshot;
      if (!S || !state.rtty.open) return;
      lockAutoFine(S);
      const rect = e.currentTarget.getBoundingClientRect();
      const center = Number(S.scope?.center || S.radio.freq);
      const span = Number(S.scope?.span || 50000);
      const hz = roundTuneHz(center - span / 2 + ((e.clientX - rect.left) / rect.width) * span, S);
      cmd('setFreq', { value: Math.max(30_000, hz) });
    });
    window.addEventListener('resize', resizeRttySpectrum);
    updateRttyComposer();
  }

  function ensureRttyDecoder() {
    if (!window.RttyCodec) return null;
    const sr = Number(state.audio.ctx?.sampleRate) || 48000;
    if (state.rtty.decoder && state.rtty.decoder.sampleRate === sr) {
      state.rtty.decoder.setProfile?.(state.rtty.profile || 'auto');
      state.rtty.decoder.setBaud?.(state.rtty.baud);
      state.rtty.decoder.setTones?.(rttyMarkHz(), rttySpaceHz());
      state.rtty.altDecoder?.setProfile?.(rttyAltProfileFor(state.rtty.profile));
      state.rtty.altDecoder?.setBaud?.(state.rtty.baud);
      state.rtty.altDecoder?.setTones?.(rttyMarkHz(), rttySpaceHz());
      return state.rtty.decoder;
    }
    state.rtty.decoder = new window.RttyCodec.RttyDecoder({
      sampleRate: sr,
      baud: state.rtty.baud,
      markHz: rttyMarkHz(),
      spaceHz: rttySpaceHz(),
      reverse: state.rtty.reverse,
      profile: state.rtty.profile || 'auto',
      onChar: (ch) => {
        if (state.rtty.useDeep) return;
        if (ch === '\r') return;
        rttyAppend(ch === '\n' ? '\n' : ch);
      },
      onTune: (t) => { state.rtty.lastTune = t; state.rtty.tuneAt = performance.now(); updateRttyTune(t); },
      onStatus: (st) => {
        if (!state.rtty.open) return;
        setText('rttyLine', st.line || 'MARK');
        setText('rttyOffset', `${Math.round(st.offsetHz || 0)} Hz`);
        const lineEl = $('#rttyLine');
        if (lineEl) lineEl.classList.toggle('active', !!st.signal);
      },
    });
    state.rtty.altDecoder = new window.RttyCodec.RttyDecoder({
      sampleRate: sr,
      baud: state.rtty.baud,
      markHz: rttyMarkHz(),
      spaceHz: rttySpaceHz(),
      reverse: state.rtty.reverse,
      profile: rttyAltProfileFor(state.rtty.profile),
      onChar: (ch) => {
        if (ch === '\r') return;
        state.rtty.altText = (state.rtty.altText + ch).slice(-6000);
        updateRttyAltDisplay(state.rtty.altText, rttyAltProfileFor(state.rtty.profile));
      },
    });
    return state.rtty.decoder;
  }

  function rttyAppend(text) {
    const el = $('#rttyDecoded');
    if (!el || !text) return;
    let value = el.textContent + text;
    if (value.length > 6000) value = value.slice(value.length - 6000);
    el.textContent = value;
    el.scrollTop = el.scrollHeight;
    updateRttyCallDisplay(value);
  }

  async function stopRttyServerRx() {
    if (state.rtty.serverTimer) { clearInterval(state.rtty.serverTimer); state.rtty.serverTimer = null; }
    state.rtty.serverRx = false;
    state.rtty.serverText = '';
    await api('/api/rtty/rx/stop', {}).catch(() => {});
  }

  async function pollRttyServerRx() {
    if (!state.rtty.open) return;
    const epoch = state.rtty.rxEpoch || 0;
    try {
      const data = await api('/api/rtty/rx/status');
      if (epoch !== (state.rtty.rxEpoch || 0)) return;
      const rx = data?.rtty;
      if (!rx) return;
      if (rx.inputError) {
        state.rtty.serverRx = false;
        setText('rttyAudioState', 'AUDIO RX SERVEUR INDISPONIBLE');
        return;
      }
      if (typeof rx.text === 'string' && rx.text !== state.rtty.serverText) {
        state.rtty.serverText = rx.text;
        const el = $('#rttyDecoded');
        if (el) { el.textContent = rx.text; el.scrollTop = el.scrollHeight; }
        updateRttyCallDisplay(rx.text);
      }
      updateRttyAltDisplay(rx.altText || '', rx.altProfile || rttyAltProfileFor(state.rtty.profile));
      if (rx.tune) {
        state.rtty.lastTune = rx.tune;
        state.rtty.tuneAt = performance.now();
        updateRttyTune(rx.tune);
      }
      setText('rttyLine', rx.line || 'MARK');
      setText('rttyOffset', `${Math.round(rx.offsetHz || 0)} Hz`);
      if (rx.running) setText('rttyAudioState', 'AUDIO RX SERVEUR ACTIF');
    } catch (err) {
      console.debug('[RTTY serveur]', err.message);
    }
  }

  async function startRttyServerRx() {
    state.rtty.serverRx = true;
    state.rtty.serverText = '';
    try {
      const data = await api('/api/rtty/rx/start', { reverse: !!state.rtty.reverse, centerHz: state.rtty.centerHz, profile: state.rtty.profile || 'auto', baud: state.rtty.baud, shiftHz: state.rtty.shiftHz });
      if (data?.rtty?.error) {
        state.rtty.serverRx = false;
        setText('rttyAudioState', 'RTTY RX SERVEUR : ' + data.rtty.error);
        return;
      }
      if (state.rtty.serverTimer) clearInterval(state.rtty.serverTimer);
      state.rtty.serverTimer = setInterval(pollRttyServerRx, 700);
      void pollRttyServerRx();
    } catch (err) {
      state.rtty.serverRx = false;
      setText('rttyAudioState', 'RTTY RX SERVEUR : ' + err.message);
    }
  }

  async function clearRttyDecoded() {
    const el = $('#rttyDecoded'); if (el) el.textContent = '';
    const alt = $('#rttyAltDecoded'); if (alt) alt.textContent = '';
    state.rtty.rxEpoch = (state.rtty.rxEpoch || 0) + 1;
    state.rtty.serverText = '';
    state.rtty.altText = '';
    updateRttyCallDisplay('');
    updateRttyAltDisplay('', rttyAltProfileFor(state.rtty.profile));
    state.rtty.decoder?.reset();
    state.rtty.altDecoder?.reset();
    stopDeepRtty();
    await stopRttyServerRx();
    if (!state.rtty.open) return;
    await startRttyServerRx();
    if (state.rtty.open) startDeepRtty();
  }

  async function openRttyWindow() {
    if (state.rtty.open) { closeRttyWindow(); return; }
    if (state.cw.open) closeCwWindow({ restore: false });
    if (state.sstv.open) closeSstvWindow({ restore: false });
    if (state.js8.open) closeJs8Window({ restore: false });
    if (state.rade.open) closeRadeWindow({ restore: false });
    const S = state.snapshot;
    if (!S) return;
    stopRttyAuto();
    state.rtty.returnCtx = captureVoiceContext(S);
    state.rtty.open = true;
    state.rtty.error = '';
    const freqNow = Number(S.radio.freq) || 0;
    const amateurBand = amateurBandForFrequency(freqNow);
    const inBand = !!amateurBand;
    const call = inBand ? rttyCallingForBand(amateurBand) : 0;
    const targetFreq = inBand ? call : freqNow;
    state.rtty.band = amateurBand || 'GEN';
    state.rtty.openedAt = Date.now();
    state.rtty.sideband = rttySidebandForFreq(targetFreq);
    state.rtty.reverse = state.rtty.sideband === 'LSB';
    state.rtty.switchingUntil = Date.now() + 2500;
    const overlay = $('#rttyOverlay');
    if (!overlay) return;
    refreshModeCqMessages();
    overlay.hidden = true;
    enterModeIntegrated('rtty');
    const side = $('#rttySideband');
    if (side) side.value = state.rtty.sideband;
    const rev = $('#rttyReverse');
    if (rev) rev.checked = state.rtty.reverse;
    try {
      const savedCenter = Number(localStorage.getItem(rttyPrefKey('rttyCenter')));
      if (Number.isFinite(savedCenter) && savedCenter >= 300 && savedCenter <= 2800) state.rtty.centerHz = savedCenter;
    } catch (_) {}
    const center = $('#rttyCenter');
    if (center) center.value = String(state.rtty.centerHz);
    updateRttyRateUi();
    ensureRttyDecoder();
    state.rtty.decoder?.reset();
    state.rtty.altDecoder?.reset();
    state.rtty.altText = '';
    updateRttyAltDisplay('');
    void startRttyServerRx();
    startDeepRtty();
    refreshAudioTap();
    updateRttyMeta(S);
    updateRttyComposer();
    updateRttyTxUi();
    resizeRttySpectrum();
    await cmd('setMode', { value: modeForAudioData('RTTY', state.rtty.sideband) }, { silent: true });
    if (inBand) await cmd('setFreq', { value: call, autoSideband: false }, { silent: true });
    await applyRttyFilterWidth(RTTY_DEFAULT_FILTER);
    await applyModeProfile('RTTY');
    if (inBand) armModeOpenAlign('RTTY');
    updateRttyMeta();
    toast(inBand
      ? `RTTY ${modeForAudioData('RTTY', state.rtty.sideband)} — ${fmtMhz(call)} MHz`
      : `RTTY ${modeForAudioData('RTTY', state.rtty.sideband)} — ${fmtMhz(targetFreq)} MHz · fréquence conservée`,
    'info', 2600);
  }

  function closeRttyWindow(options = {}) {
    if (!state.rtty.open) return;
    const ctx = state.rtty.returnCtx;
    const restore = options.restore !== false;
    stopRttyAuto();
    stopRttyTx();
    void stopRttyServerRx();
    state.rtty.open = false;
    if (state.openAlign?.mode === 'RTTY') state.openAlign = null;
    const overlay = $('#rttyOverlay');
    if (overlay) overlay.hidden = true;
    leaveModeIntegrated('rtty');
    refreshAudioTap();
    state.rtty.decoder?.reset();
    state.rtty.altDecoder?.reset();
    state.rtty.altText = '';
    state.rtty.lastCall = '';
    updateRttyAltDisplay('');
    stopDeepRtty();
    state.rtty.returnCtx = null;
    restoreModeAfterVoice(restore, ctx);
  }

  function syncRttyWindow(S) {
    if (!state.rtty.open || !S) return;
    const mode = String(S.radio.mode || '').toUpperCase();
    const sideMode = sidebandOfMode(mode);
    // La page RTTY reste ouverte même si le CAT n'est pas encore revenu en
    // USB/LSB ou USB-D/LSB-D : l'opérateur peut ainsi la configurer sans
    // qu'elle se ferme.
    if (!sideMode) return;
    if (sideMode !== state.rtty.sideband && Date.now() >= (state.rtty.switchingUntil || 0)) {
      stopRttyAuto();
      state.rtty.sideband = sideMode;
      state.rtty.reverse = sideMode === 'LSB';
      const side = $('#rttySideband'); if (side) side.value = sideMode;
      const rev = $('#rttyReverse'); if (rev) rev.checked = state.rtty.reverse;
      state.rtty.decoder?.setReverse(state.rtty.reverse);
      state.rtty.altDecoder?.setReverse(state.rtty.reverse);
      if (state.rtty.serverRx) api('/api/rtty/rx/reverse', { reverse: state.rtty.reverse }).catch(() => {});
    }
    const band = amateurBandForFrequency(Number(S.radio.freq) || 0) || 'GEN';
    if (band !== state.rtty.band) state.rtty.band = band;
    if (S.radio.ptt && state.rtty.auto.active) stopRttyAuto('Pause pendant l’émission');
    updateRttyMeta(S);
    updateRttyTxUi();
  }

  function updateRttyMeta(S = state.snapshot) {
    if (!S) return;
    setText('rttyVfoLabel', 'VFO ' + (S.radio.vfo || 'A'));
    setText('rttyFreq', fmtHz(roundTuneHz(S.radio.freq, S)));
    setText('rttyScopeState', S.scope?.trueData ? (S.scope.stale ? 'SCOPE PÉRIMÉ' : 'SCOPE RF CI-V') : 'SCOPE INDISPONIBLE');
    setText('rttyAudioState', state.cw.audioError
      ? 'AUDIO RTTY INDISPONIBLE'
      : state.audio.active ? 'AUDIO RX ACTIF' : 'AUDIO RX INACTIF');
    setText('rttySidebandState', state.rtty.sideband);
    const band = amateurBandForFrequency(Number(S.radio.freq) || 0);
    setText('rttyCalling', band ? `APPEL ${fmtHz(rttyCallingForBand(band))}` : 'HORS BANDE');
    setText('rttyTxState', state.rtty.tx.active ? 'ÉMISSION' : 'PRÊT');
    $$('#rttyFilter button').forEach((b) => b.classList.toggle('active', Number(b.dataset.rttyFilter) === (state.rtty.filter || RTTY_DEFAULT_FILTER)));
  }

  function updateRttyComposer() {
    const msg = $('#rttyMessage');
    const text = msg?.value || '';
    setText('rttyCount', `${text.length}/300`);
    try {
      const codes = window.RttyCodec?.encodeBaudot(text.endsWith('\n') ? text : text + '\r\n').codes || [];
      const sec = (codes.length * 8 * 1.2 / (Number(state.rtty.baud) || RTTY_DEFAULT_BAUD)) + 0.26;
      setText('rttyEstimate', `≈ ${sec < 60 ? Math.ceil(sec) + ' s' : (sec / 60).toFixed(1) + ' min'}`);
    } catch (_) { setText('rttyEstimate', '≈ —'); }
    updateRttyTxUi();
  }

  function updateRttyTxUi() {
    const active = !!state.rtty.tx.active;
    const send = $('#rttySend');
    const stop = $('#rttyStop');
    if (send) { send.disabled = active || state.rtty.txPending; send.textContent = active ? 'ÉMISSION…' : 'ENVOYER'; }
    if (stop) stop.disabled = !active;
    setText('rttyTxState', active ? 'ÉMISSION' : 'PRÊT');
    let status = `Le CODEC USB de l’${selectedRigModel()} émet l’AFSK.`;
    if (active) status = 'Émission RTTY en cours — PTT actif.';
    if (state.rtty.error) status = state.rtty.error;
    setText('rttyTxStatus', status);
  }

  function setRttySideband(value) {
    stopRttyAuto();
    const sb = value === 'LSB' ? 'LSB' : 'USB';
    state.rtty.switchingUntil = Date.now() + 1500;
    state.rtty.sideband = sb;
    state.rtty.reverse = sb === 'LSB';
    const rev = $('#rttyReverse'); if (rev) rev.checked = state.rtty.reverse;
    state.rtty.decoder?.setReverse(state.rtty.reverse);
      state.rtty.altDecoder?.setReverse(state.rtty.reverse);
    if (state.rtty.serverRx) api('/api/rtty/rx/reverse', { reverse: state.rtty.reverse }).catch(() => {});
    configureDeepRtty();
    (async () => {
      await cmd('setMode', { value: modeForAudioData('RTTY', sb) }, { silent: true });
      await applyRttyFilterWidth(state.rtty.filter || RTTY_DEFAULT_FILTER);
    })();
    updateRttyMeta();
  }

  async function autoDetectRttyCenter() {
    const button = $('#rttyAutoCenter');
    if (button) { button.disabled = true; button.textContent = '…'; }
    try {
      const data = await api('/api/rtty/rx/auto-center', {});
      const result = data?.result;
      if (!result?.ok) {
        toast('AUTO CENTRE : ' + (result?.error || 'signal RTTY introuvable'), 'warn', 4500);
        setText('rttyTxStatus', 'AUTO CENTRE : ' + (result?.error || 'signal insuffisant'));
        return;
      }
      setRttyCenter(result.centerHz);
      toast(`Centre RTTY détecté : ${result.centerHz} Hz (mark ${result.markHz}, space ${result.spaceHz})`, 'info', 4500);
      setText('rttyTxStatus', `AUTO CENTRE · ${result.centerHz} Hz · mark ${result.markHz} · space ${result.spaceHz}`);
    } catch (err) {
      toast('AUTO CENTRE impossible : ' + err.message, 'error', 4500);
    } finally {
      if (button) { button.disabled = false; button.textContent = 'AUTO'; }
    }
  }

  function setRttyProfile(value) {
    const profile = window.RttyCodec?.normalizeProfile?.(value) || 'auto';
    if (profile === state.rtty.profile) return;
    state.rtty.profile = profile;
    try { localStorage.setItem(rttyPrefKey('rttyProfile'), profile); } catch (_) {}
    state.rtty.decoder?.setProfile?.(profile);
    state.rtty.altDecoder?.setProfile?.(rttyAltProfileFor(profile));
    state.rtty.altText = '';
    updateRttyAltDisplay('', rttyAltProfileFor(profile));
    if (state.rtty.serverRx) {
      api('/api/rtty/rx/profile', { profile }).catch((err) => toast('Profil RTTY : ' + err.message, 'error', 3000));
    }
    updateRttyProfileUi();
    setText('rttyTxStatus', `Profil RTTY ${rttyProfileLabel(profile)} · secours ${rttyProfileLabel(rttyAltProfileFor(profile))}`);
  }

  function setRttyCenter(value) {
    const hz = Math.max(300, Math.min(2800, Math.round((Number(value) || 800) / 10) * 10));
    state.rtty.centerHz = hz;
    try { localStorage.setItem(rttyPrefKey('rttyCenter'), String(hz)); } catch (_) {}
    const input = $('#rttyCenter');
    if (input) {
      if (![...input.options].some((o) => Number(o.value) === hz)) {
        const opt = document.createElement('option');
        opt.value = String(hz);
        opt.textContent = `${hz} Hz · auto`;
        input.appendChild(opt);
      }
      input.value = String(hz);
    }
    state.rtty.decoder?.setTones?.(rttyMarkHz(), rttySpaceHz());
    state.rtty.altDecoder?.setTones?.(rttyMarkHz(), rttySpaceHz());
    if (state.rtty.serverRx) {
      api('/api/rtty/rx/center', { centerHz: hz }).catch(() => {});
    }
    configureDeepRtty();
    updateRttyRateUi();
    setText('rttyTxStatus', `RTTY centré sur ${hz} Hz · mark ${Math.round(rttyMarkHz())} Hz · space ${Math.round(rttySpaceHz())} Hz`);
  }

  function setRttyReverse(value) {
    state.rtty.reverse = !!value;
    state.rtty.decoder?.setReverse(state.rtty.reverse);
      state.rtty.altDecoder?.setReverse(state.rtty.reverse);
    if (state.rtty.serverRx) api('/api/rtty/rx/reverse', { reverse: state.rtty.reverse }).catch(() => {});
    configureDeepRtty();
  }

  function updateRttyTune(t) {
    state.rtty.lastTune = t;
    const offEl = $('#rttyTuneOffset');
    const cursor = $('#rttyTuneCursor');
    if (!offEl || !cursor) return;
    const active = !!t?.active && Number(t?.confidence) > 0;
    if (!active) {
      offEl.textContent = '— Hz';
      offEl.className = '';
      cursor.style.left = '50%';
      cursor.className = 'cw-tune-cursor inactive';
      setText('rttyTuneDetected', 'TON —');
      setText('rttyTuneHint', 'SIGNAL FAIBLE');
      setRttyArrows('off');
      return;
    }
    const offset = Math.round(Number(t.offsetHz) || 0);
    const abs = Math.abs(offset);
    cursor.style.left = `${50 + clamp(offset, -300, 300) / 6}%`;
    cursor.className = 'cw-tune-cursor' + (abs <= 25 ? ' center' : '');
    offEl.textContent = `${offset > 0 ? '+' : ''}${offset} Hz`;
    offEl.className = abs <= 25 ? 'center' : abs > 150 ? 'far' : 'off';
    setText('rttyTuneDetected', `TON ${Math.round(Number(t.centerHz || RTTY_CENTER_HZ))} Hz`);
    if (abs <= 25) {
      setText('rttyTuneHint', state.rtty.auto.active && state.rtty.auto.continuous
        ? 'AFC · CENTRÉ'
        : 'CENTRÉ · DÉCODAGE OPTIMAL');
      setRttyArrows('center');
      return;
    }
    const dir = state.rtty.auto.active ? state.rtty.auto.dir : rttyVfoDir();
    const up = offset * dir > 0;
    setRttyArrows(up ? 'up' : 'down');
    setText('rttyTuneHint', state.rtty.auto.active
      ? (state.rtty.auto.continuous ? 'AFC · CENTRAGE CONTINU' : 'AUTO · CENTRAGE EN COURS')
      : 'CENTREZ LA JAUGE AVEC LE VFO');
  }

  function setRttyArrows(which) {
    const up = $('#rttyArrowUp');
    const down = $('#rttyArrowDown');
    if (!up || !down) return;
    up.classList.remove('active', 'center');
    down.classList.remove('active', 'center');
    if (which === 'up') { up.classList.add('active'); setText('rttyTuneDirText', 'AUGMENTER LE VFO'); }
    else if (which === 'down') { down.classList.add('active'); setText('rttyTuneDirText', 'DIMINUER LE VFO'); }
    else if (which === 'center') { up.classList.add('center'); down.classList.add('center'); setText('rttyTuneDirText', 'CENTRÉ'); }
    else setText('rttyTuneDirText', 'SIGNAL FAIBLE');
  }

  function resizeRttySpectrum() {
    if (!state.rtty.open) return;
    const canvas = $('#rttySpectrum');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.rtty.spectrumW = rect.width;
    state.rtty.spectrumH = rect.height;
    state.rtty.lastSpectrum = 0;
  }

  function drawRttySpectrum(ts) {
    return drawSharedScope($('#rttySpectrum'), state.rtty, ts);
    if (ts - (state.rtty.lastSpectrum || 0) < 90) return;
    state.rtty.lastSpectrum = ts;
    const canvas = $('#rttySpectrum');
    const S = state.snapshot;
    if (!canvas || !S) return;
    const W = state.rtty.spectrumW || canvas.clientWidth;
    const H = state.rtty.spectrumH || canvas.clientHeight;
    if (!W || !H) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#02070a';
    ctx.fillRect(0, 0, W, H);
    const center = Number(S.scope?.center || S.radio.freq);
    const span = Number(S.scope?.span || 50000);
    const bins = S.scope?.bins;
    const trueData = !!S.scope?.trueData && Array.isArray(bins) && bins.length > 8;
    const min = Number(S.scope?.minStrength ?? -80);
    const max = Number(S.scope?.maxStrength ?? 0);
    const axisH = 18;
    const plotBottom = Math.max(24, H - axisH);
    ctx.strokeStyle = 'rgba(45, 130, 145, .18)';
    ctx.lineWidth = 1;
    ctx.font = '7px "DejaVu Sans Mono", monospace';
    ctx.textBaseline = 'bottom';
    for (let i = 0; i <= 5; i++) {
      const x = (i / 5) * W;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, plotBottom); ctx.stroke();
      const hz = center - span / 2 + (span * i) / 5;
      ctx.fillStyle = '#ffb03a';
      ctx.textAlign = i === 0 ? 'left' : i === 5 ? 'right' : 'center';
      ctx.fillText(fmtHz(hz), Math.max(3, Math.min(W - 3, x)), H - 4);
    }
    if (!trueData) {
      ctx.fillStyle = '#42636c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '12px "Barlow Condensed", sans-serif';
      ctx.fillText('SPECTRE RF INDISPONIBLE', W / 2, plotBottom / 2);
      return;
    }
    const yFor = (v) => plotBottom * (1 - clamp((v - min) / Math.max(1e-6, max - min), 0, 1));
    ctx.beginPath(); ctx.moveTo(0, plotBottom);
    bins.forEach((v, i) => ctx.lineTo((i / (bins.length - 1)) * W, yFor(v)));
    ctx.lineTo(W, plotBottom); ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(90, 230, 255, .55)');
    grad.addColorStop(.7, 'rgba(25, 120, 150, .18)');
    grad.addColorStop(1, 'rgba(4, 20, 26, .02)');
    ctx.fillStyle = grad; ctx.fill();
    ctx.beginPath();
    bins.forEach((v, i) => { const x = (i / (bins.length - 1)) * W; const y = yFor(v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.strokeStyle = '#63e7ff'; ctx.lineWidth = 1.2;
    ctx.shadowColor = 'rgba(70,220,255,.45)'; ctx.shadowBlur = 6; ctx.stroke(); ctx.shadowBlur = 0;
    const marker = ((Number(S.radio.freq) - center) / span + .5) * W;
    if (marker >= 0 && marker <= W) {
      ctx.strokeStyle = 'rgba(255,176,58,.8)';
      ctx.beginPath(); ctx.moveTo(marker, 0); ctx.lineTo(marker, plotBottom); ctx.stroke();
    }
    ctx.fillStyle = '#8fb9c2'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(`${Math.round(max)} dB`, 4, 4);
    ctx.fillText(`${Math.round(min)} dB`, 4, plotBottom - 10);
  }

  async function applyCwDefaultFilter() {
    const S = state.snapshot;
    if (!S || !isCwMode(S.radio.mode) || state.cw.filterPending) return;
    if (Date.now() - (state.cw.filterAttemptAt || 0) < 1500) return;
    state.cw.filterAttemptAt = Date.now();
    state.cw.filterPending = true;
    const res = await cmd('setFilter', { value: CW_DEFAULT_FILTER }, { silent: true });
    state.cw.filterPending = false;
    if (res && res.ok !== false) state.cw.needsFilter = false;
  }

  async function setCwFilter(value) {
    const n = clamp(Math.trunc(Number(value)) || 1, 1, 3);
    state.cw.needsFilter = false;
    await cmd('setFilter', { value: n }, { silent: true });
    updateCwMeta();
  }

  async function setRttyFilter(value) {
    await applyRttyFilterWidth(value);
    updateRttyMeta();
  }

  async function applyRttyBand(bandName, hz) {
    stopRttyAuto();
    const side = rttySidebandForFreq(hz);
    state.rtty.band = bandName;
    state.rtty.sideband = side;
    state.rtty.reverse = side === 'LSB';
    state.rtty.switchingUntil = Date.now() + 2500;
    const sideEl = $('#rttySideband');
    if (sideEl) sideEl.value = side;
    const rev = $('#rttyReverse');
    if (rev) rev.checked = state.rtty.reverse;
    state.rtty.decoder?.setReverse(state.rtty.reverse);
      state.rtty.altDecoder?.setReverse(state.rtty.reverse);
    updateRttyMeta();
    await cmd('setMode', { value: modeForAudioData('RTTY', side) }, { silent: true });
    await cmd('setFreq', { value: hz, autoSideband: false }, { silent: true });
    await applyRttyFilterWidth(state.rtty.filter || RTTY_DEFAULT_FILTER);
    updateRttyMeta();
  }

  function rttyVfoDir() {
    return state.rtty.sideband === 'USB' ? 1 : -1;
  }

  function startDeepRtty() {
    if (!rttyDeepAvailable()) { state.rtty.useDeep = false; return; }
    if (state.rtty.deepWorker || typeof Worker === 'undefined') return;
    try {
      const w = new Worker('/rtty-wf-worker.js', { type: 'module' });
      state.rtty.deepWorker = w;
      w.onmessage = (event) => {
        const msg = event.data || {};
        if (msg.type === 'ready' || msg.type === 'modelLoaded') {
          w.postMessage({
            type: 'configure',
            inputRate: Number(state.audio.ctx?.sampleRate) || 48000,
            centerHz: state.rtty.centerHz,
            invert: state.rtty.sideband === 'USB',
          });
          w.postMessage({ type: 'reset' });
        } else if (msg.type === 'result') {
          if (!state.rtty.open) return;
          const text = String(msg.committed || '') + String(msg.pending || '');
          if (!text.trim()) return;
          if (!state.rtty.useDeep) {
            state.rtty.useDeep = true;
            const el = $('#rttyDecoded'); if (el) el.textContent = '';
          }
          const el = $('#rttyDecoded');
          if (el) {
            el.textContent = text.slice(-6000);
            el.scrollTop = el.scrollHeight;
          }
          setText('rttyLine', 'DEEPRTTY');
        } else if (msg.type === 'error') {
          state.rtty.useDeep = false;
          toast('DeepRTTY indisponible, retour au décodeur classique', 'warn', 4000);
        }
      };
      w.onerror = () => { state.rtty.useDeep = false; };
      w.postMessage({ type: 'loadModel' });
    } catch (_) {
      state.rtty.useDeep = false;
      state.rtty.deepWorker = null;
    }
  }

  function configureDeepRtty() {
    if (!rttyDeepAvailable()) { stopDeepRtty(); return; }
    const w = state.rtty.deepWorker;
    if (!w) return;
    w.postMessage({
      type: 'configure',
      inputRate: Number(state.audio.ctx?.sampleRate) || 48000,
      centerHz: state.rtty.centerHz,
      invert: state.rtty.sideband === 'USB',
    });
  }

  function stopDeepRtty() {
    if (state.rtty.deepWorker) {
      try { state.rtty.deepWorker.terminate(); } catch (_) {}
    }
    state.rtty.deepWorker = null;
    state.rtty.useDeep = false;
  }

  function updateRttyAutoUi() {
    const a = state.rtty.auto;
    const b = $('#rttyAuto');
    const afc = $('#rttyAfc');
    const continuous = !!(a.active && a.continuous);
    if (b) {
      b.classList.toggle('active', !!a.active && !continuous);
      b.textContent = a.active && !continuous ? 'AUTO ●' : 'AUTO';
      b.title = a.active && !continuous ? 'Arrêter le centrage automatique' : 'Centrer automatiquement le VFO';
    }
    if (afc) {
      afc.classList.toggle('active', continuous);
      afc.textContent = continuous ? 'AFC ●' : 'AFC';
      afc.title = continuous ? 'Arrêter l’AFC continu' : 'Suivre en continu la dérive du VFO';
    }
  }

  function startRttyAuto(continuous = false) {
    if (!state.rtty.open) {
      toast('Activez d’abord la fenêtre RTTY', 'warn');
      return;
    }
    const a = state.rtty.auto;
    if (a.timer) clearInterval(a.timer);
    a.active = true;
    a.continuous = !!continuous;
    a.dir = rttyVfoDir();
    a.checked = false;
    a.pending = null;
    a.steps = 0;
    a.busy = false;
    a.lastFreq = Number(state.snapshot?.radio?.freq) || null;
    a.lastFreqAt = Date.now();
    a.lastSignalAt = Date.now();
    a.pending = null;
    a.timer = setInterval(rttyAutoTick, 650);
    updateRttyAutoUi();
    updateRttyTune(state.rtty.lastTune || { active: false });
    toast(continuous
      ? 'AFC RTTY continu activé — suivi lent de la dérive'
      : 'Auto-centrage RTTY activé — corrections par pas de 10 Hz', 'info', 2400);
    rttyAutoTick();
  }

  function stopRttyAuto(message) {
    const a = state.rtty.auto;
    if (!a.active && !a.timer && !a.continuous) return;
    if (a.timer) clearInterval(a.timer);
    a.timer = null;
    a.active = false;
    a.continuous = false;
    a.busy = false;
    a.pending = null;
    updateRttyAutoUi();
    updateRttyTune(state.rtty.lastTune || { active: false });
    if (message) toast(message, 'info', 2200);
  }

  function toggleRttyAuto() {
    if (state.rtty.auto.active && !state.rtty.auto.continuous) stopRttyAuto('Auto-centrage RTTY arrêté');
    else startRttyAuto(false);
  }

  function toggleRttyAfc() {
    if (state.rtty.auto.active && state.rtty.auto.continuous) stopRttyAuto('AFC RTTY arrêté');
    else startRttyAuto(true);
  }

  async function rttyAutoTick() {
    const a = state.rtty.auto;
    if (!a.active || a.busy) return;
    const S = state.snapshot;
    if (!S || !state.rtty.open || !sidebandOfMode(S.radio.mode)
        || S.radio.ptt || state.rtty.tx.active) {
      stopRttyAuto('Auto-centrage RTTY interrompu');
      return;
    }
    const t = state.rtty.lastTune;
    if (!t || !t.active || !(t.confidence > 0)) {
      if (!a.continuous && Date.now() - a.lastSignalAt > 8000) {
        stopRttyAuto('Auto-centrage RTTY arrêté : signal perdu');
      } else {
        updateRttyTune(t || { active: false });
      }
      return;
    }
    a.lastSignalAt = Date.now();
    const offset = Math.round(Number(t.offsetHz) || 0);
    if (Math.abs(offset) <= 25) {
      if (a.continuous) {
        a.pending = null;
        a.checked = false;
        a.steps = 0;
        updateRttyAutoUi();
      } else {
        stopRttyAuto('VFO RTTY centré');
      }
      return;
    }
    if (!a.continuous && a.steps >= 20) {
      stopRttyAuto('Auto-centrage RTTY arrêté : limite atteinte');
      return;
    }
    if (a.pending && state.rtty.tuneAt <= a.commandAt) return;
    if (a.pending) {
      if (Math.abs(offset) >= a.pending.before - 1) a.dir *= -1;
      a.pending = null;
      a.checked = true;
    }
    const step = clamp(Math.round(Math.abs(offset) * (a.continuous ? 0.4 : 0.7)), 10, a.continuous ? 35 : 90);
    const base = a.lastFreq && Date.now() - a.lastFreqAt < 1500 ? a.lastFreq : Number(S.radio.freq);
    const nextFreq = Math.round((base + a.dir * step) / 10) * 10;
    if (!Number.isFinite(nextFreq) || nextFreq < 30000) {
      stopRttyAuto('Auto-centrage RTTY arrêté : fréquence invalide');
      return;
    }
    a.busy = true;
    a.commandAt = performance.now();
    const res = await setAutoTuneFrequency(nextFreq, { autoSideband: false });
    a.busy = false;
    if (!res || res.ok === false) {
      stopRttyAuto('Auto-centrage RTTY impossible : ' + (res?.error || 'commande CAT refusée'));
      return;
    }
    a.steps += 1;
    a.lastFreq = nextFreq;
    a.lastFreqAt = Date.now();
    if (!a.checked && !a.pending) a.pending = { before: Math.abs(offset) };
    updateRttyAutoUi();
    updateRttyTune(t);
  }

  function rttyTxDeviceId() {
    if (state.txAudio.txId) return state.txAudio.txId;
    const dev = (state.audio.devices.outputs || []).find((d) => /usb audio|codec/i.test(d.label || ''));
    return dev ? dev.deviceId : '';
  }

  async function setRttyServerPtt(on) {
    return api('/api/ptt', { on: !!on });
  }

  function sendRttyDiddle() {
    if (!state.rtty.open || state.rtty.tx.active) return;
    const input = $('#rttyMessage');
    const previous = input ? input.value : '';
    if (input) input.value = 'RY '.repeat(15);
    sendRttyMessage().finally(() => { if (input) input.value = previous; });
    toast('Diddle RTTY — envoi court de 5 s', 'info', 2200);
  }

  async function sendRttyMessage() {
    if (!state.rtty.open) return;
    if (state.rtty.tx.active) return;
    const S = state.snapshot;
    if (!S || !['USB', 'LSB'].includes(String(S.radio.mode).toUpperCase())) {
      toast('Placez le poste en USB ou LSB', 'error');
      return;
    }
    if (S.radio.ptt) { toast('Le poste est déjà en émission', 'warn'); return; }
    const text = ($('#rttyMessage')?.value || '').trim();
    if (!text) { toast('Message RTTY vide', 'warn'); return; }
    if (text.length > 300) { toast('Maximum 300 caractères', 'warn'); return; }
    const txId = rttyTxDeviceId();
    if (!txId && !state.remoteAudio) { toast('Sélectionnez la sortie TX du codec USB dans les réglages audio', 'error', 5000); return; }
    const sink = $('#rttyTxSink');
    if (!sink) return;

    let ctx;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctx();
      await ctx.resume();
      const audio = window.RttyCodec.generateAudio(text, {
        sampleRate: ctx.sampleRate,
        baud: state.rtty.baud,
        markHz: rttyMarkHz(),
        spaceHz: rttySpaceHz(),
        reverse: state.rtty.reverse,
      });
      if (audio.durationSec > 120) { throw new Error('Message trop long (maximum 120 s)'); }
      const buffer = ctx.createBuffer(1, audio.samples.length, ctx.sampleRate);
      buffer.copyToChannel(audio.samples, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.75;
      let mediaDest = null;
      let direct = false;
      // Même routage direct que JS8 : évite la latence et le traitement
      // MediaStream de l'élément <audio> sur le CODEC USB.
      if (!state.remoteAudio && txId && typeof ctx.setSinkId === 'function') {
        try {
          await ctx.setSinkId(txId);
          source.connect(gain);
          gain.connect(ctx.destination);
          direct = true;
        } catch (err) {
          console.debug('[RTTY TX] setSinkId direct indisponible : ' + err.message);
        }
      }
      if (!direct) {
        mediaDest = ctx.createMediaStreamDestination();
        if (state.remoteAudio) {
          attachStreamToRemoteBridge(mediaDest.stream, ctx);
        } else {
          sink.srcObject = mediaDest.stream;
          sink.muted = false;
          sink.volume = 1;
          const ok = await setSinkForElement(sink, txId);
          if (!ok) throw new Error('Sortie TX du codec USB indisponible');
          await sink.play();
        }
        source.connect(gain);
        gain.connect(mediaDest);
      }
      state.rtty.tx = { active: true, ctx, source, sink: direct ? null : sink, mediaDest, timer: null };
      state.rtty.error = '';
      updateRttyTxUi();
      source.onended = () => { if (state.rtty.tx.source === source) stopRttyTx(false); };
      const ptt = await setRttyServerPtt(true);
      if (!ptt || ptt.ok === false) throw new Error(ptt?.error || 'PTT refusé');
      state.rtty.tx.timer = setTimeout(() => { try { source.start(); } catch (_) {} }, 180);
      setText('rttyTxStatus', `Émission RTTY — ${audio.durationSec.toFixed(1)} s`);
    } catch (err) {
      state.rtty.error = err.message;
      await setRttyServerPtt(false).catch(() => {});
      if (ctx) ctx.close().catch(() => {});
      state.rtty.tx = { active: false, ctx: null, source: null, sink: null, mediaDest: null, timer: null };
      updateRttyTxUi();
      toast('RTTY : ' + err.message, 'error', 4500);
    }
  }

  async function stopRttyTx(silent = false) {
    const tx = state.rtty.tx;
    if (!tx.active && !tx.ctx) { updateRttyTxUi(); return; }
    if (tx.timer) clearTimeout(tx.timer);
    try { tx.source?.stop(); } catch (_) {}
    try { await setRttyServerPtt(false); } catch (_) {}
    if (tx.sink) { try { tx.sink.pause(); tx.sink.srcObject = null; } catch (_) {} }
    if (tx.ctx) tx.ctx.close().catch(() => {});
    state.rtty.tx = { active: false, ctx: null, source: null, sink: null, mediaDest: null, timer: null };
    updateRttyTxUi();
    if (!silent) setText('rttyTxStatus', 'Émission RTTY terminée.');
  }

  // --------------------------------------------------------------------- CW
  function captureVoiceContext(S = state.snapshot) {
    if (state.restorePending && state.lastVoice) return { ...state.lastVoice };
    if (S && VOICE_MODES.has(S.radio.mode)) {
      return {
        mode: S.radio.mode,
        filter: S.radio.filter || 1,
        width: S.radio.width || 2400,
        freq: S.radio.freq,
      };
    }
    if (state.lastVoice) return { ...state.lastVoice };
    const freq = Number(S?.radio?.freq) || 14_074_000;
    return { mode: freq < 10_000_000 ? 'LSB' : 'USB', filter: 1, width: 2400, freq };
  }

  function rememberVoiceMode(S) {
    if (!S || state.restorePending || state.cw.open || state.rtty.open || state.sstv.open || state.js8.open || state.rade.open) return;
    if (!VOICE_MODES.has(S.radio.mode)) return;
    state.lastVoice = {
      mode: S.radio.mode,
      filter: S.radio.filter || 1,
      width: S.radio.width || 2400,
      freq: S.radio.freq,
    };
  }

  function decoderWindowOpen() {
    return !!(state.cw.open || state.rtty.open || state.sstv.open || state.js8.open || state.rade.open || state.mercury.open);
  }

  // Roger beep : uniquement en modulation voix simple LSB/USB/AM/FM, hors
  // fenêtres de décodage et hors modes DATA (PKTUSB/PKTLSB/AM-D/FM-D).
  function rogerBeepAllowed(S = state.snapshot) {
    return VOICE_MODES.has(String(S?.radio?.mode || '').toUpperCase()) && !decoderWindowOpen();
  }

  async function setCompressorForVoiceMode(mode) {
    const m = String(mode || '').toUpperCase();
    const compOn = (m === 'LSB' || m === 'USB') && !decoderWindowOpen();
    await cmd('setFunc', { name: 'COMP', value: compOn ? 1 : 0 }, { silent: true });
  }

  async function restoreVoiceContext(ctx, options = {}) {
    if (!ctx) return;
    state.restorePending = true;
    try {
      await cmd('setMode', { value: ctx.mode, width: ctx.width }, { silent: true });
      await cmd('setFreq', { value: ctx.freq, autoSideband: false }, { silent: true });
      await cmd('setFilter', { value: ctx.filter }, { silent: true });
      await setCompressorForVoiceMode(ctx.mode);
      state.lastVoice = { ...ctx };
      if (!options.silent) toast(`Retour ${ctx.mode} · FIL${ctx.filter}`, 'info', 1600);
    } finally {
      state.restorePending = false;
    }
  }

  function restoreModeAfterVoice(restore, ctx) {
    if (!restore) return;
    restoreVoiceContext(ctx).catch(() => {}).finally(() => {
      void restoreModeProfile().then(() => applyDefaultProfile());
    });
  }

  function isCwMode(mode) {
    return mode === 'CW' || mode === 'CWR' || mode === 'CW-R';
  }

  // L'IC-7300, lorsque « SSB/CW Synchronous Tuning » est actif, décale le VFO
  // de la valeur du pitch CW en passant de SSB à CW. Si le VFO était déjà sur
  // la porteuse (cas d'un AUTO TUNE en LSB/USB), ce décalage éloigne le CW du
  // signal. On ne revient sur l'ancienne fréquence que si elle était bien la
  // porteuse, pour ne pas gêner un accord SSB volontairement décalé.
  function cwSyncReturnTarget(preFreq, S) {
    if (!(preFreq > 0) || !S || !isCwMode(S.radio.mode)) return null;
    const shift = Number(S.radio.freq) - preFreq;
    if (Math.abs(shift) < 100 || Math.abs(shift) > 1000) return null;
    const p = findScopePeak(S, 2000);
    if (!p || Math.abs(p.freq - preFreq) > 200) return null;
    return p.freq;
  }

  function maybeRestoreCwSyncShift(S) {
    const g = state.cw.syncGuard;
    if (!g) return;
    const age = Date.now() - g.startedAt;
    if (!isCwMode(S?.radio?.mode) || age > 2500) { state.cw.syncGuard = null; return; }
    if (age < 250) return;
    const target = cwSyncReturnTarget(g.preFreq, S);
    if (!target) {
      if (age > 1200) state.cw.syncGuard = null;
      return;
    }
    state.cw.syncGuard = null;
    void setAutoTuneFrequency(target, { autoSideband: false }).catch(() => {});
  }

  // Calage ponctuel à l'ouverture d'un mode de décodage (CW/RTTY). On exige
  // deux trames cohérentes avant de déplacer le VFO et on ne laisse jamais
  // AUTO TUNE actif. La fenêtre reste volontairement étroite (±3 kHz).
  function armModeOpenAlign(mode, S = state.snapshot) {
    if (!state.autoAlignOnOpen || state.autoTune.enabled) return;
    if (mode !== 'CW' && mode !== 'RTTY') return;
    // Pour le CW, la porteuse est déjà visible avant le changement de mode :
    // on la mémorise pour ne pas dépendre d'un pic de bruit après la bascule.
    // Le RTTY, lui, vient de sauter sur sa fréquence d'appel : on cherchera
    // la porteuse après l'ouverture.
    const prePeak = mode === 'CW' && S ? findScopePeak(S, 3000, 'strongest') : null;
    state.openAlign = {
      mode, startedAt: Date.now(), candidate: null, stable: 0,
      prePeak: prePeak ? { freq: prePeak.freq, bin: prePeak.bin } : null,
    };
  }

  function modeOpenAlignActive(mode, S) {
    const m = String(S?.radio?.mode || '').toUpperCase();
    if (mode === 'CW') return !!state.cw.open && isCwMode(m);
    if (mode === 'RTTY') return !!state.rtty.open && !!sidebandOfMode(m);
    return false;
  }

  function maybeModeOpenAlign(S) {
    const p = state.openAlign;
    if (!p || !S) return;
    const age = Date.now() - p.startedAt;
    if (age > 3000) { state.openAlign = null; return; }
    if (!modeOpenAlignActive(p.mode, S)) {
      if (age > 1800) state.openAlign = null;
      return;
    }
    if (age < 300) return;
    if (S.radio.ptt || state.pttDown || S.radio.ritOn || S.radio.xitOn
        || S.radio.locked || S.radio.split || state.autoTune.enabled) {
      state.openAlign = null;
      return;
    }
    const cur = Number(S.radio.freq);
    if (p.prePeak) {
      // La cible a été relevée avant le changement de mode. On ne la suit que
      // si le VFO n'a pas été franchement éloigné entre-temps (décalage du
      // poste ou au contraire retune manuel).
      if (!Number.isFinite(cur) || Math.abs(p.prePeak.freq - cur) > 4000) {
        state.openAlign = null;
        return;
      }
      const target = p.prePeak.freq;
      state.openAlign = null;
      if (Math.abs(target - cur) < 80) return;
      void setAutoTuneFrequency(target, { autoSideband: false }).then((res) => {
        if (res?.ok) toast('Auto-calage → ' + fmtHz(Number.isFinite(Number(res.freq)) ? Number(res.freq) : target) + ' Hz', 'info', 1800);
      }).catch(() => {});
      return;
    }
    if (!S.scope?.trueData || S.scope.stale) return;
    const peak = findScopePeak(S, 3000, 'strongest');
    if (!peak) { p.candidate = null; p.stable = 0; return; }
    // Le RTTY comme le CW sans porteuse mémorisée exigent une porteuse
    // franchement au-dessus du médian pour éviter un pic de bruit.
    if (peak.peak - peak.median < 8) { p.candidate = null; p.stable = 0; return; }
    const same = p.candidate && Math.abs(p.candidate.freq - peak.freq) < 120;
    p.stable = same ? p.stable + 1 : 1;
    p.candidate = { freq: peak.freq, bin: peak.bin };
    if (p.stable < 4) return;
    state.openAlign = null;
    if (!Number.isFinite(cur) || Math.abs(peak.freq - cur) < 80) return;
    void setAutoTuneFrequency(peak.freq, { autoSideband: false }).then((res) => {
      if (res?.ok) toast('Auto-calage → ' + fmtHz(Number.isFinite(Number(res.freq)) ? Number(res.freq) : peak.freq) + ' Hz', 'info', 1800);
    }).catch(() => {});
  }

  function cwCallSign() {
    return String(state.config?.station?.callsign || state.snapshot?.station?.callsign || '').trim().toUpperCase();
  }

  function cwDefaultMessage() {
    const call = cwCallSign();
    return call ? `CQ CQ DE ${call} ${call} K` : 'CQ CQ DE F1FQN F1FQN K';
  }

  function refreshModeCqMessages() {
    const call = cwCallSign();
    for (const [kind, id] of [['cw', 'cwMessage'], ['rtty', 'rttyMessage']]) {
      const st = state[kind];
      const msg = document.getElementById(id);
      if (!msg || !st) continue;
      const oldCall = st.messageCall || '';
      const oldDefault = oldCall ? `CQ CQ DE ${oldCall} ${oldCall} K` : '';
      if (!st.messageInit || (msg.value && msg.value === oldDefault)) {
        msg.value = cwDefaultMessage();
        st.messageInit = true;
      }
      st.messageCall = call;
    }
  }

  // ------------------------------------------------------ journal & macros
  const MACRO_MODES = ['cw', 'rtty', 'js8', 'mercury'];
  const MACRO_BARS = { cw: 'cwMacros', rtty: 'rttyMacros', js8: 'js8Macros', mercury: 'mercuryMacros' };
  const MACRO_INPUTS = { cw: 'cwMessage', rtty: 'rttyMessage', js8: 'js8Text', mercury: 'mercuryText' };

  function journalModeLabel() {
    if (state.cw.open) return 'CW';
    if (state.rtty.open) return 'RTTY';
    if (state.js8.open) return 'JS8';
    if (state.rade.open) return state.rade.version === 'v2' ? 'RADEv2' : 'RADEv1';
    if (state.mercury.open) return 'MERCURY';
    if (state.sstv.open) return 'SSTV';
    return String(state.snapshot?.radio?.mode || 'USB');
  }

  function guessCallFromText(text) {
    const myCall = cwCallSign();
    const source = String(text || '').toUpperCase().replace(/[^A-Z0-9/\s-]+/g, ' ');
    const pattern = /\b(?:[A-Z]{1,2}|[0-9][A-Z]{1,2})[0-9][A-Z0-9]{1,4}(?:\/[A-Z0-9]{1,4})?\b/g;
    const ignore = new Set(['CQ', 'DE', 'K', 'TU', 'RST', 'UR', 'MY', 'NAME', 'QTH', 'QSL', 'TEST', 'KN', 'BK', 'SK', 'AGN', 'PSE']);
    const matches = source.match(pattern) || [];
    for (let i = matches.length - 1; i >= 0; i--) {
      const call = matches[i];
      if (!/[0-9]/.test(call) || !/[A-Z]/.test(call) || call === myCall || ignore.has(call)) continue;
      return call;
    }
    return '';
  }

  function journalContext() {
    const S = state.snapshot || {};
    const freq = Number(S.radio?.freq) || 0;
    const band = currentBandName(S);
    let mode = journalModeLabel();
    let call = '';
    let rst = '';
    let grid = '';
    if (state.cw.open) {
      call = guessCallFromText($('#cwDecoded')?.textContent || '');
      rst = '599';
    } else if (state.rtty.open) {
      call = guessCallFromText($('#rttyDecoded')?.textContent || '');
      rst = '599';
    } else if (state.js8.open) {
      const target = String(state.js8.target || '').toUpperCase();
      if (target && !target.startsWith('@')) call = target;
      else {
        const stations = [...state.js8.stations.values()]
          .filter((st) => st.call && !st.call.startsWith('@') && st.call !== cwCallSign())
          .sort((a, b) => (b.last || 0) - (a.last || 0));
        call = stations[0]?.call || '';
      }
    } else if (state.rade.open) {
      call = String(state.rade.callsign || '').toUpperCase();
      rst = '59';
      const station = (state.reporter.stations || []).find((st) => String(st.callsign || '').toUpperCase() === call);
      if (station?.grid) grid = station.grid;
    } else if (state.mercury.open) {
      call = String(state.mercury.status?.peer || '').toUpperCase();
    } else if (state.sstv.open) {
      mode = 'SSTV';
    } else {
      if (['CW', 'CWR', 'CW-R'].includes(mode)) rst = '599';
      if (['RTTY', 'RTTYR'].includes(mode)) rst = '599';
    }
    return {
      call, mode, band, grid,
      freq: freq ? Math.round(freq / 10) / 100000 : null,
      rstSent: rst,
      rstRcvd: rst,
    };
  }

  function qsoUtcNow() {
    return new Date().toISOString().slice(0, 16);
  }

  function setQsoField(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value ?? '';
  }

  function fillQsoForm(entry = {}) {
    setQsoField('qsoCall', entry.call || '');
    setQsoField('qsoUtc', entry.utc || qsoUtcNow());
    setQsoField('qsoBand', entry.band || '');
    setQsoField('qsoFreq', entry.freq ?? '');
    setQsoField('qsoMode', entry.mode || '');
    setQsoField('qsoRstSent', entry.rstSent || '');
    setQsoField('qsoRstRcvd', entry.rstRcvd || '');
    setQsoField('qsoGrid', entry.grid || '');
    setQsoField('qsoName', entry.name || '');
    setQsoField('qsoNotes', entry.notes || '');
  }

  function newQsoEntry() {
    state.qso.editingId = '';
    fillQsoForm(journalContext());
    setText('qsoEditState', 'NOUVEAU CONTACT');
  }

  function readQsoForm() {
    const freqRaw = String($('#qsoFreq')?.value || '').trim();
    return {
      id: state.qso.editingId || undefined,
      call: String($('#qsoCall')?.value || '').trim().toUpperCase(),
      utc: String($('#qsoUtc')?.value || '').trim() || qsoUtcNow(),
      band: String($('#qsoBand')?.value || '').trim().toLowerCase(),
      freq: freqRaw ? Number(freqRaw) : null,
      mode: String($('#qsoMode')?.value || '').trim().toUpperCase(),
      rstSent: String($('#qsoRstSent')?.value || '').trim().toUpperCase(),
      rstRcvd: String($('#qsoRstRcvd')?.value || '').trim().toUpperCase(),
      grid: String($('#qsoGrid')?.value || '').trim().toUpperCase(),
      name: String($('#qsoName')?.value || '').trim(),
      notes: String($('#qsoNotes')?.value || '').trim(),
    };
  }

  function qsoDisplayDate(value) {
    return String(value || '').replace('T', ' ') + ' UTC';
  }

  function renderQsoList() {
    const box = $('#qsoList');
    if (!box) return;
    const term = String(state.qso.search || '').trim().toLowerCase();
    const entries = state.qso.entries.filter((entry) => {
      if (!term) return true;
      return [entry.call, entry.band, entry.mode, entry.grid, entry.name, entry.notes, entry.utc]
        .some((value) => String(value || '').toLowerCase().includes(term));
    });
    box.textContent = '';
    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'qso-empty';
      empty.textContent = state.qso.entries.length ? 'Aucun contact ne correspond à la recherche.' : 'LOG vide. Enregistrez votre premier contact.';
      box.appendChild(empty);
      return;
    }
    for (const entry of entries) {
      const item = document.createElement('div');
      item.className = 'qso-item';
      item.dataset.id = entry.id;
      const main = document.createElement('div');
      main.className = 'qso-item-main';
      const call = document.createElement('b');
      call.className = 'qso-call';
      call.textContent = entry.call || '—';
      const meta = document.createElement('span');
      meta.className = 'qso-meta';
      const bits = [entry.band, entry.mode, entry.rstSent || entry.rstRcvd ? `RST ${entry.rstSent || '—'}/${entry.rstRcvd || '—'}` : ''].filter(Boolean);
      meta.textContent = bits.join(' · ');
      const time = document.createElement('span');
      time.className = 'qso-time';
      time.textContent = qsoDisplayDate(entry.utc);
      main.append(call, meta, time);
      item.appendChild(main);
      if (entry.notes) {
        const notes = document.createElement('div');
        notes.className = 'qso-item-notes';
        notes.textContent = entry.notes;
        item.appendChild(notes);
      }
      const actions = document.createElement('div');
      actions.className = 'qso-item-actions';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'cw-mini';
      edit.textContent = 'MODIFIER';
      edit.addEventListener('click', () => {
        state.qso.editingId = entry.id;
        fillQsoForm(entry);
        setText('qsoEditState', 'MODIFICATION · ' + entry.call);
        $('#qsoJournalPanel')?.scrollTo({ top: 0, behavior: 'smooth' });
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'cw-mini';
      remove.textContent = 'SUPPRIMER';
      remove.addEventListener('click', async () => {
        if (!window.confirm('Supprimer ce contact du LOG ?')) return;
        try {
          const data = await api('/api/qso-log/delete', { id: entry.id });
          state.qso.entries = Array.isArray(data.entries) ? data.entries : state.qso.entries.filter((x) => x.id !== entry.id);
          if (state.qso.editingId === entry.id) newQsoEntry();
          renderQsoList();
          setLogStatus(state.qso.entries.length);
          toast('Contact supprimé.', 'info', 1800);
        } catch (err) {
          toast('Suppression impossible : ' + err.message, 'error', 3500);
        }
      });
      actions.append(edit, remove);
      item.appendChild(actions);
      box.appendChild(item);
    }
  }

  function setLogStatus(count) {
    const n = Number(count) || 0;
    setText('qsoModalStatus', `${n} CONTACT${n > 1 ? 'S' : ''}`);
  }

  async function loadQsoLog() {
    if (state.qso.loading) return;
    state.qso.loading = true;
    try {
      const data = await api('/api/qso-log');
      state.qso.entries = Array.isArray(data.entries) ? data.entries : [];
      state.qso.loaded = true;
      if (state.qso.open) renderQsoList();
      setLogStatus(state.qso.entries.length);
    } catch (err) {
      setText('qsoModalStatus', 'LOG INDISPONIBLE');
      if (state.qso.open) toast('LOG : ' + err.message, 'error', 3500);
    } finally {
      state.qso.loading = false;
    }
  }

  function cloneMacros(source = {}) {
    const out = {};
    for (const mode of MACRO_MODES) {
      out[mode] = Array.isArray(source?.[mode]) ? source[mode].map((m) => ({ label: String(m?.label || ''), text: String(m?.text || '') })) : [];
    }
    return out;
  }

  function prepareMacroDraft() {
    state.qso.macroDraft = cloneMacros(state.config?.macros || {});
  }

  function captureMacroDraft() {
    if (!state.qso.macroDraft) prepareMacroDraft();
    const mode = state.qso.macroMode;
    const rows = $$('#macroEditor .macro-edit-row');
    if (!rows.length && !state.qso.macroDraft[mode]?.length) return;
    state.qso.macroDraft[mode] = rows.map((row) => ({
      label: String(row.querySelector('.macro-label')?.value || '').trim(),
      text: String(row.querySelector('.macro-text')?.value || '').trim(),
    })).filter((m) => m.label || m.text);
  }

  function renderMacroEditor() {
    const box = $('#macroEditor');
    const mode = state.qso.macroMode;
    if (!box) return;
    if (!state.qso.macroDraft) prepareMacroDraft();
    const list = state.qso.macroDraft[mode] || [];
    box.textContent = '';
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'qso-empty';
      empty.textContent = 'Aucune macro pour ce mode. Ajoutez-en une.';
      box.appendChild(empty);
    }
    list.forEach((macro, index) => {
      const row = document.createElement('div');
      row.className = 'macro-edit-row';
      const label = document.createElement('input');
      label.className = 'macro-label';
      label.maxLength = 16;
      label.placeholder = 'Libellé';
      label.value = macro.label || '';
      const text = document.createElement('textarea');
      text.className = 'macro-text';
      text.maxLength = 500;
      text.placeholder = 'Texte de la macro';
      text.value = macro.text || '';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'cw-mini';
      remove.textContent = 'SUPPRIMER';
      remove.addEventListener('click', () => {
        captureMacroDraft();
        state.qso.macroDraft[mode].splice(index, 1);
        renderMacroEditor();
      });
      row.append(label, text, remove);
      box.appendChild(row);
    });
    setText('macroStatus', '');
  }

  async function saveMacros() {
    captureMacroDraft();
    const macros = {};
    for (const mode of MACRO_MODES) macros[mode] = state.qso.macroDraft[mode] || [];
    try {
      const data = await api('/api/config', { config: { macros } });
      if (data?.config?.macros) {
        state.config = { ...(state.config || {}), macros: data.config.macros };
        state.qso.macroDraft = cloneMacros(data.config.macros);
      } else {
        state.config = { ...(state.config || {}), macros };
      }
      renderMacroBars();
      renderMacroEditor();
      setText('macroStatus', 'MACROS ENREGISTRÉES');
      toast('Macros enregistrées.', 'info', 2200);
    } catch (err) {
      setText('macroStatus', 'ERREUR');
      toast('Macros : ' + err.message, 'error', 3500);
    }
  }

  function expandMacro(template) {
    const now = new Date();
    const ctx = journalContext();
    const serial = String((state.qso.entries?.length || 0) + 1).padStart(3, '0');
    const values = {
      CALL: cwCallSign(),
      TO: ctx.call || '',
      QRA: String(state.config?.station?.qra || state.snapshot?.station?.qra || '').toUpperCase(),
      GRID: String(state.config?.station?.qra || state.snapshot?.station?.qra || '').toUpperCase(),
      FREQ: ctx.freq ? ctx.freq.toFixed(3) : '',
      MODE: ctx.mode || '',
      UTC: now.toISOString().slice(11, 16).replace(':', '') + 'Z',
      DATE: now.toISOString().slice(0, 10),
      NAME: String(state.config?.station?.operator || state.snapshot?.station?.operator || ''),
      SERIAL: serial,
    };
    return String(template || '').replace(/\{([A-Z]+)\}/g, (match, key) => (key in values ? values[key] : match))
      .replace(/[ \t]{2,}/g, ' ').trim();
  }

  function insertMacro(mode, template) {
    const textarea = document.getElementById(MACRO_INPUTS[mode] || '');
    if (!textarea) {
      toast('Ouvrez d’abord la fenêtre du mode pour insérer la macro.', 'warn', 3000);
      return;
    }
    const text = expandMacro(template);
    if (!text) return;
    const start = Number.isFinite(textarea.selectionStart) ? textarea.selectionStart : textarea.value.length;
    const end = Number.isFinite(textarea.selectionEnd) ? textarea.selectionEnd : textarea.value.length;
    let next = textarea.value.slice(0, start) + text + textarea.value.slice(end);
    if (textarea.maxLength > 0) next = next.slice(0, textarea.maxLength);
    textarea.value = next;
    textarea.focus();
    const caret = Math.min(next.length, start + text.length);
    textarea.setSelectionRange(caret, caret);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function renderMacroBars() {
    for (const mode of MACRO_MODES) {
      const box = document.getElementById(MACRO_BARS[mode]);
      if (!box) continue;
      const list = Array.isArray(state.config?.macros?.[mode]) ? state.config.macros[mode] : [];
      box.textContent = '';
      box.hidden = !list.length;
      list.forEach((macro, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'macro-btn';
        button.textContent = macro.label || `M${index + 1}`;
        button.title = `${macro.text || ''}\n(insérer dans ${mode.toUpperCase()})`;
        button.addEventListener('click', () => insertMacro(mode, macro.text || ''));
        box.appendChild(button);
      });
    }
  }

  async function saveQso(ev) {
    ev.preventDefault();
    const entry = readQsoForm();
    if (!entry.call) {
      toast('Indicatif requis pour enregistrer le contact.', 'warn', 2800);
      $('#qsoCall')?.focus();
      return;
    }
    try {
      const data = await api('/api/qso-log', { entry });
      state.qso.entries = Array.isArray(data.entries) ? data.entries : state.qso.entries;
      state.qso.loaded = true;
      state.qso.editingId = data.entry?.id || state.qso.editingId || '';
      if (data.entry) fillQsoForm(data.entry);
      renderQsoList();
      setLogStatus(state.qso.entries.length);
      setText('qsoEditState', 'CONTACT ENREGISTRÉ');
      toast('Contact enregistré : ' + (data.entry?.call || entry.call), 'info', 2200);
    } catch (err) {
      toast('LOG : ' + err.message, 'error', 3500);
    }
  }

  async function exportQsoAdif() {
    try {
      const res = await fetch('/api/qso-log/adif', { headers: { 'X-ShackCore-Tab': authTabId() }, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ShackCore-LOG-${new Date().toISOString().slice(0, 10)}.adi`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast('LOG exporté en ADIF.', 'info', 2500);
    } catch (err) {
      toast('Export ADIF impossible : ' + err.message, 'error', 3500);
    }
  }

  async function importQsoAdif(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const data = await api('/api/qso-log/import', { adif: text });
      state.qso.entries = Array.isArray(data.entries) ? data.entries : state.qso.entries;
      state.qso.loaded = true;
      renderQsoList();
      setLogStatus(state.qso.entries.length);
      toast(`${Number(data.imported) || 0} contact(s) importé(s).`, 'info', 2800);
    } catch (err) {
      toast('Import ADIF impossible : ' + err.message, 'error', 3500);
    }
  }

  async function openLogWindow(prefill = null) {
    const modal = $('#qsoModal');
    if (!modal) return;
    const alreadyOpen = state.qso.open && !modal.hidden;
    if (alreadyOpen && !prefill) {
      raiseFloatingWindow(modal.querySelector('.floating-window'));
      return;
    }
    state.qso.open = true;
    modal.hidden = false;
    raiseFloatingWindow(modal.querySelector('.floating-window'));
    if (prefill) {
      state.qso.editingId = '';
      fillQsoForm({ ...prefill, utc: prefill.utc || qsoUtcNow() });
      setText('qsoEditState', 'NOUVEAU CONTACT');
    } else {
      newQsoEntry();
    }
    if (!state.qso.loaded) await loadQsoLog();
    else renderQsoList();
    setLogStatus(state.qso.entries.length);
  }

  function closeLogWindow() {
    const modal = $('#qsoModal');
    if (modal) modal.hidden = true;
    state.qso.open = false;
  }

  function openMacrosWindow(mode = state.qso.macroMode) {
    const modal = $('#macroModal');
    if (!modal) return;
    if (state.qso.macrosOpen) captureMacroDraft();
    else prepareMacroDraft();
    if (MACRO_MODES.includes(mode)) state.qso.macroMode = mode;
    const select = $('#macroMode');
    if (select) select.value = state.qso.macroMode;
    renderMacroEditor();
    state.qso.macrosOpen = true;
    modal.hidden = false;
    raiseFloatingWindow(modal.querySelector('.floating-window'));
  }

  function closeMacrosWindow() {
    const modal = $('#macroModal');
    if (modal) modal.hidden = true;
    state.qso.macrosOpen = false;
  }

  // Fenêtres flottantes : elles ne bloquent jamais l'interface principale.
  let floatingLayerZ = 160;
  function raiseFloatingWindow(panel) {
    if (!panel) return;
    const layer = panel.closest('.floating-layer');
    if (layer) layer.style.zIndex = String(++floatingLayerZ);
  }

  function bindFloatingWindows() {
    $$('.floating-layer .floating-window').forEach((panel) => {
      if (panel.dataset.floatingBound === '1') return;
      panel.dataset.floatingBound = '1';
      panel.addEventListener('pointerdown', () => raiseFloatingWindow(panel));
      const handle = panel.querySelector('[data-floating-drag]');
      if (!handle) return;
      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (e.target.closest('button, a, input, select, textarea')) return;
        if (panel.closest('.contained-layer')) return;
        const rect = panel.getBoundingClientRect();
        panel.style.transform = 'none';
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
        panel.style.left = `${rect.left}px`;
        panel.style.top = `${rect.top}px`;
        const startX = e.clientX;
        const startY = e.clientY;
        const startLeft = rect.left;
        const startTop = rect.top;
        const onMove = (ev) => {
          const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
          const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
          const left = Math.max(8, Math.min(maxLeft, startLeft + (ev.clientX - startX)));
          const top = Math.max(8, Math.min(maxTop, startTop + (ev.clientY - startY)));
          panel.style.left = `${left}px`;
          panel.style.top = `${top}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        e.preventDefault();
      });
    });
  }

  function bindJournal() {
    $$('[data-open-journal]').forEach((button) => button.addEventListener('click', () => void openLogWindow()));
    $('#qsoClose')?.addEventListener('click', closeLogWindow);
    $('#macroClose')?.addEventListener('click', closeMacrosWindow);
    $$('[data-mode-macros]').forEach((button) => button.addEventListener('click', () => {
      openMacrosWindow(button.dataset.modeMacros || 'cw');
    }));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (state.qso.macrosOpen) { e.stopPropagation(); closeMacrosWindow(); }
      else if (state.qso.open) { e.stopPropagation(); closeLogWindow(); }
    }, true);
    $('#qsoForm')?.addEventListener('submit', saveQso);
    $('#qsoNew')?.addEventListener('click', newQsoEntry);
    $('#qsoSearch')?.addEventListener('input', (e) => {
      state.qso.search = String(e.target.value || '');
      renderQsoList();
    });
    $('#qsoList')?.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      const item = e.target.closest('.qso-item');
      if (!item) return;
      const entry = state.qso.entries.find((x) => x.id === item.dataset.id);
      if (!entry) return;
      state.qso.editingId = entry.id;
      fillQsoForm(entry);
      setText('qsoEditState', 'MODIFICATION · ' + entry.call);
    });
    $('#qsoExport')?.addEventListener('click', () => void exportQsoAdif());
    $('#qsoImportBtn')?.addEventListener('click', () => $('#qsoImportFile')?.click());
    $('#qsoImportFile')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      void importQsoAdif(file);
    });
    $('#macroMode')?.addEventListener('change', (e) => {
      captureMacroDraft();
      state.qso.macroMode = MACRO_MODES.includes(e.target.value) ? e.target.value : 'cw';
      renderMacroEditor();
    });
    $('#macroAdd')?.addEventListener('click', () => {
      captureMacroDraft();
      const mode = state.qso.macroMode;
      if (!state.qso.macroDraft) prepareMacroDraft();
      if (!state.qso.macroDraft[mode]) state.qso.macroDraft[mode] = [];
      if (state.qso.macroDraft[mode].length >= 12) {
        toast('Maximum 12 macros par mode.', 'warn', 2500);
        return;
      }
      state.qso.macroDraft[mode].push({ label: 'MACRO', text: '' });
      renderMacroEditor();
    });
    $('#macroSave')?.addEventListener('click', () => void saveMacros());
    renderMacroBars();
  }

  function bindCwWindow() {
    bindModeSpectrumWheel('cwSpectrum');
    bindModeSpectrumDrag('cwSpectrum');
    bindModeFrequencyWheel('cwFreq');
    const overlay = $('#cwOverlay');
    if (!overlay) return;
    $('#cwClose')?.addEventListener('click', () => closeCwWindow());
    $('#cwIntClose')?.addEventListener('click', () => closeCwWindow());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeCwWindow(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.cw.open) closeCwWindow();
    });
    $('#cwClear')?.addEventListener('click', () => void clearCwDecoded());
    $('#cwCopy')?.addEventListener('click', async () => {
      const text = $('#cwDecoded')?.textContent || '';
      if (!text) return;
      try { await navigator.clipboard.writeText(text); toast('Décodage CW copié', 'info', 1200); }
      catch (_) { toast('Copie du texte impossible', 'warn', 2200); }
    });
    $('#cwMessage')?.addEventListener('input', updateCwComposer);
    $('#cwWpmSelect')?.addEventListener('change', updateCwComposer);
    try {
      state.cw.multi.enabled = localStorage.getItem('shackcore.cwMulti') === '1';
      const savedPitch = Number(localStorage.getItem('shackcore.cwMultiPitch'));
      if (savedPitch >= 400 && savedPitch <= 1200) state.cw.multi.pitch = savedPitch;
    } catch (_) {}
    $('#cwMultiOn')?.addEventListener('change', (e) => setCwMultiEnabled(!!e.target.checked));
    $('#cwMultiPitch')?.addEventListener('change', (e) => setCwMultiPitch(Number(e.target.value)));
    $('#cwMultiScan')?.addEventListener('click', cwScanSecondSignal);
    syncCwMultiUi();
    $('#cwAuto')?.addEventListener('click', toggleCwAuto);
    $$('#cwFilter button').forEach((b) => b.addEventListener('click', () => setCwFilter(Number(b.dataset.cwFilter))));
    $('#cwSend')?.addEventListener('click', () => sendCwMessage());
    $('#cwStop')?.addEventListener('click', () => stopCwMessage());
    $('#cwSpectrum')?.addEventListener('click', (e) => {
      const S = state.snapshot;
      if (!S || !state.cw.open) return;
      lockAutoFine(S);
      const rect = e.currentTarget.getBoundingClientRect();
      const center = Number(S.scope?.center || S.radio.freq);
      const span = Number(S.scope?.span || 50000);
      const hz = roundTuneHz(center - span / 2 + ((e.clientX - rect.left) / rect.width) * span, S);
      cmd('setFreq', { value: Math.max(30_000, hz), autoSideband: false });
    });
    window.addEventListener('resize', resizeCwSpectrum);
    updateCwComposer();
  }

  function ensureCwDecoder() {
    if (!window.CwDecoder) return null;
    const sr = Number(state.audio.ctx?.sampleRate) || 48000;
    if (state.cw.decoder && state.cw.decoder.sampleRate === sr) return state.cw.decoder;
    const S = state.snapshot;
    const pitch = Number(S?.levels?.CWPITCH ?? S?.radio?.cwPitch ?? 600);
    const wpm = Number(S?.levels?.KEYSPD ?? S?.radio?.keyerSpeed ?? 20);
    state.cw.decoder = new window.CwDecoder({
      sampleRate: sr,
      pitchHz: Number.isFinite(pitch) && pitch >= 300 && pitch <= 900 ? pitch : 600,
      targetPitchHz: Number.isFinite(pitch) && pitch >= 300 && pitch <= 900 ? pitch : 600,
      initialWpm: Number.isFinite(wpm) ? wpm : 20,
      // Le texte est produit uniquement par DeepCW. Le décodeur local
      // reste utilisé pour la tonalité, l'AGC et la jauge d'accord.
      onChar: () => {},
      onSpace: () => {},
      onStatus: (st) => {
        if (!state.cw.open) return;
        state.cw.signals = Array.isArray(st.signals) ? st.signals : [];
        setText('cwWpm', `~${st.wpm} WPM`);
        setText('cwPitch', `${Math.round(st.targetPitchHz || st.pitchHz)} Hz`);
        setText('cwTone', st.tone ? 'SIGNAL CW' : 'SILENCE');
        const tone = $('#cwTone');
        if (tone) tone.classList.toggle('active', !!st.tone);
      },
      onPitch: (hz) => setText('cwDetectedHz', `${Math.round(hz)} Hz`),
      onTune: (t) => { state.cw.lastTune = t; state.cw.tuneAt = performance.now(); updateCwTune(t); },
    });
    updateCwTune({ active: false, targetPitchHz: Number.isFinite(pitch) ? pitch : 600 });
    return state.cw.decoder;
  }

  function startDeepCw() {
    if (state.cw.deepWorker) {
      if (state.cw.multi.enabled) startDeepCwMulti();
      return;
    }
    if (typeof Worker === 'undefined') { setText('cwDecoderState', 'DEEPCW INDISPONIBLE'); return; }
    setText('cwDecoderState', 'DEEPCW CHARGEMENT');
    try {
      const w = new Worker('/cw-deep-worker.js', { type: 'module' });
      state.cw.deepWorker = w;
      state.cw.deepCommitted = '';
      state.cw.deepPending = '';
      w.onmessage = (event) => {
        const msg = event.data || {};
        if (msg.type === 'modelLoaded') {
          state.cw.deepReady = true;
          setText('cwDecoderState', 'DEEPCW PRÊT');
        } else if (msg.type === 'inferenceResult') {
          state.cw.deepBusy = false;
          const committed = (msg.segments || []).map((x) => x.text || '').join('');
          const pending = String(msg.pending || '');
          if (committed) state.cw.deepCommitted = (state.cw.deepCommitted + committed).slice(-6000);
          state.cw.deepPending = pending;
          const visible = state.cw.deepCommitted + state.cw.deepPending;
          if (visible) {
            if (!state.cw.useDeep) {
              state.cw.useDeep = true;
              const el = $('#cwDecoded'); if (el) el.textContent = '';
            }
            const el = $('#cwDecoded');
            if (el) {
              el.textContent = visible;
              el.scrollTop = el.scrollHeight;
            }
          }
        } else if (msg.type === 'error') {
          state.cw.deepBusy = false;
          state.cw.useDeep = false;
          state.cw.deepReady = false;
          setText('cwDecoderState', 'DEEPCW INDISPONIBLE');
          toast('DeepCW indisponible : décodage CW arrêté', 'warn', 5000);
        }
      };
      w.onerror = () => {
        state.cw.useDeep = false;
        state.cw.deepReady = false;
        state.cw.deepBusy = false;
        setText('cwDecoderState', 'DEEPCW INDISPONIBLE');
        toast('Worker DeepCW indisponible', 'error', 5000);
      };
      w.postMessage({ type: 'loadModel' });
      if (state.cw.multi.enabled) startDeepCwMulti();
    } catch (_) {
      state.cw.deepWorker = null;
      state.cw.deepReady = false;
      setText('cwDecoderState', 'DEEPCW INDISPONIBLE');
    }
  }

  function feedDeepCw(data) {
    const cw = state.cw;
    if (!cw.deepWorker || !cw.deepReady) return;
    const sr = Number(state.audio.ctx?.sampleRate) || 48000;
    // Rééchantillonnage exact vers 3,2 kHz : pré-filtre passe-bas puis
    // interpolation linéaire au bon instant. Une simple sous-échantillonnage
    // repliait le bruit HF dans la bande CW ; un rapport arrondi décalait la
    // durée sur les cartes à 44,1 kHz.
    const step = sr / 3200;
    const alpha = 1 - Math.exp(-2 * Math.PI * 1500 / sr);
    let prev = cw.deepPrev;
    let phase = cw.deepPhase;
    for (let i = 0; i < data.length; i++) {
      cw.deepLp += alpha * ((Number(data[i]) || 0) - cw.deepLp);
      const curr = cw.deepLp;
      if (prev === null) { prev = curr; continue; }
      phase += 1;
      if (phase >= step) {
        const f = clamp(step - (phase - 1), 0, 1);
        cw.deepAccum.push(clamp(prev + (curr - prev) * f, -1, 1));
        phase -= step;
      }
      prev = curr;
    }
    cw.deepPrev = prev;
    cw.deepPhase = phase;
    if (cw.deepBusy) return;
    const now = performance.now();
    if (now - (cw.deepLast || 0) < 1000 || cw.deepAccum.length < 400) return;
    cw.deepLast = now;
    const chunk = new Float32Array(cw.deepAccum);
    cw.deepAccum = [];
    cw.deepBusy = true;
    try { cw.deepWorker.postMessage({ type: 'runInference', audioBuffer: chunk }, [chunk.buffer]); } catch (_) {
      cw.deepBusy = false;
    }
  }

  function cwMultiPitchValue() {
    return clamp(Number(state.cw.multi.pitch) || 1000, 400, 1200);
  }

  function cwMultiBandpass(fc, sr) {
    const w0 = 2 * Math.PI * fc / sr;
    const alpha = Math.sin(w0) / (2 * 8);
    const a0 = 1 + alpha;
    return {
      b0: alpha / a0, b1: 0, b2: -alpha / a0,
      a1: -2 * Math.cos(w0) / a0, a2: (1 - alpha) / a0,
      x1: 0, x2: 0, y1: 0, y2: 0,
    };
  }

  function cwMultiBandpassSample(f, x) {
    const y = f.b0 * x + f.b1 * f.x1 + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
    f.x2 = f.x1; f.x1 = x;
    f.y2 = f.y1; f.y1 = y;
    return y;
  }

  function renderCwMultiOutput() {
    const m = state.cw.multi;
    const el = $('#cwDecoded2');
    if (!el) return;
    const visible = `${m.committed || ''}${m.pending || ''}`;
    if (el.textContent !== visible) el.textContent = visible;
    el.scrollTop = el.scrollHeight;
  }

  function syncCwMultiUi() {
    const m = state.cw.multi;
    const on = $('#cwMultiOn');
    if (on) on.checked = !!m.enabled;
    const pitch = $('#cwMultiPitch');
    if (pitch && document.activeElement !== pitch) pitch.value = String(cwMultiPitchValue());
    if (pitch) pitch.disabled = !m.enabled;
    const scan = $('#cwMultiScan');
    if (scan) scan.disabled = !m.enabled;
    const panel = $('#cwMultiPanel');
    if (panel) panel.hidden = !m.enabled;
    const second = $('#cwDecoded2');
    if (second) second.hidden = !m.enabled;
    const label = $('#cwMultiPitchLabel');
    if (label) label.textContent = `${cwMultiPitchValue()} Hz`;
    const stateEl = $('#cwMultiState');
    if (stateEl) {
      if (!m.enabled) stateEl.textContent = '—';
      else if (!m.worker || !m.ready) stateEl.textContent = 'CHARGEMENT';
      else stateEl.textContent = 'PRÊT';
    }
    renderCwMultiOutput();
  }

  function resetCwMultiChannel() {
    const m = state.cw.multi;
    m.filter = null;
    m.filterPitch = 0;
    m.accum = [];
    m.prev = null;
    m.phase = 0;
    m.lp = 0;
    m.last = 0;
    m.busy = false;
    m.committed = '';
    m.pending = '';
    if (m.worker && m.ready) {
      try { m.worker.postMessage({ type: 'reset' }); } catch (_) {}
    }
    renderCwMultiOutput();
  }

  function setCwMultiPitch(value, options = {}) {
    const m = state.cw.multi;
    const next = clamp(Math.round(Number(value) || cwMultiPitchValue()), 400, 1200);
    if (next === cwMultiPitchValue() && !options.force) return;
    m.pitch = next;
    const input = $('#cwMultiPitch');
    if (input && input.value !== String(next)) input.value = String(next);
    try { localStorage.setItem('shackcore.cwMultiPitch', String(next)); } catch (_) {}
    resetCwMultiChannel();
    syncCwMultiUi();
  }

  function startDeepCwMulti() {
    const m = state.cw.multi;
    if (!m.enabled || m.worker) return;
    if (typeof Worker === 'undefined') { syncCwMultiUi(); return; }
    try {
      const w = new Worker('/cw-deep-worker.js', { type: 'module' });
      m.worker = w;
      m.ready = false;
      m.busy = false;
      w.onmessage = (event) => {
        const msg = event.data || {};
        if (msg.type === 'modelLoaded') {
          m.ready = true;
          syncCwMultiUi();
        } else if (msg.type === 'inferenceResult') {
          m.busy = false;
          const committed = (msg.segments || []).map((x) => x.text || '').join('');
          if (committed) m.committed = (m.committed + committed).slice(-6000);
          m.pending = String(msg.pending || '');
          renderCwMultiOutput();
        } else if (msg.type === 'error') {
          m.ready = false;
          m.busy = false;
          syncCwMultiUi();
          toast('DeepCW 2e signal indisponible', 'warn', 4000);
        }
      };
      w.onerror = () => {
        m.ready = false;
        m.busy = false;
        syncCwMultiUi();
        toast('Worker DeepCW 2e signal indisponible', 'error', 4000);
      };
      w.postMessage({ type: 'loadModel' });
      syncCwMultiUi();
    } catch (_) {
      m.worker = null;
      m.ready = false;
      syncCwMultiUi();
    }
  }

  function stopDeepCwMulti() {
    const m = state.cw.multi;
    if (m.worker) {
      try { m.worker.terminate(); } catch (_) {}
    }
    m.worker = null;
    m.ready = false;
    m.busy = false;
    m.accum = [];
    m.prev = null;
    m.phase = 0;
    m.lp = 0;
    m.last = 0;
    m.committed = '';
    m.pending = '';
    m.filter = null;
    m.filterPitch = 0;
    syncCwMultiUi();
  }

  function setCwMultiEnabled(enabled) {
    const m = state.cw.multi;
    m.enabled = !!enabled;
    if (m.enabled) startDeepCwMulti();
    else stopDeepCwMulti();
    syncCwMultiUi();
    try { localStorage.setItem('shackcore.cwMulti', m.enabled ? '1' : '0'); } catch (_) {}
  }

  function cwScanSecondSignal() {
    const main = Number(state.cw.decoder?.detectedPitchHz) || cwMultiPitchValue();
    const signals = Array.isArray(state.cw.signals) ? state.cw.signals : [];
    const candidate = signals.find((s) => s && s.confidence >= 2.5 && Math.abs(s.f - main) >= 80);
    if (!candidate) {
      toast('Aucun second signal CW détecté', 'warn', 3000);
      return;
    }
    if (!state.cw.multi.enabled) setCwMultiEnabled(true);
    setCwMultiPitch(candidate.f);
    syncCwMultiUi();
    toast(`2e signal CW : ${Math.round(candidate.f)} Hz`, 'info', 2500);
  }

  function feedDeepCwMulti(data) {
    const m = state.cw.multi;
    if (!m.enabled || !m.worker || !m.ready) return;
    const sr = Number(state.audio.ctx?.sampleRate) || 48000;
    const pitch = cwMultiPitchValue();
    if (!m.filter || m.filterPitch !== pitch) {
      m.filter = cwMultiBandpass(pitch, sr);
      m.filterPitch = pitch;
      m.prev = null;
      m.phase = 0;
      m.lp = 0;
      m.accum = [];
    }
    const step = sr / 3200;
    const alpha = 1 - Math.exp(-2 * Math.PI * 1500 / sr);
    let prev = m.prev;
    let phase = m.phase;
    let lp = m.lp;
    for (let i = 0; i < data.length; i++) {
      const filtered = cwMultiBandpassSample(m.filter, Number(data[i]) || 0);
      lp += alpha * (filtered - lp);
      if (prev === null) { prev = lp; continue; }
      phase += 1;
      if (phase >= step) {
        const f = clamp(step - (phase - 1), 0, 1);
        m.accum.push(clamp(prev + (lp - prev) * f, -1, 1));
        phase -= step;
      }
      prev = lp;
    }
    m.prev = prev;
    m.phase = phase;
    m.lp = lp;
    if (m.busy) return;
    const now = performance.now();
    if (now - (m.last || 0) < 1000 || m.accum.length < 400) return;
    m.last = now;
    const chunk = new Float32Array(m.accum);
    m.accum = [];
    m.busy = true;
    try { m.worker.postMessage({ type: 'runInference', audioBuffer: chunk }, [chunk.buffer]); } catch (_) {
      m.busy = false;
    }
  }

  function stopDeepCw() {
    if (state.cw.deepWorker) {
      try { state.cw.deepWorker.terminate(); } catch (_) {}
    }
    state.cw.deepWorker = null;
    state.cw.useDeep = false;
    state.cw.deepReady = false;
    state.cw.deepAccum = [];
    state.cw.deepCommitted = '';
    state.cw.deepPending = '';
    state.cw.deepPhase = 0;
    state.cw.deepLast = 0;
    state.cw.deepBusy = false;
    state.cw.deepPrev = null;
    state.cw.deepLp = 0;
    setText('cwDecoderState', 'DEEPCW');
    stopDeepCwMulti();
  }


  async function attachCwTap(ctx, inputGainNode) {
    if (!ctx || !ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') {
      state.cw.audioError = 'AudioWorklet non disponible dans ce navigateur.';
      return;
    }
    try {
      if (state.cw.workletCtx !== ctx) {
        await ctx.audioWorklet.addModule('/cw-worklet.js');
        state.cw.workletCtx = ctx;
      }
      if (state.cw.tap) return;
      const tap = new AudioWorkletNode(ctx, 'cw-tap', {
        numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1,
      });
      const silent = ctx.createGain();
      silent.gain.value = 0;
      inputGainNode.connect(tap);
      tap.connect(silent);
      silent.connect(ctx.destination);
      tap.port.onmessage = (event) => {
        const S = state.snapshot;
        if (!S) return;
        const data = event.data;
        if (state.cw.open && state.cw.decoder && isCwMode(S.radio.mode)
            && !S.radio.ptt && !S.cw?.active) {
          state.cw.decoder.pushSamples(data);
          feedDeepCw(data);
          feedDeepCwMulti(data);
        }
        if (state.rtty.open && !state.rtty.serverRx && state.rtty.decoder
            && !!sidebandOfMode(S.radio.mode)
            && !S.radio.ptt && !state.rtty.tx.active) {
          state.rtty.decoder.pushSamples(data);
          state.rtty.altDecoder?.pushSamples(data);
          if (state.rtty.useDeep && state.rtty.deepWorker) {
            try {
              const copy = new Float32Array(data);
              state.rtty.deepWorker.postMessage({ type: 'audio', samples: copy }, [copy.buffer]);
            } catch (_) {}
          }
        }
        // La fenêtre SSTV force déjà USB/LSB. On ne dépend pas du libellé
        // CAT ni d'un éventuel PTT périmé : sinon la réception restait
        // silencieuse alors que l'audio était bien présent.
        // La réception SSTV est exclusivement côté serveur (Worker WFWEB).

        if (state.js8.open && !state.js8.serverRx
            && (S.radio.mode === 'USB' || S.radio.mode === 'LSB')
            && !S.radio.ptt && !state.js8.txBusy) {
          feedJs8Audio(data);
        }
        if (state.rade.open && state.rade.enabled && !S.radio.ptt) {
          feedRadeRx(data);
        }
      };
      tap.port.postMessage({ type: 'enabled', value: !!(state.cw.open || state.rtty.open || state.sstv.open || state.js8.open || state.rade.open) });
      state.cw.tap = tap;
      state.cw.tapSink = silent;
      state.cw.audioError = '';
    } catch (err) {
      state.cw.audioError = 'Taper audio CW : ' + err.message;
    }
  }

  function refreshAudioTap() {
    if (state.cw.tap) {
      try {
        state.cw.tap.port.postMessage({ type: 'enabled', value: !!(state.cw.open || state.rtty.open || state.sstv.open || state.js8.open || state.rade.open) });
      } catch (_) {}
    }
  }

  async function stopCwServerRx() {
    if (state.cw.serverTimer) { clearInterval(state.cw.serverTimer); state.cw.serverTimer = null; }
    state.cw.serverRx = false;
    state.cw.serverText = '';
    await api('/api/cw/rx/stop', {}).catch(() => {});
  }

  async function pollCwServerRx() {
    if (!state.cw.open) return;
    const epoch = state.cw.rxEpoch || 0;
    try {
      const data = await api('/api/cw/rx/status');
      if (epoch !== (state.cw.rxEpoch || 0)) return;
      const rx = data?.cw;
      if (!rx) return;
      if (rx.inputError) {
        state.cw.serverRx = false;
        setText('cwAudioState', 'AUDIO CW SERVEUR INDISPONIBLE');
        return;
      }
      if (typeof rx.text === 'string' && rx.text !== state.cw.serverText) {
        state.cw.serverText = rx.text;
        if (!state.cw.deepReady && !state.cw.useDeep) {
          const el = $('#cwDecoded');
          if (el) { el.textContent = rx.text; el.scrollTop = el.scrollHeight; }
        }
      }
      if (state.cw.deepReady) setText('cwDecoderState', 'DEEPCW · SERVEUR');
      else setText('cwDecoderState', 'SERVEUR');
      setText('cwWpm', `~${Math.round(rx.wpm || 0)} WPM`);
      setText('cwPitch', `${Math.round(rx.pitchHz || 600)} Hz`);
      setText('cwDetectedHz', `${Math.round(rx.detectedHz || 0)} Hz`);
      setText('cwTone', rx.tone ? 'SIGNAL CW' : 'SILENCE');
      const tone = $('#cwTone'); if (tone) tone.classList.toggle('active', !!rx.tone);
    } catch (err) {
      console.debug('[CW serveur]', err.message);
    }
  }

  async function startCwServerRx() {
    state.cw.serverRx = true;
    state.cw.serverText = '';
    const S = state.snapshot;
    const pitch = Number(S?.levels?.CWPITCH ?? S?.radio?.cwPitch ?? 600);
    try {
      const data = await api('/api/cw/rx/start', { pitchHz: Number.isFinite(pitch) ? pitch : 600 });
      if (data?.cw?.error) {
        state.cw.serverRx = false;
        setText('cwAudioState', 'CW RX SERVEUR : ' + data.cw.error);
        startDeepCw();
        return;
      }
      const el = $('#cwDecoded'); if (el) el.textContent = '';
      if (state.cw.serverTimer) clearInterval(state.cw.serverTimer);
      state.cw.serverTimer = setInterval(pollCwServerRx, 700);
      void pollCwServerRx();
    } catch (err) {
      state.cw.serverRx = false;
      setText('cwAudioState', 'CW RX SERVEUR : ' + err.message);
      startDeepCw();
    }
  }

  async function clearCwDecoded() {
    const el = $('#cwDecoded'); if (el) el.textContent = '';
    state.cw.rxEpoch = (state.cw.rxEpoch || 0) + 1;
    state.cw.serverText = '';
    state.cw.decoder?.reset();
    stopDeepCw();
    await stopCwServerRx();
    if (!state.cw.open) return;
    await startCwServerRx();
    if (state.cw.open) startDeepCw();
  }

  function setCwIntegratedBar(id, fraction, value) {
    const track = document.getElementById(id);
    if (!track) return;
    const segs = track.children;
    const active = Math.round(clamp(Number(fraction) || 0, 0, 1) * segs.length);
    for (let i = 0; i < segs.length; i++) {
      const on = i < active;
      if (segs[i].classList.contains('on') !== on) segs[i].classList.toggle('on', on);
    }
    const out = document.getElementById(id + 'Val');
    if (out) out.textContent = value;
  }

  function renderCwIntegratedMeters(S) {
    if (!S) return;
    const s = sMeterSpec(S);
    const p = powerMeterSpec(S);
    const a = alcMeterSpec(S);
    setCwIntegratedBar('cwBarS', s.fraction, s.readout);
    setCwIntegratedBar('cwBarPO', p.fraction, Math.round(S.meter?.power || 0) + ' W');
    setCwIntegratedBar('cwBarALC', a.fraction, Math.round((S.meter?.alc || 0) * 100) + ' %');
  }

  function enterCwIntegrated() {
    const integrated = $('#cwIntegrated');
    const screen = $('#screen');
    const overlay = $('#cwOverlay');
    if (!integrated || !screen || state.cw.integrated) return;
    const scope = $('#scopeZone');
    const softkeys = $('.screen-softkeys');
    const columns = overlay?.querySelector('.cw-columns');
    const filter = $('#cwFilter');
    const auto = $('#cwAuto');
    const multiBar = overlay?.querySelector('.cw-multi-bar');
    const rowActions = overlay?.querySelector('.cw-row-actions');
    if (!scope || !softkeys || !columns) return;
    integrated.hidden = false;
    $('#cwIntScopeSlot')?.appendChild(scope);
    $('#cwIntSoftkeysSlot')?.appendChild(softkeys);
    if (filter) $('#cwIntFilterSlot')?.appendChild(filter);
    if (auto) $('#cwIntControls')?.appendChild(auto);
    if (multiBar) $('#cwIntControls')?.appendChild(multiBar);
    if (rowActions) $('#cwIntActions')?.appendChild(rowActions);
    $('#cwIntWork')?.appendChild(columns);
    screen.classList.add('cw-integrated');
    if (overlay) overlay.hidden = true;
    state.cw.integrated = true;
    const src = $('#cwDecoderState');
    const dst = $('#cwIntState');
    if (src && dst) {
      state.cw.intStateObserver?.disconnect();
      dst.textContent = src.textContent;
      state.cw.intStateObserver = new MutationObserver(() => { dst.textContent = src.textContent; });
      state.cw.intStateObserver.observe(src, { childList: true, characterData: true, subtree: true });
    }
    updateCwMeta(state.snapshot);
    if (state.snapshot) renderMeter(state.snapshot);
    requestAnimationFrame(() => {
      resizeScope();
      markScopeDirty();
      drawScope();
    });
  }

  function leaveCwIntegrated() {
    if (!state.cw.integrated) return;
    const integrated = $('#cwIntegrated');
    const screen = $('#screen');
    const overlay = $('#cwOverlay');
    const main = $('.screen-main');
    const scope = $('#scopeZone');
    const softkeys = $('.screen-softkeys');
    const columns = overlay?.querySelector('.cw-columns') || $('#cwIntWork .cw-columns');
    const filter = $('#cwFilter');
    const auto = $('#cwAuto');
    const multiBar = overlay?.querySelector('.cw-multi-bar') || $('#cwIntControls .cw-multi-bar');
    const rowActions = overlay?.querySelector('.cw-row-actions') || $('#cwIntActions .cw-row-actions, #cwIntControls .cw-row-actions');
    state.cw.intStateObserver?.disconnect();
    state.cw.intStateObserver = null;
    if (scope && main) main.appendChild(scope);
    if (softkeys && screen && integrated) screen.insertBefore(softkeys, integrated);
    if (filter) {
      const head = overlay?.querySelector('.cw-head');
      const close = $('#cwClose');
      if (head && close) head.insertBefore(filter, close);
    }
    if (auto) overlay?.querySelector('.cw-tune-head')?.appendChild(auto);
    // Les colonnes déplacées contiennent elles-mêmes la barre MULTI et les
    // actions LOG/MACROS/AIDE : il faut les remettre dans la fenêtre CW avant
    // de réinsérer ces sous-éléments dans leurs parents d'origine.
    if (columns) {
      const windowEl = overlay?.querySelector('.cw-window');
      const foot = overlay?.querySelector('.cw-foot');
      if (windowEl && foot) windowEl.insertBefore(columns, foot);
    }
    if (multiBar) {
      const decodeCard = overlay?.querySelector('.cw-decode-card');
      if (decodeCard) decodeCard.appendChild(multiBar);
    }
    if (rowActions) overlay?.querySelector('.cw-macro-tools')?.appendChild(rowActions);
    if (integrated) integrated.hidden = true;
    screen?.classList.remove('cw-integrated');
    if (overlay) overlay.hidden = true;
    state.cw.integrated = false;
    requestAnimationFrame(() => {
      resizeScope();
      markScopeDirty();
      drawScope();
    });
  }

  // ---------------------------------------------------- modes intégrés (hors CW/RADE)
  // Chaque mode réutilise le scope RF, le waterfall et les touches d'écran
  // d'origine. Seuls ses contrôles, son état et ses panneaux sont déplacés.
  const MODE_INTEGRATION = {
    rtty: {
      title: 'RTTY', kicker: 'MODE RTTY · AFSK', overlay: '#rttyOverlay',
      vfo: '.cw-head .cw-freq-block', close: '#rttyClose',
      filter: '#rttyFilter', extras: ['#rttyAuto', '#rttyAfc'], extraParent: '.cw-tune-head',
      rowActions: '.cw-row-actions', rowParent: '.cw-macro-tools',
      state: '#rttyAudioState', stateParent: '.cw-decode-status', stateBefore: '#rttySidebandState',
      columns: '.cw-columns', window: '.cw-window', footer: '.cw-foot',
    },
    js8: {
      title: 'JS8', kicker: 'MODE NUMÉRIQUE · 8-FSK', overlay: '#js8Overlay',
      vfo: '.cw-head .cw-freq-block', close: '#js8Close',
      filter: '#js8Filter', extras: [],
      rowActions: '.cw-row-actions', rowParent: '.cw-macro-tools',
      state: '#js8RxState', stateParent: '.js8-log-card .cw-card-head',
      columns: '.js8-columns', window: '.cw-window', footer: '.cw-foot',
    },
    sstv: {
      title: 'SSTV', kicker: 'MODE IMAGE · AFSK', overlay: '#sstvOverlay',
      vfo: '.cw-head .cw-freq-block', close: '#sstvClose',
      filter: '#sstvFilter', extras: [],
      rowActions: '.cw-row-actions', rowParent: '.cw-macro-tools',
      state: '#sstvRxState', stateParent: '.sstv-image-card .cw-card-head',
      columns: '.sstv-columns', window: '.cw-window', footer: '.cw-foot',
    },
    mercury: {
      title: 'MERCURY', kicker: 'MODE HF · ARQ OFDM', overlay: '#mercuryOverlay',
      vfo: '.cw-head .cw-freq-block', close: '#mercuryClose',
      filter: null, extras: [],
      rowActions: '.cw-row-actions', rowParent: '.cw-macro-tools',
      state: '.mercury-head-state', stateHeader: true,
      columns: '.mercury-grid', window: '.cw-window', footer: '.cw-foot',
    },
    rade: {
      title: 'RADEv1', kicker: 'VOIX NUMÉRIQUE · RADE V1', overlay: '#radeOverlay',
      vfo: '.cw-head .cw-freq-block', close: '#radeClose',
      filter: '#radeFilter', extras: [],
      rowActions: '.cw-row-actions', rowParent: '.rade-tool-row',
      state: '#radeRxState', stateParent: '.rade-info-card .cw-card-head',
      columns: '.rade-layout', window: '.cw-window', footer: '.cw-foot',
    },
  };

  function renderModeIntegratedMeters(S) {
    if (!S) return;
    const s = sMeterSpec(S);
    const p = powerMeterSpec(S);
    const a = alcMeterSpec(S);
    setCwIntegratedBar('modeBarS', s.fraction, s.readout);
    setCwIntegratedBar('modeBarPO', p.fraction, Math.round(S.meter?.power || 0) + ' W');
    setCwIntegratedBar('modeBarALC', a.fraction, Math.round((S.meter?.alc || 0) * 100) + ' %');
  }

  function updateModeIntegratedHeader(S = state.snapshot) {
    if (!state.modeIntegrated) return;
    setText('modeIntVfoB', S?.radio?.freqB ? fmtHz(roundTuneHz(S.radio.freqB, S)) : '—');
  }

  function enterModeIntegrated(mode) {
    const cfg = MODE_INTEGRATION[mode];
    const shell = $('#modeIntegrated');
    const screen = $('#screen');
    if (!cfg || !shell || !screen) return;
    if (state.modeIntegrated && state.modeIntegrated !== mode) leaveModeIntegrated(state.modeIntegrated);
    const overlay = $(cfg.overlay);
    const scope = $('#scopeZone');
    const softkeys = $('.screen-softkeys');
    const main = $('.screen-main');
    if (!overlay || !scope || !softkeys || !main) return;
    const vfo = overlay.querySelector(cfg.vfo);
    const close = overlay.querySelector(cfg.close);
    const filter = cfg.filter ? overlay.querySelector(cfg.filter) : null;
    const stateEl = overlay.querySelector(cfg.state);
    const rowActions = overlay.querySelector(cfg.rowActions);
    const columns = overlay.querySelector(cfg.columns);
    const windowEl = overlay.querySelector(cfg.window);
    const footer = overlay.querySelector(cfg.footer);
    const extras = (cfg.extras || []).map((sel) => overlay.querySelector(sel)).filter(Boolean);
    const head = overlay.querySelector('.cw-head');
    const rowParent = overlay.querySelector(cfg.rowParent);
    const extraParent = cfg.extraParent ? overlay.querySelector(cfg.extraParent) : null;
    const stateParent = cfg.stateParent ? overlay.querySelector(cfg.stateParent) : null;
    const stateBefore = cfg.stateBefore ? overlay.querySelector(cfg.stateBefore) : null;
    if (!columns || !windowEl) return;
    shell.classList.remove('mode-rtty', 'mode-js8', 'mode-sstv', 'mode-mercury');
    shell.classList.add('mode-' + mode);
    shell.setAttribute('aria-label', 'Mode ' + cfg.title + ' intégré');
    setText('modeIntKicker', cfg.kicker);
    setText('modeIntTitle', cfg.title);
    $('#modeIntScopeSlot')?.appendChild(scope);
    $('#modeIntSoftkeysSlot')?.appendChild(softkeys);
    if (vfo) $('#modeIntVfoSlot')?.appendChild(vfo);
    if (filter) $('#modeIntFilterSlot')?.appendChild(filter);
    for (const el of extras) $('#modeIntActions')?.appendChild(el);
    if (rowActions) $('#modeIntActions')?.appendChild(rowActions);
    if (stateEl) $('#modeIntStateSlot')?.appendChild(stateEl);
    if (close) $('#modeIntCloseSlot')?.appendChild(close);
    $('#modeIntWork')?.appendChild(columns);
    shell.classList.toggle('mode-has-controls', !!$('#modeIntControls')?.children.length);
    shell.hidden = false;
    screen.classList.add('mode-integrated');
    overlay.hidden = true;
    state.modeIntegrated = mode;
    state.modeIntegrationRefs = {
      mode, cfg, overlay, shell, screen, main, scope, softkeys, vfo, close, filter, stateEl,
      rowActions, columns, windowEl, footer, extras, head, rowParent, extraParent, stateParent, stateBefore,
    };
    updateModeIntegratedHeader(state.snapshot);
    if (state.snapshot) renderMeter(state.snapshot);
    requestAnimationFrame(() => {
      resizeScope();
      markScopeDirty();
      drawScope();
    });
  }

  function leaveModeIntegrated(mode = state.modeIntegrated) {
    if (state.modeIntegrated !== mode) return;
    const cfg = MODE_INTEGRATION[mode];
    const refs = state.modeIntegrationRefs;
    if (!cfg || !refs) return;
    const {
      overlay, shell, screen, main, scope, softkeys, vfo, close, filter, stateEl,
      rowActions, columns, windowEl, footer, extras, head, rowParent, extraParent, stateParent, stateBefore,
    } = refs;
    if (scope && main) main.appendChild(scope);
    if (softkeys && screen && shell) screen.insertBefore(softkeys, shell);
    if (columns && windowEl && footer) windowEl.insertBefore(columns, footer);
    if (rowActions && rowParent) rowParent.appendChild(rowActions);
    for (const el of extras) {
      if (extraParent) extraParent.appendChild(el);
    }
    if (cfg.stateHeader) {
      if (head) {
        if (vfo) head.appendChild(vfo);
        if (stateEl) head.appendChild(stateEl);
        if (close) head.appendChild(close);
      }
    } else {
      if (stateEl && stateParent) {
        if (stateBefore) stateParent.insertBefore(stateEl, stateBefore);
        else stateParent.appendChild(stateEl);
      }
      if (head) {
        if (vfo) head.appendChild(vfo);
        if (filter) head.appendChild(filter);
        if (close) head.appendChild(close);
      }
    }
    if (shell) {
      shell.hidden = true;
      shell.classList.remove('mode-rtty', 'mode-js8', 'mode-sstv', 'mode-mercury', 'mode-has-controls');
    }
    screen?.classList.remove('mode-integrated');
    overlay.hidden = true;
    state.modeIntegrated = null;
    state.modeIntegrationRefs = null;
    setText('modeIntKicker', 'MODE');
    setText('modeIntTitle', '—');
    requestAnimationFrame(() => {
      resizeScope();
      markScopeDirty();
      drawScope();
    });
  }

  function openCwWindow() {
    const overlay = $('#cwOverlay');
    if (!overlay) return;
    if (state.cw.open) return;
    if (state.rtty.open) closeRttyWindow({ restore: false });
    if (state.sstv.open) closeSstvWindow({ restore: false });
    if (state.js8.open) closeJs8Window({ restore: false });
    if (state.rade.open) closeRadeWindow({ restore: false });
    ensureCwDecoder();
    state.cw.decoder?.reset();
    void startCwServerRx();
    // DeepCW reste le décodeur de texte principal tant qu'il est disponible ;
    // le serveur fournit le repli CW2/Hamfist et les mesures de tonalité.
    startDeepCw();
    refreshModeCqMessages();
    state.cw.returnCtx = captureVoiceContext();
    state.cw.open = true;
    armModeOpenAlign('CW', state.snapshot);
    state.cw.needsFilter = true;
    state.cw.dismissed = false;
    state.cw.vfoDir = cwModeDir(state.snapshot);
    // Le mode CW est maintenant intégré à l'écran principal : on réutilise
    // le scope RF d'origine, les touches d'écran et les panneaux de décodage
    // et d'émission existants, sans fenêtre dédiée avec un second spectre.
    overlay.hidden = true;
    enterCwIntegrated();
    refreshAudioTap();
    updateCwMeta(state.snapshot);
    updateCwTxUi();
    updateCwComposer();
    void applyModeProfile('CW');
    requestAnimationFrame(() => { resizeCwSpectrum(); state.cw.lastSpectrum = 0; });
  }

  function closeCwWindow(options = {}) {
    const overlay = $('#cwOverlay');
    if (!overlay || !state.cw.open) return;
    const ctx = state.cw.returnCtx;
    const restore = options.restore !== false;
    stopCwAuto();
    if (state.snapshot?.cw?.active) stopCwMessage(true);
    state.cw.open = false;
    if (state.openAlign?.mode === 'CW') state.openAlign = null;
    state.cw.dismissed = isCwMode(state.snapshot?.radio?.mode);
    leaveCwIntegrated();
    overlay.hidden = true;
    refreshAudioTap();
    state.cw.decoder?.reset();
    void stopCwServerRx();
    stopDeepCw();
    state.cw.returnCtx = null;
    restoreModeAfterVoice(restore, ctx);
  }

  function syncCwWindow(S) {
    if (!S) return;
    const tx = !!S.radio.ptt || !!S.cw?.active;
    if (tx && state.cw.auto.active) stopCwAuto('Pause pendant l’émission');
    if (tx && !state.cw.wasTx) state.cw.decoder?.reset();
    state.cw.wasTx = tx;
    const inCw = isCwMode(S.radio.mode);
    if (inCw) {
      if (state.startupComplete && !state.cw.open && !state.cw.dismissed) openCwWindow();
      if (state.cw.open) {
        if (state.cw.needsFilter) applyCwDefaultFilter();
        maybeRestoreCwSyncShift(S);
        updateCwMeta(S);
        updateCwTxUi();
      }
    } else {
      if (state.cw.open) closeCwWindow({ restore: false });
      state.cw.dismissed = false;
    }
  }

  function updateCwMeta(S = state.snapshot) {
    if (!S) return;
    const radioPitch = Number(S.levels?.CWPITCH ?? S.radio.cwPitch ?? 600);
    if (state.cw.decoder && Number.isFinite(radioPitch) && radioPitch >= 300 && radioPitch <= 900) {
      state.cw.decoder.setTargetPitch(radioPitch);
      if (state.cw.serverRx && state.cw.lastServerPitch !== radioPitch) {
        state.cw.lastServerPitch = radioPitch;
        api('/api/cw/rx/pitch', { pitchHz: radioPitch }).catch(() => {});
      }
    }
    setText('cwVfoLabel', 'VFO ' + (S.radio.vfo || 'A'));
    setText('cwFreq', fmtHz(roundTuneHz(S.radio.freq, S)));
    setText('cwIntVfoLabel', 'VFO ' + (S.radio.vfo || 'A'));
    setText('cwIntFreq', fmtHz(roundTuneHz(S.radio.freq, S)));
    setText('cwIntVfoB', S.radio.freqB ? fmtHz(roundTuneHz(S.radio.freqB, S)) : '—');
    setText('cwScopeState', S.scope?.trueData ? (S.scope.stale ? 'SCOPE PÉRIMÉ' : 'SCOPE RF CI-V') : 'SCOPE INDISPONIBLE');
    setText('cwAudioState', state.cw.audioError
      ? 'AUDIO CW INDISPONIBLE'
      : state.audio.active ? 'AUDIO RX ACTIF' : 'AUDIO RX INACTIF');
    setText('cwTxState', S.cw?.active ? 'ÉMISSION' : 'PRÊT');
    $$('#cwFilter button').forEach((b) => b.classList.toggle('active', Number(b.dataset.cwFilter) === S.radio.filter));
  }

  function cwEstimateSeconds(text, wpm) {
    const table = window.CW_MORSE_TABLE || {};
    const reverse = {};
    for (const [code, ch] of Object.entries(table)) reverse[ch] = code;
    let units = 0;
    const words = String(text || '').toUpperCase().split(' ').filter(Boolean);
    words.forEach((word, wi) => {
      if (wi > 0) units += 7;
      let joined = 0;
      [...word].forEach((ch, ci) => {
        if (ch === '^') { joined = 2; return; }
        const code = reverse[ch];
        units += code ? [...code].reduce((n, el) => n + (el === '-' ? 3 : 1), 0) + (code.length - 1) : 10;
        if (ci < word.length - 1) units += joined === 2 ? 1 : 3;
        if (joined) joined -= 1;
      });
    });
    return (units * 1.2) / Math.max(6, Math.min(48, Number(wpm) || 20));
  }

  function updateCwComposer() {
    const msg = $('#cwMessage');
    const wpm = Number($('#cwWpmSelect')?.value) || 20;
    const text = msg?.value || '';
    setText('cwCount', `${text.length}/300`);
    const sec = cwEstimateSeconds(text, wpm);
    setText('cwEstimate', `≈ ${sec < 60 ? Math.ceil(sec) + ' s' : (sec / 60).toFixed(1) + ' min'}`);
    updateCwTxUi();
  }

  function updateCwTxUi() {
    const cw = state.snapshot?.cw || {};
    const active = !!cw.active;
    const send = $('#cwSend');
    const stop = $('#cwStop');
    if (send) {
      send.disabled = active || !!state.cw.txPending;
      send.textContent = active ? 'ENVOI…' : 'ENVOYER';
    }
    if (stop) stop.disabled = !active;
    setText('cwTxState', active ? 'ÉMISSION' : (cw.status === 'sent' ? 'ENVOYÉ' : 'PRÊT'));
    let status = `Le keyer interne de l’${selectedRigModel()} effectue l’émission.`;
    if (active) status = `Émission en cours · ${cw.chars || 0} caractères · ${cw.wpm || 20} WPM`;
    else if (cw.status === 'sent') status = 'Message CW terminé. Réglages du poste restaurés.';
    else if (cw.status === 'stopped') status = 'Émission CW arrêtée.';
    else if (cw.status === 'error') status = cw.error || 'Erreur d’émission CW.';
    else if (state.cw.audioError) status = state.cw.audioError + ' (décodage indisponible)';
    setText('cwTxStatus', status);
  }

  async function sendCwMessage() {
    const text = $('#cwMessage')?.value || '';
    const wpm = Number($('#cwWpmSelect')?.value) || 20;
    if (!text.trim()) { toast('Message CW vide', 'warn'); return; }
    if (!ensurePower()) return;
    state.cw.txPending = true;
    updateCwTxUi();
    const res = await cmd('cwSend', { text, wpm }, { silent: true });
    state.cw.txPending = false;
    if (!res || res.ok === false) {
      toast(res?.error || 'Émission CW refusée', 'error', 4200);
      updateCwTxUi();
      return;
    }
    updateCwTxUi();
  }

  async function stopCwMessage(silent = false) {
    state.cw.txPending = false;
    const res = await cmd('cwStop', {}, { silent: true });
    if (!silent && res?.ok === false) toast(res.error || 'Arrêt CW impossible', 'error');
    updateCwTxUi();
  }

  function cwModeDir(S = state.snapshot) {
    const mode = String(S?.radio?.mode || 'CW').toUpperCase();
    return (mode === 'CWR' || mode === 'CW-R') ? -1 : 1;
  }

  function updateCwAutoUi() {
    const a = state.cw.auto;
    const b = $('#cwAuto');
    if (!b) return;
    b.classList.toggle('active', !!a.active);
    b.textContent = a.active ? 'AUTO ●' : 'AUTO';
    b.title = a.active ? 'Arrêter le centrage automatique' : 'Centrer automatiquement le VFO';
  }

  function startCwAuto() {
    if (!state.cw.open || !isCwMode(state.snapshot?.radio?.mode)) {
      toast('Activez d’abord le mode CW', 'warn');
      return;
    }
    const a = state.cw.auto;
    a.active = true;
    a.dir = state.cw.vfoDir || cwModeDir();
    a.checked = false;
    a.pending = null;
    a.steps = 0;
    a.busy = false;
    a.lastFreq = Number(state.snapshot?.radio?.freq) || null;
    a.lastFreqAt = Date.now();
    a.lastSignalAt = Date.now();
    a.pending = null;
    if (a.timer) clearInterval(a.timer);
    a.timer = setInterval(cwAutoTick, 650);
    updateCwAutoUi();
    updateCwTune(state.cw.lastTune || { active: false });
    toast('Auto-centrage CW activé — le VFO sera ajusté par pas de 10 Hz', 'info', 2400);
    cwAutoTick();
  }

  function stopCwAuto(message) {
    const a = state.cw.auto;
    if (!a.active && !a.timer) return;
    if (a.timer) clearInterval(a.timer);
    a.timer = null;
    a.active = false;
    a.busy = false;
    a.pending = null;
    updateCwAutoUi();
    updateCwTune(state.cw.lastTune || { active: false });
    if (message) toast(message, 'info', 2200);
  }

  function toggleCwAuto() {
    if (state.cw.auto.active) stopCwAuto('Auto-centrage arrêté');
    else startCwAuto();
  }

  async function cwAutoTick() {
    const a = state.cw.auto;
    if (!a.active || a.busy) return;
    const S = state.snapshot;
    if (!S || !state.cw.open || !isCwMode(S.radio.mode) || S.radio.ptt || S.cw?.active) {
      stopCwAuto('Auto-centrage interrompu');
      return;
    }
    const t = state.cw.lastTune;
    if (!t || !t.active || !(t.confidence > 0)) {
      // Une correction peut avoir fait sortir le signal du filtre : on
      // revient à la fréquence de départ et on inverse le sens, au lieu
      // d'attendre huit secondes et de perdre définitivement le signal.
      if (a.pending && Date.now() - (a.pending.at || 0) > 2000) {
        const pending = a.pending;
        a.pending = null;
        a.busy = true;
        await cmd('setFreq', { value: pending.baseFreq }, { silent: true });
        a.busy = false;
        a.dir *= -1;
        a.lastFreq = pending.baseFreq;
        a.lastFreqAt = Date.now();
        a.steps += 1;
        a.checked = true;
        state.cw.vfoDir = a.dir;
        updateCwAutoUi();
        return;
      }
      if (Date.now() - a.lastSignalAt > 8000) {
        stopCwAuto('Auto-centrage arrêté : signal CW perdu');
      } else {
        updateCwTune(t || { active: false });
      }
      return;
    }
    a.lastSignalAt = Date.now();
    const offset = Math.round(Number(t.offsetHz) || 0);
    if (Math.abs(offset) <= 12) {
      a.pending = null;
      stopCwAuto('VFO centré');
      return;
    }
    if (a.steps >= 20) {
      stopCwAuto('Auto-centrage arrêté : limite de correction atteinte');
      return;
    }

    // Attendre une mesure postérieure à la commande.
    if (a.pending && state.cw.tuneAt <= a.commandAt) return;

    // Vérification du sens après la première correction. On revient à la
    // fréquence de départ avant d'inverser, pour ne pas cumuler deux pas
    // dans la mauvaise direction.
    if (a.pending) {
      const pending = a.pending;
      if (Math.abs(offset) >= pending.before - 1) {
        a.dir *= -1;
        a.lastFreq = pending.baseFreq;
        a.lastFreqAt = Date.now();
        a.pending = null;
        a.checked = true;
        state.cw.vfoDir = a.dir;
        updateCwAutoUi();
        return;
      }
      a.pending = null;
      a.checked = true;
      state.cw.vfoDir = a.dir;
    }

    // Premier pas volontairement petit : un mauvais sens ne doit pas faire
    // sortir un signal fort du filtre CW.
    const step = clamp(Math.round(Math.abs(offset) * 0.5), 10, a.checked ? 30 : 10);
    const base = a.lastFreq && Date.now() - a.lastFreqAt < 1800 ? a.lastFreq : Number(S.radio.freq);
    const nextFreq = Math.round((base + a.dir * step) / 10) * 10;
    if (!Number.isFinite(nextFreq) || nextFreq < 30000) {
      stopCwAuto('Auto-centrage arrêté : fréquence invalide');
      return;
    }
    a.busy = true;
    a.commandAt = performance.now();
    const res = await setAutoTuneFrequency(nextFreq);
    a.busy = false;
    if (!res || res.ok === false) {
      stopCwAuto('Auto-centrage impossible : ' + (res?.error || 'commande CAT refusée'));
      return;
    }
    a.steps += 1;
    a.lastFreq = nextFreq;
    a.lastFreqAt = Date.now();
    a.pending = { before: Math.abs(offset), baseFreq: base, at: Date.now() };
    updateCwAutoUi();
    updateCwTune(t);
  }

  function updateCwTune(t) {
    state.cw.lastTune = t;
    const offEl = $('#cwTuneOffset');
    const cursor = $('#cwTuneCursor');
    const hint = $('#cwTuneHint');
    if (!offEl || !cursor) return;
    const target = Number(t?.targetPitchHz) || 600;
    setText('cwTuneTarget', `CIBLE ${Math.round(target)} Hz`);
    const active = !!t?.active && Number(t?.confidence) > 0;
    if (!active) {
      offEl.textContent = '— Hz';
      offEl.className = '';
      cursor.style.left = '50%';
      cursor.className = 'cw-tune-cursor inactive';
      setText('cwTuneDetected', 'TON —');
      setText('cwTuneHint', state.cw.auto.active ? 'AUTO · ATTENTE SIGNAL' : 'SIGNAL FAIBLE');
      setCwArrows('off');
      return;
    }
    const offset = Math.round(Number(t.offsetHz) || 0);
    const pct = 50 + clamp(offset, -300, 300) / 6;
    cursor.style.left = `${pct}%`;
    const abs = Math.abs(offset);
    cursor.className = 'cw-tune-cursor' + (abs <= 20 ? ' center' : '');
    offEl.textContent = `${offset > 0 ? '+' : ''}${offset} Hz`;
    offEl.className = abs <= 20 ? 'center' : abs > 150 ? 'far' : 'off';
    setText('cwTuneDetected', `TON ${Math.round(Number(t.detectedPitchHz) || target)} Hz`);
    if (abs <= 20) {
      setText('cwTuneHint', 'CENTRÉ · DÉCODAGE OPTIMAL');
      setCwArrows('center');
      return;
    }
    const dir = state.cw.auto.active ? state.cw.auto.dir : (state.cw.vfoDir || cwModeDir());
    const needUp = offset * dir > 0;
    setCwArrows(needUp ? 'up' : 'down');
    setText('cwTuneHint', state.cw.auto.active
      ? 'AUTO · CENTRAGE EN COURS'
      : 'CENTREZ LA JAUGE AVEC LE VFO');
  }

  function setCwArrows(stateName) {
    const up = $('#cwArrowUp');
    const down = $('#cwArrowDown');
    if (!up || !down) return;
    up.classList.remove('active', 'center');
    down.classList.remove('active', 'center');
    if (stateName === 'up') {
      up.classList.add('active');
      setText('cwTuneDirText', 'AUGMENTER LE VFO');
    } else if (stateName === 'down') {
      down.classList.add('active');
      setText('cwTuneDirText', 'DIMINUER LE VFO');
    } else if (stateName === 'center') {
      up.classList.add('center');
      down.classList.add('center');
      setText('cwTuneDirText', 'CENTRÉ');
    } else {
      setText('cwTuneDirText', 'SIGNAL FAIBLE');
    }
  }

  function resizeCwSpectrum() {
    if (!state.cw.open) return;
    const canvas = $('#cwSpectrum');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.cw.spectrumW = rect.width;
    state.cw.spectrumH = rect.height;
    state.cw.lastSpectrum = 0;
  }

  // Rendu commun des spectres des fenêtres secondaires : même palette,
  // même rémanence (moyenne + peak hold) et même waterfall que le scope
  // principal. Le waterfall est celui, déjà calculé, de state.scope.
  function drawSharedScope(canvas, ui, ts) {
    if (!canvas || !ui?.open) return;
    if (ts - (ui.lastSpectrum || 0) < 90) return;
    ui.lastSpectrum = ts;
    const S = state.snapshot;
    const sc = state.scope;
    if (!S) return;
    const W = ui.spectrumW || canvas.clientWidth;
    const H = ui.spectrumH || canvas.clientHeight;
    if (!W || !H) return;
    const ctx = canvas.getContext('2d');
    const specH = Math.max(20, Math.round(H * 0.47));
    const waterTop = specH;
    const waterH = Math.max(10, H - waterTop);
    const center = Number(S.scope?.center || S.radio.freq);
    const span = Number(S.scope?.span || 50000);
    const topDbm = S.scope?.trueData ? Number(S.scope.maxStrength ?? 0) : -30 + Number(S.scope?.ref ?? -10);
    const bottomDbm = S.scope?.trueData ? Number(S.scope.minStrength ?? -80) : topDbm - 100;
    const bins = sc.avgBins;
    const peak = sc.peakBins;
    const yFor = (dbm) => specH - clamp((dbm - bottomDbm) / (topDbm - bottomDbm), 0, 1) * specH;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#02070a';
    ctx.fillRect(0, 0, W, H);

    // Même grille orange que le spectre principal. Les libellés sont
    // dessinés après la trace et le waterfall par drawSpectrumRail().
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const x = (i / 6) * W;
      ctx.strokeStyle = 'rgba(255, 176, 58, .28)';
      ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, 0); ctx.lineTo(Math.round(x) + .5, specH); ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const y = (i / 4) * specH;
      ctx.strokeStyle = 'rgba(255, 176, 58, .12)';
      ctx.beginPath(); ctx.moveTo(0, Math.round(y) + .5); ctx.lineTo(W, Math.round(y) + .5); ctx.stroke();
    }

    if (!bins || !bins.length) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(95, 180, 195, .75)';
      ctx.font = '600 9px "Barlow Condensed", sans-serif';
      ctx.fillText('SCOPE RF INDISPONIBLE', W / 2, specH / 2 - 6);
      ctx.font = '7px "DejaVu Sans Mono", monospace';
      ctx.fillStyle = 'rgba(80, 140, 150, .55)';
      ctx.fillText('Activez le scope sur le poste / vérifiez la liaison CI-V', W / 2, specH / 2 + 8);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, specH);
      grad.addColorStop(0, 'rgba(70, 220, 255, .38)');
      grad.addColorStop(.55, 'rgba(25, 160, 200, .16)');
      grad.addColorStop(1, 'rgba(10, 80, 110, .02)');
      ctx.beginPath(); ctx.moveTo(0, specH);
      for (let i = 0; i < bins.length; i++) ctx.lineTo((i / (bins.length - 1)) * W, yFor(bins[i]));
      ctx.lineTo(W, specH); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < bins.length; i++) {
        const x = (i / (bins.length - 1)) * W, y = yFor(bins[i]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = S.radio.ptt ? '#ffb03a' : '#63e7ff';
      ctx.lineWidth = 1.1;
      // Pas d'ombre floue ici : sur un canvas de mode large, shadowBlur
      // coûtait plusieurs dizaines de ms par trame et faisait chuter la boucle.
      ctx.stroke();
      if (S.scope?.peak && peak) {
        ctx.beginPath();
        for (let i = 0; i < peak.length; i++) {
          const x = (i / (peak.length - 1)) * W, y = yFor(peak[i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(255, 200, 120, .3)'; ctx.lineWidth = .8; ctx.stroke();
      }
      const bwPx = Math.max(2, (S.radio.width / span) * W);
      const centerX = ((center - (center - span / 2)) / span) * W;
      ctx.fillStyle = 'rgba(70, 220, 255, .055)';
      ctx.fillRect((W / 2) - bwPx / 2, 0, bwPx, specH);
      ctx.strokeStyle = 'rgba(70, 220, 255, .42)'; ctx.lineWidth = .8;
      ctx.beginPath();
      ctx.moveTo((W / 2) - bwPx / 2 + .5, 0); ctx.lineTo((W / 2) - bwPx / 2 + .5, specH);
      ctx.moveTo((W / 2) + bwPx / 2 + .5, 0); ctx.lineTo((W / 2) + bwPx / 2 + .5, specH);
      ctx.stroke();
      ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255, 176, 58, .55)';
      ctx.beginPath(); ctx.moveTo(Math.round(W / 2) + .5, 0); ctx.lineTo(Math.round(W / 2) + .5, specH); ctx.stroke();
      ctx.setLineDash([]);
    }

    if (sc.wf) {
      drawWaterfallBitmap(ctx, sc, W, waterTop, waterH);
      ctx.fillStyle = 'rgba(70, 220, 255, .16)';
      ctx.fillRect(0, waterTop, W, 1);
    }
    drawSpectrumRail(ctx, W, specH, center, span, topDbm, bottomDbm, { fit: true });
    if (S.radio.ptt) {
      ctx.strokeStyle = 'rgba(255, 75, 62, .8)'; ctx.lineWidth = 1;
      ctx.strokeRect(.5, .5, W - 1, H - 1);
      ctx.fillStyle = 'rgba(255, 75, 62, .9)';
      ctx.font = 'bold 8px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.fillText('TX', W - 7, 6);
    }
  }

  // Graduations du spectre principal, réutilisées par les modes secondaires.
  // Un mode secondaire peut réduire la taille à la hauteur disponible, mais
  // conserve la palette, le contour sombre et la disposition du principal.
  function drawSpectrumRail(ctx, W, specH, center, span, topDbm, bottomDbm, options = {}) {
    const desktopLabels = options.desktopLabels ?? document.body.classList.contains('desktop-shell');
    const fit = options.fit === true;
    const thinLabels = options.thinLabels === true;
    const compactLabels = options.compactLabels ?? W < (fit
      ? (desktopLabels ? 660 : 560)
      : (desktopLabels ? 900 : 660));
    let gradSize = thinLabels ? clamp(Math.round(specH * 0.14), 6, 9) : (desktopLabels ? 16 : 11);
    let dbSize = thinLabels ? clamp(Math.round(specH * 0.11), 5, 8) : (desktopLabels ? 16 : 10);
    if (fit) {
      const cap = Math.max(7, Math.floor((specH - 18) / 6));
      gradSize = Math.min(gradSize, cap);
      dbSize = Math.min(dbSize, cap);
    }
    const labelWeight = thinLabels ? 400 : 600;
    ctx.textBaseline = 'bottom';
    ctx.font = `${labelWeight} ${gradSize}px "DejaVu Sans Mono", monospace`;
    ctx.fillStyle = thinLabels ? '#d3a65e' : '#ffb03a';
    ctx.strokeStyle = 'rgba(2, 7, 10, .88)';
    ctx.lineWidth = thinLabels ? 1 : 3;
    for (let i = 0; i <= 6; i++) {
      if (compactLabels && i % 2 === 1) continue;
      const x = (i / 6) * W;
      const hz = center - span / 2 + (span * i) / 6;
      const label = fmtHz(Math.round(hz / 1000) * 1000);
      if (i === 0) ctx.textAlign = 'left';
      else if (i === 6) ctx.textAlign = 'right';
      else ctx.textAlign = 'center';
      const lx = clamp(x, 3, W - 3);
      const ly = specH - (desktopLabels ? 12 : 9);
      if (!thinLabels) ctx.strokeText(label, lx, ly);
      ctx.fillText(label, lx, ly);
      ctx.beginPath();
      ctx.strokeStyle = thinLabels ? 'rgba(255, 176, 58, .5)' : 'rgba(255, 176, 58, .72)';
      ctx.lineWidth = thinLabels ? .8 : 1.2;
      ctx.moveTo(Math.round(x) + .5, specH - 6);
      ctx.lineTo(Math.round(x) + .5, specH);
      ctx.stroke();
      if (!thinLabels) {
        ctx.strokeStyle = 'rgba(2, 7, 10, .88)';
        ctx.lineWidth = 3;
      }
    }
    ctx.fillStyle = thinLabels ? '#b88a58' : '#ffb03a';
    ctx.font = `${labelWeight} ${dbSize}px "DejaVu Sans Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const dbm = topDbm - (i / 4) * (topDbm - bottomDbm);
      const dbTop = dbSize / 2 + 3;
      const dbBottom = Math.max(dbTop, specH - (desktopLabels ? 12 : 9) - gradSize - dbSize / 2 - 2);
      const ly = fit
        ? dbTop + (i / 4) * (dbBottom - dbTop)
        : Math.min(specH - (desktopLabels ? 42 : 32), (i / 4) * specH + 6);
      const label = dbm + ' dB';
      if (!thinLabels) ctx.strokeText(label, 3, ly);
      ctx.fillText(label, 3, ly);
    }
    ctx.lineWidth = 1;
  }

  function drawCwSpectrum(ts) {
    return drawSharedScope($('#cwSpectrum'), state.cw, ts);
    if (ts - (state.cw.lastSpectrum || 0) < 90) return;
    state.cw.lastSpectrum = ts;
    const canvas = $('#cwSpectrum');
    const S = state.snapshot;
    if (!canvas || !S) return;
    const W = state.cw.spectrumW || canvas.clientWidth;
    const H = state.cw.spectrumH || canvas.clientHeight;
    if (!W || !H) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#02070a';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(45, 130, 145, .18)';
    ctx.lineWidth = 1;
    ctx.font = '7px "DejaVu Sans Mono", monospace';
    const center = Number(S.scope?.center || S.radio.freq);
    const span = Number(S.scope?.span || 50000);
    const bins = S.scope?.bins;
    const trueData = !!S.scope?.trueData && Array.isArray(bins) && bins.length > 8;
    const min = Number(S.scope?.minStrength ?? -80);
    const max = Number(S.scope?.maxStrength ?? 0);
    // Bande d'axe réservée sous la courbe : les graduations restent
    // entièrement lisibles au lieu d'être coupées par le bas du canvas.
    const axisH = 18;
    const plotBottom = Math.max(24, H - axisH);
    ctx.textBaseline = 'bottom';
    for (let i = 0; i <= 5; i++) {
      const x = (i / 5) * W;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, plotBottom); ctx.stroke();
      const hz = center - span / 2 + (span * i) / 5;
      ctx.fillStyle = '#ffb03a';
      ctx.textAlign = i === 0 ? 'left' : i === 5 ? 'right' : 'center';
      ctx.fillText(fmtHz(hz), Math.max(3, Math.min(W - 3, x)), H - 4);
    }
    if (!trueData) {
      ctx.fillStyle = '#42636c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '12px "Barlow Condensed", sans-serif';
      ctx.fillText('SPECTRE RF INDISPONIBLE', W / 2, plotBottom / 2);
      return;
    }
    const yFor = (v) => plotBottom * (1 - clamp((v - min) / Math.max(1e-6, max - min), 0, 1));
    ctx.beginPath();
    ctx.moveTo(0, plotBottom);
    bins.forEach((v, i) => ctx.lineTo((i / (bins.length - 1)) * W, yFor(v)));
    ctx.lineTo(W, plotBottom);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(90, 230, 255, .55)');
    grad.addColorStop(.7, 'rgba(25, 120, 150, .18)');
    grad.addColorStop(1, 'rgba(4, 20, 26, .02)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.beginPath();
    bins.forEach((v, i) => {
      const x = (i / (bins.length - 1)) * W;
      const y = yFor(v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#63e7ff';
    ctx.lineWidth = 1.2;
    ctx.shadowColor = 'rgba(70,220,255,.45)';
    ctx.shadowBlur = 6;
    ctx.stroke();
    ctx.shadowBlur = 0;
    const marker = ((Number(S.radio.freq) - center) / span + .5) * W;
    if (marker >= 0 && marker <= W) {
      ctx.strokeStyle = 'rgba(255,176,58,.8)';
      ctx.beginPath(); ctx.moveTo(marker, 0); ctx.lineTo(marker, plotBottom); ctx.stroke();
    }
    ctx.fillStyle = '#8fb9c2';
    ctx.font = '7px "DejaVu Sans Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${Math.round(max)} dB`, 4, 4);
    ctx.fillText(`${Math.round(min)} dB`, 4, plotBottom - 10);
  }

  // ----------------------------------------------------------- accès / rôles
  function authCatalog(lang) {
    const all = window.SHACKCORE_AUTH_I18N || {};
    return all[lang] || all.fr || {};
  }

  function authLanguage() {
    return state.auth.language || state.config?.language || state.auth.status?.language || 'fr';
  }

  function authT(key, vars = {}) {
    const catalog = authCatalog(authLanguage());
    let text = catalog[key] ?? authCatalog('fr')[key] ?? key;
    text = String(text);
    for (const [name, value] of Object.entries(vars)) {
      text = text.replace(new RegExp('\\{' + name + '\\}', 'g'), String(value));
    }
    return text;
  }

  function authErr(code, vars = {}) {
    const catalog = authCatalog(authLanguage());
    const errors = catalog.errors || {};
    const fallback = authCatalog('fr').errors || {};
    return String(errors[code] || fallback[code] || errors.generic || authT('genericError'))
      .replace(/\{(\w+)\}/g, (_, name) => (vars[name] !== undefined ? String(vars[name]) : ''));
  }

  function authTabId() {
    if (state.auth.tabId) return state.auth.tabId;
    let id = '';
    try { id = sessionStorage.getItem('shackcore.tab') || ''; } catch (_) {}
    if (!id) {
      try {
        id = (crypto && typeof crypto.randomUUID === 'function')
          ? crypto.randomUUID()
          : `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      } catch (_) {
        id = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      }
      try { sessionStorage.setItem('shackcore.tab', id); } catch (_) {}
    }
    state.auth.tabId = id;
    return id;
  }

  async function authRequest(path, options = {}) {
    const method = options.method || 'GET';
    const headers = { 'X-ShackCore-Tab': authTabId() };
    let body;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    try {
      const res = await fetch(path, {
        method, headers, body, cache: 'no-store', credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } catch (_) {
      return { ok: false, status: 0, data: { error: 'generic' } };
    }
  }

  function fmtAuthTime(seconds) {
    const n = Math.max(0, Math.ceil(Number(seconds) || 0));
    if (n < 60) return `${n} s`;
    const m = Math.floor(n / 60);
    const s = n % 60;
    return `${m} min ${String(s).padStart(2, '0')} s`;
  }

  function fmtAuthDuration(seconds) {
    const n = Math.max(0, Math.ceil(Number(seconds) || 0));
    const minutes = Math.floor(n / 60);
    const rest = n % 60;
    const lang = authLanguage();
    const pair = (value, one, many) => `${value} ${value === 1 ? one : many}`;
    switch (lang) {
      case 'en':
        return `${pair(minutes, 'minute', 'minutes')} and ${pair(rest, 'second', 'seconds')}`;
      case 'es':
        return `${pair(minutes, 'minuto', 'minutos')} y ${pair(rest, 'segundo', 'segundos')}`;
      case 'it':
        return `${pair(minutes, 'minuto', 'minuti')} e ${pair(rest, 'secondo', 'secondi')}`;
      case 'pt':
        return `${pair(minutes, 'minuto', 'minutos')} e ${pair(rest, 'segundo', 'segundos')}`;
      default:
        return `${pair(minutes, 'minute', 'minutes')} et ${pair(rest, 'seconde', 'secondes')}`;
    }
  }

  function isGuest() {
    return state.auth.role === 'guest';
  }

  function canManageAuth() {
    return state.auth.role === 'owner'
      && state.auth.origin === 'lan'
      && state.auth.status?.canManageAuth === true;
  }

  function hideAuthGate() {
    const gate = $('#authGate');
    if (gate) gate.hidden = true;
    state.auth.gateVisible = false;
    stopAuthPoll();
  }

  function stopAuthPoll() {
    if (state.auth.pollTimer) clearInterval(state.auth.pollTimer);
    state.auth.pollTimer = null;
  }

  function startAuthPoll() {
    stopAuthPoll();
    if (state.auth.gateVisible) state.auth.pollTimer = setInterval(refreshAuthGate, 1000);
  }

  function updateAuthGate(status) {
    if (!status) return;
    state.auth.status = status;
    state.auth.role = status.role || 'anonymous';
    state.auth.origin = status.origin || null;
    state.auth.pending = !!status.pending;
    state.auth.language = status.language || state.auth.language || 'fr';
    const gate = $('#authGate');
    if (!gate || gate.hidden) return;

    const ownerPresent = !!status.ownerPresent;
    const guestActive = !!status.guestActive;
    const guestRemaining = Math.max(0, Math.ceil(Number(status.guestRemainingSeconds) || 0));
    const pending = !!status.pending;
    const bilingual = status.role === 'owner' && pending;
    const blockActions = ownerPresent || bilingual;
    const swlEnabled = status.swlEnabled !== false;

    setText('authKicker', authT('gateKicker'));
    setText('authTitle', bilingual ? authT('waitingTitle') : authT('gateTitle'));
    setText('authLead', !status.passwordConfigured && !ownerPresent
      ? authT(swlEnabled ? 'noPasswordRemote' : 'noPasswordSwlDisabled')
      : authT('gateLead'));
    setText('authPasswordLabel', authT('passwordLabel'));
    setText('authLogin', authT('loginButton'));
    setText('authGuestBtn', authT('guestButton'));

    const banner = $('#authOwnerBanner');
    const showBusyBanner = !pending && (ownerPresent || guestActive);
    if (banner) {
      banner.hidden = !showBusyBanner;
      banner.classList.toggle('auth-banner-busy', showBusyBanner);
      if (showBusyBanner) {
        if (ownerPresent) {
          const key = status.ownerOrigin === 'lan'
            ? 'ownerBannerLan'
            : status.ownerOrigin === 'remote'
              ? 'ownerBannerRemote'
              : 'ownerBanner';
          banner.textContent = authT(key, { callsign: status.ownerCallsign || '—' });
        } else {
          banner.textContent = authT('guestBanner', { duration: fmtAuthDuration(guestRemaining) });
        }
      }
    }

    const form = $('#authForm');
    const passwordReady = !!status.passwordConfigured && !ownerPresent && !bilingual;
    if (form) form.hidden = !passwordReady;
    const pwd = $('#authPassword');
    const login = $('#authLogin');
    if (pwd) pwd.disabled = !passwordReady;
    if (login) login.disabled = !passwordReady;

    const guestBlock = $('.auth-guest-block');
    if (guestBlock) guestBlock.hidden = bilingual;
    const guestBtn = $('#authGuestBtn');
    const guestHint = $('#authGuestHint');
    if (guestBtn) guestBtn.disabled = !swlEnabled || !status.guestAvailable || blockActions;
    if (guestHint) {
      if (ownerPresent) guestHint.textContent = authT('guestDenied');
      else if (!swlEnabled) guestHint.textContent = authT('swlDisabled');
      else if (status.guestActive) guestHint.textContent = authT('guestActive');
      else if (status.cooldownSeconds > 0 || status.guestBannedSeconds > 0) {
        guestHint.textContent = authT('guestCooldown', {
          time: fmtAuthTime(Math.max(status.cooldownSeconds, status.guestBannedSeconds)),
        });
      } else if (status.guestAvailable) guestHint.textContent = authT('guestHint');
      else guestHint.textContent = authT('guestDenied');
    }

    const waiting = $('#authWaiting');
    if (waiting) waiting.hidden = !bilingual;
    if (bilingual) {
      setText('authWaitingTitle', authT('waitingTitle'));
      setText('authWaitingText', authT('ownerPending', { seconds: status.pendingSeconds || 0 }));
    }

    const foot = $('#authFooter');
    if (foot) foot.textContent = swlEnabled
      ? `${authT('swl')} · ${authT('rxOnly')} · 15 min`
      : authT('swlDisabled');
  }

  function showAuthGate(status) {
    const gate = $('#authGate');
    const startup = $('#startupGate');
    if (startup) startup.hidden = true;
    if (!gate) return;
    gate.hidden = false;
    state.auth.gateVisible = true;
    updateAuthGate(status || {
      role: 'anonymous', origin: null, pending: false, ownerPresent: false,
      guestAvailable: false, passwordConfigured: false, swlEnabled: true, language: 'fr', cooldownSeconds: 0,
    });
    startAuthPoll();
    const pwd = $('#authPassword');
    if (pwd && !$('#authForm')?.hidden) setTimeout(() => pwd.focus(), 60);
  }

  function applyActiveAuth(status) {
    state.auth.status = status || null;
    state.auth.role = status?.role || 'anonymous';
    state.auth.origin = status?.origin || null;
    state.auth.pending = !!status?.pending;
    state.auth.language = status?.language || state.auth.language || 'fr';
    if (state.auth.role === 'guest') {
      const remaining = Number(status?.guestRemainingSeconds);
      if (Number.isFinite(remaining)) {
        state.auth.guestExpiresAt = Date.now() + Math.max(0, remaining) * 1000;
      }
    } else {
      state.auth.guestExpiresAt = 0;
    }
    document.body.classList.toggle('guest-mode', state.auth.role === 'guest');
    document.body.classList.toggle('owner-remote', state.auth.role === 'owner' && !canManageAuth());
    syncSystemMetrics();
  }

  function updateSwlCountdown() {
    const el = $('#swlCountdown');
    if (!el) return;
    el.title = authT('swlCountdownTitle');
    if (!isGuest() || !state.auth.guestExpiresAt) {
      el.hidden = true;
      el.classList.remove('green', 'orange', 'red');
      return;
    }
    const left = Math.max(0, Math.ceil((state.auth.guestExpiresAt - Date.now()) / 1000));
    el.hidden = false;
    el.textContent = authT('swlCountdownFormat', {
      minutes: String(Math.floor(left / 60)).padStart(2, '0'),
      seconds: String(left % 60).padStart(2, '0'),
    });
    el.classList.toggle('green', left > 60);
    el.classList.toggle('red', left <= 60);
  }

  function applyAuthUi() {
    applyActiveAuth(state.auth.status);
    document.body.classList.toggle('guest-mode', isGuest());
    const owner = state.auth.role === 'owner';
    const securityTab = $('#settingsSecurityTab');
    if (securityTab) securityTab.hidden = !owner;
    const mediaTab = $('#settingsMediaTab');
    if (mediaTab) mediaTab.hidden = !owner;
    const expertTab = $('#settingsExpertTab');
    if (expertTab) expertTab.hidden = isGuest();
    document.body.classList.toggle('owner-remote', owner && !canManageAuth());
    if (!owner && (state.settingsTab === 'security' || state.settingsTab === 'media')) {
      state.settingsTab = 'conn';
    }
    applyGuestIdentity();
    applySecurityTranslations();
  }

  // ------------------------------------------------------- ressources serveur
  const SYSTEM_GB = 1024 ** 3;

  function systemLocale() {
    const language = state.auth.language || state.config?.language || 'fr';
    return ({ fr: 'fr-FR', en: 'en-GB', es: 'es-ES', it: 'it-IT', pt: 'pt-PT' })[language] || 'fr-FR';
  }

  function systemNumber(value, digits = 1) {
    return new Intl.NumberFormat(systemLocale(), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(Number(value) || 0);
  }

  function setMetricTone(element, warn, critical) {
    if (!element) return;
    element.classList.toggle('warn', !!warn && !critical);
    element.classList.toggle('crit', !!critical);
  }

  function stopSystemMetrics() {
    if (state.system.timer) {
      clearInterval(state.system.timer);
      state.system.timer = null;
    }
  }

  function syncSystemMetrics() {
    const visible = state.auth.role === 'owner' && !state.auth.pending;
    const resources = $('#footerResources');
    if (resources) resources.hidden = !visible;
    if (!visible) {
      stopSystemMetrics();
      return;
    }
    if (!state.system.timer) {
      void refreshSystemMetrics();
      state.system.timer = setInterval(refreshSystemMetrics, 2000);
    }
  }

  function renderSystemMetrics(data) {
    const cpu = Number.isFinite(Number(data.cpuPercent)) ? Number(data.cpuPercent) : null;
    const ram = Number.isFinite(Number(data.ramPercent)) ? Number(data.ramPercent) : null;
    const cpuBar = $('#resCpuBar');
    const ramBar = $('#resRamBar');
    const diskBar = $('#resDiskBar');
    if (cpuBar) cpuBar.style.width = `${Math.max(0, Math.min(100, cpu || 0))}%`;
    if (ramBar) ramBar.style.width = `${Math.max(0, Math.min(100, ram || 0))}%`;
    setText('resCpuValue', cpu == null ? '—' : `${Math.round(cpu)} %`);
    setText('resRamValue', ram == null ? '—' : `${Math.round(ram)} %`);
    setMetricTone($('#resCpuMetric'), cpu != null && cpu >= 75, cpu != null && cpu >= 90);
    setMetricTone($('#resRamMetric'), ram != null && ram >= 75, ram != null && ram >= 90);

    const load = Array.isArray(data.loadAvg) ? data.loadAvg.slice(0, 3).map((value) => systemNumber(value, 2)).join(' / ') : '';
    const cpuMetric = $('#resCpuMetric');
    if (cpuMetric) cpuMetric.title = `CPU ${cpu == null ? '—' : `${Math.round(cpu)} %`}${load ? ` · ${load}` : ''}`;
    const ramMetric = $('#resRamMetric');
    if (ramMetric && data.ramTotalBytes) {
      const used = data.ramUsedBytes / SYSTEM_GB;
      const total = data.ramTotalBytes / SYSTEM_GB;
      ramMetric.title = `RAM ${systemNumber(used, 1)} / ${systemNumber(total, 1)} Go`;
    }

    const kind = data.mediaKind === 'sd' ? 'SD' : data.mediaKind === 'usb' ? 'USB' : 'DISK';
    setText('resDiskLabel', kind);
    const diskMetric = $('#resDiskMetric');
    const unit = $('#resDiskUnit');
    const hasDisk = Number.isFinite(Number(data.diskFreeBytes));
    if (unit) unit.hidden = !hasDisk;
    if (hasDisk) {
      setText('resDiskValue', systemNumber(Number(data.diskFreeBytes) / SYSTEM_GB, 1));
      const freePercent = Number.isFinite(Number(data.diskFreePercent))
        ? Number(data.diskFreePercent)
        : (data.diskTotalBytes ? (data.diskFreeBytes / data.diskTotalBytes) * 100 : 0);
      if (diskBar) diskBar.style.width = `${Math.max(0, Math.min(100, freePercent))}%`;
      const totalGo = data.diskTotalBytes ? systemNumber(Number(data.diskTotalBytes) / SYSTEM_GB, 1) : null;
      const freeGo = systemNumber(Number(data.diskFreeBytes) / SYSTEM_GB, 1);
      if (diskMetric) diskMetric.title = `${kind} · ${freeGo}${totalGo ? ` / ${totalGo}` : ''} Go${data.mediaRoot ? ` · ${data.mediaRoot}` : ''}`;
      setMetricTone(diskMetric, freePercent <= 15, freePercent <= 5);
    } else {
      setText('resDiskValue', '—');
      if (diskBar) diskBar.style.width = '0%';
      setMetricTone(diskMetric, false, false);
      if (diskMetric) diskMetric.title = kind;
    }
  }

  async function refreshSystemMetrics() {
    if (state.auth.role !== 'owner' || state.auth.pending || document.hidden || state.system.inFlight) return;
    state.system.inFlight = true;
    try {
      const data = await api('/api/system');
      if (!data?.ok) throw new Error(data?.error || 'metrics');
      if (state.auth.role !== 'owner' || state.auth.pending) return;
      state.system.data = data;
      renderSystemMetrics(data);
    } catch (_) {
      if (!state.system.data) {
        setText('resCpuValue', '—');
        setText('resRamValue', '—');
        setText('resDiskValue', '—');
        for (const id of ['resCpuBar', 'resRamBar', 'resDiskBar']) {
          const bar = $('#' + id);
          if (bar) bar.style.width = '0%';
        }
      }
    } finally {
      state.system.inFlight = false;
    }
  }

  function applyGuestIdentity() {
    if (!isGuest()) return;
    const label = authT('swl') || 'SWL';
    for (const cfg of [state.config, state.env?.config]) {
      if (cfg?.station) {
        cfg.station.callsign = label;
        cfg.station.operator = label;
      }
    }
    if (state.snapshot?.station) {
      state.snapshot.station.callsign = label;
      state.snapshot.station.operator = label;
    }
  }

  async function refreshAuthGate() {
    if (!state.auth.gateVisible || state.auth.reloading) return;
    const res = await authRequest('/api/auth/status');
    if (!res.ok) return;
    const status = res.data;
    updateAuthGate(status);
    if ((status.role === 'owner' || status.role === 'guest') && !status.pending) {
      state.auth.reloading = true;
      location.reload();
    }
  }

  async function submitAuthLogin(event) {
    if (event) event.preventDefault();
    const button = $('#authLogin');
    const pwd = $('#authPassword');
    const err = $('#authError');
    if (!button || button.disabled) return;
    if (err) err.hidden = true;
    const password = pwd?.value || '';
    if (!password) {
      if (err) { err.textContent = authErr('invalid_password'); err.hidden = false; }
      pwd?.focus();
      return;
    }
    button.disabled = true;
    const res = await authRequest('/api/auth/login', { method: 'POST', body: { password } });
    button.disabled = false;
    if (res.ok) {
      if (res.data?.pending) {
        if (err) err.hidden = true;
        updateAuthGate(res.data);
        startAuthPoll();
      } else {
        state.auth.reloading = true;
        location.reload();
      }
      return;
    }
    if (res.data) updateAuthGate(res.data);
    if (err) {
      err.textContent = authErr(res.data?.error || 'generic', { seconds: res.data?.retryAfter || 0 });
      err.hidden = false;
    }
    if (pwd) pwd.value = '';
  }

  async function submitAuthGuest() {
    const button = $('#authGuestBtn');
    const err = $('#authError');
    if (!button || button.disabled) return;
    if (err) err.hidden = true;
    button.disabled = true;
    const res = await authRequest('/api/auth/guest', { method: 'POST', body: {} });
    button.disabled = false;
    if (res.ok) {
      state.auth.reloading = true;
      location.reload();
      return;
    }
    if (res.data) updateAuthGate(res.data);
    if (err) {
      err.textContent = authErr(res.data?.error || 'generic', { seconds: res.data?.cooldownSeconds || 0 });
      err.hidden = false;
    }
  }

  function bindAuthGate() {
    const form = $('#authForm');
    if (form) form.addEventListener('submit', submitAuthLogin);
    const guest = $('#authGuestBtn');
    if (guest) guest.addEventListener('click', submitAuthGuest);
  }

  async function bootstrapAuth() {
    authTabId();
    const res = await authRequest('/api/auth/session', { method: 'POST', body: {} });
    const status = res.data || {};
    if (!res.ok) {
      state.auth.status = status;
      const fallback = {
        role: 'anonymous', origin: null, pending: false, ownerPresent: false,
        guestAvailable: false, passwordConfigured: false, swlEnabled: true, language: status.language || 'fr',
        cooldownSeconds: 0,
      };
      showAuthGate(status.role ? status : fallback);
      const err = $('#authError');
      if (err) {
        err.textContent = authErr(status.error || 'generic');
        err.hidden = false;
      }
      return;
    }
    applyActiveAuth(status);
    if ((status.role === 'owner' || status.role === 'guest') && !status.pending) {
      hideAuthGate();
      if (status.role === 'owner') {
        // Ne jamais bloquer l'interface si le serveur tarde à répondre.
        await Promise.race([
          restoreAudioProfileIfNeeded(),
          new Promise((resolve) => setTimeout(resolve, 1000)),
        ]);
      }
      initApp();
      return;
    }
    showAuthGate(status);
  }

  // --------------------------------------------------------------- profil SWL
  function disableGuestElement(el) {
    if (!el) return;
    if ('disabled' in el) {
      try { el.disabled = true; } catch (_) {}
    }
    el.classList.add('guest-disabled');
    el.setAttribute('aria-disabled', 'true');
  }

  function disableGuestSelector(selector) {
    $$(selector).forEach(disableGuestElement);
  }

  function enableGuestElement(el) {
    if (!el) return;
    if ('disabled' in el) {
      try { el.disabled = false; } catch (_) {}
    }
    el.classList.remove('guest-disabled');
    el.removeAttribute('aria-disabled');
  }

  function applyGuestControls() {
    if (!isGuest()) {
      document.body.classList.remove('guest-mode');
      const securityTab = $('#settingsSecurityTab');
      if (securityTab) securityTab.hidden = state.auth.role !== 'owner';
      const mediaTab = $('#settingsMediaTab');
      if (mediaTab) mediaTab.hidden = state.auth.role !== 'owner';
      return;
    }
    document.body.classList.add('guest-mode');
    // SWL : AF du transceiver toujours à zéro, RADE RX ONLY forcé.
    state.rade.rxOnly = true;
    const afPot = $('#potAf');
    if (afPot) {
      afPot.value = '0';
      afPot.style.setProperty('--p', '0%');
    }
    setText('afValue', '0 %');

    // Émission, alimentation, RIT/XIT, split, syntonisation et fonctions.
    disableGuestSelector('#pttBtn, #audioTxPtt, .tx-ptt, #powerBtn, #mobilePowerBtn');
    disableGuestSelector('#ritKey, #xitKey, #splitKey, #rxRit, #rxXit, #rxRitZero, #rxXitZero');
    disableGuestSelector('[data-action="toggleRit"], [data-action="toggleXit"], [data-action="toggleSplit"]');
    disableGuestSelector('[data-action="tuneStart"], [data-action="toggleTuner"], #tuneKey, #atuKey');
    disableGuestSelector('[data-action="scan"], [data-action="toggleLock"]');
    disableGuestSelector('#sstvAutoSave');
    disableGuestSelector('#rttyProfile, #rttyCallAlert');
    disableGuestSelector('#fnComp, #scanKey, #lockKey');
    disableGuestSelector('#potAf, #potPower, #potMic, #txPower, #txUsbAf, #txComp, #txMon, #txVox, #txAntiVox, #txVoxDelay, #txKeyer, #txPitch');
    disableGuestSelector('#audioGoTx, #audioTxEnable, #audioTxDisable, #audioTxGain, #audioTxVolume, #audioTxPtt');
    disableGuestSelector('#beepRogerBtn, #voiceProfileBtn, #diffusionBtn, #diffusionStop, #diffusionFile, #diffusionFile');
    disableGuestSelector('#radeCq, #radeCqPick, #radeMessage, #radeKeyer, #cqRecordCq');
    disableGuestSelector('#mercuryStart, #mercuryStop, #mercuryConnect, #mercuryDisconnect, #mercuryListen, #mercuryCq, #mercurySend, #mercuryAbort, #mercuryPeer, #mercuryBandwidth, #mercuryText');
    disableGuestSelector('#cwSend, #cwStop, #rttySend, #rttyStop, #rttyDiddle, #sstvSend, #sstvStop, #js8Send, #js8Stop, #js8Cq, #js8Hb, #js8Msg, #js8Snr, #js8Grid, #js8AutoAck');
    disableGuestSelector('.cw-tx-card button, .cw-tx-card input, .cw-tx-card select, .cw-tx-card textarea, .js8-tx-card button, .js8-tx-card input, .js8-tx-card select, .js8-tx-card textarea, .sstv-tx-card button, .sstv-tx-card input, .sstv-tx-card select, .sstv-tx-card textarea, .mercury-session-card button, .mercury-session-card input, .mercury-session-card select, .mercury-session-card textarea, #audioTxCard button, #audioTxCard input, #audioTxCard select, #audioTxCard textarea');
    // Certains contrôles placés dans les cartes d'émission servent aussi à
    // la réception (inbox JS8, centre RTTY). Ils restent utilisables.
    for (const id of ['js8InboxBtn', 'js8Submode', 'js8Offset', 'rttyCenter', 'rttyReverse', 'rttyAutoCenter']) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.disabled = false;
      el.classList.remove('guest-disabled');
      el.removeAttribute('aria-disabled');
    }
    disableGuestSelector('#catInput, #catFilter, [data-mode-macros], [data-open-console], [data-open-journal], #catConsole button, #catConsole input');
    disableGuestSelector('.settings-tab-actions [data-open-console]');

    // Les panneaux de configuration serveur sont visibles mais inactifs.
    for (const panel of ['conn', 'rx', 'tx', 'scope', 'expert', 'cat', 'memo', 'security']) {
      const section = document.querySelector(`[data-panel="${panel}"]`);
      if (!section) continue;
      $$('button, input, select, textarea', section).forEach((el) => {
        if (el.id === 'settingsBack' || el.closest('#settingsTabs')) return;
        disableGuestElement(el);
      });
    }
    // Le profil SWL est en réception seule, mais tous les filtres et
    // l'amplification sont des réglages de réception : ils restent actifs.
    for (const id of [
      'rxAgc', 'rxPreamp', 'rxAtt', 'rxRf', 'rxSql', 'rxPbtIn', 'rxPbtOut',
      'rxNb', 'rxNr', 'rxNotch', 'rxWidth',
    ]) {
      enableGuestElement(document.getElementById(id));
    }
    for (const el of $$('[data-panel="rx"] .chip[data-func]')) {
      if (['NB', 'NR', 'ANF', 'MN', 'APF'].includes(String(el.dataset.func || '').toUpperCase())) {
        enableGuestElement(el);
      }
    }
    // L'onglet Audio reste utile pour la réception : on ne neutralise que la
    // voie microphone et les contrôles d'émission.
    const audioTx = $('#audioTxCard');
    if (audioTx) $$('button, input, select, textarea', audioTx).forEach(disableGuestElement);
    const settingsSecurity = $('#settingsSecurityTab');
    if (settingsSecurity) settingsSecurity.hidden = true;
    const settingsMedia = $('#settingsMediaTab');
    if (settingsMedia) settingsMedia.hidden = true;
    const settingsExpert = $('#settingsExpertTab');
    if (settingsExpert) settingsExpert.hidden = true;
    updateRadeTxUi();
  }

  function enforceGuestDisabled() {
    if (!isGuest()) return;
    $$('.guest-disabled').forEach((el) => {
      if ('disabled' in el && !el.disabled) {
        try { el.disabled = true; } catch (_) {}
      }
    });
  }

  function startGuestDisabledObserver() {
    if (guestDisabledObserver || !('MutationObserver' in window)) return;
    guestDisabledObserver = new MutationObserver((mutations) => {
      if (!isGuest()) return;
      for (const mutation of mutations) {
        const el = mutation.target;
        if (!el || mutation.attributeName !== 'disabled') continue;
        if (!el.classList?.contains('guest-disabled')) continue;
        if ('disabled' in el && !el.disabled) {
          try { el.disabled = true; } catch (_) {}
        }
      }
    });
    guestDisabledObserver.observe(document.body, {
      subtree: true, attributes: true, attributeFilter: ['disabled'],
    });
  }

  function guestPopupText(kind) {
    if (kind === 'evict') {
      return { title: authT('guestEvictionTitle'), body: authT('guestEvictionBody'), seconds: 10 };
    }
    if (kind === 'expired') {
      return { title: authT('guestExpiredTitle'), body: authT('guestExpiredBody'), seconds: 0 };
    }
    if (kind === 'preempted') {
      return { title: authT('ownerPreemptedTitle'), body: authT('ownerPreemptedBody'), seconds: 0 };
    }
    if (kind === 'disabled') {
      return { title: authT('guestDisabledTitle'), body: authT('guestDisabledBody'), seconds: 0 };
    }
    return { title: authT('guestEndedTitle'), body: authT('guestEndedBody'), seconds: 0 };
  }

  function stopGuestPopupTimers() {
    if (state.auth.popupTimer) clearTimeout(state.auth.popupTimer);
    if (state.auth.popupCountdown) clearInterval(state.auth.popupCountdown);
    state.auth.popupTimer = null;
    state.auth.popupCountdown = null;
  }

  function showGuestPopup(kind, seconds, reloadAfter) {
    const overlay = $('#guestEviction');
    if (!overlay) return;
    stopGuestPopupTimers();
    const text = guestPopupText(kind);
    setText('guestEvictionKicker', authT('swl'));
    setText('guestEvictionTitle', text.title);
    setText('guestEvictionBody', text.body);
    const count = $('#guestEvictionCount');
    let left = Math.max(0, Number(seconds) || text.seconds || 0);
    overlay.hidden = false;
    state.auth.popupVisible = true;
    if (count) {
      count.hidden = left <= 0;
      count.textContent = authT('guestEvictionCountdown', { seconds: left });
    }
    if (left > 0 && count) {
      state.auth.popupCountdown = setInterval(() => {
        left -= 1;
        if (left > 0) {
          count.textContent = authT('guestEvictionCountdown', { seconds: left });
        } else {
          count.textContent = authT('guestEvictionCountdown', { seconds: 0 });
          clearInterval(state.auth.popupCountdown);
          state.auth.popupCountdown = null;
        }
      }, 1000);
    }
    if (reloadAfter) {
      state.auth.popupTimer = setTimeout(() => { location.reload(); }, reloadAfter);
    }
  }

  // ------------------------------------------------------------- menu Sécurité
  function applySecurityTranslations() {
    setText('settingsSecurityTab', authT('securityTab'));
    setText('secTitle', authT('securityTitle'));
    setText('secLead', authT('securityLead'));
    setText('secSwlLabel', authT('swlSwitchLabel'));
    setText('secSwlHelp', authT('swlSwitchHelp'));
    setText('secPwdLabel', authT('passwordStatus'));
    setText('secPolicy', authT('passwordPolicy'));
    setText('secReset', authT('resetPassword'));
    setText('secLogTitle', authT('logTitle'));
    setText('secLogRefresh', authT('logRefresh'));
    setText('secPrivacyTitle', authT('privacyTitle'));
    setText('secPrivacyLead', authT('privacyLead'));
    setText('secPrivacyUpdateLabel', authT('privacyUpdateLabel'));
    setText('secPrivacyUpdateHelp', authT('privacyUpdateHelp'));
    setText('secPrivacyVersionLabel', authT('privacyVersionLabel'));
    setText('secPrivacyVersionHelp', authT('privacyVersionHelp'));
    setText('secPrivacyStationLabel', authT('privacyStationLabel'));
    setText('secPrivacyStationHelp', authT('privacyStationHelp'));
    setText('secPrivacyHubNote', authT('privacyHubNote'));
    setText('secPrivacyPolicy', authT('privacyPolicy'));
    setText('secPrivacyDelete', authT('privacyDelete'));
    const privacyLink = $('#secPrivacyPolicy');
    if (privacyLink) privacyLink.href = privacyPolicyUrl();
    const head = $('#secLogHead');
    if (head) {
      head.innerHTML = '<tr>' + ['logDate', 'logIp', 'logProfile', 'logEvent', 'logDetail']
        .map((k) => `<th>${esc(authT(k))}</th>`).join('') + '</tr>';
    }
  }

  function securityMessage(text, isError = false) {
    const msg = $('#secMessage');
    if (!msg) return;
    msg.textContent = text || '';
    msg.classList.toggle('error', !!isError);
    msg.hidden = !text;
  }

  function renderSecurityPanel() {
    if (state.auth.role !== 'owner') return;
    const status = state.auth.status || {};
    const configured = !!status.passwordConfigured;
    const swlEnabled = status.swlEnabled !== false;
    const swlToggle = $('#secSwlToggle');
    if (swlToggle) {
      swlToggle.checked = swlEnabled;
      swlToggle.disabled = false;
    }
    setText('secSwlLabel', authT('swlSwitchLabel'));
    setText('secSwlHelp', authT('swlSwitchHelp'));
    setText('secSwlState', authT(swlEnabled ? 'swlActive' : 'swlInactive'));
    setText('secPwdLabel', authT('passwordStatus'));
    const st = $('#secPwdState');
    if (st) {
      st.textContent = configured ? authT('configured') : authT('notConfigured');
      st.classList.toggle('off', !configured);
    }
    const row = $('#secCurrentRow');
    if (row) row.hidden = !configured;
    const save = $('#secSave');
    if (save) save.textContent = configured ? authT('changePassword') : authT('initPassword');
    const reset = $('#secReset');
    if (reset) reset.hidden = !configured;
    setText('secPolicy', authT('passwordPolicy'));
    const privacy = state.config?.privacy || {};
    const setPrivacyToggle = (toggleId, stateId, value) => {
      const toggle = $('#' + toggleId);
      if (toggle) toggle.checked = !!value;
      setText(stateId, authT(value ? 'swlActive' : 'swlInactive'));
    };
    setPrivacyToggle('secPrivacyUpdateToggle', 'secPrivacyUpdateState', privacy.updateCheck !== false);
    setPrivacyToggle('secPrivacyVersionToggle', 'secPrivacyVersionState', privacy.shareVersion === true);
    setPrivacyToggle('secPrivacyStationToggle', 'secPrivacyStationState', privacy.shareStation === true);
    applySecurityTranslations();
  }

  async function saveSecurityPassword() {
    if (!canManageAuth()) return;
    const configured = !!state.auth.status?.passwordConfigured;
    const current = $('#secCurrent')?.value || '';
    const next = $('#secNew')?.value || '';
    const confirm = $('#secConfirm')?.value || '';
    if (!next) { securityMessage(authErr('password_too_short'), true); return; }
    if (next !== confirm) { securityMessage(authErr('password_mismatch'), true); return; }
    const action = configured ? 'change' : 'init';
    const res = await authRequest('/api/auth/password', {
      method: 'POST',
      body: { action, current: configured ? current : '', next },
    });
    if (!res.ok) {
      securityMessage(authErr(res.data?.error || 'generic'), true);
      return;
    }
    state.auth.status = { ...(state.auth.status || {}), ...res.data };
    state.auth.passwordConfigured = true;
    for (const id of ['secCurrent', 'secNew', 'secConfirm']) {
      const el = $('#' + id);
      if (el) el.value = '';
    }
    renderSecurityPanel();
    securityMessage(authT(configured ? 'passwordChanged' : 'passwordInitDone'));
    loadSecurityLog();
  }

  async function resetSecurityPassword() {
    if (!canManageAuth()) return;
    if (!window.confirm(authT('resetPassword'))) return;
    const res = await authRequest('/api/auth/password', { method: 'POST', body: { action: 'reset' } });
    if (!res.ok) {
      securityMessage(authErr(res.data?.error || 'generic'), true);
      return;
    }
    state.auth.status = { ...(state.auth.status || {}), ...res.data, passwordConfigured: false };
    for (const id of ['secCurrent', 'secNew', 'secConfirm']) {
      const el = $('#' + id);
      if (el) el.value = '';
    }
    renderSecurityPanel();
    securityMessage(authT('passwordReset'));
  }

  async function loadSecurityLog() {
    if (!canManageAuth()) return;
    const res = await authRequest('/api/auth/log?limit=300');
    const body = $('#secLogBody');
    if (!body) return;
    if (!res.ok) {
      body.innerHTML = `<tr><td colspan="5" class="sec-log-empty">${esc(authErr(res.data?.error || 'generic'))}</td></tr>`;
      return;
    }
    const entries = Array.isArray(res.data?.entries) ? res.data.entries : [];
    if (!entries.length) {
      body.innerHTML = `<tr><td colspan="5" class="sec-log-empty">${esc(authT('logEmpty'))}</td></tr>`;
      return;
    }
    body.innerHTML = entries.slice().reverse().map((e) => {
      const date = e.ts ? new Date(e.ts).toLocaleString() : '';
      return `<tr>
        <td>${esc(date)}</td>
        <td>${esc(e.ip || '')}</td>
        <td>${esc(e.profile || '')}</td>
        <td>${esc(e.event || '')}</td>
        <td>${esc(e.detail || '')}</td>
      </tr>`;
    }).join('');
  }

  async function saveSwlSwitch() {
    const toggle = $('#secSwlToggle');
    if (!toggle) return;
    if (!canManageAuth()) { toggle.checked = state.auth.status?.swlEnabled !== false; return; }
    const desired = !!toggle.checked;
    if (desired === (state.auth.status?.swlEnabled !== false)) return;
    toggle.disabled = true;
    const res = await authRequest('/api/auth/swl', { method: 'POST', body: { enabled: desired } });
    toggle.disabled = false;
    if (!res.ok) {
      toggle.checked = !desired;
      securityMessage(authErr(res.data?.error || 'generic'), true);
      renderSecurityPanel();
      return;
    }
    state.auth.status = { ...(state.auth.status || {}), ...res.data };
    renderSecurityPanel();
    securityMessage(authT(desired ? 'swlEnabledDone' : 'swlDisabledDone'));
    loadSecurityLog();
  }

  function bindSecurity() {
    const save = $('#secSave');
    if (save) save.addEventListener('click', saveSecurityPassword);
    const reset = $('#secReset');
    if (reset) reset.addEventListener('click', resetSecurityPassword);
    const refresh = $('#secLogRefresh');
    if (refresh) refresh.addEventListener('click', loadSecurityLog);
    const swl = $('#secSwlToggle');
    if (swl) swl.addEventListener('change', saveSwlSwitch);
    const privacyToggles = [
      ['secPrivacyUpdateToggle', 'updateCheck'],
      ['secPrivacyVersionToggle', 'shareVersion'],
      ['secPrivacyStationToggle', 'shareStation'],
    ];
    for (const [id, field] of privacyToggles) {
      const toggle = $('#' + id);
      if (toggle) toggle.addEventListener('change', () => savePrivacySetting(field, toggle.checked));
    }
    const privacyDelete = $('#secPrivacyDelete');
    if (privacyDelete) privacyDelete.addEventListener('click', deletePrivacyData);
  }

  function init() {
    authTabId();
    bindAuthGate();
    bootstrapAuth();
  }

  // ------------------------------------------------------------------ init
  // ------------------------------------------------------- avis de mise à jour
  let updateNoticeShown = false;
  let privacyPromptActive = false;
  let privacyPromptBound = false;
  async function checkUpdateNotice(attempt = 0) {
    if (updateNoticeShown || privacyPromptActive || state.auth.role !== 'owner') return;
    let data;
    try {
      data = await api('/api/update');
    } catch (_) {
      return;
    }
    if (data?.pending) {
      if (attempt < 10) setTimeout(() => checkUpdateNotice(attempt + 1), 700);
      return;
    }
    if (!data?.available || !data?.launchId) return;
    const key = `shackcore.updateNotice.${data.launchId}`;
    try { if (localStorage.getItem(key)) return; } catch (_) {}
    const lang = state.config?.language || 'fr';
    const downloadUrl = data.downloadPages?.[lang]
      || data.downloadPages?.en
      || Object.values(data.downloadPages || {})[0]
      || '';
    if (!downloadUrl) return;
    const gate = $('#updateGate');
    if (!gate) return;
    setText('updateTitle', authT('updateTitle'));
    setText('updateBody', authT('updateBody', {
      latest: String(data.latestVersion || ''),
      current: String(data.currentVersion || data.version || ''),
    }));
    setText('updateLater', authT('updateLater'));
    setText('updateDownload', authT('updateDownload'));
    const close = () => {
      gate.hidden = true;
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') close();
    };
    const later = $('#updateLater');
    const download = $('#updateDownload');
    if (later) later.onclick = close;
    if (download) download.onclick = () => {
      try { window.open(downloadUrl, '_blank', 'noopener,noreferrer'); } catch (_) {}
      close();
    };
    gate.hidden = false;
    updateNoticeShown = true;
    try { localStorage.setItem(key, '1'); } catch (_) {}
    document.addEventListener('keydown', onKey);
    setTimeout(() => download?.focus(), 40);
  }

  function privacyPolicyUrl() {
    const lang = state.config?.language || 'fr';
    const paths = {
      fr: '/fr/confidentialite',
      en: '/en/privacy',
      es: '/es/privacidad',
      it: '/it/privacy',
      pt: '/pt/privacidade',
    };
    return `https://shackcore.eu${paths[lang] || paths.fr}`;
  }

  function waitForConfig(attempt = 0) {
    if (state.config) return Promise.resolve(true);
    if (attempt >= 30) return Promise.resolve(false);
    return new Promise((resolve) => setTimeout(() => resolve(waitForConfig(attempt + 1)), 250));
  }

  function renderPrivacyPrompt() {
    const gate = $('#privacyGate');
    if (!gate) return;
    const privacy = state.config?.privacy || {};
    setText('privacyPromptTitle', authT('privacyPromptTitle'));
    setText('privacyPromptLead', authT('privacyPromptLead'));
    setText('privacyPromptNote', authT('privacyPromptNote'));
    setText('privacyPromptUpdateLabel', authT('privacyUpdateLabel'));
    setText('privacyPromptUpdateHelp', authT('privacyUpdateHelp'));
    setText('privacyPromptVersionLabel', authT('privacyVersionLabel'));
    setText('privacyPromptVersionHelp', authT('privacyVersionHelp'));
    setText('privacyPromptStationLabel', authT('privacyStationLabel'));
    setText('privacyPromptStationHelp', authT('privacyStationHelp'));
    setText('privacyPromptSave', authT('privacySave'));
    setText('privacyPromptPolicy', authT('privacyPolicy'));
    setText('privacyPromptHub', authT('privacyHubNote'));
    const policy = $('#privacyPromptPolicy');
    if (policy) policy.href = privacyPolicyUrl();
    const update = $('#privacyPromptUpdate');
    const version = $('#privacyPromptVersion');
    const station = $('#privacyPromptStation');
    if (update) update.checked = privacy.updateCheck !== false;
    if (version) version.checked = privacy.shareVersion === true;
    if (station) station.checked = privacy.shareStation === true;
    const error = $('#privacyPromptError');
    if (error) { error.hidden = true; error.textContent = ''; }
  }

  function bindPrivacyPrompt() {
    if (privacyPromptBound) return;
    privacyPromptBound = true;
    const save = $('#privacyPromptSave');
    if (!save) return;
    save.addEventListener('click', async () => {
      const error = $('#privacyPromptError');
      if (error) error.hidden = true;
      const payload = {
        updateCheck: !!$('#privacyPromptUpdate')?.checked,
        shareVersion: !!$('#privacyPromptVersion')?.checked,
        shareStation: !!$('#privacyPromptStation')?.checked,
        promptSeen: true,
      };
      save.disabled = true;
      try {
        const res = await api('/api/privacy', payload);
        if (!res || res.ok === false) throw new Error('privacy_save_failed');
        state.config = { ...(state.config || {}), privacy: res.privacy || { ...payload, promptSeenVersion: 1 } };
        privacyPromptActive = false;
        const gate = $('#privacyGate');
        if (gate) gate.hidden = true;
        renderSecurityPanel();
        checkUpdateNotice();
      } catch (err) {
        if (error) {
          error.textContent = String(err.message || authT('genericError'));
          error.hidden = false;
        }
      } finally {
        save.disabled = false;
      }
    });
  }

  function maybeShowPrivacyPrompt() {
    if (state.auth.role !== 'owner' || !state.config) return false;
    const privacy = state.config.privacy || {};
    const policyVersion = Number(privacy.policyVersion) || 1;
    const seenVersion = Number(privacy.promptSeenVersion) || 0;
    if (seenVersion >= policyVersion) return false;
    const gate = $('#privacyGate');
    if (!gate) return false;
    bindPrivacyPrompt();
    renderPrivacyPrompt();
    privacyPromptActive = true;
    gate.hidden = false;
    setTimeout(() => $('#privacyPromptSave')?.focus(), 50);
    return true;
  }

  async function startStartupNotices() {
    if (state.auth.role !== 'owner') return;
    if (!(await waitForConfig())) return;
    if (maybeShowPrivacyPrompt()) return;
    checkUpdateNotice();
  }

  async function savePrivacySetting(field, value) {
    try {
      const res = await api('/api/privacy', { [field]: value });
      if (res?.privacy) state.config = { ...(state.config || {}), privacy: res.privacy };
      renderSecurityPanel();
      securityMessage(authT('privacySaved'));
      if (field === 'updateCheck') {
        if (!value) {
          const gate = $('#updateGate');
          if (gate) gate.hidden = true;
        } else {
          setTimeout(() => checkUpdateNotice(), 300);
        }
      }
    } catch (err) {
      renderSecurityPanel();
      securityMessage(String(err.message || authT('genericError')), true);
    }
  }

  async function deletePrivacyData() {
    if (!window.confirm(authT('privacyConfirmDelete'))) return;
    try {
      const res = await api('/api/privacy', { deleteData: true, promptSeen: true });
      if (res?.privacy) state.config = { ...(state.config || {}), privacy: res.privacy };
      renderSecurityPanel();
      securityMessage(authT('privacyDeleted'));
    } catch (err) {
      securityMessage(String(err.message || authT('genericError')), true);
    }
  }

  function initApp() {
    if (state.appInitialized) return;
    state.appInitialized = true;
    const startup = $('#startupGate');
    if (startup) startup.hidden = false;
    applyAuthUi();
    bindGlobalActions();
    bindPower();
    bindKnobs();
    bindDial();
    bindPtt();
    bindFrequencyEntry();
    bindSettings();
    initTzCombos();
    bindAudio();
  updateHeadlessAudioWarning();
  window.addEventListener('resize', updateHeadlessAudioWarning);
    bindPcVolume();
    bindCwWindow();
    bindMercuryWindow();
    bindRecorder();
    bindDiffusion();
    bindRttyWindow();
    bindSstvWindow();
    bindJs8Window();
    bindJournal();
    bindFloatingWindows();
    loadRadeMessage();
    syncRadeMessage();
    restoreRadeCq().then(() => { if (state.auth.role === 'owner') void migrateLegacyCqToServer(); });
    bindRadeWindow();
    bindModeHelp();
    bindReporterWindow();
    renderPcVolume();
    buildSMeter();
    buildAnalogMeter();
    buildBandKeys();
    buildMemoryKeys();
    buildModeGrid();
    buildFilterButtons();
    initScope();
    initClock();
    fitStage();
    window.addEventListener('resize', fitStage);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitStage);
    bindSecurity();
    applyGuestControls();
    startGuestDisabledObserver();
    connectSSE();
    bindStartupGate();
    startWeather();
    try { state.autoTune.enabled = localStorage.getItem('shackcore.autotune') === '1'; } catch (_) {}
    $('#scopeAuto')?.addEventListener('click', toggleAutoTune);
    const initialTab = location.hash.replace('#', '');
    if (['conn', 'rx', 'tx', 'scope', 'audio', 'memo', 'expert', 'cat', 'about'].includes(initialTab)) {
      setTimeout(() => openSettings(initialTab), 350);
    }
    requestAnimationFrame(loop);
    setTimeout(() => {
      fitStage();
      // Si le serveur tarde, on laisse l'écran de boot visible.
    }, 400);
    setTimeout(() => startStartupNotices(), 450);
  }

  // --------------------------------------------------------------- SSE / API
  function connectSSE() {
    setConnBadge('connecting');
    const es = new EventSource('/api/stream?tab=' + encodeURIComponent(authTabId()));
    es.addEventListener('hello', (ev) => {
      let data;
      try { data = JSON.parse(ev.data); } catch (_) { return; }
      state.env = data.env;
      state.clientLocal = data.clientLocal !== false;
      state.config = data.env?.config || state.config;
      if (state.config?.ui && typeof state.config.ui.sstvAutoSave === 'boolean') {
        state.sstv.autoSave = state.config.ui.sstvAutoSave;
        try { localStorage.setItem('shackcore.sstvAutoSave', state.sstv.autoSave ? '1' : '0'); } catch (_) {}
        updateSstvAutoSaveUi();
      }
      renderMacroBars();
      if (!isGuest() && !state.qso.loaded) void loadQsoLog();
      if (data.auth) state.auth.status = data.auth;
      state.auth.language = state.config?.language || state.auth.language;
      applyI18n(state.config?.language || 'fr');
      applyActiveAuth(state.auth.status);
      applyGuestIdentity();
      applyGuestControls();
      applySecurityTranslations();
      state.catLog = Array.isArray(data.catLog) ? data.catLog.slice(-300) : [];
      state.lastCat = state.catLog[state.catLog.length - 1] || null;
      applyEnv();
      applyRemoteAudioMode();
      if (state.sstv.open) renderSstvPreview();
      renderCatLog();
      setConnBadge('online');
    });
    es.addEventListener('state', (ev) => {
      let data;
      try { data = JSON.parse(ev.data); } catch (_) { return; }
      if (!data || !data.server) return;
      applySnapshot(data);
      setConnBadge(data.server.connected ? 'online' : 'offline');
    });
    es.addEventListener('cat', (ev) => {
      let entry;
      try { entry = JSON.parse(ev.data); } catch (_) { return; }
      appendCat(entry);
    });
    es.addEventListener('boot', (ev) => {
      let data;
      try { data = JSON.parse(ev.data); } catch (_) { return; }
      if (data && data.field) {
        state.bootStatusText = `${data.field.label} · ${data.field.value}`;
        const bootStatus = $('#bootStatus');
        if (bootStatus) bootStatus.textContent = state.bootStatusText;
      }
      if (data && data.done) state.bootDoneAt = now();
    });
    es.addEventListener('status', (ev) => {
      let data;
      try { data = JSON.parse(ev.data); } catch (_) { return; }
      handleStatus(data);
    });
    es.addEventListener('memories', (ev) => {
      let data;
      try { data = JSON.parse(ev.data); } catch (_) { return; }
      if (Array.isArray(data) && state.snapshot) {
        state.snapshot.memories = data;
        renderMemoryKeys();
        renderMemoryEditor();
      }
    });
    es.addEventListener('cw', (ev) => {
      let data;
      try { data = JSON.parse(ev.data); } catch (_) { return; }
      if (state.snapshot) state.snapshot.cw = data;
      updateCwTxUi();
    });
    es.addEventListener('ptt', (ev) => {
      let data;
      try { data = JSON.parse(ev.data); } catch (_) { return; }
      if (state.snapshot && state.snapshot.radio) {
        state.snapshot.radio.ptt = !!data.on;
        if (data.on) state.snapshot.radio.pttSince = data.t;
        renderPtt();
      }
    });
    es.addEventListener('guest-eviction', (ev) => {
      let data = {};
      try { data = JSON.parse(ev.data); } catch (_) {}
      showGuestPopup('evict', data.seconds || 10, 0);
    });
    es.addEventListener('guest-ended', (ev) => {
      let data = {};
      try { data = JSON.parse(ev.data); } catch (_) {}
      if (data.reason === 'evicted' && state.auth.popupVisible) {
        stopGuestPopupTimers();
        state.auth.popupTimer = setTimeout(() => { location.reload(); }, 1400);
        return;
      }
      const kind = data.reason === 'expired' ? 'expired' : (data.reason === 'disabled' ? 'disabled' : 'ended');
      showGuestPopup(kind, 0, 2200);
    });
    es.addEventListener('owner-preempted', () => {
      showGuestPopup('preempted', 0, 1500);
    });
    es.onerror = () => {
      setConnBadge('offline');
      if (state.auth.popupVisible) {
        setTimeout(() => { if (state.auth.popupVisible) location.reload(); }, 1200);
      }
      state.bootStatusText = 'Serveur CAT injoignable — nouvelle tentative…';
      const bs = $('#bootStatus');
      if (bs) bs.textContent = state.bootStatusText;
      if (state.snapshot && !state.snapshot.boot.done) showBoot();
      if (!state.snapshot) {
        setStartupState('err', 'SERVEUR LOCAL INJOIGNABLE — NOUVELLE TENTATIVE…');
        const se = $('#startupError');
        if (se) { se.hidden = false; se.textContent = 'Le serveur local ne répond pas. Vérifiez que l’application est lancée.'; }
      }
    };
    window.addEventListener('pagehide', () => {
      if (state.txAudio.active) applyTxGate(false);
      if (state.reporter.open) { try { navigator.sendBeacon('/api/reporter/stop?tab=' + encodeURIComponent(authTabId())); } catch (_) {} }
      if (state.pttDown) {
        try { navigator.sendBeacon('/api/ptt?tab=' + encodeURIComponent(authTabId()), JSON.stringify({ on: false })); } catch (_) {}
      }
      if (state.snapshot?.cw?.active) {
        try { navigator.sendBeacon('/api/command?tab=' + encodeURIComponent(authTabId()), JSON.stringify({ action: 'cwStop' })); } catch (_) {}
      }
      if (state.rtty.tx.active || state.sstv.tx.active) {
        try { navigator.sendBeacon('/api/ptt?tab=' + encodeURIComponent(authTabId()), JSON.stringify({ on: false })); } catch (_) {}
      }
    });
  }

  async function api(path, body) {
    try {
      const headers = { 'X-ShackCore-Tab': authTabId() };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const res = await fetch(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && data.error) throw new Error(data.error);
      return data;
    } catch (err) {
      throw err;
    }
  }

  async function applyModeProfile(name) {
    if (isGuest()) return null;
    if (!state.autoModeProfiles || !name) return null;
    try {
      const data = await api('/api/mode-profile', { action: 'apply', name });
      if (data?.ok === false && !data.busy) console.debug('[profil]', name, data.error || 'non appliqué');
      return data;
    } catch (err) {
      console.debug('[profil]', name, err.message);
      return null;
    }
  }

  async function restoreModeProfile() {
    if (isGuest()) return null;
    if (!state.autoModeProfiles) return null;
    try {
      return await api('/api/mode-profile', { action: 'restore' });
    } catch (err) {
      console.debug('[profil] restauration', err.message);
      return null;
    }
  }

  async function applyDefaultProfile(retry = true) {
    if (state.snapshot?.radio?.ptt) {
      if (retry) setTimeout(() => { applyDefaultProfile(false); }, 1200);
      return null;
    }
    try {
      const data = await api('/api/mode-profile', { action: 'default' });
      if (data?.busy && retry) setTimeout(() => { applyDefaultProfile(false); }, 1200);
      return data;
    } catch (err) {
      console.debug('[profil] défaut', err.message);
      return null;
    }
  }

  async function cmd(action, payload = {}, options = {}) {
    try {
      const data = await api('/api/command', { action, ...payload });
      if (data && data.ok === false) {
        if (!options.silent) toast(data.error || 'Commande refusée', 'error');
        return data;
      }
      return data;
    } catch (err) {
      if (!options.silent) toast(err.message || 'Serveur CAT injoignable', 'error');
      return { ok: false, error: err.message };
    }
  }

  // ------------------------------------------------------------ état global
  function maybeRestoreAfterReconnect(S) {
    if (state.digitalReturnChecked) return;
    if (state.auth.role !== 'owner' || !S?.server?.connected) return;
    if (state.cw.open || state.rtty.open || state.sstv.open || state.js8.open || state.rade.open || state.mercury.open) return;
    state.digitalReturnChecked = true;
    const mode = String(S.radio?.mode || '').toUpperCase();
    const saved = loadDigitalReturnContext();
    if (!dataModeOf(mode)) {
      if (saved) forgetDigitalReturnContext();
      return;
    }
    if (saved) {
      forgetDigitalReturnContext();
      void restoreVoiceContext(saved, { silent: true });
      return;
    }
    // Ancienne session ou DATA laissé sans contexte : revenir au mode de base.
    const base = nextDataMode(mode);
    void cmd('setMode', { value: base }, { silent: true });
  }

  function applySnapshot(s) {
    const prev = state.snapshot;
    // Les capacités statiques sont envoyées avec le premier état seulement.
    state.snapshot = s.caps ? s : { ...s, caps: prev?.caps };
    if (!state.defaultProfileApplied && state.config?.setupComplete
        && s.server?.connected
        && !state.cw.open && !state.rtty.open && !state.sstv.open
        && !state.js8.open && !state.rade.open && !state.mercury.open) {
      state.defaultProfileApplied = true;
      void applyDefaultProfile();
    }
    applyGuestIdentity();
    state.connected = !!s.server.connected;
    if (!s.server.powered) state.pttDown = false;
    if (prev && prev.scope && (prev.scope.span !== s.scope.span)) {
      resetScopeHistory();
    }
    if (!state.displayFreq) state.displayFreq = roundTuneHz(s.radio.freq, s);
    if (now() - state.lastTuneAt > 450) state.displayFreq = roundTuneHz(s.radio.freq, s);
    maybeNormalizeTunePrecision(s);
    render();
    maybeRestoreAfterReconnect(state.snapshot);
  }

  // Sans RIT/XIT, on ramène une fréquence VFO hors grille sur la grille de
  // 100 Hz, et un éventuel pas 10 Hz résiduel est remis à 100 Hz.
  function maybeNormalizeTunePrecision(S) {
    if (!S?.server?.powered || fineTuneAllowed(S)) return;
    if (Number(S.radio?.tuneStep) === 10 && now() - (state.stepFixAt || 0) > 1500) {
      state.stepFixAt = now();
      void cmd('setTuneStep', { value: 100 }, { silent: true });
    }
    if (S.radio?.ptt || S.radio?.locked) return;
    if (now() - state.lastTuneAt < 600) return;
    const actual = Number(S.radio?.freq);
    if (!Number.isFinite(actual) || actual % 100 === 0) return;
    if (state.vfoSnapFrom === actual && now() - (state.vfoSnapAt || 0) < 1500) return;
    state.vfoSnapFrom = actual;
    state.vfoSnapAt = now();
    void cmd('setFreq', { value: roundTuneHz(actual, S), autoSideband: false }, { silent: true });
  }

  function ensurePower() {
    if (!state.snapshot) { toast('Connexion CAT en cours…', 'warn'); return false; }
    if (!state.snapshot.server.powered) { toast('Le poste est en veille.', 'warn'); return false; }
    return true;
  }

  function setConnBadge(mode) {
    const badge = $('#connBadge');
    const text = $('#connText');
    if (!badge) return;
    badge.classList.remove('online', 'warn');
    if (mode === 'online') {
      badge.classList.add('online');
      text.textContent = 'CAT EN LIGNE';
    } else if (mode === 'offline') {
      text.textContent = 'CAT HORS LIGNE';
    } else {
      badge.classList.add('warn');
      text.textContent = 'CONNEXION…';
    }
  }

  function handleStatus(d) {
    if (!d) return;
    if (d.error) {
      const t = now();
      if (d.error !== state.lastErrorMessage || t - state.lastErrorAt > 12000) {
        state.lastErrorMessage = d.error;
        state.lastErrorAt = t;
        toast(d.error, 'error', 5000);
      }
      setConnBadge('offline');
    } else if (d.warning) {
      toast(d.warning, 'warn', 6000);
    } else if (d.message) {
      const t = now();
      if (d.message !== state.lastStatusMessage || t - state.lastStatusAt > 4000) {
        state.lastStatusMessage = d.message;
        state.lastStatusAt = t;
        const type = /impossible|erreur|refus|hors ligne/i.test(d.message) ? 'error' : 'info';
        if (!/prêt|simulation prête/i.test(d.message)) toast(d.message, type);
      }
    }
    if (d.connected === false) setConnBadge('offline');
    if (d.connected === true) setConnBadge('online');
  }

  // ----------------------------------------------------------------- rendu
  function render() {
    const S = state.snapshot;
    if (!S) return;
    const powered = !!S.server.powered;
    document.body.classList.toggle('power-off', !powered);
    document.body.classList.toggle('tx', !!S.radio.ptt);
    document.body.classList.toggle('disconnected', !S.server.connected);
    document.body.classList.toggle('cat-offline', !S.server.connected);

    renderFrequency(S, powered);
    renderHeader(S);
    renderMeter(S);
    renderKnobs(S);
    renderKeys(S);
    renderPtt(S);
    updateBeepRogerUi(S);
    updateModeIntegratedHeader(S);
    renderScopeHud(S);
    renderBadges(S);
    renderFooter(S);
    renderMemoryKeys();
    rememberVoiceMode(S);
    syncCwWindow(S);
    syncRttyWindow(S);
    syncSstvWindow(S);
    syncJs8Window(S);
    syncRadeWindow(S);
    maybeModeOpenAlign(S);
    renderBootOverlay(S);
    renderStartupGate(S);
    renderConnectionAlert(S);
    if (state.settingsOpen) syncLiveSettings(S);
    if (state.settingsOpen && state.settingsTab === 'memo') {
      const sig = JSON.stringify(S.memories || []);
      if (state.memSig !== sig) { state.memSig = sig; renderMemoryEditor(); }
    }
    if (state.settingsOpen && state.settingsTab === 'expert') { buildExpert(); updateExpertValues(S); }
    if (state.catOpen) renderCatLog();
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    const v = String(value ?? '');
    if (el.textContent !== v) el.textContent = v;
  }

  function renderFrequency(S, powered) {
    const fine = fineTuneAllowed(S);
    const step = effectiveTuneStep(S);
    const freq = roundTuneHz(state.displayFreq || S.radio.freq, S);
    const el = $('#freqDisplay');
    const text = fmtHz(freq);
    if (el && state.lastFreqRendered !== freq) {
      state.lastFreqRendered = freq;
      el.innerHTML = freqHTML(freq);
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
    }
    setText('freqUnit', 'MHz');
    setText('bandName', S.radio.band || '—');
    setText('modeLong', S.radio.modeLabel || MODE_LABEL[S.radio.mode] || S.radio.mode);
    setText('filterText', `FIL${S.radio.filter} · ${(S.radio.width / 1000).toFixed(S.radio.width < 1000 ? 2 : 1)} kHz`);
    setText('stepText', 'PAS ' + fmtStep(step));
    setText('vfoTag', 'VFO ' + S.radio.vfo);
    setText('vfoBFreq', fmtHz(roundTuneHz(S.radio.freqB, S)));
    setText('vfoBFreqInline', fmtHz(roundTuneHz(S.radio.freqB, S)));
    setText('txFreqDisplay', fmtHz(roundTuneHz(S.radio.freqTx, S)));
    setText('ritDisplay', (S.radio.rit > 0 ? '+' : '') + S.radio.rit);
    setText('xitDisplay', (S.radio.xit > 0 ? '+' : '') + S.radio.xit);
    setText('scopeCenterLabel', fmtHz(roundTuneHz(S.scope.center || freq, S)));
    setText('stepCycleValue', fmtStep(step));
    $$('[data-step-dot]').forEach((dot) => {
      const value = Number(dot.dataset.stepDot);
      dot.classList.toggle('on', value === step);
      dot.classList.toggle('disabled', value === 10 && !fine);
    });
    const cycle = $('#stepCycle');
    if (cycle) {
      const list = allowedStepCycle(S);
      const current = list.includes(step) ? step : list[0];
      const idx = list.indexOf(current);
      const next = idx < 0 ? list[0] : list[(idx + 1) % list.length];
      const tempFine = fine && !ritXitFine(S);
      cycle.title = `Pas actuel : ${fmtStep(step)} — clic : ${fmtStep(next)}${fine
        ? (tempFine ? ' · 10 Hz temporaire (auto-calage)' : '')
        : ' · 10 Hz disponible avec RIT/XIT'}`;
    }

    toggle('#splitLine', S.radio.split);
    toggle('#ritLine', !!S.radio.ritOn);
    toggle('#xitLine', !!S.radio.xitOn);
    toggle('#tuneLine', !!S.radio.tuning);
    toggle('#pillSplit', S.radio.split);
    toggle('#pillRit', !!S.radio.ritOn);
    toggle('#pillXit', !!S.radio.xitOn);
    toggle('#pillTx', !!S.radio.ptt);
    const att = $('#pillAtt');
    if (att) {
      att.classList.toggle('off', !S.radio.att);
      att.textContent = S.radio.att ? 'ATT ' + S.radio.att : 'ATT';
    }
    setText('pillMode', S.radio.modeLabel || MODE_LABEL[S.radio.mode] || S.radio.mode);
    setText('pillFilter', 'FIL' + S.radio.filter);
    setText('pillBw', S.radio.width >= 1000 ? (S.radio.width / 1000).toFixed(1) + 'k' : S.radio.width + '');
    setText('pillAgc', 'AGC ' + (S.radio.agc || '—').replace('MID', 'M').replace('FAST', 'F').replace('SLOW', 'S').replace('OFF', 'O').slice(0, 2));
    setText('pillPre', S.radio.preamp ? 'PRE ' + S.radio.preamp : 'PRE OFF');
    toggle('#standbyOverlay', !powered);
    const screen = $('#screen');
    if (screen) screen.classList.toggle('screen-off', !powered);
    enforceGuestDisabled();
  }

  function renderHeader(S) {
    const cat = $('#scrCatState');
    if (cat) {
      cat.textContent = S.server.connected ? 'CAT OK' : 'CAT OFF';
      cat.classList.toggle('dim', !S.server.connected);
      cat.classList.toggle('err', !S.server.connected);
    }
  }

  function renderBadges(S) {
    applyRigBranding();
    updateFooterAppVersion();
    const mode = S.server.mode || 'hamlib';
    setText('modeBadge', mode === 'external' ? 'TCP CAT' : 'USB CAT');
    const hlSource = S.server.hamlib || '';
    const hl = hlSource.match(/Hamlib\s+([0-9.]+)/i);
    setText('hamlibBadge', hl ? 'HAMLIB ' + hl[1] : 'HAMLIB');
    updateAudioBadge();
    const call = S.station?.callsign || state.config?.station?.callsign || '';
    setText('stationCall', call);
    const footerDot = $('#footerDot');
    if (footerDot) footerDot.classList.toggle('off', !S.server.connected);
    setText('infoHamlib', S.server.hamlib || '—');
    setText('infoModel', `${S.caps?.modelName || S.server.model} (${S.server.modelId || '—'})`);
    setText('infoPort', S.server.port || '—');
    setText('infoLatency', (S.server.latencyMs ?? '—') + ' ms');
    setText('infoFields', (S.boot?.fields?.length || 0) + ' champs');
    setText('infoRigctld', S.server.rigctld || '—');
    setText('modalStatus', S.server.connected ? `CAT OK · ${S.server.model}` : 'CAT hors ligne');
    setText('catTabCount', state.catLog.length + ' trames');
    setText('scopeSource', S.scope?.trueData ? (S.scope.stale ? 'SCOPE RF PÉRIMÉ' : `SCOPE RF ${selectedRigModel().toUpperCase()}`) : 'SCOPE RF INDISPONIBLE');
  }

  function renderFooter(S) {
    if (!S.server.connected) {
      setText('footerCat', `CAT HORS LIGNE — ${String(S.server.error || 'vérifiez le port série et la liaison CI-V').slice(0, 110)}`);
    } else {
      const last = state.lastCat || S.cat?.last;
      if (last) {
        const dir = last.dir === 'rx' ? '←' : '→';
        setText('footerCat', `CAT ${dir} ${String(last.cmd || '').slice(0, 70)}`);
      } else {
        setText('footerCat', 'CAT : en attente…');
      }
    }
    const footerCatLabel = $('#footerCat');
    if (footerCatLabel) footerCatLabel.title = footerCatLabel.textContent || '';
    setText('footerPtt', S.radio.ptt ? 'PTT : ÉMISSION' : 'PTT : RÉCEPTION');
    const footerPtt = $('#footerPtt');
    if (footerPtt) footerPtt.classList.toggle('tx', !!S.radio.ptt);
  }

  // -------------------------------------------------------------- fréquence
  function uiAutoSideband() {
    // Les modes numériques gèrent eux-mêmes DATA/voix ; RTTY, SSTV, JS8,
    // RADE et MERCURY restent en mode DATA. Ne pas laisser un réglage
    // VFO/bande écraser le sideband imposé par la fenêtre de mode.
    return !state.rtty.open && !state.sstv.open && !state.js8.open && !state.rade.open && !state.mercury?.open;
  }

  // Les routines de centrage automatique sont autorisées à viser une
  // fréquence fine. Le backend lève alors temporairement le verrou 10 Hz.
  async function setAutoTuneFrequency(hz, extra = {}) {
    const res = await cmd('setFreq', { value: hz, allowFine: true, autoSideband: false, ...extra }, { silent: true });
    if (res?.ok) {
      const S = state.snapshot;
      if (S?.radio) {
        S.radio.fineUnlock = res.fineUnlock === true;
        if (!S.radio.fineUnlock && !ritXitFine(S) && Number(S.radio.tuneStep) === 10) {
          S.radio.tuneStep = 100;
        }
        const applied = Number(res.freq);
        if (Number.isFinite(applied)) {
          S.radio.freq = applied;
          state.displayFreq = applied;
        }
        renderFrequency(S, true);
      }
    }
    return res;
  }

  function applyTune(delta, opts = {}) {
    if (!ensurePower()) return;
    const S = state.snapshot;
    if (S.radio.locked) { toast('Dial verrouillé (LOCK).', 'warn'); return; }
    if (state.scanOn && !opts.scan) stopScan();
    const d = Math.trunc(delta);
    if (!d) return;
    lockAutoFine(S);
    state.displayFreq = roundTuneHz(clamp((state.displayFreq || S.radio.freq) + d, 30_000, 74_800_000), S);
    state.lastTuneAt = now();
    state.tunePending += d;
    renderFrequency(S, true);
    markScopeDirty();
    if (!state.tuneTimer) {
      state.tuneTimer = setTimeout(() => {
        const pending = state.tunePending;
        state.tunePending = 0;
        state.tuneTimer = null;
        if (pending) cmd('tune', { delta: pending, autoSideband: uiAutoSideband() }, { silent: true });
      }, 45);
    }
    state.dialRot = (state.dialRot + (d > 0 ? 4 : -4)) % 360;
    const rotor = $('#dialRotor');
    if (rotor) rotor.style.setProperty('--dial-rot', state.dialRot + 'deg');
  }

  // Direction unique pour la molette des spectrographes : identique au
  // spectrographe principal. deltaY < 0 (molette vers le haut) = fréquence
  // plus haute ; deltaY > 0 = fréquence plus basse.
  function handleSpectrumWheel(e) {
    const S = state.snapshot;
    if (!S || !S.server.powered) return;
    if (S.radio.locked) return;
    if (S.radio.ptt) { toast('Réglage impossible pendant l’émission (PTT).', 'warn', 1800); return; }
    e.preventDefault();
    e.stopPropagation();
    lockAutoFine(S);
    const base = effectiveTuneStep(S) || 100;
    const step = e.shiftKey ? (fineTuneAllowed(S) ? 10 : 100) : (e.ctrlKey || e.metaKey ? 1000 : base);
    // Certains pavés tactiles envoient le geste horizontal dans deltaX.
    // On utilise l'axe dominant, avec la même convention que la molette
    // verticale : delta négatif = fréquence plus haute.
    const dx = Number(e.deltaX) || 0;
    const dy = Number(e.deltaY) || 0;
    const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    const dir = delta < 0 ? 1 : -1;
    applyTune(dir * step);
  }

  function bindModeSpectrumWheel(id) {
    const el = document.getElementById(id);
    if (!el || el.dataset.spectrumWheelBound === '1') return;
    el.dataset.spectrumWheelBound = '1';
    el.addEventListener('wheel', handleSpectrumWheel, { passive: false });
  }

  // Glissement horizontal sur le spectre des fenêtres de mode : même
  // convention que le spectre principal, la droite descend en fréquence.
  function bindModeSpectrumDrag(id) {
    const el = document.getElementById(id);
    if (!el || el.dataset.spectrumDragBound === '1') return;
    el.dataset.spectrumDragBound = '1';
    el.style.touchAction = 'none';
    let drag = null;
    const stepPx = 16;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const S = state.snapshot;
      if (!S || !S.server.powered || S.radio.locked || S.radio.ptt) return;
      drag = { id: e.pointerId, lastX: e.clientX, acc: 0, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.lastX;
      if (!dx) return;
      drag.acc -= dx; // la droite découvre les basses fréquences
      drag.lastX = e.clientX;
      const steps = Math.trunc(drag.acc / stepPx);
      if (steps) {
        e.preventDefault();
        e.stopPropagation();
        applyTune(steps * 10000);
        drag.acc -= steps * stepPx;
        drag.moved = true;
      }
    });
    const end = () => {
      if (!drag) return;
      if (drag.moved) el.dataset.dragSuppress = '1';
      drag = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', () => { drag = null; });
    // Un glissement ne doit pas aussi déclencher le réglage par clic.
    el.addEventListener('click', (e) => {
      if (el.dataset.dragSuppress === '1') {
        el.dataset.dragSuppress = '0';
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  // Molette sur la fréquence d'appel des fenêtres de mode. RADE V1/V2 est
  // volontairement exclu : sa fréquence se pilote depuis sa propre liste.
  function bindModeFrequencyWheel(id) {
    const el = document.getElementById(id);
    if (!el || el.dataset.wheelBound === '1') return;
    el.dataset.wheelBound = '1';
    el.style.cursor = 'ns-resize';
    el.title = 'Molette : régler la fréquence · Maj : 10 Hz avec RIT/XIT · Ctrl : 1 kHz';
    el.addEventListener('wheel', (e) => {
      const S = state.snapshot;
      if (!S || !S.server.powered) return;
      if (S.radio.locked) return;
      if (S.radio.ptt) { toast('Réglage impossible pendant l’émission (PTT).', 'warn', 1800); return; }
      e.preventDefault();
      lockAutoFine(S);
      const base = effectiveTuneStep(S) || 100;
      const step = e.shiftKey ? (fineTuneAllowed(S) ? 10 : 100) : (e.ctrlKey || e.metaKey ? 1000 : base);
      const dir = e.deltaY < 0 ? 1 : -1;
      applyTune(dir * step);
      const f = roundTuneHz(state.displayFreq || S.radio.freq, S);
      if (f) setText(id, fmtHz(f));
    }, { passive: false });
  }

  function setFrequency(hz) {
    if (!ensurePower()) return;
    const S = state.snapshot;
    lockAutoFine(S);
    const f = clamp(roundTuneHz(Number(hz), S), 30_000, 74_800_000);
    if (!Number.isFinite(f)) return;
    state.displayFreq = f;
    state.lastTuneAt = now();
    renderFrequency(state.snapshot, true);
    markScopeDirty();
    cmd('setFreq', { value: f, autoSideband: uiAutoSideband() });
  }

  function cycleStep() {
    const S = state.snapshot;
    if (!S) return;
    const list = allowedStepCycle(S);
    const cur = effectiveTuneStep(S);
    const idx = list.indexOf(cur);
    const next = idx < 0 ? list[0] : list[(idx + 1) % list.length];
    S.radio.tuneStep = next;
    renderFrequency(S, true);
    cmd('setTuneStep', { value: next });
    toast('Pas : ' + fmtStep(next), 'info', 1200);
  }

  function changeStep(dir) {
    const S = state.snapshot;
    if (!S) return;
    const list = allowedTuneSteps(S);
    const cur = effectiveTuneStep(S);
    const idx = list.indexOf(cur);
    const base = idx < 0 ? list.indexOf(100) : idx;
    const next = list[clamp((base < 0 ? 0 : base) + dir, 0, list.length - 1)];
    cmd('setTuneStep', { value: next });
    toast('Pas : ' + fmtStep(next), 'info', 1400);
  }

  // ------------------------------------------------------------------ PTT
  // Le réveil du poste demande parfois un second appui : on l'affiche
  // clairement et le serveur rejoue la trame CI-V tout seul.
  function setStandbyBusy(on) {
    const overlay = $('#standbyOverlay');
    if (overlay) overlay.classList.toggle('waking', !!on);
    if (on) {
      setText('standbyTitle', 'PATIENTEZ');
      setText('standbySub', 'Réveil du poste — second appui automatique…');
    } else {
      setText('standbyTitle', 'STANDBY');
      setText('standbySub', 'Appuyez sur POWER pour allumer le poste');
    }
  }

  function bindPower() {
    const btn = $('#powerBtn');
    if (!btn) return;
    const mobileBtn = $('#mobilePowerBtn');
    if (mobileBtn) mobileBtn.addEventListener('click', () => btn.click());
    btn.addEventListener('click', async () => {
      const S = state.snapshot;
      if (!S || state.powerBusy) return;
      const on = !S.server.powered;
      // Extinction immédiate, sans confirmation : le serveur garde rigctld
      // et le port USB ouverts pour pouvoir réveiller le poste ensuite.
      state.powerBusy = true;
      btn.disabled = true;
      btn.classList.add('busy');
      if (on) {
        setStandbyBusy(true);
        toast('Patientez — réveil du poste, second appui automatique…', 'info', 12000);
      }
      try {
        const res = await cmd('power', { value: on }, { silent: true });
        if (res.ok) {
          if (on) { state.bootHidden = false; showBoot(); state.bootDoneAt = null; }
        } else {
          toast(res.error || 'Commande POWER refusée', 'error', 6000);
        }
      } finally {
        state.powerBusy = false;
        btn.disabled = false;
        btn.classList.remove('busy');
        if (on) setStandbyBusy(false);
      }
    });
  }

  // ---------------------------------------------------------------- main dial
  function bindDial() {
    const dial = $('#tuningDial');
    if (!dial) return;
    let drag = null;
    dial.addEventListener('pointerdown', (e) => {
      if (!ensurePower()) return;
      e.preventDefault();
      dial.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, steps: 0 };
      dial.classList.add('dragging');
    });
    dial.addEventListener('pointermove', (e) => {
      if (!drag) return;
      e.preventDefault();
      const S = state.snapshot;
      if (!S) return;
      const raw = Math.trunc((drag.y - e.clientY) / 11);
      if (raw === drag.steps) return;
      const diff = raw - drag.steps;
      drag.steps = raw;
      lockAutoFine(S);
      const step = e.shiftKey ? (fineTuneAllowed(S) ? 10 : 100) : (effectiveTuneStep(S) || 100);
      applyTune(diff * step);
    });
    const end = (e) => {
      if (!drag) return;
      drag = null;
      dial.classList.remove('dragging');
      try { dial.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointercancel', end);
    dial.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!ensurePower()) return;
      const S = state.snapshot;
      if (!S) return;
      lockAutoFine(S);
      const step = e.shiftKey ? (fineTuneAllowed(S) ? 10 : 100) : (effectiveTuneStep(S) || 100);
      applyTune((e.deltaY < 0 ? 1 : -1) * step);
    }, { passive: false });
  }

  // ------------------------------------------------------------------ PTT
  function bindPtt() {
    const btn = $('#pttBtn');
    if (!btn) return;
    const down = (e) => {
      e.preventDefault();
      if (e.button !== undefined && e.button !== 0) return;
      setPtt(true);
    };
    const up = (e) => {
      e.preventDefault();
      setPtt(false);
    };
    btn.addEventListener('pointerdown', (e) => { btn.setPointerCapture(e.pointerId); down(e); });
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', (e) => { if (state.pttDown) up(e); });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || e.repeat) return;
      if (isTyping()) return;
      if (state.settingsOpen || state.catOpen || !$('#freqModal').hidden) return;
      const S = state.snapshot;
      if (!S) return;
      if (state.config?.ui?.pttOnSpace === false) return;
      e.preventDefault();
      if (state.spaceDown) return;
      state.spaceDown = true;
      setPtt(true, 'space');
    });
    document.addEventListener('keyup', (e) => {
      if (e.code !== 'Space') return;
      state.spaceDown = false;
      if (state.pttDown) {
        e.preventDefault();
        setPtt(false, 'space');
      }
    });
    window.addEventListener('blur', () => {
      if (state.pttDown) setPtt(false, 'blur');
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.pttDown) setPtt(false, 'hidden');
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.pttDown) setPtt(false, 'escape');
    });
  }

  const BEEP_ROGER_SAFETY_SOURCES = new Set(['blur', 'hidden', 'escape', 'shutdown']);

  function stopRogerBeep() {
    const rb = state.beepRoger;
    if (!rb) return;
    if (rb.timer) { clearTimeout(rb.timer); rb.timer = null; }
    if (rb.tone) {
      try { rb.tone.stop(); } catch (_) {}
      rb.tone = null;
    }
    if (rb.micMuted) {
      try { rb.tx?.source?.connect(rb.tx.inputGainNode); } catch (_) {}
      rb.micMuted = false;
    }
    rb.tx = null;
  }

  // Le beep est injecté dans la sortie TX et le micro est coupé pendant
  // quelques centaines de millisecondes. Le PTT reste actif jusqu'à la fin.
  function startRogerBeep(source) {
    if (state.beepRoger.timer) return true;
    const S = state.snapshot;
    const tx = state.txAudio;
    const api = window.ShackCoreBeepRoger;
    if (!S || !api?.schedule) return false;
    if (!rogerBeepAllowed(S)) return false;
    const profile = beepRogerProfile();
    if (profile === 'off') return false;
    if (!tx?.active || !tx.ctx || !tx.source || !tx.inputGainNode) return false;
    const target = tx.remoteProcessor || tx.outputGainNode;
    if (!target) return false;

    let micMuted = false;
    try { tx.source.disconnect(tx.inputGainNode); micMuted = true; } catch (_) {}
    let tone = null;
    try { tone = api.schedule(tx.ctx, target, profile); } catch (err) { console.warn('[beep roger]', err); }
    if (!tone) {
      if (micMuted) {
        try { tx.source.connect(tx.inputGainNode); } catch (_) {}
      }
      return false;
    }

    state.beepRoger.tone = tone;
    state.beepRoger.micMuted = micMuted;
    state.beepRoger.tx = tx;
    state.beepRoger.releaseSource = source || 'ui';
    state.beepRoger.timer = setTimeout(() => {
      if (!state.beepRoger.timer) return;
      const releaseSource = state.beepRoger.releaseSource || 'ui';
      stopRogerBeep();
      void setPtt(false, releaseSource, { skipRoger: true });
    }, Math.max(80, tone.duration * 1000 + 90));
    return true;
  }

  let pttBusy = false;
  async function setPtt(on, source = 'ui', options = {}) {
    const S = state.snapshot;
    if (!S) return;
    if (isGuest() && on) return;
    if (on) {
      if (state.beepRoger.timer) stopRogerBeep();
      if (state.rade.open && state.rade.rxOnly) { announceRadeRxOnly(); return; }
      if (!S.server.powered) { toast('Poste en veille : PTT impossible.', 'warn'); return; }
      if (!S.server.connected) { toast('CAT hors ligne : PTT impossible. Vérifiez le port série.', 'error'); return; }
      if (state.pttDown || pttBusy) return;
      state.pttDown = true;
      document.body.classList.add('tx');
      $('#pttBtn')?.classList.add('on');
      renderPtt();
      if (state.rade.open && state.rade.enabled && !state.rade.pttActive && !state.rade.cq.active) {
        beginRadeTxState();
        radeReporterCall('/api/reporter/tx', { transmitting: true });
        updateRadeTxUi();
      }
    } else {
      // En RADE, la fin d’émission passe par la trame EOO. Le PTT principal
      // reste affiché le temps de l’émission de cette trame.
      if (state.rade.pttActive && !state.rade.cq.active) { radePttUp(); return; }
      if (!state.pttDown && !S.radio.ptt) { state.pttDown = false; return; }
      const immediate = options.skipRoger === true || BEEP_ROGER_SAFETY_SOURCES.has(source);
      if (immediate) stopRogerBeep();
      else if (startRogerBeep(source)) return;
      state.pttDown = false;
      document.body.classList.remove('tx');
      $('#pttBtn')?.classList.remove('on');
      renderPtt();
    }
    pttBusy = true;
    try {
      const res = await api('/api/ptt', { on: !!on });
      if (!res.ok) {
        toast(res.error || 'PTT refusé', 'error');
        if (on) state.pttDown = false;
      }
    } catch (err) {
      toast('PTT : ' + err.message, 'error');
      if (on) state.pttDown = false;
    } finally {
      pttBusy = false;
      renderPtt();
    }
  }

  function renderPtt(S = state.snapshot) {
    if (!S) return;
    const on = !!(state.pttDown || S.radio.ptt);
    document.body.classList.toggle('tx', on);
    const btn = $('#pttBtn');
    if (btn) btn.classList.toggle('on', on);
    const led = $('#pttBtn .ptt-ring .led');
    if (led) led.classList.toggle('on', on);
    setText('footerPtt', on ? 'PTT : ÉMISSION' : 'PTT : RÉCEPTION');
    toggle('#pillTx', on);
    $('#audioTxPtt')?.classList.toggle('on', on);
    if (state.txAudio.active && state.txAudio.gateOpen !== on) applyTxGate(on);
  }

  // --------------------------------------------------------------- molettes
  function bindKnobs() {
    bindPot('potAf', 'AF', 'afValue');
    bindPot('potSql', 'SQL', 'sqlValue');
    bindPot('potRf', 'RF', 'rfValue');
    bindPot('potMic', 'MICGAIN', 'micValue');
    bindPot('potPower', 'RFPOWER', 'powerValue');
  }

  function bindPcVolume() {
    const el = $('#potPc');
    if (!el) return;
    const apply = () => {
      state.audio.volume = clamp(Number(el.value) / 100, 0, 1);
      el.style.setProperty('--p', Math.round(state.audio.volume * 100) + '%');
      setText('pcValue', Math.round(state.audio.volume * 100) + ' %');
      applyAudioGains();
      saveAudioPrefs();
      const s = $('#audioOutputVolume');
      if (s) {
        s.value = state.audio.volume;
        s.style.setProperty('--p', state.audio.volume * 100 + '%');
      }
      setText('audioOutputVolumeOut', Math.round(state.audio.volume * 100) + ' %');
    };
    el.addEventListener('input', apply);
    el.addEventListener('change', apply);
  }

  function renderPcVolume() {
    const pct = Math.round(clamp(state.audio.volume ?? 0.7, 0, 1) * 100);
    const el = $('#potPc');
    if (el) {
      el.style.setProperty('--p', pct + '%');
      if (document.activeElement !== el) el.value = pct;
    }
    setText('pcValue', pct + ' %');
  }

  function bindPot(inputId, name, valueId) {
    const el = document.getElementById(inputId);
    if (!el) return;
    const apply = (final) => {
      if (!state.snapshot || !state.snapshot.server.powered) {
        renderKnobs(state.snapshot);
        return;
      }
      const value = clamp(Number(el.value) / 100, 0, 1);
      setLocalLevel(name, value);
      el.style.setProperty('--p', Math.round(value * 100) + '%');
      setText(valueId, Math.round(value * 100) + ' %');
      scheduleLevel(name, value, final ? 0 : 55);
    };
    el.addEventListener('input', () => apply(false));
    el.addEventListener('change', () => apply(true));
  }

  function renderKnobs(S) {
    if (!S) return;
    const values = {
      AF: isGuest() ? 0 : displayLevel('AF', S.radio.af ?? 0.42),
      SQL: displayLevel('SQL', S.radio.sql ?? 0.08),
      RF: displayLevel('RF', S.radio.rf ?? 0.78),
      MICGAIN: displayLevel('MICGAIN', S.levels?.MICGAIN ?? S.radio.micGain ?? 0.35),
      RFPOWER: displayLevel('RFPOWER', S.levels?.RFPOWER ?? S.radio.power ?? 0.5),
    };
    const pots = [
      ['potAf', 'afValue', values.AF],
      ['potSql', 'sqlValue', values.SQL],
      ['potRf', 'rfValue', values.RF],
      ['potMic', 'micValue', values.MICGAIN],
      ['potPower', 'powerValue', values.RFPOWER],
    ];
    for (const [inputId, valueId, raw] of pots) {
      const pct = Math.round(clamp(Number(raw) || 0, 0, 1) * 100);
      const input = document.getElementById(inputId);
      if (input) {
        input.style.setProperty('--p', pct + '%');
        if (document.activeElement !== input) input.value = pct;
      }
      setText(valueId, pct + ' %');
    }
    renderPcVolume();
  }

  function updatePotBars() {
    const af = clamp(state.audio.inputLevel || 0, 0, 1);
    const micGain = displayLevel('MICGAIN',
      state.snapshot?.levels?.MICGAIN ?? state.snapshot?.radio?.micGain ?? 0.35);
    const mic = clamp((state.txAudio.inputLevel || 0) * micGain, 0, 1);
    const s = Number(state.snapshot?.meter?.s || 0);
    const rf = s <= 9
      ? clamp(s / 9, 0, 1) * 0.55
      : 0.55 + clamp((s - 9) / 10, 0, 1) * 0.45;
    const values = {
      barAf: Math.round(af * 100),
      barPc: Math.round(clamp(state.audio.outputLevel || 0, 0, 1) * 100),
      barRf: Math.round(rf * 100),
      barMic: Math.round(mic * 100),
    };
    const cache = state.potBarCache || (state.potBarCache = {});
    for (const [id, value] of Object.entries(values)) {
      if (cache[id] === value) continue;
      const el = document.getElementById(id);
      if (el) el.style.width = value + '%';
      cache[id] = value;
    }
  }

  // ------------------------------------------------------------ touches CAT
  function bindGlobalActions() {
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-open-console]')) {
        openCatConsole();
        return;
      }
      const settingsBtn = e.target.closest('[data-open-settings]');
      if (settingsBtn) {
        openSettings(settingsBtn.dataset.openSettings, {
          embedded: settingsBtn.dataset.settingsEmbedded === '1',
        });
        return;
      }
      const screenAction = e.target.closest('[data-screen-action]');
      if (screenAction) {
        const a = screenAction.dataset.screenAction;
        if (a === 'hold') toggleHold();
        if (a === 'spectrumMode') cycleScopeMode();
        if (a === 'scopeView') cycleScopeView();
        if (a === 'meter') cycleMeter();
        return;
      }
      const modeBtn = e.target.closest('[data-mode-select]');
      if (modeBtn) {
        handleModeButton(modeBtn.dataset.modeSelect);
        return;
      }
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        handleAction(actionEl.dataset.action, actionEl, e);
        return;
      }
      const funcEl = e.target.closest('.chip[data-func]');
      if (funcEl) {
        toggleFunc(funcEl.dataset.func);
        return;
      }
      const bandEl = e.target.closest('[data-band]');
      if (bandEl) {
        if (!ensurePower()) return;
        lockAutoFine(state.snapshot);
        const bandName = bandEl.dataset.band;
        if (state.rtty.open) {
          const hz = (stationCallingRegion() === 'US' ? RTTY_CALLING_US : RTTY_CALLING_EU)[bandName];
          if (hz) {
            applyRttyBand(bandName, hz);
            return;
          }
        }
        if (state.sstv.open) {
          applySstvBand(bandName);
          return;
        }
        if (switchOpenModeBand(bandName)) return;
        cmd('band', { value: bandName, autoSideband: uiAutoSideband() });
        return;
      }
      const memEl = e.target.closest('[data-mem]');
      if (memEl) {
        if (!ensurePower()) return;
        const index = Number(memEl.dataset.mem);
        state.selectedMemory = index;
        renderMemoryKeys();
        if (e.altKey) {
          cmd('storeMemory', { index, name: `M${index}` });
          toast(`Position mémorisée dans M${index}`, 'info');
        } else {
          lockAutoFine(state.snapshot);
          cmd('recallMemory', { index });
        }
        return;
      }
      if (e.target.closest('[data-open-modes]')) {
        togglePopover('#modePopover');
        return;
      }
      if (e.target.closest('[data-open-filters]')) {
        openFilterPopover();
        return;
      }
      // Fermeture des popovers écran au clic extérieur.
      if (!e.target.closest('.screen-popover') && !e.target.closest('[data-open-modes]') && !e.target.closest('[data-open-filters]')) {
        closePopovers();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('#freqModal').hidden) { closeFreq(); return; }
        if (state.catOpen) { closeCatConsole(); return; }
        if (state.settingsOpen) { closeSettings(); return; }
        closePopovers();
        return;
      }
      if (isTyping()) return;
      if (state.settingsOpen || state.catOpen || !$('#freqModal').hidden) return;
      if (!state.snapshot) return;
      if (e.key === 'ArrowUp') { e.preventDefault(); lockAutoFine(state.snapshot); applyTune(effectiveTuneStep(state.snapshot)); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); lockAutoFine(state.snapshot); applyTune(-effectiveTuneStep(state.snapshot)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); changeStep(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); changeStep(-1); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); openFreq(); }
      else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); cycleMode(); }
      else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        lockAutoFine(state.snapshot);
        if (!ensurePower()) return;
        const nextBand = cycleMainBandName(1);
        if (!switchOpenModeBand(nextBand)) cmd('cycleBand', { value: 1, autoSideband: uiAutoSideband() });
      }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); const v = displayLevel('AF', state.snapshot.radio.af); scheduleLevel('AF', clamp(v + 0.02, 0, 1)); }
      else if (e.key === '-') { e.preventDefault(); const v = displayLevel('AF', state.snapshot.radio.af); scheduleLevel('AF', clamp(v - 0.02, 0, 1)); }
    });
  }

  function dataModeOf(mode) {
    return ['PKTUSB', 'PKTLSB', 'AM-D', 'FM-D'].includes(mode);
  }

  function dataModeForSideband(value) {
    return value === 'LSB' ? 'PKTLSB' : 'PKTUSB';
  }

  const MODE_DATA_PREFIX = 'shackcore.modeData.';
  function modeUsesData(name) {
    try {
      const v = localStorage.getItem(MODE_DATA_PREFIX + name);
      return v === null ? true : v !== '0';
    } catch (_) { return true; }
  }

  function setModeUsesData(name, value) {
    try { localStorage.setItem(MODE_DATA_PREFIX + name, value ? '1' : '0'); } catch (_) {}
  }

  function modeForAudioData(name, side = 'USB') {
    return modeUsesData(name) ? dataModeForSideband(side) : side;
  }

  function toggleModeData() {
    const name = state.rtty.open ? 'RTTY'
      : state.sstv.open ? 'SSTV'
      : state.js8.open ? 'JS8'
      : state.mercury.open ? 'MERCURY' : '';
    const S = state.snapshot;
    if (!name || !S) return;
    const nextData = !dataModeOf(String(S.radio.mode || '').toUpperCase());
    setModeUsesData(name, nextData);
    let side = 'USB';
    if (name === 'RTTY') side = state.rtty.sideband;
    else if (name === 'SSTV') side = state.sstv.sideband;
    const target = modeForAudioData(name, side);
    const width = Number(S.radio.width) || undefined;
    cmd('setMode', { value: target, width }, { silent: true });
    toast(`${name} : DATA ${nextData ? 'activé' : 'désactivé'} (${MODE_LABEL[target] || target})`, 'info', 2200);
  }

  function sidebandOfMode(mode) {
    const m = String(mode || '').toUpperCase();
    if (m === 'LSB' || m === 'PKTLSB') return 'LSB';
    if (m === 'USB' || m === 'PKTUSB') return 'USB';
    return '';
  }

  function nextDataMode(mode) {
    switch (mode) {
      case 'PKTUSB': return 'USB';
      case 'PKTLSB': return 'LSB';
      case 'AM-D': return 'AM';
      case 'FM-D': return 'FM';
      case 'LSB': return 'PKTLSB';
      case 'AM': return 'AM-D';
      case 'FM': return 'FM-D';
      default: return 'PKTUSB';
    }
  }

  function handleModeButton(value) {
    // Le bouton DATA bascule le mode DATA de la fenêtre ouverte sans la fermer.
    // RADE V1/V2 exige impérativement le mode DATA.
    if (value === 'DATA') {
      if (state.rade.open) {
        toast('RADEv1/RADEv2 exige le mode DATA : désactivation impossible.', 'warn', 3200);
        return;
      }
      if (state.rtty.open || state.sstv.open || state.js8.open || state.mercury.open) {
        toggleModeData();
        return;
      }
    }
    // L'ouverture d'une page de mode reste possible même si le CAT est
    // momentanément hors ligne : les commandes d'émission restent, elles,
    // protégées par ensurePower().
    if (value !== 'MERCURY' && state.mercury.open) closeMercuryWindow();
    if (value === 'MERCURY') {
      if (state.cw.open) closeCwWindow({ restore: false });
      if (state.rtty.open) closeRttyWindow({ restore: false });
      if (state.sstv.open) closeSstvWindow({ restore: false });
      if (state.js8.open) closeJs8Window({ restore: false });
      if (state.rade.open) closeRadeWindow({ restore: false });
      openMercuryWindow();
      return;
    }
    if (value === 'RTTY') {
      if (state.sstv.open) closeSstvWindow({ restore: false });
      if (state.cw.open) closeCwWindow({ restore: false });
      if (state.rade.open) closeRadeWindow({ restore: false });
      openRttyWindow();
      return;
    }
    if (value === 'SSTV') {
      if (state.cw.open) closeCwWindow({ restore: false });
      if (state.rtty.open) closeRttyWindow({ restore: false });
      if (state.js8.open) closeJs8Window({ restore: false });
      if (state.rade.open) closeRadeWindow({ restore: false });
      openSstvWindow();
      return;
    }
    if (value === 'RADE' || value === 'RADE2') {
      if (state.cw.open) closeCwWindow({ restore: false });
      if (state.rtty.open) closeRttyWindow({ restore: false });
      if (state.sstv.open) closeSstvWindow({ restore: false });
      if (state.js8.open) closeJs8Window({ restore: false });
      openRadeWindow(value === 'RADE2' ? 'v2' : 'v1');
      return;
    }
    if (value === 'JS8') {
      if (state.cw.open) closeCwWindow({ restore: false });
      if (state.rtty.open) closeRttyWindow({ restore: false });
      if (state.sstv.open) closeSstvWindow({ restore: false });
      if (state.rade.open) closeRadeWindow({ restore: false });
      openJs8Window();
      return;
    }
    if (state.rtty.open) closeRttyWindow({ restore: false });
    if (state.sstv.open) closeSstvWindow({ restore: false });
    if (state.js8.open) closeJs8Window({ restore: false });
    if (state.rade.open) closeRadeWindow({ restore: false });
    if (value === 'DATA') {
      const S = state.snapshot;
      if (!S) return;
      const next = nextDataMode(S.radio.mode);
      void (async () => {
        await cmd('setMode', { value: next });
        await setCompressorForVoiceMode(next);
      })();
      toast('Mode DATA → ' + (MODE_LABEL[next] || next), 'info', 1800);
      return;
    }
    if (value === 'CW') {
      const before = state.snapshot?.radio;
      const preMode = String(before?.mode || '').toUpperCase();
      const preFreq = Number(before?.freq) || 0;
      openCwWindow();
      if (!state.autoAlignOnOpen && (preMode === 'LSB' || preMode === 'USB') && preFreq > 0) {
        state.cw.syncGuard = { preFreq, preMode, startedAt: Date.now() };
      }
      cmd('setMode', { value });
      return;
    }
    void (async () => {
      await applyDefaultProfile();
      await cmd('setMode', { value });
      await setCompressorForVoiceMode(value);
    })();
  }

  function renderModeButtons(S) {
    const m = S.radio.mode;
    const data = dataModeOf(m);
    const cacheKey = `${m}|${S.radio.modeLabel || ''}|${!!state.rtty.open}|${!!state.sstv.open}|${!!state.js8.open}|${!!state.rade.open}|${!!state.mercury.open}|${state.rade.version || ''}|${S.radio.freq || 0}`;
    if (state.modeButtonsKey === cacheKey) return;
    state.modeButtonsKey = cacheKey;
    const radeLamp = state.rade.open ? radeIndicatorSideband(S) : '';
    $$('[data-mode-select]').forEach((b) => {
      const v = b.dataset.modeSelect;
      let on = false;
      if (v === 'DATA') on = data;
      else if (v === 'CW') on = m === 'CW' || m === 'CWR';
      else if (v === 'RTTY') on = !!state.rtty.open;
      else if (v === 'SSTV') on = !!state.sstv.open;
      else if (v === 'JS8') on = !!state.js8.open;
      else if (v === 'RADE') on = !!state.rade.open && state.rade.version !== 'v2';
      else if (v === 'RADE2') on = !!state.rade.open && state.rade.version === 'v2';
      else if (v === 'MERCURY') on = !!state.mercury.open;
      else if (v === 'USB' || v === 'LSB') {
        if (state.rade.open) on = radeLamp === v;
        else on = sidebandOfMode(m) === v;
      }
      else on = m === v;
      b.classList.toggle('on', on);
    });
    setText('dataModeSub', data ? (S.radio.modeLabel || MODE_LABEL[m] || m) : 'USB-D');
  }

  async function handleAction(action, el) {
    const S = state.snapshot;
    switch (action) {
      case 'cycleStep': cycleStep(); break;
      case 'stepUp': if (S) changeStep(1); break;
      case 'stepDown': if (S) changeStep(-1); break;
      case 'setVfo': if (ensurePower()) { lockAutoFine(S); cmd('setVfo', { value: el.dataset.value }); } break;
      case 'vfoSwap': if (ensurePower()) { lockAutoFine(S); cmd('vfoSwap'); } break;
      case 'vfoCopy': if (ensurePower()) { lockAutoFine(S); cmd('vfoCopy'); } break;
      case 'toggleSplit': if (ensurePower()) cmd('setSplit', { value: !S.radio.split }); break;
      case 'toggleRit': if (ensurePower()) cmd('setFunc', { name: 'RIT', value: !S.radio.ritOn }); break;
      case 'toggleXit': if (ensurePower()) cmd('setFunc', { name: 'XIT', value: !S.radio.xitOn }); break;
      case 'toggleLock': if (ensurePower()) cmd('setFunc', { name: 'LOCK', value: !S.radio.locked }); break;
      case 'toggleFunc': if (ensurePower()) toggleFunc(el.dataset.func); break;
      case 'cycleFilter': if (ensurePower()) {
        const current = Number(S.radio.filter) || 1;
        cmd('setFilter', { value: (current % 3) + 1 });
      } break;
      case 'cyclePreamp': if (ensurePower()) {
        const current = Math.min(2, Math.max(0, Math.trunc(Number(S.radio.preamp)) || 0));
        cmd('setLevel', { name: 'PREAMP', value: ((current + 1) % 3) * 10 });
      } break;
      case 'toggleAtt': if (ensurePower()) {
        const next = Number(S.radio.att) > 0 ? 0 : 20;
        cmd('setLevel', { name: 'ATT', value: next });
      } break;
      case 'setFilter': if (ensurePower()) cmd('setFilter', { value: Number(el.dataset.value) }); break;
      case 'cycleAgc': if (ensurePower()) {
        const order = ['FAST', 'MID', 'SLOW'];
        const next = order[(order.indexOf(S.radio.agc) + 1) % order.length];
        const values = { OFF: 0, FAST: 2, MID: 5, SLOW: 3 };
        cmd('setAgc', { value: values[next] });
      } break;
      case 'cycleMeter': cycleMeter(); break;
      case 'cycleSpan': cycleScopeSpan(); break;
      case 'toggleAutoTune': toggleAutoTune(); break;
      case 'cycleNotch': if (ensurePower()) cycleNotch(); break;
      case 'openPbt': if (ensurePower()) openFilterPopover(); break;
      case 'openMemory': openSettings('memo'); break;
      case 'freqInput': openFreq(); break;
      case 'toggleTuner': if (ensurePower()) cmd('setFunc', { name: 'TUNER', value: !S.radio.tuner }); break;
      case 'tuneStart': if (ensurePower()) { cmd('tuneStart'); toast('Réglage TUNER demandé…', 'info'); } break;
      case 'scan': toggleScan(); break;
      default: break;
    }
  }

  function toggleFunc(name) {
    const S = state.snapshot;
    if (!S) return;
    if (!ensurePower()) return;
    if (!name) return;
    const value = !S.funcs?.[name];
    cmd('setFunc', { name, value });
  }

  function cycleNotch() {
    const S = state.snapshot;
    if (!S) return;
    if (S.radio.mn) {
      cmd('setFunc', { name: 'MN', value: false });
      toast('Notch manuel OFF', 'info', 1200);
    } else if (S.radio.anf) {
      cmd('setFunc', { name: 'ANF', value: false });
      setTimeout(() => cmd('setFunc', { name: 'MN', value: true }), 120);
      toast('Notch manuel ON', 'info', 1200);
    } else {
      cmd('setFunc', { name: 'ANF', value: true });
      toast('Notch automatique ON', 'info', 1200);
    }
  }

  function cycleMeter() {
    const S = state.snapshot;
    if (!S) return;
    if (!S.radio.ptt) {
      toast('Les couples de mesure se commutent en émission.', 'info', 1600);
      return;
    }
    state.meterTxPair = state.meterTxPair === 'ALC' ? 'PO' : 'ALC';
    renderMeter(S);
    toast(state.meterTxPair === 'ALC' ? 'Mètre : ALC et compression' : 'Mètre : puissance et ROS', 'info', 1300);
  }

  function cycleScopeSpan() {
    const S = state.snapshot;
    if (!S) return;
    const now = Date.now();
    let current = Number(S.scope?.span) || 50000;
    // Pendant une rafale d'appuis, le snapshot peut accuser un retard : on
    // repart de la dernière largeur demandée pour ne pas renvoyer la même.
    if (scopeSpanPending !== null && now - scopeSpanPendingAt < 1500) current = scopeSpanPending;
    let index = SCOPE_SPANS.indexOf(current);
    if (index < 0) {
      // Si la valeur vient d'ailleurs (fichier de config), on repart sur la
      // première largeur supérieure, puis on continue le cycle normal.
      const higher = SCOPE_SPANS.findIndex((value) => value > current);
      index = higher >= 0 ? higher - 1 : SCOPE_SPANS.length - 1;
    }
    const next = SCOPE_SPANS[(index + 1) % SCOPE_SPANS.length];
    scopeSpanPending = next;
    scopeSpanPendingAt = now;
    cmd('setScope', { span: next });
  }

  function scopeMarkerFrequency(S, center) {
    const mode = String(S?.scope?.mode || S?.scope?.modeSetting || 'FIX').toUpperCase();
    if (mode.startsWith('CENTER')) return center;
    return Number(state.displayFreq) || Number(S?.radio?.freq) || center;
  }

  function scopeModeFromSnapshot(S = state.snapshot) {
    if (S?.scope?.hold) return 'HOLD';
    const actual = String(S?.scope?.mode || '').toUpperCase();
    if (actual.startsWith('FIXED')) return 'FIX';
    if (actual.startsWith('CENTER')) return 'CENTER';
    const configured = String(S?.scope?.modeSetting || state.config?.scope?.mode || 'FIX').toUpperCase();
    return configured === 'CENTER' ? 'CENTER' : 'FIX';
  }

  function updateScopeModeUi(S = state.snapshot) {
    const now = Date.now();
    const actual = scopeModeFromSnapshot(S);
    if (scopeModePending && (actual === scopeModePending || now - scopeModePendingAt > 2500)) {
      scopeModePending = null;
    }
    const label = scopeModePending || actual;
    setText('spectrumModeValue', label);
    const btn = $('#spectrumModeBtn');
    if (btn) btn.title = `SPECTRUM : ${label} · cliquer pour changer FIX / CENTER / HOLD`;
  }

  function nextScopeMode(current, bandName = '') {
    // Sur 60 m, le mode FIX ne fournit pas de trames de scope au poste :
    // on ne propose que CENTER / HOLD pour ne pas refiger l'affichage.
    if (String(bandName || '').toLowerCase() === '60m') {
      if (current === 'HOLD') return { label: 'CENTER', payload: { hold: false } };
      return { label: 'HOLD', payload: { hold: true } };
    }
    if (current === 'HOLD') return { label: 'FIX', payload: { mode: 'FIX', hold: false } };
    if (current === 'CENTER') return { label: 'HOLD', payload: { hold: true } };
    return { label: 'CENTER', payload: { mode: 'CENTER', hold: false } };
  }

  function cycleScopeMode() {
    const S = state.snapshot;
    if (!S) return;
    const current = scopeModePending || scopeModeFromSnapshot(S);
    const { label, payload } = nextScopeMode(current, currentBandName(S));
    scopeModePending = label;
    scopeModePendingAt = Date.now();
    updateScopeModeUi(S);
    void cmd('setScope', payload, { silent: true }).then((res) => {
      if (res?.ok === false) {
        scopeModePending = null;
        if (state.snapshot) updateScopeModeUi(state.snapshot);
        toast('SPECTRUM : ' + (res?.error || 'commande refusée'), 'warn', 2400);
        return;
      }
      toast(label === 'HOLD' ? 'SPECTRUM : HOLD (spectre figé)'
        : label === 'CENTER' ? 'SPECTRUM : CENTER (VFO au centre)'
          : 'SPECTRUM : FIX (plage fixe, marqueur VFO)', 'info', 1800);
    }).catch(() => {
      scopeModePending = null;
      if (state.snapshot) updateScopeModeUi(state.snapshot);
    });
  }

  function scopeViewMode(S = state.snapshot) {
    return S?.scope?.spectrum3d === true ? '3D' : '2D';
  }

  function updateScopeViewUi(S = state.snapshot) {
    const now = Date.now();
    const actual = scopeViewMode(S);
    if (scopeViewPending && (actual === scopeViewPending || now - scopeViewPendingAt > 2500)) {
      scopeViewPending = null;
    }
    const label = scopeViewPending || actual;
    setText('scopeViewValue', label);
    const btn = $('#scopeViewBtn');
    if (btn) {
      btn.title = `SCOPE : ${label} · cliquer pour passer en ${label === '2D' ? '3D' : '2D'}`;
      btn.setAttribute('aria-label', `SCOPE, ${label}, cliquer pour passer en ${label === '2D' ? '3D' : '2D'}`);
    }
  }

  function cycleScopeView() {
    const S = state.snapshot;
    if (!S) return;
    const current = scopeViewPending || scopeViewMode(S);
    const next = current === '3D' ? '2D' : '3D';
    scopeViewPending = next;
    scopeViewPendingAt = Date.now();
    updateScopeViewUi(S);
    void cmd('setScope', { spectrum3d: next === '3D' }, { silent: true }).then((res) => {
      if (res?.ok === false) {
        scopeViewPending = null;
        if (state.snapshot) updateScopeViewUi(state.snapshot);
        toast('SCOPE : ' + (res?.error || 'commande refusée'), 'warn', 2400);
        return;
      }
      toast(`SCOPE : ${next}`, 'info', 1600);
    }).catch(() => {
      scopeViewPending = null;
      if (state.snapshot) updateScopeViewUi(state.snapshot);
    });
  }

  function nearestScopeSpan(value) {
    const span = Number(value) || 50000;
    return SCOPE_SPANS.reduce((best, candidate) => Math.abs(candidate - span) < Math.abs(best - span) ? candidate : best, SCOPE_SPANS[0]);
  }

  function scopePinchSpan(startSpan, scale) {
    const ratio = Math.max(0.05, Number(scale) || 1);
    return nearestScopeSpan((Number(startSpan) || 50000) / ratio);
  }

  function toggleHold() {
    const S = state.snapshot;
    if (!S) return;
    cmd('setScope', { hold: !S.scope.hold });
    if (S.scope.hold) toast('Spectre libéré', 'info', 1200);
    else toast('Spectre figé (HOLD)', 'info', 1200);
  }

  // ------------------------------------------------------------- S-mètre
  function buildSMeter() {
    let html = '';
    for (let i = 0; i < 30; i++) html += '<i class="seg"></i>';
    document.querySelectorAll('.cw-smeter .cw-smeter-segments').forEach((el) => { el.innerHTML = html; });
  }

  const VU_VIEW = { cx: 90, cy: 132, r: 88, labelR: 94, sweep: 55 };
  const VU_100_LABELS = [
    { f: 0, text: '0' }, { f: 0.25, text: '25' }, { f: 0.5, text: '50' },
    { f: 0.75, text: '75' }, { f: 1, text: '100' },
  ];
  const VU_SCALES = {
    S: {
      title: 'S-MÈTRE',
      labels: [
        { f: (1 / 9) * 0.55, text: 'S1' },
        { f: (3 / 9) * 0.55, text: 'S3' },
        { f: (5 / 9) * 0.55, text: 'S5' },
        { f: (7 / 9) * 0.55, text: 'S7' },
        { f: 0.55, text: 'S9' },
        { f: 0.70, text: '+20' },
        { f: 0.85, text: '+40' },
        { f: 1, text: '+60' },
      ],
      redFrom: 0.55,
      left: 'S-UNITS',
      right: 'dB OVER S9',
      rightRed: true,
    },
    PC: {
      title: 'NIVEAU PC',
      labels: VU_100_LABELS,
      redFrom: 0.8,
      left: 'SPEAKER PC',
      right: '0–100 %',
      rightRed: false,
    },
    PO: {
      title: 'PUISSANCE',
      labels: VU_100_LABELS,
      redFrom: 0.8,
      left: 'HF',
      right: '0–100 %',
      rightRed: false,
    },
    SWR: {
      title: 'ROS / SWR',
      labels: [
        { f: 0, text: '1.0' }, { f: 0.25, text: '1.5' }, { f: 0.5, text: '2.0' },
        { f: 0.75, text: '2.5' }, { f: 1, text: '3.0' },
      ],
      redFrom: 0.5,
      left: 'ROS',
      right: '1:1 → 3:1',
      rightRed: true,
    },
    ALC: {
      title: 'ALC',
      labels: VU_100_LABELS,
      redFrom: 0.8,
      left: 'COMPRESSION',
      right: '0–100 %',
      rightRed: false,
    },
    COMP: {
      title: 'COMP',
      labels: VU_100_LABELS,
      redFrom: 0.8,
      left: 'COMPRESSEUR',
      right: '0–100 %',
      rightRed: false,
    },
  };
  let vuMeterParts = [];

  function vuAngle(fraction) {
    return (-VU_VIEW.sweep + 2 * VU_VIEW.sweep * clamp(fraction, 0, 1)) * Math.PI / 180;
  }

  function vuPoint(fraction, radius) {
    const angle = vuAngle(fraction);
    return {
      x: VU_VIEW.cx + radius * Math.sin(angle),
      y: VU_VIEW.cy - radius * Math.cos(angle),
    };
  }

  function vuArcPath(from, to, radius) {
    const start = vuPoint(from, radius);
    const end = vuPoint(to, radius);
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  }

  function vuSpec(scale, fraction, readout, sub, readoutHtml = '') {
    return {
      scale,
      fraction: clamp(Number(fraction) || 0, 0, 1),
      readout: String(readout),
      readoutHtml,
      sub: sub || '',
    };
  }

  function sMeterSpec(S) {
    const sVal = Number(S?.meter?.s ?? 0);
    // Échelle : S1..S9 occupe 55 % du cadran, S9+60 atteint 100 %.
    const fraction = sVal <= 9
      ? clamp(sVal / 9, 0, 1) * 0.55
      : 0.55 + clamp((sVal - 9) / 10, 0, 1) * 0.45;
    let readout;
    let readoutHtml;
    if (S?.meter?.over && sVal >= 9) {
      readout = '59+' + S.meter.over;
      readoutHtml = `<span class="s-base">59</span><span class="s-over">+${esc(String(S.meter.over))}</span>`;
    } else {
      readout = '5' + Math.max(0, Math.floor(sVal));
      readoutHtml = `<span class="s-base">${readout}</span>`;
    }
    const sub = `${S?.meter?.dbm ?? '—'} dBm`;
    return vuSpec('S', fraction, readout, sub, readoutHtml);
  }

  function pcMeterSpec(levelOverride) {
    const level = clamp(levelOverride !== undefined ? levelOverride : (state.audio.outputLevel || 0), 0, 1);
    return vuSpec('PC', level, Math.round(level * 100) + ' %', 'SPEAKER');
  }

  function powerMeterSpec(S) {
    const power = clamp(S?.meter?.power || 0, 0, 100);
    return vuSpec('PO', power / 100, String(Math.round(power)), `max ${Math.round((S?.radio?.power || 0) * 100)}`);
  }

  function swrMeterSpec(S) {
    const swr = Number(S?.meter?.swr || 1);
    return vuSpec('SWR', clamp((swr - 1) / 2, 0, 1), swr.toFixed(2), swr > 2 ? '⚠ élevé' : 'OK');
  }

  function alcMeterSpec(S) {
    const alc = clamp(S?.meter?.alc || 0, 0, 1);
    return vuSpec('ALC', alc, Math.round(alc * 100) + ' %', 'compression ALC');
  }

  function compMeterSpec(S) {
    const comp = clamp(S?.meter?.comp || 0, 0, 1);
    return vuSpec('COMP', comp, Math.round(comp * 100) + ' %', 'speech compressor');
  }

  function buildAnalogMeter() {
    const pair = document.getElementById('vuPair');
    const template = document.getElementById('vuMeterTemplate');
    if (!pair || !template) return;
    const base = template.content.querySelector('.analog-meter');
    if (!base) return;
    pair.innerHTML = '';
    for (const key of ['A', 'B']) {
      const node = base.cloneNode(true);
      node.dataset.vuMeter = key;
      pair.appendChild(node);
    }
    vuMeterParts = $$('#vuPair .analog-meter').map((root) => ({
      root,
      arc: root.querySelector('[data-role="arc"]'),
      redArc: root.querySelector('[data-role="red-arc"]'),
      ticks: root.querySelector('[data-role="ticks"]'),
      labels: root.querySelector('[data-role="labels"]'),
      needle: root.querySelector('[data-role="needle"]'),
      title: root.querySelector('[data-role="title"]'),
      legendLeft: root.querySelector('[data-role="legend-left"]'),
      legendRight: root.querySelector('[data-role="legend-right"]'),
      readout: root.querySelector('[data-role="readout"]'),
      sub: root.querySelector('[data-role="sub"]'),
      scaleKey: '',
    }));
    for (const parts of vuMeterParts) {
      if (parts.arc) parts.arc.setAttribute('d', vuArcPath(0, 1, VU_VIEW.r));
    }
    if (vuMeterParts.length >= 2) {
      updateVuMeterScale(vuMeterParts[0], 'S', true);
      updateVuMeterScale(vuMeterParts[1], 'PC', true);
      setVuReadout(vuMeterParts[0], vuSpec('S', 0, '—', '— dBm'));
      setVuReadout(vuMeterParts[1], vuSpec('PC', 0, '—', 'SPEAKER'));
      paintAnalogNeedle(vuMeterParts[0], 0);
      paintAnalogNeedle(vuMeterParts[1], 0);
    }
    state.vuPair = 1;
    state.meterTargetFrac = [0, 0, 0];
    state.meterSmooth = [0, 0, 0];
    state.meterAnimating = false;
  }

  function updateVuMeterScale(parts, key, force = false) {
    if (!parts || (!force && parts.scaleKey === key)) return;
    const scale = VU_SCALES[key];
    if (!scale) return;
    parts.scaleKey = key;
    if (parts.redArc) parts.redArc.setAttribute('d', vuArcPath(scale.redFrom, 1, VU_VIEW.r + 1));
    if (parts.ticks) {
      const major = scale.labels.map((label) => label.f);
      const isMajor = (fraction) => major.some((value) => Math.abs(value - fraction) < 0.002);
      let html = '';
      for (let i = 0; i <= 20; i++) {
        const fraction = i / 20;
        if (isMajor(fraction)) continue;
        const a = vuPoint(fraction, VU_VIEW.r - 3);
        const b = vuPoint(fraction, VU_VIEW.r);
        html += `<line x1="${a.x.toFixed(2)}" y1="${a.y.toFixed(2)}" x2="${b.x.toFixed(2)}" y2="${b.y.toFixed(2)}" class="analog-tick" />`;
      }
      for (const label of scale.labels) {
        const a = vuPoint(label.f, VU_VIEW.r - 6);
        const b = vuPoint(label.f, VU_VIEW.r);
        const cls = `analog-tick major${label.f >= scale.redFrom ? ' red' : ''}`;
        html += `<line x1="${a.x.toFixed(2)}" y1="${a.y.toFixed(2)}" x2="${b.x.toFixed(2)}" y2="${b.y.toFixed(2)}" class="${cls}" />`;
      }
      parts.ticks.innerHTML = html;
    }
    if (parts.labels) {
      parts.labels.innerHTML = scale.labels.map((label) => {
        const p = vuPoint(label.f, VU_VIEW.labelR);
        const cls = `analog-label${label.f >= scale.redFrom ? ' red' : ''}`;
        return `<text x="${p.x.toFixed(2)}" y="${p.y.toFixed(2)}" class="${cls}" text-anchor="middle" dominant-baseline="middle">${esc(label.text)}</text>`;
      }).join('');
    }
    if (parts.title) parts.title.textContent = scale.title;
    if (parts.legendLeft) parts.legendLeft.textContent = scale.left;
    if (parts.legendRight) {
      parts.legendRight.textContent = scale.right;
      parts.legendRight.classList.toggle('red', !!scale.rightRed);
    }
    if (parts.root) parts.root.setAttribute('aria-label', scale.title);
  }

  function setVuReadout(parts, spec) {
    if (!parts) return;
    const isSMeter = spec.scale === 'S';
    if (parts.readout) {
      if (parts.readoutIsS !== isSMeter) {
        parts.readout.classList.toggle('s-meter', isSMeter);
        parts.readoutIsS = isSMeter;
      }
      const key = spec.readoutHtml ? 'h:' + spec.readoutHtml : 't:' + spec.readout;
      if (parts.readoutKey !== key) {
        if (spec.readoutHtml) parts.readout.innerHTML = spec.readoutHtml;
        else parts.readout.textContent = spec.readout;
        parts.readoutKey = key;
      }
    }
    const sub = spec.sub || '';
    if (parts.sub && parts.subKey !== sub) {
      parts.sub.textContent = sub;
      parts.subKey = sub;
    }
    if (parts.root) {
      const title = VU_SCALES[spec.scale]?.title || '';
      const label = `${title} : ${spec.readout}`.trim();
      if (parts.labelKey !== label) {
        parts.root.setAttribute('aria-label', label);
        parts.labelKey = label;
      }
    }
  }

  function paintAnalogNeedle(parts, fraction) {
    if (!parts || !parts.needle) return;
    const angle = -VU_VIEW.sweep + 2 * VU_VIEW.sweep * clamp(fraction, 0, 1);
    parts.needle.setAttribute('transform', `rotate(${angle.toFixed(2)} ${VU_VIEW.cx} ${VU_VIEW.cy})`);
  }

  function setMeterTargets(targets) {
    const next = targets.map((value) => clamp(Number(value) || 0, 0, 1));
    if (!Array.isArray(state.meterSmooth) || state.meterSmooth.length !== next.length) {
      state.meterSmooth = next.slice();
      state.meterTargetFrac = next;
      state.meterAnimating = false;
      paintMeterBar(state.meterSmooth);
      return;
    }
    let changed = false;
    for (let i = 0; i < next.length; i++) {
      const current = state.meterTargetFrac?.[i];
      if (!Number.isFinite(current) || Math.abs(current - next[i]) > 0.0005) {
        changed = true;
        break;
      }
    }
    state.meterTargetFrac = next;
    if (changed) state.meterAnimating = true;
  }

  function updateVuAudioMeter() {
    if (state.vuPair !== 1) return;
    const parts = vuMeterParts[1];
    if (!parts) return;
    const spec = pcMeterSpec();
    setVuReadout(parts, spec);
    if (!Array.isArray(state.meterTargetFrac)) return;
    const current = state.meterTargetFrac[1];
    if (!Number.isFinite(current) || Math.abs(current - spec.fraction) > 0.0005) {
      state.meterTargetFrac[1] = spec.fraction;
      state.meterAnimating = true;
    }
  }

  function renderModeSmeter(S) {
    if (!S?.meter) return;
    const sVal = Number(S.meter.s ?? 0);
    let text;
    if (S.meter.over && sVal >= 9) text = '59+' + S.meter.over;
    else text = '5' + Math.max(0, Math.floor(sVal));
    const dbm = S.meter.dbm ?? '—';
    document.querySelectorAll('.cw-smeter').forEach((el) => {
      const readout = el.querySelector('.cw-smeter-readout');
      const dbmEl = el.querySelector('.cw-smeter-dbm');
      if (readout) {
        const hot = !!(S.meter.over && sVal >= 9);
        readout.textContent = text;
        readout.classList.toggle('s-over', hot);
        el.classList.toggle('hot', hot);
      }
      if (dbmEl) dbmEl.textContent = `${dbm} dBm`;
    });
  }

  function renderMeter(S) {
    if (!S) return;
    const tx = !!S.radio.ptt;
    // Le couple 1 est le couple de réception. Chaque passage en émission
    // repart sur le couple 2 ; MÈTRE permute ensuite 2/3 pendant l'émission.
    if (!tx) state.meterTxPair = 'PO';
    else if (!state.meterWasTx) state.meterTxPair = 'PO';
    state.meterWasTx = tx;
    const pair = tx ? (state.meterTxPair === 'ALC' ? 3 : 2) : 1;
    state.vuPair = pair;
    const sSpec = sMeterSpec(S);
    let specA;
    let specB;
    if (pair === 1) {
      specA = sSpec;
      specB = pcMeterSpec();
    } else if (pair === 2) {
      specA = powerMeterSpec(S);
      specB = swrMeterSpec(S);
    } else {
      specA = alcMeterSpec(S);
      specB = compMeterSpec(S);
    }
    if (vuMeterParts.length >= 2) {
      updateVuMeterScale(vuMeterParts[0], specA.scale);
      updateVuMeterScale(vuMeterParts[1], specB.scale);
      setVuReadout(vuMeterParts[0], specA);
      setVuReadout(vuMeterParts[1], specB);
    }
    setMeterTargets([specA.fraction, specB.fraction, sSpec.fraction]);
    const activeLeds = pair === 1 ? ['S'] : pair === 2 ? ['PO', 'SWR'] : ['ALC', 'COMP'];
    $$('#meterBtn [data-meter-led]').forEach((led) => {
      led.classList.toggle('on', activeLeds.includes(led.dataset.meterLed));
    });
    setText('txCardPo', Math.round(S.meter.power || 0));
    setText('txCardSwr', (S.meter.swr || 1).toFixed(2));
    setText('txCardAlc', Math.round((S.meter.alc || 0) * 100) + ' %');
    setText('txCardComp', Math.round((S.meter.comp || 0) * 100) + ' %');
    renderModeSmeter(S);
    renderCwIntegratedMeters(S);
    renderModeIntegratedMeters(S);
  }

  function paintMeterBar(fractions) {
    const active = Array.isArray(fractions) ? fractions : [0, 0, 0];
    if (vuMeterParts[0]) paintAnalogNeedle(vuMeterParts[0], active[0] ?? 0);
    if (vuMeterParts[1]) paintAnalogNeedle(vuMeterParts[1], active[1] ?? 0);
    // Les petits S-mètres CW restent pilotés par la mesure S, quel que soit
    // le couple affiché sur l'écran principal.
    const activeFrac = clamp(active[2] ?? 0, 0, 1);
    const roots = $$('.cw-smeter .cw-smeter-segments');
    for (const root of roots) {
      if (!root) continue;
      const segs = $$('.seg', root);
      const activeCount = Math.round(activeFrac * segs.length);
      segs.forEach((seg, i) => {
        const on = i < activeCount;
        if (seg.classList.contains('on') !== on) seg.classList.toggle('on', on);
      });
    }
  }

  function meterBallisticCoefficient(target, current, txMeters) {
    if (txMeters) return target > current ? 0.9 : 0.7;
    return target > current ? 0.55 : 0.16;
  }

  function meterFrameInterval(txMeters) {
    return txMeters ? 16 : 35;
  }

  function animateMeter(ts) {
    if (!state.meterAnimating) return;
    const txMeters = state.vuPair === 2 || state.vuPair === 3;
    if (ts - state.meterLastAnim < meterFrameInterval(txMeters)) return;
    state.meterLastAnim = ts;
    const target = state.meterTargetFrac;
    if (!Array.isArray(target)) {
      state.meterAnimating = false;
      return;
    }
    let smooth = state.meterSmooth;
    if (!Array.isArray(smooth) || smooth.length !== target.length) smooth = target.slice();
    let moving = false;
    for (let i = 0; i < target.length; i++) {
      const t = target[i];
      let c = smooth[i];
      if (!Number.isFinite(c)) c = t;
      // Les mètres TX suivent les impulsions de modulation avec une
      // inertie très réduite ; le S-mètre de réception garde son amortissement.
      const k = meterBallisticCoefficient(t, c, txMeters && i < 2);
      c += (t - c) * k;
      if (Math.abs(t - c) < 0.0005) c = t;
      else moving = true;
      smooth[i] = c;
    }
    state.meterSmooth = smooth;
    paintMeterBar(smooth);
    if (!moving) state.meterAnimating = false;
  }

  // --------------------------------------------------------------- touches
  function renderFilterChoice(value) {
    const filter = Math.min(3, Math.max(1, Math.trunc(Number(value)) || 1));
    setText('fnFilterLabel', `FILTRE ${filter}`);
    $$('#fnFilter .cycle-led').forEach((led) => {
      led.classList.toggle('on', Number(led.dataset.filterLed) === filter);
    });
    const button = $('#fnFilter');
    if (!button) return;
    button.classList.add('active');
    const next = (filter % 3) + 1;
    const description = `FILTRE ${filter} actif — cliquer pour passer au filtre ${next}`;
    button.title = description;
    button.setAttribute('aria-label', description);
  }

  function renderPreampChoice(value) {
    const preamp = Math.min(2, Math.max(0, Math.trunc(Number(value)) || 0));
    setText('fnPreampLabel', preamp === 0 ? 'P.AMP OFF' : `P.AMP${preamp}`);
    $$('#fnPreamp .cycle-led').forEach((led) => {
      led.classList.toggle('on', Number(led.dataset.preampLed) === preamp);
    });
    const button = $('#fnPreamp');
    if (!button) return;
    const next = (preamp + 1) % 3;
    const nextLabel = next === 0 ? 'P.AMP OFF' : `P.AMP${next}`;
    const currentLabel = preamp === 0 ? 'P.AMP OFF' : `P.AMP${preamp}`;
    const description = `${currentLabel} actif — cliquer pour passer à ${nextLabel}`;
    button.title = description;
    button.setAttribute('aria-label', description);
  }

  function renderAtt(on) {
    const active = Number(on) > 0;
    const label = active ? 'ATT ON' : 'ATT OFF';
    setText('fnAttLabel', label);
    $('#fnAttLed')?.classList.toggle('on', active);
    const button = $('#fnAtt');
    if (!button) return;
    const description = active
      ? 'ATT ON actif — cliquer pour désactiver l’atténuateur'
      : 'ATT OFF actif — cliquer pour activer l’atténuateur';
    button.title = description;
    button.setAttribute('aria-label', description);
    button.setAttribute('aria-pressed', String(active));
  }

  function renderKeys(S) {
    const toggle = (sel, on) => { const el = $(sel); if (el) el.classList.toggle('on', !!on); };
    toggle('#fnNb', S.radio.nb);
    toggle('#fnNr', S.radio.nr);
    toggle('#fnComp', S.radio.comp);
    renderFilterChoice(S.radio.filter);
    renderPreampChoice(S.radio.preamp);
    renderAtt(S.radio.att);
    const agcRaw = String(S.radio.agc || '').toUpperCase();
    const agcCode = agcRaw.startsWith('FAST') ? 'F'
      : agcRaw.startsWith('MID') ? 'M'
      : agcRaw.startsWith('SLOW') ? 'S'
      : agcRaw.startsWith('OFF') ? 'O'
      : (agcRaw.charAt(0) || '—');
    setText('fnAgcMain', `AGC-${agcCode}`);
    setText('fnAgcSub', S.radio.agc || '—');
    const agcActive = agcRaw.startsWith('FAST') ? 'FAST'
      : agcRaw.startsWith('MID') ? 'MID'
      : agcRaw.startsWith('SLOW') ? 'SLOW'
      : '';
    $$('#fnAgc [data-agc-led]').forEach((led) => {
      led.classList.toggle('on', led.dataset.agcLed === agcActive);
    });
    const agcButton = $('#fnAgc');
    if (agcButton) agcButton.title = `AGC-${agcCode} — cliquer pour changer FAST / MID / SLOW`;
    setText('fnNotchSub', S.radio.mn ? 'MANUEL' : S.radio.anf ? 'AUTO' : 'OFF');
    $('#fnNotch')?.classList.toggle('on', !!(S.radio.anf || S.radio.mn));
    toggle('#splitKey', S.radio.split);
    toggle('#ritKey', S.radio.ritOn);
    toggle('#xitKey', S.radio.xitOn);
    toggle('#lockKey', S.radio.locked);
    toggle('#atuKey', S.radio.tuner);
    toggle('#scanKey', state.scanOn);
    setText('ritKeyVal', S.radio.rit ? (S.radio.rit > 0 ? '+' : '') + S.radio.rit : '0');
    setText('xitKeyVal', S.radio.xit ? (S.radio.xit > 0 ? '+' : '') + S.radio.xit : '0');
    toggle('#vfoAKey', S.radio.vfo === 'A');
    toggle('#vfoBKey', S.radio.vfo === 'B');
    renderModeButtons(S);
    const vfoA = $('#vfoAKey'); if (vfoA) vfoA.classList.toggle('active', S.radio.vfo === 'A');
    const vfoB = $('#vfoBKey'); if (vfoB) vfoB.classList.toggle('active', S.radio.vfo === 'B');
    $$('#bandKeys button').forEach((b) => b.classList.toggle('active', b.dataset.band === S.radio.band));
    $$('.chip[data-func]').forEach((c) => c.classList.toggle('on', !!S.funcs?.[c.dataset.func]));
    // L'écran et les boutons TX
    const powerBtn = $('#powerBtn');
    if (powerBtn) {
      powerBtn.classList.toggle('on', !!S.server.powered);
      powerBtn.setAttribute('aria-pressed', S.server.powered ? 'true' : 'false');
    }
    const mobilePower = $('#mobilePowerBtn');
    if (mobilePower) {
      mobilePower.classList.toggle('on', !!S.server.powered);
      mobilePower.setAttribute('aria-pressed', S.server.powered ? 'true' : 'false');
    }
    const powerLed = $('#powerLed');
    if (powerLed) powerLed.classList.toggle('on', !!S.server.powered);
    const tuneKey = $('#tuneKey');
    if (tuneKey) tuneKey.classList.toggle('on', !!S.radio.tuning);
  }

  // ------------------------------------------------------- bandes / mémoires
  function buildBandKeys() {
    const el = $('#bandKeys');
    if (!el) return;
    el.innerHTML = BANDS.map(([name, label]) => `<button data-band="${name}"><i class="led"></i>${label}</button>`).join('') +
      '<span class="band-slot" aria-hidden="true"></span>';
  }

  function buildMemoryKeys() {
    const el = $('#memoryGrid');
    if (!el) return;
    const memories = state.snapshot?.memories || state.config?.memories || [];
    const cacheKey = `${state.selectedMemory || 0}|${JSON.stringify(memories)}`;
    if (state.memoryGridKey === cacheKey) return;
    state.memoryGridKey = cacheKey;
    let html = '';
    for (let i = 0; i < 16; i++) {
      const m = memories[i];
      const active = state.selectedMemory === i + 1;
      const hasFreq = !!(m && Number(m.freq) > 0);
      html += `<button class="memory-btn${active ? ' active' : ''}" data-mem="${i + 1}" title="${esc(hasFreq ? `${m.name} · ${fmtHz(m.freq)} Hz` : 'Mémoire vide')}">
        <i class="mem-led"></i>
        <span class="mem-num">M${i + 1}</span>
        <span class="mem-freq">${hasFreq ? esc(fmtMhz(m.freq)) : '—'}</span>
      </button>`;
    }
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  function renderMemoryKeys() { buildMemoryKeys(); }

  // --------------------------------------------------------------- popovers
  function buildModeGrid() {
    const el = $('#modeGrid');
    if (!el) return;
    el.innerHTML = MODES.map(([token, label]) =>
      `<button data-mode="${token}">${label}</button>`).join('');
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      if (!ensurePower()) return;
      cmd('setMode', { value: btn.dataset.mode });
      closePopovers();
    });
  }

  function buildFilterButtons() {
    const el = $('#filterButtons');
    if (!el) return;
    el.innerHTML = [1, 2, 3].map((n) => `<button data-filter="${n}">FIL${n}</button>`).join('');
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      if (!ensurePower()) return;
      cmd('setFilter', { value: Number(btn.dataset.filter) });
    });
    const slider = $('#popWidth');
    if (slider) {
      slider.addEventListener('input', () => {
        setText('popWidthVal', slider.value + ' Hz');
        slider.style.setProperty('--p', ((slider.value - 50) / 5950 * 100) + '%');
      });
      slider.addEventListener('change', () => {
        if (!ensurePower()) return;
        cmd('setWidth', { value: Number(slider.value) });
      });
    }
    $('#filterClose')?.addEventListener('click', closePopovers);
    $('#pbtOpen')?.addEventListener('click', () => { closePopovers(); openSettings('rx'); });
  }

  function openFilterPopover() {
    if (!ensurePower()) return;
    const S = state.snapshot;
    $('#modePopover').hidden = true;
    $('#filterPopover').hidden = false;
    $$('#filterButtons button').forEach((b) => b.classList.toggle('active', Number(b.dataset.filter) === S.radio.filter));
    const slider = $('#popWidth');
    if (slider) {
      slider.value = clamp(S.radio.width, 50, 6000);
      setText('popWidthVal', slider.value + ' Hz');
      slider.style.setProperty('--p', ((slider.value - 50) / 5950 * 100) + '%');
    }
  }

  function togglePopover(sel) {
    const el = $(sel);
    if (!el) return;
    const willOpen = el.hidden;
    closePopovers();
    if (willOpen) {
      if (sel === '#filterPopover') { openFilterPopover(); return; }
      el.hidden = false;
      const S = state.snapshot;
      $$('#modeGrid button').forEach((b) => b.classList.toggle('active', b.dataset.mode === S?.radio.mode));
    }
  }

  function closePopovers() {
    $$('.screen-popover').forEach((p) => { p.hidden = true; });
  }

  function cycleMode() {
    const S = state.snapshot;
    if (!S) return;
    const list = MODES.map(([m]) => m).filter((m) => !S.caps?.modes || S.caps.modes.includes(m));
    const idx = list.indexOf(S.radio.mode);
    const next = list[(idx + 1) % list.length] || 'USB';
    cmd('setMode', { value: next });
  }

  // ---------------------------------------------------------- boot / écran
  function showBoot() {
    state.bootHidden = false;
    const el = $('#bootOverlay');
    if (el) el.classList.remove('hide');
  }

  function hideBoot() {
    state.bootHidden = true;
    const el = $('#bootOverlay');
    if (el) el.classList.add('hide');
  }

  function bindStartupGate() {
    const startupLanguage = $('#startupLanguage');
    startupLanguage?.addEventListener('change', async () => {
      const language = startupLanguage.value;
      startupLanguage.disabled = true;
      try {
        const res = await api('/api/language', { language });
        if (!res?.ok) throw new Error(res?.error || 'Langue refusée');
        location.reload();
      } catch (err) {
        startupLanguage.disabled = false;
        toast('Langue : ' + (err.message || 'erreur'), 'error', 5000);
      }
    });
    $('#startupRetry')?.addEventListener('click', async () => {
      const btn = $('#startupRetry');
      if (btn) { btn.disabled = true; btn.textContent = 'NOUVELLE TENTATIVE…'; }
      await api('/api/reconnect', {}).catch(() => null);
      state.startupComplete = false;
      state.startupReady = false;
      setTimeout(() => { if (btn) { btn.disabled = false; btn.textContent = 'RÉESSAYER'; } }, 1800);
    });
    $('#startupSettings')?.addEventListener('click', () => openSettings('conn'));
    $('#startupConsole')?.addEventListener('click', openCatConsole);
  }

  function setStartupState(kind, text) {
    const el = $('#startupState');
    if (!el) return;
    el.classList.toggle('ok', kind === 'ok');
    el.classList.toggle('err', kind === 'err');
    const span = el.querySelector('span');
    if (span && span.textContent !== text) span.textContent = text;
  }

  function hideStartupGate() {
    const gate = $('#startupGate');
    if (gate) gate.classList.add('hide');
    document.body.classList.add('startup-ready');
    if (!state.audioAutoStarted) setTimeout(() => autoStartAudio(), 350);
  }

  function renderStartupGate(S) {
    if (state.startupComplete) return;
    if (!S) {
      setStartupState('wait', state.bootStatusText || 'Connexion au serveur CAT…');
      return;
    }
    const bootDone = !!S.boot?.done;
    const connected = !!S.server.connected;
    const ready = bootDone && connected;
    const gate = $('#startupGate');
    if (gate) gate.hidden = false;
    const bar = $('#startupBar');
    if (bar) {
      bar.style.width = Math.round((S.boot?.progress || (connected ? 1 : 0)) * 100) + '%';
      bar.parentElement?.classList.toggle('err', bootDone && !connected);
    }
    const err = $('#startupError');
    const fields = S.boot?.fields || [];
    const log = $('#startupLog');
    if (log) {
      const last = fields.slice(-6);
      log.innerHTML = last.map((f) => `<div class="${f.ok ? 'ok' : 'bad'}">${f.ok ? '✓' : '✗'} <b>${esc(f.label)}</b> ${esc(String(f.value).slice(0, 70))}</div>`).join('');
    }
    if (ready) {
      state.startupReady = true;
      state.startupComplete = true;
      setStartupState('ok', 'CAT EN LIGNE — OUVERTURE DE L’INTERFACE');
      if (err) err.hidden = true;
      setTimeout(hideStartupGate, 220);
      setTimeout(() => { autoStartAudio(); }, 650);
      return;
    }
    state.startupReady = false;
    if (connected && !bootDone) {
      setStartupState('wait', 'CAT EN LIGNE — LECTURE DES DONNÉES DU POSTE…');
    } else if (bootDone && !connected) {
      setStartupState('err', 'CAT HORS LIGNE — INTERFACE VERROUILLÉE');
    } else {
      setStartupState('wait', fields.length ? `${fields[fields.length - 1].label} · ${fields[fields.length - 1].value}` : 'CONNEXION AU POSTE…');
    }
    if (err) {
      const detail = S.server.error || (fields.find((f) => !f.ok)?.value) || '';
      err.textContent = detail ? String(detail).replace(/\s+/g, ' ').slice(0, 400) : '';
      err.hidden = !detail;
    }
  }

  function renderConnectionAlert(S) {
    const el = $('#screenAlert');
    if (!el) return;
    const show = !!S.boot?.done && !S.server.connected;
    el.hidden = !show;
    if (show) {
      const msg = String(S.server.error || 'Vérifiez le port série, la vitesse et l’adresse CI-V.').replace(/\s+/g, ' ');
      el.textContent = 'CAT HORS LIGNE · ' + (msg.length > 150 ? msg.slice(0, 147) + '…' : msg);
    }
  }

  function renderBootOverlay(S) {
    if (!S.server.powered) { hideBoot(); return; }
    if (state.bootHidden && S.boot?.done) return;
    if (S.boot?.done) {
      if (!state.bootDoneAt) state.bootDoneAt = now();
      if (now() - state.pageLoadedAt > 1150 && now() - state.bootDoneAt > 350) hideBoot();
      else showBoot();
    } else {
      state.bootDoneAt = null;
      showBoot();
    }
    const fields = S.boot?.fields || [];
    const bar = $('#bootBar');
    if (bar) bar.style.width = Math.round((S.boot?.progress || 0) * 100) + '%';
    setText('bootCount', `${fields.length} champ${fields.length > 1 ? 's' : ''}`);
    const bs = $('#bootStatus');
    if (bs) {
      bs.textContent = fields.length
        ? `${fields[fields.length - 1].label} · ${fields[fields.length - 1].value}`
        : state.bootStatusText;
    }
    const log = $('#bootLog');
    if (log) {
      const last = fields.slice(-6);
      const html = last.map((f) => `<div class="${f.ok ? 'ok' : 'bad'}"><b>${esc(f.label)}</b> ${esc(String(f.value).slice(0, 60))}</div>`).join('');
      if (log.innerHTML !== html) log.innerHTML = html;
    }
  }

  // ------------------------------------------------------------------ scope
  function initScope() {
    const canvas = $('#scopeCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    state.scope.canvas = canvas;
    state.scope.ctx = ctx;
    const wf = document.createElement('canvas');
    state.scope.wf = wf;
    state.scope.wfCtx = wf.getContext('2d');
    buildColorMap();
    resizeScope();
    const zone = $('#scopeZone');
    if (zone) {
      zone.addEventListener('mousemove', (e) => {
        const r = zone.getBoundingClientRect();
        state.mouseScope = { x: e.clientX - r.left, y: e.clientY - r.top };
        markScopeDirty();
      });
      zone.addEventListener('mouseleave', () => { state.mouseScope = null; markScopeDirty(); });
      zone.addEventListener('click', (e) => {
        if (state.scopeTouchMoved) { state.scopeTouchMoved = false; return; }
        if (!ensurePower()) return;
        const S = state.snapshot;
        if (!S) return;
        if (S.radio.locked) { toast('Dial verrouillé.', 'warn'); return; }
        lockAutoFine(S);
        const r = zone.getBoundingClientRect();
        const x = e.clientX - r.left;
        const hz = S.scope.center + ((x / state.scope.w) - 0.5) * S.scope.span;
        const step = effectiveTuneStep(S) || 10;
        setFrequency(Math.round(hz / step) * step);
      });
      // Glissement horizontal au doigt sur le waterfall : le pas de réglage
      // suit le tuneStep courant, comme la molette sur ordinateur.
      let scopeTouch = null;
      let scopePinch = null;
      const touchStep = 16;
      const scopePinchEnabled = () => window.matchMedia?.('(orientation: portrait), (max-aspect-ratio: 1/1)')?.matches === true;
      const pinchDistance = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      // Le changement de span est envoyé au poste quand le palier change, avec
      // un léger anti-rebond pour ne pas saturer la liaison CI-V.
      const sendScopePinch = (span, force = false) => {
        if (!scopePinch) return;
        scopePinch.target = span;
        if (span === scopePinch.lastSent) return;
        const now = performance.now();
        if (!force && now - scopePinch.lastSentAt < 90) return;
        scopePinch.lastSent = span;
        scopePinch.lastSentAt = now;
        scopeSpanPending = span;
        scopeSpanPendingAt = Date.now();
        const text = fmtSpan(span);
        setText('scopeSpan', text);
        setText('spanValue', text);
        cmd('setScope', { span });
      };
      zone.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2 && scopePinchEnabled()) {
          const [a, b] = e.touches;
          const span = Number(state.snapshot?.scope?.span) || 50000;
          scopePinch = {
            startDistance: Math.max(20, pinchDistance(a, b)),
            startSpan: span, target: span, lastSent: span, lastSentAt: 0,
          };
          scopeTouch = null;
          state.scopeTouchMoved = true;
          return;
        }
        if (e.touches.length !== 1) { scopeTouch = null; scopePinch = null; return; }
        scopePinch = null;
        const t = e.touches[0];
        state.scopeTouchMoved = false;
        scopeTouch = { startX: t.clientX, startY: t.clientY, lastX: t.clientX, acc: 0, moved: false };
      }, { passive: true });
      zone.addEventListener('touchmove', (e) => {
        if (scopePinch) {
          if (e.touches.length !== 2) return;
          e.preventDefault();
          const [a, b] = e.touches;
          sendScopePinch(scopePinchSpan(scopePinch.startSpan, pinchDistance(a, b) / scopePinch.startDistance));
          return;
        }
        if (!scopeTouch || e.touches.length !== 1) return;
        const t = e.touches[0];
        // Un geste franchement vertical appartient au réglage de fréquence,
        // pas au défilement de la page.
        const dx = t.clientX - scopeTouch.lastX;
        if (!dx) return;
        e.preventDefault();
        scopeTouch.acc -= dx; // la droite découvre les basses fréquences
        scopeTouch.lastX = t.clientX;
        // Au doigt, le pas est volontairement large (10 kHz) pour parcourir
        // rapidement la bande ; la molette garde le pas de réglage courant.
        const step = 10000;
        const steps = Math.trunc(scopeTouch.acc / touchStep);
        if (steps) {
          applyTune(steps * step);
          scopeTouch.acc -= steps * touchStep;
          scopeTouch.moved = true;
          state.scopeTouchMoved = true;
        }
      }, { passive: false });
      zone.addEventListener('touchend', (e) => {
        if (scopePinch) {
          if (e.touches.length < 2) {
            sendScopePinch(scopePinch.target, true);
            scopePinch = null;
          }
          state.scopeTouchMoved = true;
        }
        if (scopeTouch?.moved) state.scopeTouchMoved = true;
        if (e.touches.length === 0) scopeTouch = null;
      }, { passive: true });
      zone.addEventListener('touchcancel', () => { scopeTouch = null; scopePinch = null; }, { passive: true });
      // Glissement à la souris, bouton gauche maintenu : même geste que le
      // doigt, avec un pas de 10 kHz. Le clic simple reste un réglage direct.
      let mouseDrag = null;
      const mouseStepPx = 16;
      zone.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        mouseDrag = { id: e.pointerId, lastX: e.clientX, acc: 0, moved: false };
        try { zone.setPointerCapture(e.pointerId); } catch (_) {}
      });
      zone.addEventListener('pointermove', (e) => {
        if (!mouseDrag || e.pointerId !== mouseDrag.id) return;
        const dx = e.clientX - mouseDrag.lastX;
        if (!dx) return;
        mouseDrag.acc -= dx; // la droite découvre les basses fréquences
        mouseDrag.lastX = e.clientX;
        const steps = Math.trunc(mouseDrag.acc / mouseStepPx);
        if (steps) {
          e.preventDefault();
          applyTune(steps * 10000);
          mouseDrag.acc -= steps * mouseStepPx;
          mouseDrag.moved = true;
          state.scopeTouchMoved = true;
        }
      });
      zone.addEventListener('pointerup', (e) => {
        if (!mouseDrag || e.pointerId !== mouseDrag.id) return;
        if (mouseDrag.moved) state.scopeTouchMoved = true;
        mouseDrag = null;
      });
      zone.addEventListener('pointercancel', () => { mouseDrag = null; });
      zone.addEventListener('wheel', handleSpectrumWheel, { passive: false });
      zone.addEventListener('dblclick', (e) => {
        e.preventDefault();
        const S = state.snapshot;
        if (S) setFrequency(S.scope.center);
      });
    }
    new ResizeObserver(() => { resizeScope(); markScopeDirty(); }).observe(canvas);
    markScopeDirty();
  }

  function resizeScope() {
    const sc = state.scope;
    const canvas = sc.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    sc.w = rect.width;
    sc.h = rect.height;
    sc.dpr = dpr;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    sc.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const portrait = window.matchMedia('(orientation: portrait), (max-aspect-ratio: 1/1)').matches;
    // En portrait, on conserve la hauteur du spectre (~83 px) et on réduit
    // uniquement le waterfall pour libérer de la place à BANDES.
    sc.specH = portrait
      ? Math.min(83, Math.max(20, Math.round(rect.height - 57)))
      : Math.round(rect.height * 0.46);
    sc.waterH = Math.max(20, rect.height - sc.specH);
    // Le waterfall est rendu à la résolution réelle de l'écran (DPR inclus)
    // pour éviter un agrandissement « gros pixels ».
    sc.wfW = Math.max(512, Math.round(sc.w * dpr));
    sc.wf.width = sc.wfW;
    sc.wf.height = Math.max(20, Math.round(sc.waterH * dpr));
    sc.wfCtx = sc.wf.getContext('2d');
    sc.wfCtx.fillStyle = '#03080b';
    sc.wfCtx.fillRect(0, 0, sc.wf.width, sc.wf.height);
    resetScopeHistory();
  }

  function resetScopeHistory() {
    const sc = state.scope;
    sc.avgBins = null;
    sc.peakBins = null;
    sc.holdBins = null;
    sc.wfAvgBins = null;
    sc.interpFrom = null;
    sc.interpTo = null;
    sc.interpStart = 0;
    sc.interpDuration = 0;
    sc.interpActive = false;
    sc.interpBins = null;
    sc.wfSeeded = false;
    sc.lastPacketAt = 0;
    sc.lastPacketTimestamp = 0;
    sc.lastHudSig = '';
    if (sc.wfCtx) {
      sc.wfCtx.fillStyle = '#03080b';
      sc.wfCtx.fillRect(0, 0, sc.wf.width, sc.wf.height);
    }
  }

  function buildColorMap() {
    const sc = state.scope;
    const palette = state.snapshot?.scope?.palette || state.config?.scope?.palette || 'classic';
    if (sc.lastPalette === palette && sc.colorMap) return;
    sc.lastPalette = palette;
    const map = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let r, g, b;
      if (palette === 'mono') {
        const v = Math.round(t * 255);
        r = Math.round(v * 0.72); g = Math.round(v * 0.93); b = v;
      } else if (palette === 'neon') {
        // violet -> bleu -> cyan -> jaune -> blanc
        r = Math.round(clamp(0 + t * 255 * (t > .62 ? 2.4 : .45), 0, 255));
        g = Math.round(clamp(t > .2 ? (t - .2) * 330 : 0, 0, 255));
        b = Math.round(clamp(t < .68 ? 80 + t * 260 : 255 - (t - .68) * 600, 0, 255));
      } else {
        // Palette classique : arc-en-ciel contrasté bleu -> cyan -> vert ->
        // jaune -> orange -> rouge, commune au scope et au waterfall RADE.
        const [rr, gg, bb] = waterfallColorAt(t);
        r = rr; g = gg; b = bb;
      }
      map[i * 3] = r; map[i * 3 + 1] = g; map[i * 3 + 2] = b;
    }
    sc.colorMap = map;
  }

  function markScopeDirty() { state.scope.dirty = true; }

  function displayLevel(name, fallback) {
    if (state.localLevels[name] !== undefined && now() < state.localUntil) return state.localLevels[name];
    return fallback;
  }

  function setLocalLevel(name, value) {
    state.localLevels[name] = value;
    state.localUntil = now() + 650;
  }

  function scheduleLevel(name, value, delay = 60) {
    if (!ensurePower()) return;
    setLocalLevel(name, value);
    const prev = state.levelTimers.get(name);
    if (prev) clearTimeout(prev);
    const t = setTimeout(() => {
      state.levelTimers.delete(name);
      cmd('setLevel', { name, value }, { silent: true });
    }, delay);
    state.levelTimers.set(name, t);
  }

  function scopeBinsFor(S) {
    const sc = state.scope;
    const bins = S.scope?.bins;
    if (!S.scope?.trueData || !Array.isArray(bins) || bins.length < 16) return null;
    if (!S.scope.hold) { sc.holdBins = null; return bins; }
    if (!sc.holdBins) sc.holdBins = sc.avgBins ? sc.avgBins.slice() : bins.slice();
    return sc.holdBins;
  }

  function scopeDisplayMode(S = state.snapshot) {
    return String(S?.scope?.displayMode || 'FLUID').toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID';
  }

  // Rendu de la trace : en mode Fluide on interpole entre la trame précédente
  // et la nouvelle à chaque image (30 i/s), sans ajouter de moyenne temporelle.
  function scopeDrawBins(sc = state.scope, S = state.snapshot) {
    if (scopeDisplayMode(S) !== 'FLUID' || !sc.interpTo || !sc.interpActive) return sc.avgBins;
    if (!sc.interpFrom || sc.interpFrom.length !== sc.interpTo.length) return sc.interpTo;
    const t = sc.interpDuration > 0
      ? clamp((performance.now() - sc.interpStart) / sc.interpDuration, 0, 1)
      : 1;
    if (t >= 1) return sc.interpTo;
    if (!sc.interpBins || sc.interpBins.length !== sc.interpTo.length) sc.interpBins = new Array(sc.interpTo.length);
    for (let i = 0; i < sc.interpTo.length; i++) {
      sc.interpBins[i] = sc.interpFrom[i] + (sc.interpTo[i] - sc.interpFrom[i]) * t;
    }
    return sc.interpBins;
  }

  function processBins(S) {
    const sc = state.scope;
    if (!S.scope || !state.scope.w) return false;
    const packetAt = Number(S.scope.updatedAt) || S.timestamp;
    if (sc.lastPacketAt === packetAt && sc.avgBins) return false;
    const bins = scopeBinsFor(S);
    if (!bins) return false;
    if (S.scope.stale) return false;
    buildColorMap();
    const fluid = scopeDisplayMode(S) === 'FLUID';
    const scopeMode = String(S.scope.mode || S.scope.modeSetting || '');
    const axisChanged = Math.abs((S.scope.center || 0) - (sc.lastCenter || 0)) > 0.5
      || sc.lastSpan !== S.scope.span || scopeMode !== sc.lastMode;
    const previousDraw = fluid && sc.avgBins && !S.scope.hold && !axisChanged
      ? scopeDrawBins(sc, S).slice() : null;
    const packetDelta = sc.lastPacketTimestamp ? packetAt - sc.lastPacketTimestamp : 0;
    sc.lastPacketTimestamp = packetAt;
    const avg = fluid ? 0 : Number(S.scope.avg) || 0;
    if (!sc.avgBins || sc.avgBins.length !== bins.length) {
      sc.avgBins = bins.slice();
    } else if (avg > 0) {
      const a = 1 / (avg + 1);
      for (let i = 0; i < bins.length; i++) sc.avgBins[i] = sc.avgBins[i] * (1 - a) + bins[i] * a;
    } else {
      sc.avgBins = bins.slice();
    }
    if (!sc.peakBins || sc.peakBins.length !== bins.length) sc.peakBins = bins.slice();
    else for (let i = 0; i < bins.length; i++) sc.peakBins[i] = Math.max(sc.peakBins[i] - 0.35, bins[i]);
    // Moyenne temporelle dédiée au waterfall : elle n'affecte ni la trace
    // interpolée ni le peak hold.
    const wfAvg = [0, 2, 4, 8].includes(Number(S.scope.waterfallAvg)) ? Number(S.scope.waterfallAvg) : 4;
    if (!sc.wfAvgBins || sc.wfAvgBins.length !== bins.length) {
      sc.wfAvgBins = bins.slice();
    } else if (wfAvg > 0) {
      const wa = 1 / (wfAvg + 1);
      for (let i = 0; i < bins.length; i++) sc.wfAvgBins[i] = sc.wfAvgBins[i] * (1 - wa) + bins[i] * wa;
    } else {
      sc.wfAvgBins = bins.slice();
    }
    if (fluid && previousDraw) {
      sc.interpFrom = previousDraw;
      sc.interpTo = sc.avgBins.slice();
      sc.interpStart = performance.now();
      // Interpolation courte pour réduire le retard perçu tout en gardant
      // plusieurs images intermédiaires entre deux trames CI-V.
      sc.interpDuration = clamp(Math.round((packetDelta > 0 ? packetDelta : 240) * 0.35), 60, 140);
      sc.interpActive = true;
    } else {
      sc.interpFrom = null;
      sc.interpTo = null;
      sc.interpStart = 0;
      sc.interpDuration = 0;
      sc.interpActive = false;
    }
    const centerChanged = Math.abs((S.scope.center || 0) - (sc.lastCenter || 0)) > (S.scope.span || 50000) * 0.25;
    if (centerChanged || sc.lastSpan !== S.scope.span || scopeMode !== sc.lastMode) {
      sc.wfCtx.fillStyle = '#03080b';
      sc.wfCtx.fillRect(0, 0, sc.wf.width, sc.wf.height);
      sc.peakBins = bins.slice();
      sc.wfAvgBins = bins.slice();
      sc.wfHistory = [];
    }
    sc.lastCenter = S.scope.center;
    sc.lastSpan = S.scope.span;
    sc.lastMode = scopeMode;
    sc.lastPacketAt = packetAt;
    if (!S.scope.hold) {
      pushWaterfall(sc.wfAvgBins, S);
      pushWaterfallHistory(sc.wfAvgBins);
    }
    return true;
  }

  function pushWaterfallHistory(bins) {
    const sc = state.scope;
    if (!Array.isArray(sc.wfHistory)) sc.wfHistory = [];
    sc.wfHistory.push(bins.slice());
    while (sc.wfHistory.length > SCOPE_3D_ROWS) sc.wfHistory.shift();
  }

  function pushWaterfall(bins, S) {
    const sc = state.scope;
    if (!sc.wfCtx || !sc.colorMap) return;
    const wf = sc.wf;
    const h = wf.height;
    const trueScope = !!S.scope.trueData;
    const top = trueScope ? (S.scope.maxStrength ?? 0) : -30 + (S.scope.ref || -10);
    const bottom = trueScope ? (S.scope.minStrength ?? -80) : top - 100;
    const makeRow = (jitter) => {
      const data = sc.wfCtx.createImageData(wf.width, 1);
      const last = bins.length - 1;
      for (let x = 0; x < wf.width; x++) {
        // Interpolation linéaire entre deux bins : la largeur de rendu peut
        // dépasser les 475 points fournis par le scope.
        const pos = wf.width > 1 ? (x / (wf.width - 1)) * last : 0;
        const i0 = Math.min(last, Math.floor(pos));
        const i1 = Math.min(last, i0 + 1);
        const frac = pos - i0;
        let dbm = bins[i0] + (bins[i1] - bins[i0]) * frac;
        if (jitter) dbm += (Math.random() - 0.5) * jitter;
        let t = (dbm - bottom) / (top - bottom);
        t = waterfallContrast(t);
        const c = Math.floor(t * 255) * 3;
        data.data[x * 4] = sc.colorMap[c];
        data.data[x * 4 + 1] = sc.colorMap[c + 1];
        data.data[x * 4 + 2] = sc.colorMap[c + 2];
        data.data[x * 4 + 3] = 255;
      }
      return data;
    };
    if (!sc.wfSeeded) {
      // Pré-remplit l'historique pour éviter un waterfall noir au démarrage.
      sc.wfSeeded = true;
      for (let y = 0; y < h; y++) sc.wfCtx.putImageData(makeRow(7), 0, y);
    } else {
      const step = Math.min(h, Math.max(1, Math.round(waterfallScrollRows(S) * (sc.dpr || 1))));
      sc.wfCtx.drawImage(wf, 0, 0, wf.width, h - step, 0, step, wf.width, h - step);
      for (let y = 0; y < step; y++) sc.wfCtx.putImageData(makeRow(1.2), 0, y);
    }
  }

  function drawWaterfallBitmap(ctx, sc, W, waterTop, waterH) {
    if (!sc?.wf) return false;
    // Lissage bilinéaire uniquement pour l'image du waterfall ; la trace
    // vectorielle et les graduations ne sont pas concernées.
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sc.wf, 0, 0, sc.wf.width, sc.wf.height, 0, waterTop, W, waterH);
    ctx.imageSmoothingEnabled = false;
    return true;
  }

  function drawSpectrum3D(ctx, sc, S, W, H, center, span, topDbm, bottomDbm) {
    buildColorMap();
    const map = sc.colorMap;
    // Une bande du bas est réservée aux fréquences : le relief s'arrête
    // juste au-dessus, et les libellés sont collés à la limite du waterfall.
    const labelBand = 10;
    const plotH = Math.max(20, H - labelBand);
    const frontY = plotH * 0.99;
    const backY = plotH * 0.42;
    const halfW = W * 0.46;
    const zScale = (z) => 1 / (1 + z * 0.8);
    const baseY = (z) => frontY - (frontY - backY) * z;
    const baseX = (xn, z) => W / 2 + xn * halfW * zScale(z);

    // Plan de base et grille en perspective.
    ctx.beginPath();
    ctx.moveTo(W / 2 - halfW, frontY);
    ctx.lineTo(W / 2 + halfW, frontY);
    ctx.lineTo(W / 2 + halfW * zScale(1), baseY(1));
    ctx.lineTo(W / 2 - halfW * zScale(1), baseY(1));
    ctx.closePath();
    ctx.fillStyle = 'rgba(7, 22, 28, .68)';
    ctx.fill();
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const xn = (i / 6) * 2 - 1;
      ctx.strokeStyle = 'rgba(255, 188, 80, .38)';
      ctx.beginPath();
      ctx.moveTo(baseX(xn, 0), baseY(0));
      ctx.lineTo(baseX(xn, 1), baseY(1));
      ctx.stroke();
    }
    // Grille horizontale de la base, derrière le relief : les deux lignes
    // visibles réapparaissent sans déplacer ni recolorer la surface 3D.
    for (let i = 0; i <= 5; i++) {
      const z = i / 5;
      ctx.strokeStyle = 'rgba(255, 188, 80, .26)';
      ctx.beginPath();
      ctx.moveTo(baseX(-1, z), baseY(z));
      ctx.lineTo(baseX(1, z), baseY(z));
      ctx.stroke();
    }

    const rows = Array.isArray(sc.wfHistory) ? sc.wfHistory : [];
    const n = rows.length;
    if (!S.scope?.trueData || n < 2) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#5e9aa6';
      ctx.font = 'bold 11px "Barlow Condensed", sans-serif';
      ctx.fillText(!S.scope?.trueData ? 'SCOPE RF INDISPONIBLE — VUE 3D' : 'SPECTRE 3D — HISTORIQUE EN COURS', W / 2, H * 0.54);
      return;
    }

    const cols = SCOPE_3D_COLS;
    const range = Math.max(1, topDbm - bottomDbm);
    // Même mapping colorimétrique que le waterfall 2D (qui fait foi).
    const levels = new Array(n);
    rows.forEach((row, r) => {
      const heights = new Array(cols);
      for (let c = 0; c < cols; c++) {
        const start = Math.floor(c * row.length / cols);
        const end = Math.max(start + 1, Math.floor((c + 1) * row.length / cols));
        let max = -Infinity;
        for (let k = start; k < end && k < row.length; k++) if (row[k] > max) max = row[k];
        if (!Number.isFinite(max)) max = bottomDbm;
        const raw = clamp((max - bottomDbm) / range, 0, 1);
        heights[c] = waterfallContrast(raw);
      }
      levels[r] = heights;
    });
    const points = levels.map((row, r) => {
      const z = 1 - (r / (n - 1));
      const s = zScale(z);
      const y0 = baseY(z);
      const hs = plotH * 0.46 * s;
      const out = new Array(cols);
      for (let c = 0; c < cols; c++) {
        const xn = cols > 1 ? (c / (cols - 1)) * 2 - 1 : 0;
        out[c] = [W / 2 + xn * halfW * s, y0 - row[c] * hs];
      }
      return out;
    });
    const rgb = (t) => {
      const i = Math.floor(clamp(t, 0, 1) * 255) * 3;
      return [map[i], map[i + 1], map[i + 2]];
    };
    // Surface : lignes anciennes au fond, trame la plus récente devant.
    for (let r = 0; r < n - 1; r++) {
      const a = points[r];
      const b = points[r + 1];
      for (let c = 0; c < cols - 1; c++) {
        const t = (levels[r][c] + levels[r][c + 1] + levels[r + 1][c] + levels[r + 1][c + 1]) / 4;
        const [cr, cg, cb] = rgb(t);
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.beginPath();
        ctx.moveTo(a[c][0], a[c][1]);
        ctx.lineTo(a[c + 1][0], a[c + 1][1]);
        ctx.lineTo(b[c + 1][0], b[c + 1][1]);
        ctx.lineTo(b[c][0], b[c][1]);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Rappel discret de la grille par-dessus la surface : les lignes
    // fuyantes restent lisibles même sur les crêtes.
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const xn = (i / 6) * 2 - 1;
      ctx.strokeStyle = 'rgba(255, 205, 115, .20)';
      ctx.beginPath();
      ctx.moveTo(baseX(xn, 0), baseY(0));
      ctx.lineTo(baseX(xn, 1), baseY(1));
      ctx.stroke();
    }

    // Graduations de fréquence orange, posées sous la base du relief.
    ctx.font = 'bold 9px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = '#ffb03a';
    ctx.strokeStyle = 'rgba(0, 0, 0, .72)';
    ctx.lineWidth = 2.5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let i = 0; i <= 6; i++) {
      const xn = (i / 6) * 2 - 1;
      const x = baseX(xn, 0);
      const hz = center + (xn * span) / 2;
      const text = (hz / 1_000_000).toFixed(3);
      ctx.strokeText(text, x, H - 1);
      ctx.fillText(text, x, H - 1);
      ctx.strokeStyle = 'rgba(255, 205, 115, .85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, frontY - 4);
      ctx.lineTo(x, frontY);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, .72)';
      ctx.lineWidth = 2.5;
    }
    if (S.radio.ptt) {
      ctx.strokeStyle = 'rgba(255, 75, 62, .8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    }
  }

  function drawScopeWaterfall(ctx, sc, W, waterTop, waterH) {
    if (!sc.wf) return;
    drawWaterfallBitmap(ctx, sc, W, waterTop, waterH);
    ctx.fillStyle = 'rgba(70, 220, 255, .16)';
    ctx.fillRect(0, waterTop, W, 1);
  }

  function drawScopeCursor3D(ctx, S, W, H, waterTop, center, span) {
    const vfoHz = scopeMarkerFrequency(S, center);
    const vfoX = ((vfoHz - center) / span + 0.5) * W;
    const inView = vfoHz >= center - span / 2 && vfoHz <= center + span / 2;
    if (!inView) {
      ctx.fillStyle = 'rgba(255, 176, 58, .9)';
      ctx.font = 'bold 9px "DejaVu Sans Mono", monospace';
      ctx.textAlign = vfoX < 0 ? 'left' : 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(vfoX < 0 ? '<<' : '>>', vfoX < 0 ? 4 : W - 4, waterTop - 3);
      return;
    }
    const bwPx = Math.max(2, ((Number(S.radio.width) || 2400) / span) * W);
    // Bande passante du filtre dans la zone 3D, comme en 2D.
    ctx.fillStyle = 'rgba(70, 220, 255, .055)';
    ctx.fillRect(vfoX - bwPx / 2, 0, bwPx, waterTop);
    ctx.strokeStyle = 'rgba(70, 220, 255, .42)';
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(vfoX - bwPx / 2 + .5, 0);
    ctx.lineTo(vfoX - bwPx / 2 + .5, waterTop);
    ctx.moveTo(vfoX + bwPx / 2 + .5, 0);
    ctx.lineTo(vfoX + bwPx / 2 + .5, waterTop);
    ctx.stroke();
    // Curseur VFO identique au 2D.
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255, 195, 85, .82)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.round(vfoX) + .5, 0);
    ctx.lineTo(Math.round(vfoX) + .5, waterTop);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawScope() {
    const sc = state.scope;
    const S = state.snapshot;
    if (!sc.ctx || !S || !sc.w) return;
    const ctx = sc.ctx;
    const W = sc.w;
    const H = sc.h;
    const specH = sc.specH;
    const waterTop = specH;
    const waterH = sc.waterH;
    const center = S.scope.center || S.radio.freq;
    const span = S.scope.span || 50000;
    const trueScope = !!S.scope.trueData;
    const topDbm = trueScope ? (S.scope.maxStrength ?? 0) : -30 + (S.scope.ref ?? -10);
    const bottomDbm = trueScope ? (S.scope.minStrength ?? -80) : topDbm - 100;
    const xFor = (hz) => ((hz - center) / span + 0.5) * W;
    const yFor = (dbm) => specH - clamp((dbm - bottomDbm) / (topDbm - bottomDbm), 0, 1) * specH;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#02070a';
    ctx.fillRect(0, 0, W, H);

    if (S.scope.spectrum3d) {
      drawSpectrum3D(ctx, sc, S, W, specH, center, span, topDbm, bottomDbm);
      drawScopeWaterfall(ctx, sc, W, waterTop, waterH);
      drawScopeCursor3D(ctx, S, W, H, waterTop, center, span);
      return;
    }

    // Grille verticale (fréquence) et horizontale (dB), en orange.
    const desktopLabels = document.body.classList.contains('desktop-shell');
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const x = (i / 6) * W;
      ctx.strokeStyle = 'rgba(255, 176, 58, .28)';
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + .5, 0);
      ctx.lineTo(Math.round(x) + .5, specH);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const y = (i / 4) * specH;
      ctx.strokeStyle = 'rgba(255, 176, 58, .12)';
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y) + .5);
      ctx.lineTo(W, Math.round(y) + .5);
      ctx.stroke();
    }

    const bins = scopeDrawBins(sc);
    if (!bins || !bins.length) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(95, 180, 195, .75)';
      ctx.font = '600 9px "Barlow Condensed", sans-serif';
      ctx.fillText('SCOPE RF INDISPONIBLE', W / 2, specH / 2 - 8);
      ctx.fillStyle = 'rgba(80, 140, 150, .55)';
      ctx.font = '7px "DejaVu Sans Mono", monospace';
      ctx.fillText('Activez le scope sur le poste / vérifiez la liaison CI-V', W / 2, specH / 2 + 8);
      return;
    }
    if (bins && bins.length) {
      // Trace du spectre.
      const grad = ctx.createLinearGradient(0, 0, 0, specH);
      grad.addColorStop(0, 'rgba(70, 220, 255, .38)');
      grad.addColorStop(.55, 'rgba(25, 160, 200, .16)');
      grad.addColorStop(1, 'rgba(10, 80, 110, .02)');
      ctx.beginPath();
      ctx.moveTo(0, specH);
      for (let i = 0; i < bins.length; i++) {
        const x = (i / (bins.length - 1)) * W;
        ctx.lineTo(x, yFor(bins[i]));
      }
      ctx.lineTo(W, specH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < bins.length; i++) {
        const x = (i / (bins.length - 1)) * W;
        const y = yFor(bins[i]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = S.radio.ptt ? '#ffb03a' : '#63e7ff';
      ctx.lineWidth = 1.1;
      ctx.shadowColor = S.radio.ptt ? 'rgba(255,176,58,.5)' : 'rgba(70,220,255,.45)';
      ctx.shadowBlur = 5;
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Peak hold.
      if (S.scope.peak && sc.peakBins) {
        ctx.beginPath();
        for (let i = 0; i < sc.peakBins.length; i++) {
          const x = (i / (sc.peakBins.length - 1)) * W;
          const y = yFor(sc.peakBins[i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(255, 200, 120, .3)';
        ctx.lineWidth = .8;
        ctx.stroke();
      }
    }

    // Bande passante du filtre et marqueur VFO, centrés sur la fréquence
    // d'exploitation. En Center, le VFO est au centre du cadre ; en Fixed,
    // la plage reste fixe et le marqueur se déplace.
    const vfoHz = scopeMarkerFrequency(S, center);
    const vfoX = xFor(vfoHz);
    const vfoInView = vfoHz >= center - span / 2 && vfoHz <= center + span / 2;
    const bwPx = Math.max(2, (S.radio.width / span) * W);
    if (vfoInView) {
      ctx.fillStyle = 'rgba(70, 220, 255, .055)';
      ctx.fillRect(vfoX - bwPx / 2, 0, bwPx, specH);
      ctx.strokeStyle = 'rgba(70, 220, 255, .42)';
      ctx.lineWidth = .8;
      ctx.beginPath();
      ctx.moveTo(vfoX - bwPx / 2 + .5, 0);
      ctx.lineTo(vfoX - bwPx / 2 + .5, specH);
      ctx.moveTo(vfoX + bwPx / 2 + .5, 0);
      ctx.lineTo(vfoX + bwPx / 2 + .5, specH);
      ctx.stroke();

      // Curseur VFO.
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(255, 195, 85, .82)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.round(vfoX) + .5, 0);
      ctx.lineTo(Math.round(vfoX) + .5, specH);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // VFO hors de la plage fixe : repères << / >> comme sur l'IC-7300.
      ctx.fillStyle = 'rgba(255, 176, 58, .9)';
      ctx.font = 'bold 9px "DejaVu Sans Mono", monospace';
      ctx.textAlign = vfoX < 0 ? 'left' : 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(vfoX < 0 ? '<<' : '>>', vfoX < 0 ? 4 : W - 4, specH - 3);
    }

    // Waterfall.
    drawScopeWaterfall(ctx, sc, W, waterTop, waterH);

    drawSpectrumRail(ctx, W, specH, center, span, topDbm, bottomDbm, { desktopLabels, thinLabels: !!document.getElementById('screen')?.matches('.cw-integrated, .mode-integrated') });
    ctx.lineWidth = 1;

    // Curseur.
    if (state.mouseScope && state.mouseScope.x >= 0 && state.mouseScope.x <= W && state.mouseScope.y >= 0 && state.mouseScope.y <= specH) {
      const x = state.mouseScope.x;
      ctx.strokeStyle = 'rgba(200, 245, 255, .45)';
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(x + .5, 0);
      ctx.lineTo(x + .5, specH);
      ctx.stroke();
      ctx.setLineDash([]);
      const hz = center + (x / W - .5) * span;
      const idx = clamp(Math.round(x / W * (bins ? bins.length - 1 : 0)), 0, bins ? bins.length - 1 : 0);
      const dbm = bins ? bins[idx] : bottomDbm;
      const tip = $('#scopeTip');
      if (tip) {
        tip.hidden = false;
        tip.textContent = `${fmtHz(Math.round(hz))} Hz · ${dbm} dBm`;
        const r = sc.canvas.getBoundingClientRect();
        tip.style.left = clamp(x, 60, W - 60) + 'px';
        tip.style.top = Math.max(16, state.mouseScope.y - 6) + 'px';
      }
    } else {
      const tip = $('#scopeTip');
      if (tip) tip.hidden = true;
    }

    // Ligne TX / infos.
    if (S.radio.ptt) {
      ctx.strokeStyle = 'rgba(255, 75, 62, .8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(.5, .5, W - 1, H - 1);
      ctx.fillStyle = 'rgba(255, 75, 62, .9)';
      ctx.font = 'bold 8px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('TX', W - 7, 6);
    }
  }

  function toggleAutoTune() {
    const a = state.autoTune;
    a.enabled = !a.enabled;
    a.candidate = null;
    a.stable = 0;
    try { localStorage.setItem('shackcore.autotune', a.enabled ? '1' : '0'); } catch (_) {}
    $('#scopeAuto')?.classList.toggle('on', a.enabled);
    $('#softAutoTuneBtn')?.classList.toggle('on', a.enabled);
    toast(a.enabled
      ? 'Auto-calage activé : recherche de la porteuse la plus proche (moins de 10 kHz).'
      : 'Auto-calage désactivé.', 'info', 2600);
  }

  function findScopePeak(S, maxOffset = 10000, strategy = 'nearest') {
    const sc = S.scope;
    if (!sc?.trueData || sc.stale) return null;
    const bins = sc.bins;
    if (!Array.isArray(bins) || bins.length < 32) return null;
    const center = Number(sc.center);
    const span = Number(sc.span);
    if (!(center > 0) || !(span > 0)) return null;
    const n = bins.length;
    const binHz = span / (n - 1);
    const cur = Number(S.radio.freq);
    if (!(cur > 0)) return null;
    const half = Math.max(3, Math.floor(maxOffset / binHz));
    const centerIdx = (n - 1) / 2;
    const curIdx = centerIdx + (cur - center) / binHz;
    const lo = Math.max(2, Math.floor(curIdx - half));
    const hi = Math.min(n - 3, Math.ceil(curIdx + half));
    const sorted = bins.slice().sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    // Choisir la porteuse significative la plus proche du VFO, et non la
    // plus forte de toute la fenêtre : un signal FT8 puissant à 8 kHz ne doit
    // pas détourner le calage loin de la station CW sélectionnée.
    const threshold = median + 6;
    let peak = -Infinity;
    let idx = -1;
    let bestDistance = Infinity;
    const strongest = strategy === 'strongest';
    for (let i = lo; i <= hi; i++) {
      if (bins[i] < threshold || bins[i] < -78) continue;
      if (bins[i] < bins[i - 1] || bins[i] < bins[i + 1]) continue;
      const distance = Math.abs(i - curIdx);
      const take = strongest
        ? bins[i] > peak
        : (distance < bestDistance - 1e-9
          || (Math.abs(distance - bestDistance) <= 1e-9 && bins[i] > peak));
      if (take) {
        peak = bins[i];
        idx = i;
        bestDistance = distance;
      }
    }
    if (idx < 0) return null;
    const y0 = bins[idx - 1], y1 = bins[idx], y2 = bins[idx + 1];
    const den = y0 - 2 * y1 + y2;
    const delta = Math.abs(den) > 0.001 ? 0.5 * (y0 - y2) / den : 0;
    const freq = center + (idx + clamp(delta, -0.5, 0.5) - centerIdx) * binHz;
    if (Math.abs(freq - cur) > maxOffset + binHz) return null;
    return { freq: Math.round(freq), bin: idx, peak, median };
  }

  async function autoTuneStep(S) {
    const a = state.autoTune;
    if (!a.enabled) return;
    if (!S.scope?.trueData || S.scope.stale || S.radio.ptt || state.pttDown
        || S.radio.ritOn || S.radio.xitOn) {
      a.candidate = null;
      a.stable = 0;
      return;
    }
    const p = findScopePeak(S, 10000);
    if (!p) { a.candidate = null; a.stable = 0; return; }
    const cur = Number(S.radio.freq);
    const near = a.candidate
      && Math.abs(p.bin - a.candidate.bin) <= 1
      && Math.abs(p.freq - a.candidate.freq) < 120
      && Math.abs(cur - a.candidate.cur) < 400;
    a.stable = near ? a.stable + 1 : 0;
    a.candidate = { bin: p.bin, freq: p.freq, cur };
    if (a.stable < 4 || a.busy) return;
    if (Math.abs(p.freq - cur) < 120) { a.stable = 0; return; }
    if (Date.now() - a.lastTune < 2500) return;
    a.busy = true;
    a.lastTune = Date.now();
    const res = await setAutoTuneFrequency(p.freq);
    a.busy = false;
    a.stable = 0;
    a.candidate = null;
    if (res?.ok) toast('Auto-calage → ' + fmtHz(Number.isFinite(Number(res.freq)) ? Number(res.freq) : p.freq) + ' Hz', 'info', 2200);
  }

  function renderScopeHud(S) {
    if (scopeSpanPending !== null
      && (Number(S.scope.span) === scopeSpanPending || Date.now() - scopeSpanPendingAt >= 1500)) {
      scopeSpanPending = null;
    }
    const spanText = fmtSpan(scopeSpanPending ?? S.scope.span);
    setText('scopeSpan', spanText);
    setText('spanValue', spanText);
    const spanBtn = $('#spanBtn');
    if (spanBtn) {
      spanBtn.title = `Changer la largeur du spectre (actuel : ${spanText})`;
      spanBtn.setAttribute('aria-label', `SPAN, ${spanText}`);
    }
    setText('scopeRef', 'REF ' + (S.scope.ref ?? -10) + ' dB');
    toggle('#scopeHold', !!S.scope.hold);
    $('#scopeAuto')?.classList.toggle('on', !!state.autoTune.enabled);
    $('#softAutoTuneBtn')?.classList.toggle('on', !!state.autoTune.enabled);
    autoTuneStep(S);
    const src = !S.scope?.trueData ? 'SCOPE RF INDISPONIBLE'
      : S.scope.stale ? 'SCOPE RF PÉRIMÉ' : `SCOPE RF ${selectedRigModel().toUpperCase()}`;
    setText('scopeSource', src);
    $('#scopeSource')?.classList.toggle('dim', !S.scope?.trueData || !!S.scope.stale);
    const threeD = !!S.scope?.spectrum3d;
    setText('scopeModeLabel', threeD
      ? (!S.scope?.trueData ? 'AUCUNE DONNÉE DE SCOPE — VUE 3D'
        : S.scope.stale ? 'DERNIÈRE TRAME CI-V 27 00 — VUE 3D' : 'SPECTRE 3D · CI-V 27 00')
      : (!S.scope?.trueData ? 'AUCUNE DONNÉE DE SCOPE — VÉRIFIEZ LE MENU SCOPE DU POSTE'
        : S.scope.stale ? 'DERNIÈRE TRAME CI-V 27 00 — EN ATTENTE' : 'SPECTRE RF RÉEL · CI-V 27 00'));
    updateScopeModeUi(S);
    updateScopeViewUi(S);
    const updated = state.scope.canvas ? processBins(S) : false;
    // Un nouvel état SSE n'implique pas une nouvelle trame de scope. On ne
    // redessine que sur nouvelle trame ou lorsque la présentation change.
    const hudSig = [
      S.scope?.span, S.scope?.avg, S.scope?.ref, S.scope?.palette,
      S.scope?.hold ? 1 : 0, S.scope?.peak ? 1 : 0,
      S.scope?.stale ? 1 : 0, S.scope?.trueData ? 1 : 0,
      S.scope?.mode || '', S.scope?.modeSetting || '',
      S.scope?.displayMode || '',
      S.scope?.spectrum3d ? 1 : 0,
      Number(S.radio?.freq) || 0,
    ].join('|');
    if (updated || hudSig !== state.scope.lastHudSig) {
      state.scope.lastHudSig = hudSig;
      markScopeDirty();
    }
  }

  // ------------------------------------------------------------- audio USB
  const AUDIO_PREFS_KEY = 'shackcore.audio.v2';
  const GUEST_AUDIO_PREFS_KEY = 'shackcore.audio.guest.v2';
  function audioPrefsStorageKey() {
    return state.auth?.role === 'guest' ? GUEST_AUDIO_PREFS_KEY : AUDIO_PREFS_KEY;
  }
  // Le volume PC est un gain logiciel ×3 par rapport à l'ancien réglage.
  const PC_OUTPUT_GAIN = 3;
  function pcOutputGain() {
    return clamp(Number(state.audio.volume) || 0, 0, 1) * PC_OUTPUT_GAIN;
  }
  let audioTestToken = 0;
  let audioRefreshSeq = 0;
  let audioRefreshTimer = null;
  let audioBluetoothTried = new Set();
  let audioBluetoothPending = false;
  // Mémoire des périphériques : les deviceId changent parfois d'une session à
  // l'autre (autorisation micro « une seule fois », appareil rebranché…), on
  // conserve donc aussi les libellés pour retrouver le choix précédent.
  const audioMemory = window.AudioDeviceMemory;

  function audioPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(audioPrefsStorageKey()) || '{}');
      return p && typeof p === 'object' ? p : {};
    } catch (_) { return {}; }
  }

  function currentAudioPrefs(includeKnown = true) {
    const payload = {
      inputId: state.audio.inputId,
      outputId: state.audio.outputId,
      inputLabel: state.audio.inputLabel,
      outputLabel: state.audio.outputLabel,
      inputGain: state.audio.inputGain,
      volume: state.audio.volume,
      monitor: state.audio.monitor,
      micId: state.txAudio.micId,
      txId: state.txAudio.txId,
      micLabel: state.txAudio.micLabel,
      txLabel: state.txAudio.txLabel,
      inputChosen: state.audio.inputChosen,
      outputChosen: state.audio.outputChosen,
      micChosen: state.txAudio.micChosen,
      txChosen: state.txAudio.txChosen,
      txGain: state.txAudio.gain,
      txVolume: state.txAudio.volume,
      autoStart: state.audioAutoStart,
      consent: state.audioConsent,
      savedAt: Date.now(),
    };
    if (includeKnown) payload.known = state.audio.known;
    return payload;
  }

  let audioProfileSaveTimer = null;
  let audioProfileSavePending = null;

  function scheduleAudioProfileSave(profile) {
    if (state.auth.role !== 'owner') return;
    audioProfileSavePending = profile;
    if (audioProfileSaveTimer) clearTimeout(audioProfileSaveTimer);
    audioProfileSaveTimer = setTimeout(() => {
      const pending = audioProfileSavePending;
      audioProfileSaveTimer = null;
      audioProfileSavePending = null;
      if (!pending || state.auth.role !== 'owner') return;
      api('/api/audio/prefs', { profile: pending }).catch(() => {});
    }, 700);
  }

  function saveAudioPrefs() {
    try {
      localStorage.setItem(audioPrefsStorageKey(), JSON.stringify(currentAudioPrefs()));
    } catch (_) {}
    scheduleAudioProfileSave(currentAudioPrefs(false));
  }

  // Si le stockage du navigateur a été vidé (navigation privée, autre poste,
  // effacement des données du site), le propriétaire retrouve sa dernière
  // configuration audio depuis une copie de secours serveur.
  async function restoreAudioProfileIfNeeded() {
    if (state.auth.role !== 'owner') return;
    const local = audioPrefs();
    if (local && Object.keys(local).length) return;
    try {
      const res = await api('/api/audio/prefs');
      if (res?.profile && typeof res.profile === 'object') {
        localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(res.profile));
      }
    } catch (_) {}
  }

  // Derniers libellés de périphériques utilisés, enregistrés côté station :
  // le stockage du navigateur peut être vidé (navigation privée, effacement
  // des données à la fermeture…), ce qui faisait perdre la sortie audio.
  let audioLabelsPosted = '';

  function saveAudioLabels() {
    // Seul le propriétaire peut mémoriser les libellés audio du PC serveur.
    if (state.auth?.role !== 'owner') return;
    // Tant que la configuration de la station n'a pas été lue, on ne doit pas
    // écraser les libellés mémorisés côté serveur par une présélection locale.
    if (!state.audio.serverLabelsLoaded) return;
    const audio = {
      inputLabel: state.audio.inputLabel || '',
      outputLabel: state.audio.outputLabel || '',
      micLabel: state.txAudio.micLabel || '',
      txLabel: state.txAudio.txLabel || '',
    };
    const key = JSON.stringify(audio);
    if (key === audioLabelsPosted) return;
    audioLabelsPosted = key;
    api('/api/audio', { audio }).catch(() => {
      if (audioLabelsPosted === key) audioLabelsPosted = '';
    });
  }

  function applyServerAudioLabels() {
    const src = state.config?.audio || state.env?.config?.audio;
    if (!src || typeof src !== 'object') return;
    state.audio.serverLabelsLoaded = true;
    // Les libellés enregistrés côté station décrivent le CODEC USB du PC
    // serveur, pas le micro/haut-parleur du smartphone ou du PC distant.
    // Les appliquer à un client distant écraserait ses propres choix locaux.
    if (state.clientLocal === false || state.remoteAudio) return;
    const a = state.audio;
    const tx = state.txAudio;
    const text = (value) => (typeof value === 'string' ? value : '');
    let changed = false;
    const remember = (target, labelKey, idKey, chosenKey, value) => {
      if (!value) return;
      // Un choix explicite (utilisateur ou déjà appliqué depuis le serveur)
      // n'est jamais écrasé ; une simple présélection automatique, oui.
      if (target[chosenKey] === true) return;
      if (target[labelKey] !== value) {
        target[labelKey] = value;
        // L'identifiant local désignait un autre périphérique : c'est le
        // libellé de la station qui fait foi, on le résoudra à nouveau.
        target[idKey] = '';
        changed = true;
      }
      target[chosenKey] = true;
      changed = true;
    };
    remember(a, 'inputLabel', 'inputId', 'inputChosen', text(src.inputLabel));
    remember(a, 'outputLabel', 'outputId', 'outputChosen', text(src.outputLabel));
    remember(tx, 'micLabel', 'micId', 'micChosen', text(src.micLabel));
    remember(tx, 'txLabel', 'txId', 'txChosen', text(src.txLabel));
    if (!changed) return;
    // Les identifiants locaux ont pu disparaître avec le stockage navigateur :
    // on refait la résolution par libellé pour retrouver les périphériques.
    refreshAudioDevices();
  }

  async function activateSystemOutput(label) {
    const wanted = typeof label === 'string' ? label.trim() : '';
    if (!wanted) return;
    if (state.audio.systemOutputLabel === wanted) return;
    state.audio.systemOutputLabel = wanted;
    try {
      const res = await api('/api/audio/output', { label: wanted });
      if (res?.ok && res.unmuted) {
        toast('Sortie du PC activée (démutée) : ' + wanted, 'info', 3000);
      }
      if (res?.bluetooth?.changed) {
        const detail = res.bluetooth.results?.find((item) => item.changed)?.label || wanted;
        toast('Micro Bluetooth activé : ' + detail, 'info', 4000);
        // Le profil HFP recrée le nœud Bluetooth : on relit la liste pour
        // afficher le microphone et réappliquer la sortie si elle a changé.
        setTimeout(() => {
          refreshAudioDevices().then(() => {
            if (state.audio.active) applyOutputSink();
          }).catch(() => {});
        }, 350);
      }
    } catch (_) {
      // Le serveur local n'a pas pu démuter la sortie (pactl absent, autre OS…).
    }
  }

  function bluetoothOutputCandidates(inputs, outputs) {
    const inputLabels = new Set((Array.isArray(inputs) ? inputs : [])
      .map((device) => audioMemory.normalizeLabel(device?.label || '')).filter(Boolean));
    const candidates = [];
    const seen = new Set();
    for (const device of Array.isArray(outputs) ? outputs : []) {
      const label = typeof device?.label === 'string' ? device.label.trim() : '';
      const key = audioMemory.normalizeLabel(label);
      if (!key || seen.has(key) || inputLabels.has(key) || audioBluetoothTried.has(key)) continue;
      if (!/headset|casque|écouteur|ecouteur|bluetooth|airpods|earbud|inrico|\bb0[12]\b|b0[12]ptt|b02ptt|\bptt\b/i.test(label)) continue;
      seen.add(key);
      candidates.push(label);
      if (candidates.length >= 4) break;
    }
    return candidates;
  }

  async function prepareBluetoothInputs(inputs, outputs) {
    if (state.remoteAudio || state.clientLocal === false || audioBluetoothPending) return;
    const labels = bluetoothOutputCandidates(inputs, outputs);
    if (!labels.length) return;
    for (const label of labels) audioBluetoothTried.add(audioMemory.normalizeLabel(label));
    audioBluetoothPending = true;
    try {
      const res = await api('/api/audio/bluetooth', { labels });
      if (res?.changed) {
        const detail = res.results?.find((item) => item.changed)?.label || labels[0];
        toast('Micro Bluetooth activé : ' + detail, 'info', 4000);
        // Le nœud Bluetooth est recréé en HFP : relire la liste pour faire
        // apparaître le microphone (et le présélectionner), puis réappliquer
        // la sortie si elle a changé d'identifiant.
        setTimeout(() => {
          refreshAudioDevices().then(() => {
            if (state.audio.active) applyOutputSink();
          }).catch(() => {});
        }, 350);
      }
    } catch (_) {
      // Poste distant, pactl absent ou aucun casque Bluetooth : le bouton
      // manuel reste disponible pour réessayer à la demande.
    } finally {
      audioBluetoothPending = false;
    }
  }

  async function activateBluetoothMicrophone() {
    if (state.remoteAudio || state.clientLocal === false) return;
    const labels = [];
    const selected = $('#audioOutputDevice')?.selectedOptions?.[0]?.textContent?.trim();
    if (selected) labels.push(selected);
    for (const device of state.audio.devices?.outputs || []) {
      const label = typeof device?.label === 'string' ? device.label.trim() : '';
      if (label) labels.push(label);
    }
    const unique = [...new Set(labels)].slice(0, 8);
    try {
      const res = await api('/api/audio/bluetooth', { labels: unique, all: true });
      if (res?.changed) {
        const detail = res.results?.find((item) => item.changed)?.label || 'casque Bluetooth';
        toast('Micro Bluetooth activé : ' + detail, 'info', 4000);
        await new Promise((resolve) => setTimeout(resolve, 350));
        await refreshAudioDevices();
        if (state.audio.active) await applyOutputSink();
      } else if (res?.ok) {
        toast('Le micro Bluetooth est déjà disponible.', 'info', 3500);
      } else {
        toast('Aucun casque Bluetooth détecté.', 'warn', 5000);
      }
    } catch (err) {
      toast('Micro Bluetooth : ' + (err.message || ''), 'error', 5000);
    }
  }

  function armAudioResume() {
    if (state.audioResumeArmed) return;
    state.audioResumeArmed = true;
    const handler = async () => {
      document.removeEventListener('pointerdown', handler, true);
      document.removeEventListener('keydown', handler, true);
      state.audioResumeArmed = false;
      if (state.audio.active) await applyOutputSink();
      if (state.txAudio.active) await applyTxOutputSink();
      await playAudioSinks();
    };
    document.addEventListener('pointerdown', handler, true);
    document.addEventListener('keydown', handler, true);
    toast('Lecture audio bloquée par le navigateur : cliquez n’importe où ou appuyez sur une touche pour l’activer.', 'warn', 7000);
  }

  async function playAudioSinks() {
    for (const sel of ['#audioSink', '#audioTxSink']) {
      const sink = $(sel);
      if (!sink || !sink.srcObject) continue;
      try { await sink.play(); } catch (err) { armAudioResume(); }
    }
  }

  async function permissionState(name) {
    try {
      if (!navigator.permissions?.query) return 'unknown';
      const p = await navigator.permissions.query({ name });
      return p.state;
    } catch (_) {
      return 'unknown';
    }
  }

  function updateHeadlessAudioWarning() {
    const el = $('#headlessAudioWarning');
    if (!el) return;
    if (state.remoteAudio) {
      el.hidden = true;
      return;
    }
    const host = String(location.hostname || '').toLowerCase();
    const local = host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
    const secure = window.isSecureContext === true || local;
    const available = !!(navigator.mediaDevices?.getUserMedia);
    const show = !secure || !available;
    el.hidden = !show;
    const text = $('#headlessAudioWarningText');
    if (show && text) {
      text.innerHTML = `Ouvrez <code>http://127.0.0.1:${location.port || 80}/</code> sur le PC relié au poste : les navigateurs interdisent le micro et le choix des périphériques audio sur une adresse IP non HTTPS.`;
    }
  }

  function applyRemoteAudioMode() {
    const remote = state.clientLocal === false;
    state.remoteAudio = remote;
    document.body.classList.toggle('remote-control', remote);
    const bluetoothButton = $('#audioBluetoothMic');
    if (bluetoothButton) bluetoothButton.hidden = remote;
    updateHeadlessAudioWarning();
    if (remote) refreshAudioDevices();
  }

  function grantAudioConsent() {
    if (state.audioConsent) return;
    state.audioConsent = true;
    saveAudioPrefs();
    hideAudioConsent();
  }

  function hideAudioConsent() {
    const el = $('#audioConsentBanner');
    if (el) el.hidden = true;
  }

  function showAudioConsent(kind = 'consent') {
    const el = $('#audioConsentBanner');
    const text = $('#audioConsentText');
    const btn = $('#audioConsentBtn');
    if (!el || !text || !btn) return;
    const host = location.host || 'ce site';
    if (kind === 'denied') {
      text.textContent = `Micro/audio refusé par le navigateur. Autorisez ${host} dans les paramètres du site, puis cliquez ici.`;
      btn.textContent = 'RÉESSAYER';
    } else if (kind === 'prompt') {
      text.textContent = `Le navigateur n'a pas mémorisé l'autorisation microphone pour ${host}. Cliquez pour réactiver l'audio et le micro.`;
      btn.textContent = 'ACTIVER L’AUDIO';
    } else if (kind === 'speaker') {
      text.textContent = `Le navigateur demande l'autorisation de choisir le casque/haut-parleur pour ${host}. Cliquez pour autoriser.`;
      btn.textContent = 'AUTORISER LE SON';
    } else if (kind === 'speaker-denied') {
      text.textContent = `Sortie audio refusée par le navigateur pour ${host}. Autorisez le son et la sélection du haut-parleur dans les paramètres du site.`;
      btn.textContent = 'RÉESSAYER';
    } else {
      text.textContent = `Autoriser l'audio et le micro pour ${host} (une seule fois).`;
      btn.textContent = 'ACTIVER L’AUDIO';
    }
    el.hidden = false;
    try { btn.focus({ preventScroll: true }); } catch (_) {}
  }

  async function activateAudioFromConsent() {
    hideAudioConsent();
    await enableAudio();
    if (!isGuest() && !state.audioPermissionDenied) await enableTxAudio();
  }

  async function autoStartAudio() {
    if (state.audioAutoStarted) return;
    if (!state.startupComplete) return;
    state.audioAutoStarted = true;
    if (!state.audioAutoStart) { hideAudioConsent(); return; }
    if (!navigator.mediaDevices?.getUserMedia) return;
    if (state.audioPermissionDenied) { showAudioConsent('denied'); return; }
    // Décision déjà exprimée ? Alors on ne redemande pas via getUserMedia
    // si le navigateur n'a pas conservé sa propre autorisation.
    if (!state.audioConsent) { showAudioConsent('consent'); return; }
    // Le consentement applicatif suffit. On ne bloque plus le démarrage
    // sur l'état « prompt » de Chrome : getUserMedia déclenche simplement
    // la demande native une fois, puis le navigateur mémorise le choix.
    const mic = await permissionState('microphone');
    if (mic === 'denied') { showAudioConsent('denied'); return; }
    await enableAudio({ auto: true });
    if (state.audioPermissionDenied) { showAudioConsent('denied'); return; }
    if (!isGuest()) await enableTxAudio({ auto: true });
  }

  function bindAudio() {
    loadBeepRogerProfile();
    $('#beepRogerBtn')?.addEventListener('click', cycleBeepRogerProfile);
    updateBeepRogerUi();
    loadVoiceProfile();
    $('#voiceProfileBtn')?.addEventListener('click', cycleVoiceProfile);
    updateVoiceProfileUi();
    const prefs = audioPrefs();
    const a = state.audio;
    a.inputId = typeof prefs.inputId === 'string' ? prefs.inputId : '';
    a.outputId = typeof prefs.outputId === 'string' ? prefs.outputId : '';
    a.inputLabel = typeof prefs.inputLabel === 'string' ? prefs.inputLabel : '';
    a.outputLabel = typeof prefs.outputLabel === 'string' ? prefs.outputLabel : '';
    a.inputGain = Number.isFinite(Number(prefs.inputGain)) ? clamp(Number(prefs.inputGain), 0, 2) : 1;
    a.volume = Number.isFinite(Number(prefs.volume)) ? clamp(Number(prefs.volume), 0, 1) : 0.7;
    a.monitor = prefs.monitor !== false;
    const chosen = (value, id) => (typeof value === 'boolean' ? value : !!id);
    a.inputChosen = chosen(prefs.inputChosen, a.inputId);
    a.outputChosen = chosen(prefs.outputChosen, a.outputId);
    const remembered = prefs.known && typeof prefs.known === 'object' ? prefs.known : {};
    a.known = {
      inputs: audioMemory ? audioMemory.sanitizeRemembered(remembered.inputs) : [],
      outputs: audioMemory ? audioMemory.sanitizeRemembered(remembered.outputs) : [],
    };

    state.audioAutoStart = prefs.autoStart !== false;
    // Consentement déjà donné si l'utilisateur avait des réglages audio
    // enregistrés (migration depuis les versions précédentes).
    state.audioConsent = prefs.consent === true || !!(prefs.inputId || prefs.outputId);
    $('#audioConsentBtn')?.addEventListener('click', activateAudioFromConsent);
    $('#audioConsentClose')?.addEventListener('click', hideAudioConsent);
    const auto = $('#audioAutoStart');
    if (auto) auto.checked = state.audioAutoStart;
    $('#audioAutoStart')?.addEventListener('change', (e) => {
      state.audioAutoStart = e.target.checked;
      saveAudioPrefs();
      if (e.target.checked) {
        state.audioAutoStarted = false;
        state.audioPermissionDenied = false;
        autoStartAudio();
      } else {
        hideAudioConsent();
      }
    });

    const tx = state.txAudio;
    tx.micId = typeof prefs.micId === 'string' ? prefs.micId : '';
    tx.txId = typeof prefs.txId === 'string' ? prefs.txId : '';
    tx.micLabel = typeof prefs.micLabel === 'string' ? prefs.micLabel : '';
    tx.txLabel = typeof prefs.txLabel === 'string' ? prefs.txLabel : '';
    tx.micChosen = typeof prefs.micChosen === 'boolean' ? prefs.micChosen : !!tx.micId;
    tx.txChosen = typeof prefs.txChosen === 'boolean' ? prefs.txChosen : !!tx.txId;
    tx.gain = Number.isFinite(Number(prefs.txGain)) ? clamp(Number(prefs.txGain), 0, 2) : 1;
    tx.volume = Number.isFinite(Number(prefs.txVolume)) ? clamp(Number(prefs.txVolume), 0, 1) : 0.8;
    const txGain = $('#audioTxGain');
    if (txGain) { txGain.value = tx.gain; txGain.style.setProperty('--p', (tx.gain / 2) * 100 + '%'); }
    setText('audioTxGainOut', Math.round(tx.gain * 100) + ' %');
    const txVol = $('#audioTxVolume');
    if (txVol) { txVol.value = tx.volume; txVol.style.setProperty('--p', tx.volume * 100 + '%'); }
    setText('audioTxVolumeOut', Math.round(tx.volume * 100) + ' %');

    const gain = $('#audioInputGain');
    if (gain) { gain.value = a.inputGain; gain.style.setProperty('--p', (a.inputGain / 2) * 100 + '%'); }
    setText('audioInputGainOut', Math.round(a.inputGain * 100) + ' %');
    const vol = $('#audioOutputVolume');
    if (vol) { vol.value = a.volume; vol.style.setProperty('--p', a.volume * 100 + '%'); }
    setText('audioOutputVolumeOut', Math.round(a.volume * 100) + ' %');
    const mon = $('#audioMonitor');
    if (mon) mon.checked = a.monitor;

    renderPcVolume();
    $('#audioRefresh')?.addEventListener('click', () => {
      audioBluetoothTried.clear();
      refreshAudioDevices();
    });
    $('#audioBluetoothMic')?.addEventListener('click', activateBluetoothMicrophone);
    $('#audioGoTx')?.addEventListener('click', () => {
      $('#audioTxCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('#audioEnable')?.addEventListener('click', () => enableAudio());
    $('#audioDisable')?.addEventListener('click', () => disableAudio(false));
    $('#audioTest')?.addEventListener('click', testAudioOutput);

    $('#audioMonitor')?.addEventListener('change', (e) => {
      state.audio.monitor = e.target.checked;
      applyAudioGains();
      saveAudioPrefs();
    });

    gain?.addEventListener('input', () => {
      state.audio.inputGain = clamp(Number(gain.value), 0, 2);
      setText('audioInputGainOut', Math.round(state.audio.inputGain * 100) + ' %');
      gain.style.setProperty('--p', (state.audio.inputGain / 2) * 100 + '%');
      applyAudioGains();
      saveAudioPrefs();
    });

    vol?.addEventListener('input', () => {
      state.audio.volume = clamp(Number(vol.value), 0, 1);
      setText('audioOutputVolumeOut', Math.round(state.audio.volume * 100) + ' %');
      vol.style.setProperty('--p', state.audio.volume * 100 + '%');
      renderPcVolume();
      applyAudioGains();
      saveAudioPrefs();
    });

    $('#audioInputDevice')?.addEventListener('change', async (e) => {
      state.audio.inputId = e.target.value;
      state.audio.inputLabel = e.target.value ? (e.target.selectedOptions?.[0]?.textContent?.trim() || '') : '';
      state.audio.inputChosen = true;
      saveAudioPrefs();
      saveAudioLabels();
      if (state.audio.active) {
        toast('Changement d’entrée audio…', 'info', 1200);
        await enableAudio();
      }
    });

    $('#audioOutputDevice')?.addEventListener('change', (e) => {
      state.audio.outputId = e.target.value;
      state.audio.outputLabel = e.target.value ? (e.target.selectedOptions?.[0]?.textContent?.trim() || '') : '';
      state.audio.outputChosen = true;
      saveAudioPrefs();
      saveAudioLabels();
      if (state.audio.active) applyOutputSink();
      activateSystemOutput(state.audio.outputLabel);
    });

    $('#audioTxEnable')?.addEventListener('click', () => enableTxAudio());
    $('#audioTxDisable')?.addEventListener('click', () => disableTxAudio(false));
    const txPtt = $('#audioTxPtt');
    if (txPtt) {
      const down = (e) => { e.preventDefault(); setPtt(true); };
      const up = (e) => { e.preventDefault(); setPtt(false); };
      txPtt.addEventListener('pointerdown', (e) => {
        try { txPtt.setPointerCapture(e.pointerId); } catch (_) {}
        down(e);
      });
      txPtt.addEventListener('pointerup', up);
      txPtt.addEventListener('pointercancel', up);
      txPtt.addEventListener('pointerleave', (e) => { if (state.pttDown) up(e); });
    }
    $('#audioMicDevice')?.addEventListener('change', async (e) => {
      state.txAudio.micId = e.target.value;
      state.txAudio.micLabel = e.target.value ? (e.target.selectedOptions?.[0]?.textContent?.trim() || '') : '';
      state.txAudio.micChosen = true;
      saveAudioPrefs();
      saveAudioLabels();
      if (state.txAudio.active) { toast('Changement de micro TX…', 'info', 1200); await enableTxAudio(); }
    });
    $('#audioTxDevice')?.addEventListener('change', (e) => {
      state.txAudio.txId = e.target.value;
      state.txAudio.txLabel = e.target.value ? (e.target.selectedOptions?.[0]?.textContent?.trim() || '') : '';
      state.txAudio.txChosen = true;
      saveAudioPrefs();
      saveAudioLabels();
      if (state.txAudio.active) applyTxOutputSink();
    });
    $('#audioTxGain')?.addEventListener('input', () => {
      state.txAudio.gain = clamp(Number($('#audioTxGain').value), 0, 2);
      setText('audioTxGainOut', Math.round(state.txAudio.gain * 100) + ' %');
      $('#audioTxGain').style.setProperty('--p', (state.txAudio.gain / 2) * 100 + '%');
      applyTxGains(); saveAudioPrefs();
    });
    $('#audioTxVolume')?.addEventListener('input', () => {
      state.txAudio.volume = clamp(Number($('#audioTxVolume').value), 0, 1);
      setText('audioTxVolumeOut', Math.round(state.txAudio.volume * 100) + ' %');
      $('#audioTxVolume').style.setProperty('--p', state.txAudio.volume * 100 + '%');
      applyTxGains(); saveAudioPrefs();
    });

    if (navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        audioBluetoothTried.clear();
        if (audioRefreshTimer) clearTimeout(audioRefreshTimer);
        audioRefreshTimer = setTimeout(() => {
          audioRefreshTimer = null;
          refreshAudioDevices();
        }, 150);
      });
    }
    refreshAudioDevices();
  }

  function rememberedDevices(list) {
    return (Array.isArray(list) ? list : [])
      .filter((entry) => entry && entry.id)
      .map((entry) => ({ deviceId: entry.id, label: entry.label || '' }));
  }

  function fillAudioSelect(sel, devices, selectedId, prefix, rememberLabel = '', allowRemembered = true, allowDefault = true) {
    if (!sel) return { id: '', label: '' };
    const rows = [];
    const seen = new Set();
    let match = null;
    (Array.isArray(devices) ? devices : []).forEach((d, i) => {
      if (!d) return;
      const id = typeof d.deviceId === 'string' ? d.deviceId : '';
      // Sans autorisation, le navigateur renvoie des entrées sans identifiant
      // ni libellé : elles ne sont pas sélectionnables.
      if (!id) return;
      const raw = typeof d.label === 'string' ? d.label.trim() : '';
      const label = raw || prefix + ' ' + (i + 1);
      if (seen.has(id)) return;
      seen.add(id);
      rows.push(`<option value="${esc(id)}">${esc(label)}</option>`);
      if (id === selectedId) match = { id, label };
    });
    if (selectedId && !match && allowRemembered) {
      // Le périphérique choisi n'est pas visible (autorisation oubliée,
      // appareil débranché…) : on le garde en mémoire au lieu de revenir à
      // « par défaut » à chaque relance.
      const label = rememberLabel || 'périphérique mémorisé';
      rows.unshift(`<option value="${esc(selectedId)}">${esc(label)}</option>`);
      match = { id: selectedId, label };
    }
    sel.innerHTML = (allowDefault ? '<option value="">— ' + prefix + ' par défaut —</option>' : '') + rows.join('');
    sel.value = match ? match.id : '';
    return match || { id: '', label: '' };
  }

  async function refreshAudioDevices() {
    const refreshSeq = ++audioRefreshSeq;
    if (audioRefreshTimer) { clearTimeout(audioRefreshTimer); audioRefreshTimer = null; }
    updateHeadlessAudioWarning();
    if (!navigator.mediaDevices?.enumerateDevices) {
      toast('API média indisponible dans ce navigateur.', 'error');
      return;
    }
    if (!audioMemory) {
      toast('Mémoire des périphériques audio indisponible (audio-devices.js non chargé).', 'error', 5000);
      return;
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      // Un rafraîchissement plus récent a pris le relais (devicechange,
      // autorisation, changement utilisateur) : ne pas réappliquer l'ancien.
      if (refreshSeq !== audioRefreshSeq) return;
      const realInputs = all.filter((d) => d.kind === 'audioinput');
      const realOutputs = all.filter((d) => d.kind === 'audiooutput');

      // Sans autorisation micro, le navigateur masque libellés ET
      // identifiants : on affiche la liste mémorisée de la dernière session
      // au lieu d'une liste d'entrées anonymes ou du seul « par défaut ».
      const visible = audioMemory.hasLabels(realInputs) || audioMemory.hasLabels(realOutputs);
      if (visible) {
        state.audio.labelsReady = true;
        state.audio.known = {
          inputs: audioMemory.remember(realInputs),
          outputs: audioMemory.remember(realOutputs),
        };
      }
      const inputs = visible ? realInputs : rememberedDevices(state.audio.known.inputs);
      const outputs = visible ? realOutputs : rememberedDevices(state.audio.known.outputs);
      state.audio.devices = { inputs: realInputs, outputs: realOutputs };

      // Filtrage générique par capacité du navigateur :
      // - entrées : kind === audioinput ;
      // - sorties : kind === audiooutput.
      // Les périphériques duplex fournissent généralement une entrée et une
      // sortie distinctes dans enumerateDevices() et apparaissent donc dans
      // les deux listes avec leur deviceId propre.
      const inputIds = new Set(inputs.map((d) => d.deviceId).filter(Boolean));
      const outputIds = new Set(outputs.map((d) => d.deviceId).filter(Boolean));
      // Entrée de réception et sortie TX : liées exclusivement au CODEC USB
      // du transceiver, pas aux autres entrées/sorties du PC.
      const radioInputRe = /pcm290\d|usb audio|codec|uac|radio/i;
      const digitalInputRe = /iec958|spdif|\bdigital\b|monitor/i;
      const monitorInputRe = /monitor|loopback/i;
      const monitorOutputRe = /monitor|loopback/i;
      let radioInputs = inputs.filter((d) => radioInputRe.test(d.label || '')
        && !digitalInputRe.test(d.label || ''));
      let txOutputs = outputs.filter((d) => radioInputRe.test(d.label || ''));
      if (state.remoteAudio) {
        radioInputs = [{ deviceId: '__server_rx__', label: 'Flux audio serveur' }];
        txOutputs = [{ deviceId: '__server_tx__', label: 'CODEC USB du serveur' }];
      } else {
        if (digitalInputRe.test(state.audio.inputLabel || '')) {
          state.audio.inputId = ''; state.audio.inputLabel = ''; state.audio.inputChosen = false;
        }
        if (visible && !radioInputs.length && !state.audio.inputWarningAt) {
          state.audio.inputWarningAt = Date.now();
          toast('Entrée RX codec USB analogique introuvable. Vérifiez le profil PCM2901 : sortie IEC958 + entrée analogique.', 'error', 7000);
        }
      }
      const radioInputIds = new Set(radioInputs.map((d) => d.deviceId).filter(Boolean));
      const txOutputIds = new Set(txOutputs.map((d) => d.deviceId).filter(Boolean));
      // Listes générales : tout sauf le CODEC de liaison radio. Les sources
      // « Monitor » de PulseAudio et les boucles de retour ne sont pas des
      // microphones et ne doivent jamais être proposées ni sélectionnées.
      const generalInputs = inputs.filter((d) => !radioInputRe.test(d.label || '')
        && !monitorInputRe.test(d.label || ''));
      const generalOutputs = outputs.filter((d) => !radioInputRe.test(d.label || ''));
      const generalInputIds = new Set(generalInputs.map((d) => d.deviceId).filter(Boolean));
      const generalOutputIds = new Set(generalOutputs.map((d) => d.deviceId).filter(Boolean));
      const monitorInputIds = new Set(inputs.filter((d) => monitorInputRe.test(d.label || ''))
        .map((d) => d.deviceId).filter(Boolean));
      if ((state.txAudio.micId && monitorInputIds.has(state.txAudio.micId))
          || monitorInputRe.test(state.txAudio.micLabel || '')) {
        state.txAudio.micId = '';
        state.txAudio.micLabel = '';
        state.txAudio.micChosen = false;
      }
      // Les deviceId changent sur certains navigateurs (surtout mobile ou
      // après une autorisation temporaire). On efface uniquement l'identifiant
      // devenu invalide : le libellé et le choix explicite restent en mémoire
      // pour être résolus par nom juste après.
      if (state.audio.inputId && !radioInputIds.has(state.audio.inputId)) {
        state.audio.inputId = '';
      }
      if (state.audio.outputId && !generalOutputIds.has(state.audio.outputId)) {
        state.audio.outputId = '';
      }
      if (state.txAudio.micId && !generalInputIds.has(state.txAudio.micId)) {
        state.txAudio.micId = '';
      }
      if (state.txAudio.txId && !txOutputIds.has(state.txAudio.txId)) {
        state.txAudio.txId = '';
      }

      // Retrouve les choix de la session précédente : identifiant exact, puis
      // libellé (les deviceId peuvent changer d'une session à l'autre).
      const resolve = (devices, id, label) => audioMemory.findDevice(devices, { id, label });
      const foundInput = resolve(radioInputs, state.audio.inputId, state.audio.inputLabel);
      if (foundInput) {
        state.audio.inputId = foundInput.deviceId || '';
        state.audio.inputLabel = foundInput.label || state.audio.inputLabel;
      }
      const foundOutput = resolve(generalOutputs, state.audio.outputId, state.audio.outputLabel);
      if (foundOutput) {
        state.audio.outputId = foundOutput.deviceId || '';
        state.audio.outputLabel = foundOutput.label || state.audio.outputLabel;
      }
      const foundMic = resolve(generalInputs, state.txAudio.micId, state.txAudio.micLabel);
      if (foundMic) {
        state.txAudio.micId = foundMic.deviceId || '';
        state.txAudio.micLabel = foundMic.label || state.txAudio.micLabel;
      } else if (visible && state.txAudio.micChosen && state.txAudio.micLabel) {
        // Le micro mémorisé a disparu : on autorise à nouveau la présélection
        // d'un vrai micro plutôt que de rester sans choix (ou sur un monitor).
        state.txAudio.micId = '';
        state.txAudio.micLabel = '';
        state.txAudio.micChosen = false;
      }
      const foundTx = resolve(txOutputs, state.txAudio.txId, state.txAudio.txLabel);
      if (foundTx) {
        state.txAudio.txId = foundTx.deviceId || '';
        state.txAudio.txLabel = foundTx.label || state.txAudio.txLabel;
      }

      // Pré-sélection automatique du CODEC USB en entrée, uniquement quand
      // l'utilisateur n'a jamais exprimé de choix (y compris « par défaut »).
      if (visible && !state.audio.inputChosen && !state.audio.inputId) {
        const codecDevice = radioInputs.find((d) => radioInputRe.test(d.label || ''));
        if (codecDevice) {
          state.audio.inputId = codecDevice.deviceId;
          state.audio.inputLabel = codecDevice.label || '';
        }
      }

      // Micro TX : préférer un vrai micro PC, jamais le CODEC USB.
      // On ne prend pas le premier périphérique venu (les sources « Monitor »
      // de PulseAudio ne sont pas des micros).
      // En portrait, Chrome Android expose parfois le haut-parleur comme
      // entrée « Speakerphone ». La sélectionner dans Microphone (PC) est ce
      // qui fait sortir l'audio par le haut-parleur du téléphone.
      // L'automatisme ne s'applique qu'en l'absence de choix explicite. Un
      // casque détecté ou tout autre micro choisi par l'opérateur est respecté.
      if (visible && !state.txAudio.micChosen) {
        const currentMic = generalInputs.find((d) =>
          (state.txAudio.micId && d.deviceId === state.txAudio.micId)
          || (state.txAudio.micLabel && d.label === state.txAudio.micLabel));
        const currentMicLabel = currentMic?.label || state.txAudio.micLabel || '';
        const headsetMic = /headset|casque|écouteur|ecouteur|bluetooth|airpods|earbud/i.test(currentMicLabel);
        // Un casque Bluetooth exposé en sortie sur un smartphone peut fournir
        // le micro via le canal SCO alors que Chrome ne le liste pas. Ne pas
        // forcer « Speakerphone » dans ce cas : le micro système par défaut
        // laisse Android router la capture vers le casque.
        const bluetoothOutput = generalOutputs.some((d) =>
          /bluetooth|inrico|\bb0[12]\b|b0[12]ptt|b02ptt|\bptt\b/i.test(d.label || ''));
        if (bluetoothOutput && /speakerphone|haut-parleur|\bspeaker\b/i.test(currentMicLabel)) {
          state.txAudio.micId = '';
          state.txAudio.micLabel = '';
        }
        const speakerphone = settingsPortrait() && !bluetoothOutput
          ? generalInputs.find((d) => /speakerphone|haut-parleur|\bspeaker\b/i.test(d.label || ''))
          : null;
        if (!headsetMic) {
          if (speakerphone) {
            state.txAudio.micId = speakerphone.deviceId;
            state.txAudio.micLabel = speakerphone.label || '';
          } else if (!state.txAudio.micId) {
            const pcMic = generalInputs.find((d) =>
              /micro|mic\b|headset/i.test(d.label || '') && !/family\s*17h|family\s*19h/i.test(d.label || ''))
              || generalInputs.find((d) => !/default|communications/i.test(d.label || '')
                && !(bluetoothOutput && /speakerphone|haut-parleur|\bspeaker\b/i.test(d.label || '')));
            if (pcMic) {
              state.txAudio.micId = pcMic.deviceId;
              state.txAudio.micLabel = pcMic.label || '';
            }
          }
        }
        // Un micro Bluetooth (INRICO B01, B02PTT, casque HFP) vient d'être
        // exposé par le profil téléphonie : le préférer, en priorité celui
        // qui porte le même nom que la sortie d'écoute sélectionnée.
        if (!headsetMic) {
          const pairedMic = state.audio.outputLabel
            ? generalInputs.find((d) => audioMemory.normalizeLabel(d.label || '')
              === audioMemory.normalizeLabel(state.audio.outputLabel))
            : null;
          const bluetoothMic = generalInputs.find((d) =>
            /bluetooth|inrico|\bb0[12]\b|b0[12]ptt|b02ptt|\bptt\b|hfp|hsp|mains-libres/i.test(d.label || ''));
          const namedMic = pairedMic || bluetoothMic;
          if (namedMic) {
            state.txAudio.micId = namedMic.deviceId;
            state.txAudio.micLabel = namedMic.label || '';
          }
        }
      }
      // Sortie TX : le CODEC USB en priorité, jamais le casque par défaut.
      if (visible && !state.txAudio.txChosen && !state.txAudio.txId) {
        const codec = txOutputs.find((d) => radioInputRe.test(d.label || ''));
        if (codec) {
          state.txAudio.txId = codec.deviceId;
          state.txAudio.txLabel = codec.label || '';
        }
      }

      // Sortie d'écoute : sans choix mémorisé, ne pas laisser le navigateur
      // sur la sortie par défaut du système, qui est souvent le CODEC USB
      // (audio renvoyé vers la radio, inaudible dans le casque du PC).
      if (visible && !state.audio.outputChosen && !state.audio.outputId) {
        const notCodec = (d) => !/usb audio|codec|uac|pcm2901/i.test(d.label || '')
          && !monitorOutputRe.test(d.label || '');
        const pcOut = generalOutputs.find((d) => notCodec(d) && /casque|headset|écouteur|speaker|haut-parleur|bluetooth|inrico|\bb0[12]\b|b0[12]ptt|b02ptt|\bptt\b/i.test(d.label || ''))
          || generalOutputs.find((d) => notCodec(d) && /analog|analogue|family|pci|hdmi|displayport/i.test(d.label || ''));
        if (pcOut) {
          state.audio.outputId = pcOut.deviceId;
          state.audio.outputLabel = pcOut.label || '';
          // Pas de marquage « choisi » : un libellé enregistré côté station
          // reste prioritaire dès qu'il est connu.
          if (state.audio.serverLabelsLoaded) {
            toast('Sortie audio : ' + (pcOut.label || 'périphérique du PC'), 'info', 3500);
          }
        }
      }

      const inSel = $('#audioInputDevice');
      const outSel = $('#audioOutputDevice');
      const micSel = $('#audioMicDevice');
      const txSel = $('#audioTxDevice');
      const chosenInput = fillAudioSelect(inSel, radioInputs, state.audio.inputId, 'entrée', state.audio.inputLabel, false, false);
      const chosenOutput = fillAudioSelect(outSel, generalOutputs, state.audio.outputId, 'sortie', state.audio.outputLabel, false, false);
      const chosenMic = fillAudioSelect(micSel, generalInputs, state.txAudio.micId, 'micro', state.txAudio.micLabel, false, false);
      const chosenTx = fillAudioSelect(txSel, txOutputs, state.txAudio.txId, 'sortie TX', state.txAudio.txLabel, false, false);
      state.audio.inputId = chosenInput.id;
      state.audio.inputLabel = chosenInput.label || state.audio.inputLabel;
      state.audio.outputId = chosenOutput.id;
      state.audio.outputLabel = chosenOutput.label || state.audio.outputLabel;
      state.txAudio.micId = chosenMic.id;
      state.txAudio.micLabel = chosenMic.label || state.txAudio.micLabel;
      state.txAudio.txId = chosenTx.id;
      state.txAudio.txLabel = chosenTx.label || state.txAudio.txLabel;

      // Les identifiants viennent peut-être de changer : on les réenregistre
      // avec les libellés, seulement quand la liste réelle est disponible.
      if (visible) {
        saveAudioPrefs();
        // Mémorise aussi les libellés côté station (stockage navigateur
        // volatile) pour retrouver la sortie audio à la prochaine session.
        if (!state.remoteAudio) saveAudioLabels();
        // Un casque Bluetooth visible en sortie mais sans micro : basculer
        // sa carte en HFP pour faire apparaître le microphone.
        prepareBluetoothInputs(generalInputs, generalOutputs);
      }

      if (!visible) {
        const current = $('#audioState')?.textContent || '';
        if (!/REFUS|ERREUR/.test(current)) {
          const count = state.audio.known.inputs.length + state.audio.known.outputs.length;
          setText('audioState', count
            ? 'PÉRIPHÉRIQUES MÉMORISÉS · AUTORISEZ L’AUDIO'
            : 'AUTORISEZ L’AUDIO POUR AFFICHER LES PÉRIPHÉRIQUES');
        }
      } else if (!state.audio.active && !state.txAudio.active) {
        setText('audioState', `${inputs.length} entrée(s) · ${outputs.length} sortie(s)`);
      } else {
        setText('audioState', 'ACTIF');
      }
      if (visible && !realInputs.length) {
        toast('Aucune entrée audio détectée. Branchez le CODEC USB et autorisez le micro.', 'warn', 5000);
      }
    } catch (err) {
      toast('Périphériques audio : ' + err.message, 'error');
    }
  }

  // ----------------------------------------------------------- audio distant
  function remoteAudioUrl() {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${scheme}://${location.host}/ws/audio?tab=${encodeURIComponent(authTabId())}`;
  }

  function closeRemoteAudioSocket() {
    const ws = state.remoteAudioSocket;
    state.remoteAudioSocket = null;
    state.remoteAudioNext = 0;
    if (ws) {
      ws.onclose = null;
      ws.onerror = null;
      try { ws.close(); } catch (_) {}
    }
  }

  function ensureRemoteAudioSocket() {
    const current = state.remoteAudioSocket;
    if (current && (current.readyState === WebSocket.OPEN || current.readyState === WebSocket.CONNECTING)) return current;
    let ws;
    try { ws = new WebSocket(remoteAudioUrl()); } catch (err) {
      toast('Pont audio distant : ' + err.message, 'error', 5000);
      return null;
    }
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (event) => {
      if (typeof event.data === 'string') return;
      playRemotePcm(event.data);
    };
    ws.onerror = () => toast('Pont audio distant indisponible. Vérifiez parec/pacat et le CODEC sur le serveur.', 'error', 6000);
    ws.onclose = () => { if (state.remoteAudioSocket === ws) state.remoteAudioSocket = null; };
    state.remoteAudioSocket = ws;
    return ws;
  }

  function playRemotePcm(data) {
    const a = state.audio;
    if (!state.remoteAudio || !a.active || !a.ctx || !state.remoteAudioDest) return;
    if (!data || data.byteLength < 4) return;
    const count = Math.floor(data.byteLength / 2);
    const view = new DataView(data);
    const buffer = a.ctx.createBuffer(1, count, 48000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) channel[i] = view.getInt16(i * 2, true) / 32768;
    const src = a.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(state.remoteAudioDest);
    const now = a.ctx.currentTime;
    let when = Math.max(now + 0.08, state.remoteAudioNext || 0);
    if (when > now + 0.45) when = now + 0.08; // resynchronise après une rafale
    src.start(when);
    state.remoteAudioNext = when + buffer.duration;
  }

  function attachNodeToRemoteBridge(node, ctx) {
    ensureRemoteAudioSocket();
    const processor = ctx.createScriptProcessor(1024, 1, 1);
    const zero = ctx.createGain();
    zero.gain.value = 0;
    node.connect(processor);
    processor.connect(zero);
    zero.connect(ctx.destination);
    processor.onaudioprocess = (event) => {
      const ws = state.remoteAudioSocket;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const input = event.inputBuffer.getChannelData(0);
      const ratio = (ctx.sampleRate || 48000) / 48000;
      const count = Math.max(1, Math.round(input.length / ratio));
      const pcm = new Int16Array(count);
      for (let i = 0; i < count; i++) {
        const p = i * ratio;
        const j = Math.floor(p);
        const f = p - j;
        const v = (input[j] || 0) * (1 - f) + (input[Math.min(input.length - 1, j + 1)] || 0) * f;
        const c = Math.max(-1, Math.min(1, v));
        pcm[i] = c < 0 ? c * 0x8000 : c * 0x7fff;
      }
      try { ws.send(pcm.buffer); } catch (_) {}
    };
    return { processor, zero };
  }

  function attachStreamToRemoteBridge(stream, ctx) {
    const source = ctx.createMediaStreamSource(stream);
    return attachNodeToRemoteBridge(source, ctx);
  }

  async function enableRemoteRx(options = {}) {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Audio distant : le navigateur doit être en HTTPS.', 'error', 5000);
      return;
    }
    if (!(await ensureAudioLabels())) return;
    await refreshAudioDevices();
    disableAudio(true);
    const Ctx = window.AudioContext || window.webkitAudioContext;
    let ctx;
    try { ctx = new Ctx({ sampleRate: 48000 }); } catch (_) { ctx = new Ctx(); }
    await ctx.resume();
    const dest = ctx.createMediaStreamDestination();
    const source = ctx.createMediaStreamSource(dest.stream);
    const inputGainNode = ctx.createGain();
    inputGainNode.gain.value = state.audio.inputGain;
    const inputAnalyser = ctx.createAnalyser();
    inputAnalyser.fftSize = 2048;
    inputAnalyser.smoothingTimeConstant = 0.72;
    const outputGainNode = ctx.createGain();
    outputGainNode.gain.value = state.audio.monitor ? pcOutputGain() : 0;
    const outputAnalyser = ctx.createAnalyser();
    outputAnalyser.fftSize = 512;
    const mediaDest = ctx.createMediaStreamDestination();
    source.connect(inputGainNode);
    inputGainNode.connect(inputAnalyser);
    inputAnalyser.connect(outputGainNode);
    outputGainNode.connect(outputAnalyser);
    outputAnalyser.connect(mediaDest);
    const sink = $('#audioSink');
    if (sink) {
      sink.srcObject = mediaDest.stream;
      sink.muted = false;
      sink.volume = 1;
    }
    state.remoteAudioDest = dest;
    state.audio = {
      ...state.audio,
      active: true, ctx, stream: dest.stream, source,
      inputGainNode, inputAnalyser, outputGainNode, outputAnalyser, mediaDest, sink,
      inputId: '__server_rx__', inputLabel: 'Flux audio serveur',
      inputLevel: 0, outputLevel: 0, level: 0, peak: 0,
    };
    applyAudioGains();
    try { await attachCwTap(ctx, inputGainNode); } catch (_) {}
    ensureCwDecoder();
    ensureRttyDecoder();
    ensureSstvDecoder();
    await applyOutputSink(true);
    if (state.audio.outputLabel) activateSystemOutput(state.audio.outputLabel);
    if (sink) { try { await sink.play(); } catch (_) { armAudioResume(); } }
    ensureRemoteAudioSocket();
    setText('audioState', 'ACTIF · PONT SERVEUR');
    updateAudioBadge();
    const outLabel = $('#audioOutputDevice')?.selectedOptions?.[0]?.textContent || 'sortie par défaut';
    if (!options.auto) toast('Audio distant actif — écoute : ' + outLabel, 'info', 4000);
    setTimeout(async () => {
      try {
        const status = await api('/api/audio/status');
        if (status?.audio?.inputError) toast(status.audio.inputError, 'error', 8000);
      } catch (_) {}
    }, 900);
  }

  async function enableRemoteTx(options = {}) {
    if (isGuest() && !options.rade) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Micro distant : le navigateur doit être en HTTPS.', 'error', 5000);
      return;
    }
    if (!(await ensureAudioLabels())) return;
    await refreshAudioDevices();
    disableTxAudio(true);
    const micSel = $('#audioMicDevice');
    const micId = micSel?.value || state.txAudio.micId || '';
    const constraints = {
      audio: {
        ...(micId ? { deviceId: { exact: micId } } : {}),
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false,
        channelCount: 1,
      },
      video: false,
    };
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia(constraints); }
    catch (err) {
      if (!micId) { toast('Micro : ' + (err.message || 'indisponible'), 'error', 5000); return; }
      const fallback = { ...constraints, audio: { ...constraints.audio } };
      delete fallback.audio.deviceId;
      try { stream = await navigator.mediaDevices.getUserMedia(fallback); }
      catch (err2) { toast('Micro : ' + (err2.message || 'indisponible'), 'error', 5000); return; }
    }
    grantAudioConsent();
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx({ sampleRate: 48000 });
    await ctx.resume();
    const source = ctx.createMediaStreamSource(stream);
    const inputGainNode = ctx.createGain();
    inputGainNode.gain.value = state.txAudio.gain;
    const inputAnalyser = ctx.createAnalyser();
    inputAnalyser.fftSize = 1024;
    inputAnalyser.smoothingTimeConstant = 0.6;
    const processor = ctx.createScriptProcessor(1024, 1, 1);
    const zero = ctx.createGain();
    zero.gain.value = 0;
    processor.onaudioprocess = (event) => {
      const ws = state.remoteAudioSocket;
      if (!state.txAudio.gateOpen || !ws || ws.readyState !== WebSocket.OPEN) return;
      const input = event.inputBuffer.getChannelData(0);
      const pcm = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) {
        const v = Math.max(-1, Math.min(1, input[i]));
        pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
      }
      try { ws.send(pcm.buffer); } catch (_) {}
    };
    source.connect(inputGainNode);
    inputGainNode.connect(inputAnalyser);
    const voiceChain = connectTxVoiceChain(ctx, inputAnalyser, processor);
    processor.connect(zero);
    zero.connect(ctx.destination);
    state.txAudio = {
      ...state.txAudio,
      active: true, ctx, stream, source, inputGainNode, inputAnalyser,
      outputGainNode: null, outputAnalyser: inputAnalyser, inputLevel: 0, outputLevel: 0,
      mediaDest: null, sink: null, gateOpen: false, txId: '__server_tx__',
      txLabel: 'CODEC USB du serveur', remoteProcessor: processor, voiceChain,
    };
    ensureRemoteAudioSocket();
    applyTxGains();
    setTxAudioStatus();
    updateAudioBadge();
    if (!options.auto) toast('Micro distant actif — émission vers le CODEC USB du serveur.', 'info', 4000);
  }

  async function enableAudio(options = {}) {
    if (state.remoteAudio) return enableRemoteRx();
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Capture audio non disponible (HTTP non sécurisé ?).', 'error');
      return;
    }
    disableAudio(true);
    audioTestToken += 1;
    // Première activation : on demande l'autorisation une fois, on arrête
    // immédiatement ce flux de « reconnaissance » pour récupérer les libellés
    // des périphériques et sélectionner automatiquement le CODEC USB.
    if (!state.audio.labelsReady) {
      try {
        setText('audioState', 'AUTORISATION…');
        const probe = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        probe.getTracks().forEach((t) => t.stop());
        state.audio.labelsReady = true;
        await refreshAudioDevices();
      } catch (err) {
        state.audioPermissionDenied = true;
        setText('audioState', 'REFUSÉ');
        toast('Autorisation audio refusée : ' + err.message, 'error', 5000);
        return;
      }
    }

    const inputSel = $('#audioInputDevice');
    const outputSel = $('#audioOutputDevice');
    const deviceId = inputSel?.value || state.audio.inputId || '';
    const outputId = outputSel?.value || state.audio.outputId || '';
    if (!state.remoteAudio && !deviceId) {
      setText('audioState', 'ERREUR ENTRÉE');
      toast('Entrée RX codec USB analogique absente. Sélectionnez le PCM2901 analogique dans le profil audio.', 'error', 7000);
      return;
    }
    state.audio.inputId = deviceId;
    state.audio.outputId = outputId;
    saveAudioPrefs();

    const constraints = {
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
      video: false,
    };
    try {
      setText('audioState', 'AUTORISATION…');
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        // Le périphérique mémorisé n'existe plus (débranché, identifiant
        // renouvelé…) : on continue avec l'entrée par défaut.
        if (!deviceId || !/Overconstrained|NotFound|DevicesNotFound|NotReadable/i.test(err.name || '')) throw err;
        toast('Entrée audio mémorisée indisponible — entrée par défaut utilisée.', 'warn', 5000);
        const fallback = { ...constraints, audio: { ...constraints.audio } };
        delete fallback.audio.deviceId;
        stream = await navigator.mediaDevices.getUserMedia(fallback);
      }
      state.audioPermissionDenied = false;
      grantAudioConsent();
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      await ctx.resume();

      const source = ctx.createMediaStreamSource(stream);
      const inputGainNode = ctx.createGain();
      inputGainNode.gain.value = state.audio.inputGain;
      const inputAnalyser = ctx.createAnalyser();
      inputAnalyser.fftSize = 2048;
      inputAnalyser.smoothingTimeConstant = 0.72;
      const outputGainNode = ctx.createGain();
      outputGainNode.gain.value = state.audio.monitor ? pcOutputGain() : 0;
      const outputAnalyser = ctx.createAnalyser();
      outputAnalyser.fftSize = 512;
      const mediaDest = ctx.createMediaStreamDestination();

      // Chaîne : entrée → gain IN → analyseur IN → gain OUT → analyseur OUT → sortie.
      source.connect(inputGainNode);
      inputGainNode.connect(inputAnalyser);
      inputAnalyser.connect(outputGainNode);
      outputGainNode.connect(outputAnalyser);
      outputAnalyser.connect(mediaDest);

      const sink = $('#audioSink');
      if (sink) {
        sink.srcObject = mediaDest.stream;
        sink.muted = false;
        sink.volume = 1;
      }

      const trackId = stream.getAudioTracks()[0]?.getSettings()?.deviceId || deviceId;
      state.audio = {
        ...state.audio,
        active: true, ctx, stream, source,
        inputGainNode, inputAnalyser, outputGainNode, outputAnalyser, mediaDest, sink,
        inputId: trackId, inputLevel: 0, outputLevel: 0, level: 0, peak: 0,
      };
      applyAudioGains();
      await attachCwTap(ctx, inputGainNode);
      ensureCwDecoder();
      ensureRttyDecoder();
      ensureSstvDecoder();
      await applyOutputSink(true);
      if (state.audio.outputLabel) activateSystemOutput(state.audio.outputLabel);
      if (sink) {
        try { await sink.play(); }
        catch (err) { armAudioResume(); }
      }
      await refreshAudioDevices();
      setText('audioState', 'ACTIF');
      updateAudioBadge();
      const outLabel = $('#audioOutputDevice')?.selectedOptions?.[0]?.textContent || 'sortie par défaut';
      const inLabel = $('#audioInputDevice')?.selectedOptions?.[0]?.textContent || 'entrée par défaut';
      if (!options.auto) toast(`Audio actif — IN : ${inLabel} / OUT : ${outLabel}`, 'info', 4000);
    } catch (err) {
      if (/NotAllowed|Permission|denied/i.test(err.name + ' ' + err.message)) state.audioPermissionDenied = true;
      setText('audioState', 'ERREUR');
      toast('Audio : ' + (err.message || 'autorisation refusée'), 'error', 5000);
      disableAudio(true);
    }
  }

  function applyAudioGains() {
    const a = state.audio;
    if (a.inputGainNode && a.ctx) {
      a.inputGainNode.gain.setTargetAtTime(a.inputGain, a.ctx.currentTime, 0.02);
    }
    const radeMonitor = !!(state.rade.enabled && state.rade.monitor);
    if (a.outputGainNode && a.ctx) {
      const target = (a.monitor || radeMonitor) ? pcOutputGain() : 0;
      a.outputGainNode.gain.setTargetAtTime(target, a.ctx.currentTime, 0.02);
    }
    // En RADE, la voix synthétisée passe par rxGain : le potentiomètre de
    // sortie doit agir dessus aussi, y compris pendant la réception.
    if (state.rade.rxGain && a.ctx) {
      const target = radeMonitor ? 0 : pcOutputGain();
      state.rade.rxGain.gain.setTargetAtTime(target, a.ctx.currentTime, 0.02);
    }
    const inGain = $('#audioInputGain');
    if (inGain) inGain.style.setProperty('--p', (a.inputGain / 2) * 100 + '%');
    setText('audioInputGainOut', Math.round(a.inputGain * 100) + ' %');
    const vol = $('#audioOutputVolume');
    if (vol) vol.style.setProperty('--p', a.volume * 100 + '%');
    setText('audioOutputVolumeOut', Math.round(a.volume * 100) + ' %');
  }

  async function setSinkForElement(sink, id) {
    if (!sink) return false;
    if (typeof sink.setSinkId !== 'function') {
      if (id) toast('Sélection de sortie non prise en charge par ce navigateur. Le son reste sur la sortie système.', 'warn', 6000);
      return false;
    }
    if (!id) {
      try { if (sink.sinkId && sink.sinkId !== 'default') await sink.setSinkId(''); } catch (_) {}
      return true;
    }
    try {
      await sink.setSinkId(id);
      return true;
    } catch (err) {
      toast(`Sortie audio refusée (${err.name || err.message}). Le son reste sur la sortie système.`, 'warn', 6000);
      try { await sink.setSinkId(''); } catch (_) {}
      return false;
    }
  }

  async function applyOutputSink(fromEnable = false) {
    const a = state.audio;
    const sink = a.sink || $('#audioSink');
    if (!sink || !a.active) return;
    const ok = await setSinkForElement(sink, state.audio.outputId || '');
    if (!ok && state.audio.outputId) armAudioResume();
    if (ok && state.audio.outputId && !fromEnable) {
      const label = $('#audioOutputDevice')?.selectedOptions?.[0]?.textContent || state.audio.outputId;
      toast('Sortie audio : ' + label, 'info', 1800);
    }
  }

  async function testOutputWithoutMic() {
    let ctx;
    const token = ++audioTestToken;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctx();
      await ctx.resume();
      const dest = ctx.createMediaStreamDestination();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1000;
      g.gain.value = 0.15;
      osc.connect(g);
      g.connect(dest);
      const sink = $('#audioSink');
      sink.srcObject = dest.stream;
      sink.muted = false;
      sink.volume = 1;
      const id = $('#audioOutputDevice')?.value || state.audio.outputId || '';
      state.audio.outputId = id;
      saveAudioPrefs();
      await setSinkForElement(sink, id);
      await sink.play();
      osc.start();
      const label = $('#audioOutputDevice')?.selectedOptions?.[0]?.textContent || 'sortie par défaut';
      toast('Test 1 kHz (sans micro) vers : ' + label, 'info', 2800);
      setTimeout(() => {
        try { osc.stop(); osc.disconnect(); g.disconnect(); } catch (_) {}
        if (audioTestToken === token) {
          try { sink.pause(); sink.srcObject = null; } catch (_) {}
        }
        try { ctx.close(); } catch (_) {}
      }, 900);
    } catch (err) {
      toast('Test sortie : ' + err.message, 'error', 5000);
      try { if (ctx) ctx.close(); } catch (_) {}
    }
  }

  async function testAudioOutput() {
    if (!state.audio.active) {
      await testOutputWithoutMic();
      return;
    }
    const a = state.audio;
    if (!a.ctx || !a.outputGainNode) {
      toast('Activez d’abord l’audio pour tester la sortie.', 'warn');
      return;
    }
    if (!a.monitor) {
      state.audio.monitor = true;
      const mon = $('#audioMonitor'); if (mon) mon.checked = true;
      applyAudioGains();
      saveAudioPrefs();
    }
    if (state.audio.volume < 0.05) {
      state.audio.volume = 0.7;
      const vol = $('#audioOutputVolume'); if (vol) vol.value = 0.7;
      renderPcVolume();
      applyAudioGains();
      saveAudioPrefs();
    }
    try {
      const osc = a.ctx.createOscillator();
      const g = a.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1000;
      g.gain.value = 0.12;
      osc.connect(g);
      g.connect(a.outputGainNode);
      osc.start();
      setTimeout(() => { try { osc.stop(); osc.disconnect(); g.disconnect(); } catch (_) {} }, 850);
      const label = $('#audioOutputDevice')?.selectedOptions?.[0]?.textContent || 'sortie par défaut';
      toast('Test 1 kHz envoyé vers : ' + label, 'info', 2600);
    } catch (err) {
      toast('Test audio : ' + err.message, 'error');
    }
  }

  function disableAudio(silent = false) {
    if (state.rade.enabled || state.rade.pttActive) { state.rade.enabled = false; teardownRadeAudio(); }
    const a = state.audio;
    if (a.stream) a.stream.getTracks().forEach((t) => t.stop());
    if (a.sink) {
      try { a.sink.pause(); a.sink.srcObject = null; } catch (_) {}
    }
    if (a.ctx) a.ctx.close().catch(() => {});
    state.remoteAudioDest = null;
    state.remoteAudioNext = 0;
    if (state.remoteAudio && !state.txAudio.active) closeRemoteAudioSocket();
    state.cw.tap = null;
    state.cw.tapSink = null;
    state.cw.workletCtx = null;
    state.cw.decoder?.reset();
    state.audio = {
      ...a, active: false, ctx: null, stream: null, source: null,
      inputGainNode: null, inputAnalyser: null, outputGainNode: null, outputAnalyser: null,
      mediaDest: null, sink: null, level: 0, inputLevel: 0, outputLevel: 0, peak: 0,
    };
    const inBar = $('#audioInputLevelBar'); if (inBar) inBar.style.width = '0%';
    const outBar = $('#audioOutputLevelBar'); if (outBar) outBar.style.width = '0%';
    setText('audioInputLevelVal', '0 %');
    setText('audioOutputLevelVal', '0 %');
    setText('audioState', 'INACTIF');
    updateAudioBadge();
    if (!silent) {
      toast('Audio coupé', 'info', 1600);
    }
  }

  function isTransmitting() {
    return !!(state.pttDown || state.snapshot?.radio?.ptt);
  }

  function setTxAudioStatus() {
    const a = state.txAudio;
    const el = $('#txAudioState');
    if (!el) return;
    let text = 'INACTIF';
    if (a.active) text = a.gateOpen ? 'ÉMISSION' : 'PRÊT · MUET';
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('live', !!(a.active && a.gateOpen));
    updateAudioBadge();
  }

  function updateAudioBadge() {
    const rx = state.audio.active;
    const tx = state.txAudio.active;
    const text = rx && tx ? 'AUDIO RX/TX' : rx ? 'AUDIO RX' : tx ? 'AUDIO TX' : 'AUDIO OFF';
    setText('audioBadge', text);
    const badge = $('#audioBadge');
    if (badge) badge.classList.toggle('warn', rx || tx);
  }

  async function ensureAudioLabels() {
    if (state.audio.labelsReady) return true;
    try {
      setText('audioState', 'AUTORISATION…');
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      probe.getTracks().forEach((t) => t.stop());
      state.audio.labelsReady = true;
      await refreshAudioDevices();
      return true;
    } catch (err) {
      state.audioPermissionDenied = true;
      setText('audioState', 'REFUSÉ');
      toast('Autorisation audio refusée : ' + err.message, 'error', 5000);
      return false;
    }
  }

  // ------------------------------------------------------- beep de fin d'émission
  const BEEP_ROGER_PROFILE_STORAGE = 'shackcore.beepRogerProfile';
  const BEEP_ROGER_PROFILE_ORDER = ['off', 'beep', 'k'];
  const BEEP_ROGER_PROFILE_LABELS = { off: 'DÉSACTIVÉ', beep: 'BEEP', k: 'K' };

  function normalizeBeepRogerProfile(value) {
    const v = String(value || '').toLowerCase();
    return BEEP_ROGER_PROFILE_ORDER.includes(v) ? v : 'off';
  }

  function beepRogerProfile() {
    return normalizeBeepRogerProfile(state.beepRoger?.profile);
  }

  function loadBeepRogerProfile() {
    try {
      state.beepRoger.profile = normalizeBeepRogerProfile(localStorage.getItem(BEEP_ROGER_PROFILE_STORAGE));
    } catch (_) {
      state.beepRoger.profile = 'off';
    }
  }

  function saveBeepRogerProfile() {
    try { localStorage.setItem(BEEP_ROGER_PROFILE_STORAGE, beepRogerProfile()); } catch (_) {}
  }

  function updateBeepRogerUi(S = state.snapshot) {
    const available = rogerBeepAllowed(S);
    const profile = available ? beepRogerProfile() : 'off';
    const label = BEEP_ROGER_PROFILE_LABELS[profile] || BEEP_ROGER_PROFILE_LABELS.off;
    const el = $('#beepRogerLabel');
    if (el) {
      const text = i18nText(label);
      if (el.textContent !== text) el.textContent = text;
    }
    const btn = $('#beepRogerBtn');
    if (btn) {
      const guestLocked = btn.classList.contains('guest-disabled');
      btn.classList.toggle('profile-active', profile !== 'off');
      btn.classList.toggle('mode-disabled', !available);
      btn.dataset.profile = profile;
      btn.disabled = !available || guestLocked;
      btn.title = available
        ? i18nText('BEEP ROGER : cliquer pour changer de profil')
        : i18nText('BEEP ROGER') + ' : ' + i18nText('DÉSACTIVÉ');
      if (!available) btn.setAttribute('aria-disabled', 'true');
      else if (!guestLocked) btn.removeAttribute('aria-disabled');
    }
  }

  function setBeepRogerProfile(profile) {
    state.beepRoger.profile = normalizeBeepRogerProfile(profile);
    saveBeepRogerProfile();
    updateBeepRogerUi();
  }

  function cycleBeepRogerProfile() {
    if (!rogerBeepAllowed()) return;
    const current = beepRogerProfile();
    const next = BEEP_ROGER_PROFILE_ORDER[(BEEP_ROGER_PROFILE_ORDER.indexOf(current) + 1) % BEEP_ROGER_PROFILE_ORDER.length];
    setBeepRogerProfile(next);
  }

  // ------------------------------------------------------- traitement de la voix
  const VOICE_PROFILE_STORAGE = 'shackcore.voiceProfile';
  const VOICE_PROFILE_ORDER = ['standard', 'locale', 'dx'];
  const VOICE_PROFILE_LABELS = { standard: 'NORMAL', locale: 'STUDIO', dx: 'DX' };

  function normalizeVoiceProfile(value) {
    const v = String(value || '').toLowerCase();
    return VOICE_PROFILE_ORDER.includes(v) ? v : 'standard';
  }

  function voiceProfile() {
    return normalizeVoiceProfile(state.voice?.profile);
  }

  function loadVoiceProfile() {
    try {
      state.voice.profile = normalizeVoiceProfile(localStorage.getItem(VOICE_PROFILE_STORAGE));
    } catch (_) {
      state.voice.profile = 'standard';
    }
  }

  function saveVoiceProfile() {
    try { localStorage.setItem(VOICE_PROFILE_STORAGE, voiceProfile()); } catch (_) {}
  }

  function updateVoiceProfileUi() {
    const profile = voiceProfile();
    const label = VOICE_PROFILE_LABELS[profile] || VOICE_PROFILE_LABELS.standard;
    const el = $('#voiceProfileLabel');
    if (el) {
      const text = i18nText(label);
      if (el.textContent !== text) el.textContent = text;
    }
    const btn = $('#voiceProfileBtn');
    if (btn) {
      btn.classList.toggle('profile-active', profile !== 'standard');
      btn.dataset.profile = profile;
    }
  }

  function applyVoiceProfileToAudio() {
    const chain = state.txAudio?.voiceChain;
    const api = window.ShackCoreVoiceProcessor;
    if (chain && api?.setProfile) {
      try { api.setProfile(chain, voiceProfile()); } catch (err) { console.warn('[voix] profil', err); }
    }
  }

  function setVoiceProfile(profile) {
    state.voice.profile = normalizeVoiceProfile(profile);
    saveVoiceProfile();
    updateVoiceProfileUi();
    applyVoiceProfileToAudio();
  }

  function cycleVoiceProfile() {
    const current = voiceProfile();
    const next = VOICE_PROFILE_ORDER[(VOICE_PROFILE_ORDER.indexOf(current) + 1) % VOICE_PROFILE_ORDER.length];
    setVoiceProfile(next);
  }

  function createTxVoiceChain(ctx) {
    const api = window.ShackCoreVoiceProcessor;
    if (!api?.build) return null;
    try {
      return api.build(ctx, voiceProfile());
    } catch (err) {
      console.warn('[voix] chaîne indisponible', err);
      return null;
    }
  }

  function connectTxVoiceChain(ctx, inputNode, targetNode) {
    const chain = createTxVoiceChain(ctx);
    if (!chain) {
      inputNode.connect(targetNode);
      return null;
    }
    inputNode.connect(chain.input);
    chain.output.connect(targetNode);
    return chain;
  }

  async function enableTxAudio(options = {}) {
    if (isGuest() && !options.rade) return;
    if (state.remoteAudio) return enableRemoteTx(options);
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Capture microphone non disponible (HTTP non sécurisé ?).', 'error');
      return;
    }
    disableTxAudio(true);
    if (!(await ensureAudioLabels())) return;

    const micSel = $('#audioMicDevice');
    const txSel = $('#audioTxDevice');
    let micId = micSel?.value || state.txAudio.micId || '';
    let txId = txSel?.value || state.txAudio.txId || '';
    if (!txId) {
      const codec = (state.audio.devices.outputs || []).find((d) => /usb audio|codec|uac/i.test(d.label || ''));
      if (codec) {
        txId = codec.deviceId;
        if (txSel) txSel.value = txId;
      }
    }
    if (!txId) {
      toast('Sélectionnez le CODEC USB dans « Sortie vers le CODEC USB » avant d’activer le micro TX.', 'error', 6000);
      return;
    }
    state.txAudio.micId = micId;
    state.txAudio.txId = txId;
    saveAudioPrefs();

    const micLabel = micSel?.selectedOptions?.[0]?.textContent || 'micro par défaut';
    if (/usb audio|codec/i.test(micLabel)) {
      toast('Attention : le micro TX sélectionné semble être le CODEC USB (risque de boucle).', 'warn', 6000);
    }
    const headsetId = $('#audioOutputDevice')?.value || '';
    if (headsetId && headsetId === txId) {
      toast('La sortie TX est aussi votre casque : risque de Larsen. Choisissez le CODEC USB en sortie TX.', 'warn', 6000);
    }

    const constraints = {
      audio: {
        ...(micId ? { deviceId: { exact: micId } } : {}),
        echoCancellation: !options.rade,
        noiseSuppression: !options.rade,
        autoGainControl: false,
        channelCount: 1,
      },
      video: false,
    };

    try {
      setText('txAudioState', 'AUTORISATION…');
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        // Micro mémorisé disparu (débranché, identifiant renouvelé…) : on
        // réessaie avec le micro par défaut du système.
        if (!micId || !/Overconstrained|NotFound|DevicesNotFound|NotReadable/i.test(err.name || '')) throw err;
        toast('Micro TX mémorisé indisponible — micro par défaut utilisé.', 'warn', 5000);
        const fallback = { ...constraints, audio: { ...constraints.audio } };
        delete fallback.audio.deviceId;
        stream = await navigator.mediaDevices.getUserMedia(fallback);
      }
      grantAudioConsent();
      // Mémorise le micro réellement utilisé (utile après un repli).
      const usedMicId = stream.getAudioTracks()[0]?.getSettings()?.deviceId || micId;
      if (usedMicId && usedMicId !== micId) {
        micId = usedMicId;
        state.txAudio.micId = usedMicId;
        state.txAudio.micLabel = '';
        saveAudioPrefs();
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      await ctx.resume();

      const source = ctx.createMediaStreamSource(stream);
      const inputGainNode = ctx.createGain();
      inputGainNode.gain.value = state.txAudio.gain;
      const inputAnalyser = ctx.createAnalyser();
      inputAnalyser.fftSize = 1024;
      inputAnalyser.smoothingTimeConstant = 0.6;
      const outputGainNode = ctx.createGain();
      outputGainNode.gain.value = 0; // muet hors PTT
      const outputAnalyser = ctx.createAnalyser();
      outputAnalyser.fftSize = 512;
      const mediaDest = ctx.createMediaStreamDestination();
      source.connect(inputGainNode);
      inputGainNode.connect(inputAnalyser);
      const voiceChain = connectTxVoiceChain(ctx, inputAnalyser, outputGainNode);
      outputGainNode.connect(outputAnalyser);
      outputAnalyser.connect(mediaDest);

      const sink = $('#audioTxSink');
      if (sink) {
        sink.srcObject = mediaDest.stream;
        sink.muted = false;
        sink.volume = 1;
      }
      state.txAudio = {
        ...state.txAudio,
        active: true, ctx, stream, source,
        inputGainNode, inputAnalyser, outputGainNode, outputAnalyser, mediaDest, sink, voiceChain,
        inputLevel: 0, outputLevel: 0, gateOpen: false,
      };
      await setSinkForElement(sink, txId);
      if (sink) {
        try { await sink.play(); } catch (err) { armAudioResume(); }
      }
      applyTxGains();
      applyTxGate(isTransmitting());
      setTxAudioStatus();
      await refreshAudioDevices();
      const label = txSel?.selectedOptions?.[0]?.textContent || txId;
      if (!options.auto) toast(`Micro TX actif → ${label} (muet hors PTT)`, 'info', 4200);
    } catch (err) {
      setText('txAudioState', 'ERREUR');
      toast('Micro TX : ' + (err.message || 'autorisation refusée'), 'error', 5000);
      disableTxAudio(true);
    }
  }

  function disableTxAudio(silent = false) {
    if (state.rade.enabled || state.rade.pttActive) { state.rade.enabled = false; teardownRadeAudio(); }
    const a = state.txAudio;
    if (a.remoteProcessor) {
      try { a.remoteProcessor.onaudioprocess = null; a.remoteProcessor.disconnect(); } catch (_) {}
    }
    if (a.stream) a.stream.getTracks().forEach((t) => t.stop());
    if (a.sink) {
      try { a.sink.pause(); a.sink.srcObject = null; } catch (_) {}
    }
    if (a.ctx) a.ctx.close().catch(() => {});
    if (state.remoteAudio && !state.audio.active) closeRemoteAudioSocket();
    state.txAudio = {
      ...a, active: false, ctx: null, stream: null, source: null,
      inputGainNode: null, inputAnalyser: null, outputGainNode: null, outputAnalyser: null,
      mediaDest: null, sink: null, inputLevel: 0, outputLevel: 0, gateOpen: false,
      voiceChain: null,
    };
    const inBar = $('#audioTxInputLevelBar'); if (inBar) inBar.style.width = '0%';
    const outBar = $('#audioTxOutputLevelBar'); if (outBar) outBar.style.width = '0%';
    setText('audioTxInputLevelVal', '0 %');
    setText('audioTxOutputLevelVal', '0 %');
    setText('txAudioState', 'INACTIF');
    $('#txAudioState')?.classList.remove('live');
    updateAudioBadge();
    if (!silent) toast('Micro TX coupé', 'info', 1600);
  }

  function applyTxGains() {
    const a = state.txAudio;
    if (a.inputGainNode && a.ctx) {
      a.inputGainNode.gain.setTargetAtTime(a.gain, a.ctx.currentTime, 0.02);
    }
    if (a.outputGainNode && a.ctx) {
      const target = a.active && a.gateOpen ? a.volume : 0;
      a.outputGainNode.gain.setTargetAtTime(target, a.ctx.currentTime, 0.015);
    }
    const g = $('#audioTxGain');
    if (g) g.style.setProperty('--p', (a.gain / 2) * 100 + '%');
    setText('audioTxGainOut', Math.round(a.gain * 100) + ' %');
    const v = $('#audioTxVolume');
    if (v) v.style.setProperty('--p', a.volume * 100 + '%');
    setText('audioTxVolumeOut', Math.round(a.volume * 100) + ' %');
  }

  function applyTxGate(on) {
    const a = state.txAudio;
    a.gateOpen = !!on;
    if (a.outputGainNode && a.ctx) {
      const target = on ? a.volume : 0;
      a.outputGainNode.gain.setTargetAtTime(target, a.ctx.currentTime, 0.015);
    }
    setTxAudioStatus();
  }

  async function applyTxOutputSink() {
    const a = state.txAudio;
    if (!a.active || !a.sink) return;
    const ok = await setSinkForElement(a.sink, state.txAudio.txId || '');
    if (!ok && state.txAudio.txId) armAudioResume();
    if (ok && state.txAudio.txId) {
      const label = $('#audioTxDevice')?.selectedOptions?.[0]?.textContent || state.txAudio.txId;
      toast('Sortie micro TX : ' + label, 'info', 2000);
    }
  }

  function drawTxAudio(ts) {
    const a = state.txAudio;
    if (!a.active) return;
    if (ts - a.lastDraw < 45) return;
    a.lastDraw = ts;
    a.inputLevel = rmsLevel(a.inputAnalyser, 4.5);
    a.outputLevel = rmsLevel(a.outputAnalyser, 4.5);
    const inBar = $('#audioTxInputLevelBar'); if (inBar) inBar.style.width = Math.round(a.inputLevel * 100) + '%';
    const outBar = $('#audioTxOutputLevelBar'); if (outBar) outBar.style.width = Math.round(a.outputLevel * 100) + '%';
    setText('audioTxInputLevelVal', Math.round(a.inputLevel * 100) + ' %');
    setText('audioTxOutputLevelVal', Math.round(a.outputLevel * 100) + ' %');
    setTxAudioStatus();
  }

  function rmsLevel(analyser, boost = 4.5) {
    if (!analyser) return 0;
    const time = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(time);
    let sum = 0;
    for (let i = 0; i < time.length; i++) {
      const v = (time[i] - 128) / 128;
      sum += v * v;
    }
    return clamp(Math.sqrt(sum / time.length) * boost, 0, 1);
  }

  function drawAudio(ts) {
    const a = state.audio;
    if (!a.active || !a.inputAnalyser) return;
    if (ts - a.lastDraw < 60) return;
    a.lastDraw = ts;

    a.inputLevel = rmsLevel(a.inputAnalyser, 4.5);
    a.outputLevel = rmsLevel(a.outputAnalyser, 4.5);
    a.level = a.inputLevel;
    a.peak = Math.max(a.peak * 0.97, a.inputLevel);

    const inBar = $('#audioInputLevelBar');
    if (inBar) {
      const w = Math.round(a.inputLevel * 100) + '%';
      if (inBar.style.width !== w) inBar.style.width = w;
    }
    const outBar = $('#audioOutputLevelBar');
    if (outBar) {
      const w = Math.round(a.outputLevel * 100) + '%';
      if (outBar.style.width !== w) outBar.style.width = w;
    }
    setText('audioInputLevelVal', Math.round(a.inputLevel * 100) + ' %');
    setText('audioOutputLevelVal', Math.round(a.outputLevel * 100) + ' %');
    updateAudioBadge();
  }

  // -------------------------------------------------------------- console CAT
  function openCatConsole() {
    if (state.settingsOpen) closeSettings();
    state.catOpen = true;
    const el = $('#catDrawer');
    if (el) el.hidden = false;
    renderCatLog();
    setText('catTabCount', state.catLog.length + ' trames');
    const last = state.lastCat;
    if (last) setText('catTabLast', `${last.dir === 'rx' ? '←' : '→'} ${String(last.cmd || '').slice(0, 70)}`);
    setTimeout(() => $('#catInput')?.focus({ preventScroll: true }), 40);
  }

  function closeCatConsole() {
    state.catOpen = false;
    const el = $('#catDrawer');
    if (el) el.hidden = true;
  }

  // -------------------------------------------------------------- paramètres
  function bindSettings() {
    $$('#settingsTabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settingsMenuOpen = false;
        activateTab(btn.dataset.tab);
        updateSettingsMobileView();
      });
    });
    $('#settingsClose')?.addEventListener('click', closeSettings);
    $('#settingsBack')?.addEventListener('click', () => {
      state.settingsMenuOpen = true;
      updateSettingsMobileView();
    });
    window.addEventListener('resize', updateSettingsMobileView);
    $('#catDrawerClose')?.addEventListener('click', closeCatConsole);
    $('#catRefreshStatus')?.addEventListener('click', async () => {
      try {
        const st = await api('/api/status');
        toast(`CAT ${st.ready ? 'prêt' : 'indisponible'} · ${st.rig?.catLog?.length || 0} trames`, 'info');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#settingsModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'settingsModal') closeSettings();
    });
    $('#freqModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'freqModal') closeFreq();
    });

    $('#cfgMode')?.addEventListener('change', updateConnModeUI);
    $('#cfgModel')?.addEventListener('change', (e) => {
      applyModelDefaults(Number(e.target.value), true);
    });
    $('#cfgApply')?.addEventListener('click', applyConfiguration);
    $$('[data-media-import]').forEach((button) => {
      button.addEventListener('click', () => chooseMediaImport(button.dataset.mediaImport));
    });
    $('#mediaImportFile')?.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      const target = state.media.importTarget;
      e.target.value = '';
      void importMediaFiles(files, target);
    });
    $('#mediaRecordingsRefresh')?.addEventListener('click', () => void refreshMediaRecordings());
    $('#mediaRecordingsList')?.addEventListener('click', (e) => {
      const remove = e.target.closest?.('[data-recording-delete]');
      if (remove) { e.preventDefault(); void deleteMediaRecording(Number(remove.dataset.recordingDelete)); }
    });
    $('#cfgReconnect')?.addEventListener('click', async () => {
      try {
        await api('/api/reconnect', {});
        toast('Reconnexion CAT demandée', 'info');
        setText('cfgSaved', 'Reconnexion…');
      } catch (err) { toast(err.message, 'error'); }
    });

    // Sliders de réception / émission.
    $$('input[type=range][data-level]').forEach((input) => {
      const name = input.dataset.level;
      const out = document.getElementById(input.id + 'Out');
      const apply = (final) => {
        const v = Number(input.value);
        if (out) out.textContent = levelText(name, v);
        updateRangeFill(input);
        setLocalLevel(name, v);
        renderKnobs(state.snapshot);
        scheduleLevel(name, v, final ? 0 : 55);
        if (state.settingsTab === 'expert') updateExpertValues(state.snapshot);
      };
      input.addEventListener('input', () => apply(false));
      input.addEventListener('change', () => apply(true));
    });

    bindSelect('rxAgc', (v) => cmd('setAgc', { value: { OFF: 0, FAST: 2, MID: 5, SLOW: 3 }[v] ?? 2 }));
    try { state.autoModeProfiles = localStorage.getItem('shackcore.modeProfiles') !== '0'; } catch (_) {}
    try { state.autoAlignOnOpen = localStorage.getItem('shackcore.autoAlignOnOpen') !== '0'; } catch (_) {}
    const profilesToggle = $('#rxModeProfiles');
    if (profilesToggle) {
      profilesToggle.checked = !!state.autoModeProfiles;
      profilesToggle.addEventListener('change', () => {
        state.autoModeProfiles = !!profilesToggle.checked;
        try { localStorage.setItem('shackcore.modeProfiles', state.autoModeProfiles ? '1' : '0'); } catch (_) {}
        if (!state.autoModeProfiles) void restoreModeProfile();
      });
    }
    const openAlignToggle = $('#rxAutoAlignOnOpen');
    if (openAlignToggle) {
      openAlignToggle.checked = !!state.autoAlignOnOpen;
      openAlignToggle.addEventListener('change', () => {
        state.autoAlignOnOpen = !!openAlignToggle.checked;
        try { localStorage.setItem('shackcore.autoAlignOnOpen', state.autoAlignOnOpen ? '1' : '0'); } catch (_) {}
        if (!state.autoAlignOnOpen) state.openAlign = null;
      });
    }
    bindSelect('rxPreamp', (v) => cmd('setLevel', { name: 'PREAMP', value: Number(v) * 10 }));
    bindSelect('rxAtt', (v) => cmd('setLevel', { name: 'ATT', value: Number(v) }));
    bindSelect('scSpan', (v) => cmd('setScope', { span: Number(v) }));
    bindSelect('scSpeed', (v) => cmd('setScope', { speed: v }));
    bindSelect('scAvg', (v) => cmd('setScope', { avg: Number(v) }));
    bindSelect('scDisplay', (v) => { state.scope.interpActive = false; cmd('setScope', { displayMode: v }); });
    bindSelect('scWaterfall', (v) => cmd('setScope', { waterfallSpeed: Number(v) }));
    bindSelect('scWfAvg', (v) => cmd('setScope', { waterfallAvg: Number(v) }));
    bindSelect('scPalette', (v) => { cmd('setScope', { palette: v }); state.scope.lastPalette = ''; buildColorMap(); });

    $('#rxWidth')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      setText('rxWidthOut', v + ' Hz');
      updateRangeFill(e.target);
    });
    $('#rxWidth')?.addEventListener('change', (e) => { if (ensurePower()) cmd('setWidth', { value: Number(e.target.value) }); });

    const rit = $('#rxRit');
    const xit = $('#rxXit');
    if (rit) {
      rit.addEventListener('input', () => { setText('rxRitOut', (rit.value > 0 ? '+' : '') + rit.value + ' Hz'); updateRangeFill(rit); });
      rit.addEventListener('change', () => { if (ensurePower()) cmd('setRit', { value: Number(rit.value) }); });
    }
    if (xit) {
      xit.addEventListener('input', () => { setText('rxXitOut', (xit.value > 0 ? '+' : '') + xit.value + ' Hz'); updateRangeFill(xit); });
      xit.addEventListener('change', () => { if (ensurePower()) cmd('setXit', { value: Number(xit.value) }); });
    }
    $('#rxRitZero')?.addEventListener('click', () => { if (ensurePower()) cmd('clearRit'); });
    $('#rxXitZero')?.addEventListener('click', () => { if (ensurePower()) cmd('clearXit'); });

    $('#scRef')?.addEventListener('input', (e) => {
      setText('scRefVal', e.target.value);
      updateRangeFill(e.target);
    });
    $('#scRef')?.addEventListener('change', (e) => cmd('setScope', { ref: Number(e.target.value) }));
    $('#scPeak')?.addEventListener('change', (e) => cmd('setScope', { peak: e.target.checked }));
    $('#sc3d')?.addEventListener('change', (e) => cmd('setScope', { spectrum3d: e.target.checked }));
    $('#scHold')?.addEventListener('click', toggleHold);
    $('#scCenter')?.addEventListener('click', () => { if (state.snapshot) setFrequency(state.snapshot.scope.center); });

    $('#memSave')?.addEventListener('click', saveMemories);
    $('#memAddCurrent')?.addEventListener('click', () => {
      if (!ensurePower()) return;
      const i = state.memSlot;
      cmd('storeMemory', { index: i + 1, name: `M${i + 1}` });
      setTimeout(renderMemoryEditor, 180);
    });

    $('#catSend')?.addEventListener('click', sendRawCat);
    $('#catInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendRawCat(); });
    $('#catFilter')?.addEventListener('input', (e) => { state.catFilter = e.target.value; renderCatLog(); });
    $('#catClear')?.addEventListener('click', () => { state.catLog = []; renderCatLog(); });

    $('#fullscreenBtn')?.addEventListener('click', toggleFullscreen);
  }

  function bindSelect(id, fn) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', () => fn(el.value));
  }

  function updateRangeFill(input) {
    if (!input) return;
    const min = Number(input.min) || 0;
    const max = Number(input.max) || 1;
    const v = Number(input.value);
    const p = ((v - min) / (max - min)) * 100;
    input.style.setProperty('--p', clamp(p, 0, 100) + '%');
  }

  const MEDIA_PATH_LABELS = {
    sstvRx: 'SSTV reçues',
    sstvTx: 'SSTV à émettre',
    radeRx: 'RADE reçues',
    radeTx: 'RADE à émettre',
    cqTx: 'CQ (émission)',
    recorderRx: 'Enregistrements MP3',
    diffusionTx: 'Diffusion (émission)',
  };

  function renderMediaInfo() {
    const info = state.media.info;
    setText('mediaRootPath', info?.root || '—');
    const list = $('#mediaPathList');
    if (!list) return;
    list.textContent = '';
    if (!info?.dirs) return;
    for (const [key, label] of Object.entries(MEDIA_PATH_LABELS)) {
      const dir = info.dirs[key];
      if (!dir) continue;
      const row = document.createElement('div');
      row.className = 'media-path-row';
      const name = document.createElement('span');
      name.textContent = label;
      const code = document.createElement('code');
      code.textContent = dir;
      row.append(name, code);
      list.appendChild(row);
    }
  }

  async function loadMediaInfo() {
    if (state.auth.role !== 'owner') return;
    try {
      const info = await api('/api/media/info');
      state.media.info = info;
      renderMediaInfo();
    } catch (err) {
      setText('mediaRootPath', 'Indisponible : ' + (err.message || err));
    }
  }

  function chooseMediaImport(target) {
    if (state.auth.role !== 'owner' || state.media.importing) return;
    const input = $('#mediaImportFile');
    if (!input) return;
    state.media.importTarget = target;
    if (target === 'sstv') input.accept = '.png,image/png';
    else if (target === 'sstv-tx') input.accept = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
    else input.accept = '.mp3,.wav,audio/mpeg,audio/wav';
    input.value = '';
    input.click();
  }

  function recorderFileUrl(name, download = false) {
    const query = new URLSearchParams({ name: String(name || ''), tab: authTabId() });
    if (download) query.set('download', '1');
    return `/api/recorder/file?${query.toString()}`;
  }

  function renderMediaRecordings() {
    const box = $('#mediaRecordingsList');
    if (!box) return;
    const files = state.media.recordings || [];
    if (!files.length) {
      box.innerHTML = '<div class="media-file-empty">Aucun enregistrement MP3 dans RECORDER/rx.</div>';
      return;
    }
    box.innerHTML = files.map((file, index) => {
      const name = esc(file.name);
      const download = recorderFileUrl(file.name, true);
      const date = esc(sstvGalleryDate(file.mtime));
      const src = recorderFileUrl(file.name);
      return `<div class="media-file-row">
        <audio class="media-file-audio" controls preload="none" src="${esc(src)}"></audio>
        <span class="media-file-name" title="${name}">${name}</span>
        <span class="media-file-meta">${date} · ${sstvGallerySize(file.size)}</span>
        <a class="cw-mini" href="${esc(download)}" download="${name}">TÉLÉCHARGER</a>
        <button class="cw-mini sstv-gallery-delete" type="button" data-recording-delete="${index}">SUPPRIMER</button>
      </div>`;
    }).join('');
  }

  async function refreshMediaRecordings() {
    if (state.media.recordingsLoading) return;
    if (state.auth.role !== 'owner') return;
    state.media.recordingsLoading = true;
    const button = $('#mediaRecordingsRefresh');
    if (button) button.disabled = true;
    try {
      const data = await api('/api/recorder/files');
      state.media.recordings = Array.isArray(data?.files) ? data.files : [];
      state.media.recordingsTotal = Number(data?.total) || state.media.recordings.length;
      state.media.recordingsDir = String(data?.dir || '');
      renderMediaRecordings();
    } catch (err) {
      state.media.recordings = [];
      state.media.recordingsTotal = 0;
      const box = $('#mediaRecordingsList');
      if (box) box.innerHTML = `<div class="media-file-empty">Enregistrements indisponibles : ${esc(err.message || 'erreur de lecture.')}</div>`;
    } finally {
      state.media.recordingsLoading = false;
      if (button) button.disabled = false;
    }
  }

  async function deleteMediaRecording(index) {
    const file = (state.media.recordings || [])[index];
    if (!file) return;
    if (!window.confirm(`Supprimer définitivement l’enregistrement « ${file.name} » ?`)) return;
    try {
      await api('/api/recorder/delete', { name: file.name });
      toast('Enregistrement supprimé', 'info', 2200);
      await refreshMediaRecordings();
    } catch (err) {
      toast('Suppression enregistrement impossible : ' + (err.message || err), 'error', 4000);
    }
  }

  async function importMediaFiles(files, target) {
    if (state.auth.role !== 'owner' || !files?.length || !target || state.media.importing) return;
    state.media.importing = true;
    const status = $('#mediaImportStatus');
    const setStatus = (text, error = false) => {
      if (!status) return;
      status.textContent = text;
      status.classList.toggle('error', error);
    };
    let ok = 0;
    let failed = 0;
    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setStatus(`Import ${i + 1}/${files.length} : ${file.name}…`);
        try {
          const res = await fetch('/api/media/import?target=' + encodeURIComponent(target), {
            method: 'POST',
            headers: {
              'Content-Type': file.type || 'application/octet-stream',
              'X-File-Name': encodeURIComponent(file.name),
              'X-ShackCore-Tab': authTabId(),
            },
            body: file,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
          ok += 1;
        } catch (err) {
          failed += 1;
          console.warn('[médias] import impossible', file.name, err);
        }
      }
      const label = ok === 1 ? '1 fichier importé' : `${ok} fichiers importés`;
      setStatus(failed ? `${label}, ${failed} échec(s).` : `${label}.`, failed > 0 && ok === 0);
      toast(`Import médias : ${ok} fichier(s)${failed ? `, ${failed} échec(s)` : ''}`, failed ? 'warn' : 'info', 4500);
      if (target === 'cq' && state.cqOpen) void refreshCqFiles();
      if (target === 'recorder') void refreshMediaRecordings();
      if (target === 'sstv' && state.sstv.galleryOpen) void refreshSstvGallery();
    } finally {
      state.media.importing = false;
    }
  }

  function activateTab(tab) {
    if (tab === 'security' && !canManageAuth()) tab = 'conn';
    if (tab === 'expert' && isGuest()) tab = 'conn';
    if (tab === 'media' && state.auth.role !== 'owner') tab = 'conn';
    state.settingsTab = tab;
    const body = $('#settingsBody');
    if (body) body.scrollTop = 0;
    $$('#settingsTabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab));
    if (tab === 'expert') { buildExpert(); updateExpertValues(state.snapshot); }
    if (tab === 'cat') renderCatLog();
    if (tab === 'audio') {
      refreshAudioDevices();
      // Réapplique la sortie mémorisée à l'ouverture de l'onglet (geste
      // utilisateur) si le navigateur ne l'a pas restaurée au démarrage.
      if (state.audio.active) applyOutputSink();
    }
    if (tab === 'conn') syncConnectionForm();
    if (tab === 'memo') renderMemoryEditor();
    if (tab === 'security') { renderSecurityPanel(); loadSecurityLog(); }
    if (tab === 'media') { void loadMediaInfo(); void refreshMediaRecordings(); }
    scheduleBrightLabels(document.body);
  }

  function settingsPortrait() {
    return window.matchMedia?.('(orientation: portrait), (max-aspect-ratio: 1/1)')?.matches === true;
  }

  function updateSettingsMobileView() {
    const modal = $('#settingsModal');
    if (!modal) return;
    const portrait = settingsPortrait();
    const menuOpen = portrait && state.settingsMenuOpen === true;
    modal.classList.toggle('settings-menu-visible', menuOpen);
    modal.classList.toggle('settings-panel-visible', portrait && !menuOpen);
    if (menuOpen) {
      const tabs = $('#settingsTabs');
      if (tabs) tabs.scrollTop = 0;
    }
  }

  function embedSettingsModal() {
    const modal = $('#settingsModal');
    const screen = $('#screen');
    if (!modal || !screen) return;
    if (modal.parentElement !== screen) screen.appendChild(modal);
    screen.classList.add('settings-embedded');
    document.body.classList.remove('cw-open');
  }

  function releaseSettingsModal() {
    const modal = $('#settingsModal');
    const screen = $('#screen');
    if (modal && modal.parentElement !== document.body) document.body.appendChild(modal);
    if (screen) screen.classList.remove('settings-embedded');
  }

  function openSettings(tab = 'conn', options = {}) {
    if (state.catOpen) closeCatConsole();
    const embedded = options.embedded === true;
    if (embedded) embedSettingsModal();
    else if (state.settingsEmbedded) releaseSettingsModal();
    state.settingsEmbedded = embedded;
    state.settingsOpen = true;
    state.settingsMenuOpen = settingsPortrait() && tab === 'conn';
    $('#settingsModal').hidden = false;
    activateTab(tab);
    updateSettingsMobileView();
    syncConnectionForm();
    syncLiveSettings(state.snapshot);
    scheduleBrightLabels(document.body);
  }

  function closeSettings() {
    state.settingsOpen = false;
    state.settingsMenuOpen = false;
    closeTzLists();
    $('#settingsModal').hidden = true;
    if (state.settingsEmbedded) {
      state.settingsEmbedded = false;
      releaseSettingsModal();
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // ------------------------------------------------------------------ forms
  function selectedRigModel() {
    const id = Number(state.config?.rig?.model || state.snapshot?.server?.modelId || 3073);
    if (!SUPPORTED_RIG_IDS.has(id)) return 'Hamlib';
    return RIG_MODELS.find((m) => m.id === id)?.name
      || state.env?.models?.find((m) => Number(m.id) === id)?.model
      || state.snapshot?.caps?.modelName
      || state.snapshot?.server?.model
      || 'Hamlib';
  }

  function selectedRigCiv() {
    // L'adresse réellement configurée prime : elle peut différer de l'adresse
    // usine affichée par la table (poste réglé sur une autre adresse CI-V).
    const configured = Number(state.config?.rig?.civAddr);
    if (Number.isFinite(configured) && configured > 0) return configured;
    const id = Number(state.config?.rig?.model || state.snapshot?.server?.modelId || 3073);
    return RIG_MODELS.find((m) => m.id === id)?.civ || 0x94;
  }

  function updateFooterAppVersion() {
    const version = state.env?.version || '—';
    // Crédit fixe : le changement d'indicatif de station ne doit jamais
    // modifier la signature du logiciel dans le bandeau inférieur.
    const key = version;
    if (state.footerVersionKey === key) return;
    state.footerVersionKey = key;
    setText('footerAppRelease', version);
    setText('footerAppAuthor', 'by F1FQN');
  }

  function applyRigBranding() {
    const model = selectedRigModel();
    const upper = model.toUpperCase();
    const civ = toHex(selectedRigCiv());
    document.title = `${model} · CAT Control Desk`;
    setText('startupRigModel', model);
    setText('startupTitle', 'CONNEXION AU POSTE');
    setText('rigModelLabel', model);
    setText('bootRigModel', model);
    setText('menuRigModel', `${upper} · MENU`);
    setText('aboutRigModel', model);
    setText('aboutRigHardware', model);
    setText('aboutRigCiv', civ + 'h');
  }

  function rigModelOptions(env, current) {
    const list = (env?.models || [])
      .filter((m) => m && SUPPORTED_RIG_IDS.has(Number(m.id)))
      .map((m) => ({ id: Number(m.id), name: String(m.model) }));
    const base = RIG_MODELS.map((m) => ({ id: m.id, name: m.name }));
    const merged = base.map((m) => ({ ...m, name: list.find((x) => x.id === m.id)?.name || m.name }));
    return merged;
  }

  function applyEnv() {
    const env = state.env;
    if (!env) return;
    applyRigBranding();
    setText('aboutVersion', env.version || '1.0.0');
    updateFooterAppVersion();
    setText('serverVersionBadge', 'SERVEUR ' + (env.version || '—'));
    setText('hamlibBadge', (env.hamlib || '').match(/Hamlib\s+([0-9.]+)/i) ? 'HAMLIB ' + (env.hamlib.match(/Hamlib\s+([0-9.]+)/i)[1]) : 'HAMLIB');
    const list = $('#portList');
    if (list) {
      list.innerHTML = (env.ports || []).map((p) => `<option value="${esc(p.path)}">${esc(p.label)}</option>`).join('');
    }
    const modelSel = $('#cfgModel');
    if (modelSel) {
      const configured = Number(state.config?.rig?.model || env.config?.rig?.model || 3073);
      const current = SUPPORTED_RIG_IDS.has(configured) ? configured : 3073;
      const options = rigModelOptions(env, current);
      modelSel.innerHTML = options.map((m) => `<option value="${m.id}">${esc(m.name)} · ${m.id}</option>`).join('');
      modelSel.value = String(current);
      updateCivHint(current);
    }
    const bands = $('#freqBands');
    if (bands && !bands.childElementCount) {
      bands.innerHTML = BANDS.map(([name, label]) => `<button data-freq-band="${name}">${label}</button>`).join('');
      bands.addEventListener('click', (e) => {
        const b = e.target.closest('[data-freq-band]');
        if (!b) return;
        const found = BANDS.find((x) => x[0] === b.dataset.freqBand);
        if (found) { $('#freqInput').value = String(found[2]); updateFreqPreview(); }
      });
    }
    syncConnectionForm();
    const startupLanguage = $('#startupLanguage');
    if (startupLanguage && ['fr', 'en', 'es', 'it', 'pt'].includes(state.config?.language)) {
      startupLanguage.value = state.config.language;
    }
    applyServerAudioLabels();
    maybeShowSetupWizard();
  }

  // ------------------------------------------------------ fuseaux horaires
  // Le <datalist> natif ne garantit ni hauteur limitée ni ascenseur visible,
  // et se fait rogner dans les fenêtres qui défilent. Le panneau est donc
  // placé dans <body>, en position fixe, avec une liste toujours défilante.
  const TZ_FALLBACK = ['Europe/Paris', 'UTC', 'Europe/London', 'America/New_York', 'Asia/Tokyo'];
  const tzClosers = [];

  function closeTzLists() {
    tzClosers.forEach((fn) => { try { fn(); } catch (_) {} });
  }

  function timezoneZones() {
    try {
      const zones = Intl.supportedValuesOf('timeZone');
      if (Array.isArray(zones) && zones.length) return zones;
    } catch (_) {}
    return TZ_FALLBACK;
  }

  function initTzCombos() {
    $$('[data-tz-combo]').forEach((combo) => {
      if (combo.dataset.tzReady === '1') return;
      const input = $('input', combo);
      const toggle = $('.tz-toggle', combo);
      if (!input || !toggle) return;
      combo.dataset.tzReady = '1';

      const zones = timezoneZones();
      const list = document.createElement('div');
      list.className = 'tz-list';
      list.id = (input.id || 'tz') + 'List';
      list.setAttribute('role', 'listbox');
      list.setAttribute('aria-label', 'Fuseaux horaires');
      list.hidden = true;
      document.body.append(list);

      input.setAttribute('role', 'combobox');
      input.setAttribute('aria-autocomplete', 'list');
      input.setAttribute('aria-expanded', 'false');
      input.setAttribute('aria-controls', list.id);
      input.setAttribute('autocomplete', 'off');
      toggle.setAttribute('aria-controls', list.id);
      toggle.setAttribute('aria-expanded', 'false');

      let items = [];
      let active = -1;
      let open = false;
      let blurTimer = 0;

      const setExpanded = (value) => {
        input.setAttribute('aria-expanded', String(value));
        toggle.setAttribute('aria-expanded', String(value));
      };

      const paintActive = () => {
        items.forEach((el, i) => el.classList.toggle('active', i === active));
        if (items[active]) items[active].scrollIntoView({ block: 'nearest' });
      };

      const place = () => {
        const rect = input.getBoundingClientRect();
        const margin = 10;
        const below = window.innerHeight - rect.bottom - margin;
        const above = rect.top - margin;
        const openUp = below < 200 && above > below;
        const maxHeight = Math.min(420, Math.max(150, openUp ? above : below));
        list.style.left = Math.round(rect.left) + 'px';
        list.style.width = Math.round(rect.width) + 'px';
        list.style.maxHeight = Math.round(maxHeight) + 'px';
        if (openUp) {
          list.style.top = 'auto';
          list.style.bottom = Math.round(window.innerHeight - rect.top + 4) + 'px';
        } else {
          list.style.bottom = 'auto';
          list.style.top = Math.round(rect.bottom + 4) + 'px';
        }
        // Aligne le panneau sur le zoom éventuel de la fenêtre qui le porte.
        const height = input.offsetHeight || rect.height || 1;
        const ratio = clamp(rect.height / height, 0.8, 2);
        list.style.fontSize = (12.5 * ratio).toFixed(2) + 'px';
      };

      const render = (filterText) => {
        const needle = String(filterText || '').trim().toLowerCase();
        const current = String(input.value || '').trim();
        const found = needle
          ? zones.filter((zone) => zone.toLowerCase().includes(needle))
          : zones;
        list.textContent = '';
        items = found.map((zone) => {
          const option = document.createElement('div');
          option.className = 'tz-option' + (zone === current ? ' current' : '');
          option.setAttribute('role', 'option');
          option.setAttribute('aria-selected', String(zone === current));
          option.dataset.zone = zone;
          option.textContent = zone;
          list.append(option);
          return option;
        });
        if (!items.length) {
          const empty = document.createElement('div');
          empty.className = 'tz-empty';
          empty.textContent = 'Aucun fuseau correspondant';
          list.append(empty);
        }
        active = items.findIndex((el) => el.dataset.zone === current);
        paintActive();
      };

      const show = (filterText) => {
        window.clearTimeout(blurTimer);
        if (!open) {
          open = true;
          list.hidden = false;
          setExpanded(true);
        }
        // La hauteur maximale doit être posée avant de faire défiler la
        // liste jusqu'au fuseau courant.
        place();
        render(filterText);
      };

      const close = () => {
        if (!open) return;
        open = false;
        list.hidden = true;
        setExpanded(false);
      };

      const choose = (zone) => {
        if (!zone) return;
        input.value = zone;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        close();
      };

      input.addEventListener('focus', () => show(''));
      input.addEventListener('click', () => show(''));
      input.addEventListener('input', () => show(input.value));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (!open) { show(''); return; }
          if (!items.length) return;
          if (active < 0) active = e.key === 'ArrowDown' ? 0 : items.length - 1;
          else active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          paintActive();
        } else if (e.key === 'Enter' && open && items[active]) {
          e.preventDefault();
          choose(items[active].dataset.zone);
        } else if (e.key === 'Escape' && open) {
          e.preventDefault();
          close();
        } else if (e.key === 'Tab') {
          close();
        }
      });
      input.addEventListener('blur', () => {
        // Laisse le temps au clic sur une option d'être traité.
        window.clearTimeout(blurTimer);
        blurTimer = window.setTimeout(close, 120);
      });
      toggle.addEventListener('click', (e) => {
        e.preventDefault();
        if (open) close(); else show('');
      });
      toggle.addEventListener('pointerdown', (e) => e.preventDefault());
      list.addEventListener('pointerdown', (e) => {
        // Conserve le focus dans le champ pendant la sélection.
        if (e.target.closest('.tz-option')) e.preventDefault();
      });
      list.addEventListener('click', (e) => {
        const option = e.target.closest('.tz-option');
        if (option) choose(option.dataset.zone);
      });
      window.addEventListener('resize', () => { if (open) place(); });
      document.addEventListener('scroll', (e) => {
        if (e.target === list || list.contains(e.target)) return;
        close();
      }, true);
      document.addEventListener('pointerdown', (e) => {
        if (!open) return;
        if (combo.contains(e.target) || list.contains(e.target)) return;
        close();
      }, true);
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && open) close();
      }, true);
      tzClosers.push(close);
    });
  }

  function hideSetupWizard() {
    const overlay = $('#setupOverlay');
    if (overlay) overlay.hidden = true;
    closeTzLists();
    document.body.classList.remove('setup-open');
  }

  function stationProfileCompleteClient(station = {}) {
    const callsign = String(station.callsign || '').trim();
    const operator = String(station.operator || '').trim();
    const nationality = String(station.nationality || '').trim();
    const timezone = String(station.timezone || '').trim();
    const qra = String(station.qra || '').trim().toUpperCase();
    if (!callsign || !operator || !nationality || !timezone) return false;
    if (!/^[A-R]{2}[0-9]{2}([A-X]{2})?$/i.test(qra)) return false;
    try { new Intl.DateTimeFormat('en', { timeZone: timezone }); } catch (_) { return false; }
    return true;
  }

  function maybeShowSetupWizard() {
    if (!state.config) return;
    if (isGuest()) { hideSetupWizard(); return; }
    applyI18n(state.config.language || 'fr');
    if (state.config.setupComplete === true && stationProfileCompleteClient(state.config.station)) {
      hideSetupWizard();
      return;
    }
    if (state.setupWizardShown) return;
    const overlay = $('#setupOverlay');
    const form = $('#setupForm');
    if (!overlay || !form) return;
    state.setupWizardShown = true;
    const cfg = state.config;
    const modelSel = $('#setupModel');
    if (modelSel) {
      const configured = SUPPORTED_RIG_IDS.has(Number(cfg.rig?.model)) ? Number(cfg.rig.model) : 3073;
      const options = rigModelOptions(state.env, configured);
      modelSel.innerHTML = options.map((m) => `<option value="${m.id}">${esc(m.name)} · ${m.id}</option>`).join('');
      modelSel.value = String(configured);
    }
    const values = {
      setupLanguage: ['fr','en','es','it','pt'].includes(cfg.language) ? cfg.language : 'fr',
      setupCall: cfg.station?.callsign || '',
      setupOperator: cfg.station?.operator || '',
      setupNationality: cfg.station?.nationality === 'Français' ? 'Français' : 'Français',
      setupTimezone: cfg.station?.timezone || '',
      setupQra: cfg.station?.qra || '',
    };
    for (const [id, value] of Object.entries(values)) { const el = document.getElementById(id); if (el) el.value = value; }
    const error = $('#setupError');
    if (error) { error.hidden = true; error.textContent = ''; }
    overlay.hidden = false;
    document.body.classList.add('setup-open');
    setTimeout(() => $('#setupCall')?.focus({ preventScroll: true }), 60);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const submit = $('#setupSubmit');
      const errEl = $('#setupError');
      const showError = (msg) => { if (errEl) { errEl.textContent = msg; errEl.hidden = false; } };
      const call = String($('#setupCall')?.value || '').toUpperCase().trim();
      const operator = String($('#setupOperator')?.value || '').trim();
      const nationality = String($('#setupNationality')?.value || '').trim();
      const timezone = String($('#setupTimezone')?.value || '').trim();
      const qra = String($('#setupQra')?.value || '').toUpperCase().trim();
      const model = Number($('#setupModel')?.value);
      const language = ['fr','en','es','it','pt'].includes($('#setupLanguage')?.value) ? $('#setupLanguage').value : 'fr';
      if (!call) return showError('Indicatif requis.');
      if (!operator) return showError('Prénom de l’opérateur requis.');
      if (!nationality) return showError('Langue requise.');
      if (!/^[A-R]{2}[0-9]{2}([A-X]{2})?$/i.test(qra)) return showError('QRA Maidenhead invalide (ex. JN25KT).');
      try { new Intl.DateTimeFormat('en', { timeZone: timezone }); } catch (_) { return showError('Fuseau horaire invalide.'); }
      if (submit) { submit.disabled = true; submit.textContent = 'ENREGISTREMENT…'; }
      if (errEl) errEl.hidden = true;
      try {
        const res = await api('/api/setup', { model, language, callsign: call, operator, nationality, timezone, qra });
        if (!res || res.ok === false) throw new Error(res?.error || 'Enregistrement refusé');
        state.config.setupComplete = true;
        hideSetupWizard();
        setTimeout(() => location.reload(), 700);
      } catch (err) {
        showError(err.message || String(err));
        if (submit) { submit.disabled = false; submit.textContent = 'ENREGISTRER ET CONTINUER'; }
      }
    };
  }

  function updateCivHint(modelId = Number($('#cfgModel')?.value || 3073)) {
    const def = RIG_MODELS.find((m) => m.id === Number(modelId));
    const civ = parseInt(($('#cfgCiv')?.value || String((def?.civ || 0x94).toString(16))).replace(/^0x/i, ''), 16);
    const label = def?.name || 'modèle Hamlib';
    if (Number.isFinite(civ)) setText('cfgCivHint', `0x${toHex(civ)} = ${civ} · ${label}`);
  }

  function applyModelDefaults(modelId, setAddress = false) {
    const def = RIG_MODELS.find((m) => m.id === Number(modelId));
    if (!def) return;
    if (setAddress) {
      const civ = $('#cfgCiv');
      if (civ) civ.value = toHex(def.civ);
    }
    updateCivHint(modelId);
  }

  function syncConnectionForm() {
    const cfg = state.config;
    if (!cfg) return;
    const rig = cfg.rig || {};
    setVal('cfgMode', rig.mode === 'external' ? 'external' : 'hamlib');
    if (rig.model) setVal('cfgModel', String(rig.model));
    setVal('cfgPort', rig.port || '/dev/ttyUSB0');
    setVal('cfgBaud', String(rig.baud || 115200));
    setVal('cfgCiv', toHex(rig.civAddr || RIG_MODELS.find((m) => m.id === Number(rig.model))?.civ || 0x94));
    setVal('cfgPoll', String(rig.pollMs || 500));
    setVal('cfgHost', rig.host || '127.0.0.1');
    setVal('cfgTcp', String(rig.tcpPort || 4533));
    setVal('cfgLanguage', ['fr','en','es','it','pt'].includes(cfg.language) ? cfg.language : 'fr');
    setVal('cfgCall', cfg.station?.callsign || '');
    setVal('cfgOperator', cfg.station?.operator || '');
    setVal('cfgNationality', 'Français');
    setVal('cfgTimezone', cfg.station?.timezone || '');
    setVal('cfgQra', cfg.station?.qra || '');
    const auto = $('#cfgAuto'); if (auto) auto.checked = rig.autoReconnect !== false;
    updateCivHint(rig.model || 3073);
    updateConnModeUI();
  }

  function setVal(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    if (document.activeElement === el) return;
    el.value = value;
  }

  function updateConnModeUI() {
    const mode = $('#cfgMode')?.value || 'hamlib';
    $$('.ext-field').forEach((el) => { el.hidden = mode !== 'external'; });
    ['cfgPort', 'cfgBaud', 'cfgCiv'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = mode !== 'hamlib';
    });
    const note = $('#connNote');
    if (note) {
      note.innerHTML = mode === 'external'
        ? 'Connexion à un <code>rigctld</code> déjà lancé (par exemple sur un Raspberry Pi), avec <code>async=1</code> et la publication multicast du scope. Le port série et la vitesse sont gérés par cette instance.'
        : `Le port USB de l'${selectedRigModel()} expose deux interfaces : <b>CI-V</b> (port série) et <b>USB Audio</b>. Sous Linux, ajoutez votre utilisateur au groupe <code>dialout</code>.`;
    }
  }

  async function applyConfiguration() {
    const mode = $('#cfgMode')?.value || 'hamlib';
    const model = Number($('#cfgModel')?.value || 3073);
    const civRaw = ($('#cfgCiv')?.value || '94').trim().replace(/^0x/i, '');
    const civ = parseInt(civRaw, 16);
    if (!Number.isFinite(civ) || civ < 0 || civ > 255) { toast('Adresse CI-V invalide (hex 00–FF).', 'error'); return; }
    const cfg = {
      language: ['fr','en','es','it','pt'].includes($('#cfgLanguage')?.value) ? $('#cfgLanguage').value : 'fr',
      station: {
        callsign: $('#cfgCall')?.value || '',
        operator: $('#cfgOperator')?.value || '',
        nationality: $('#cfgNationality')?.value || '',
        country: state.config?.station?.country || '',
        timezone: $('#cfgTimezone')?.value || '',
        qra: ($('#cfgQra')?.value || '').toUpperCase(),
      },
      rig: {
        mode,
        model,
        port: $('#cfgPort')?.value || '/dev/ttyUSB0',
        baud: Number($('#cfgBaud')?.value || 115200),
        civAddr: civ,
        pollMs: Number($('#cfgPoll')?.value || 500),
        host: $('#cfgHost')?.value || '127.0.0.1',
        tcpPort: Number($('#cfgTcp')?.value || 4533),
        autoReconnect: !!$('#cfgAuto')?.checked,
        spectrum: state.config?.rig?.spectrum !== false,
        multicastAddr: state.config?.rig?.multicastAddr || '239.255.73.73',
        multicastPort: state.config?.rig?.multicastPort || 4534,
      },
      scope: {
        span: Number($('#scSpan')?.value || 50000),
        speed: $('#scSpeed')?.value || 'fast',
        avg: Number($('#scAvg')?.value || 0),
        waterfallSpeed: Number($('#scWaterfall')?.value || 6),
        ref: Number($('#scRef')?.value || -10),
        palette: $('#scPalette')?.value || 'classic',
        peak: !!$('#scPeak')?.checked,
      },
    };
    const btn = $('#cfgApply');
    if (btn) btn.disabled = true;
    setText('cfgSaved', 'Enregistrement…');
    try {
      const previousLanguage = state.config?.language || 'fr';
      const res = await api('/api/config', { config: cfg });
      state.config = { ...(state.config || {}), ...cfg };
      if (cfg.language !== previousLanguage) {
        setTimeout(() => location.reload(), 500);
      }
      applyRigBranding();
      refreshModeCqMessages();
      renderSstvPreview();
      setTimeout(refreshWeather, 400);
      setText('cfgSaved', res.restart ? 'Redémarrage CAT…' : 'Enregistré');
      toast(res.restart ? 'Configuration enregistrée — redémarrage de la liaison CAT.' : 'Configuration enregistrée.', 'info');
      setTimeout(() => setText('cfgSaved', ''), 4000);
    } catch (err) {
      toast('Configuration : ' + err.message, 'error');
      setText('cfgSaved', 'Erreur');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function syncLiveSettings(S) {
    if (!S) return;
    const L = S.levels || {};
    const setRange = (id, value, text) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (document.activeElement !== el) {
        const v = Number(value);
        if (Number.isFinite(v)) el.value = v;
      }
      updateRangeFill(el);
      if (text !== undefined) {
        const out = document.getElementById(id + 'Out');
        if (out && out.textContent !== String(text)) out.textContent = text;
      }
    };
    const local = (name, fallback) => displayLevel(name, fallback);
    // RX
    if (state.settingsTab === 'rx' || state.settingsTab === 'tx') {
      const afValue = isGuest() ? 0 : local('AF', S.radio.af);
      setRange('rxAf', afValue, levelText('AF', afValue));
      setRange('rxRf', local('RF', S.radio.rf), levelText('RF', local('RF', S.radio.rf)));
      setRange('rxSql', local('SQL', S.radio.sql), levelText('SQL', local('SQL', S.radio.sql)));
      setRange('rxPbtIn', L.PBT_IN ?? 0.5, levelText('PBT_IN', L.PBT_IN ?? 0.5));
      setRange('rxPbtOut', L.PBT_OUT ?? 0.5, levelText('PBT_OUT', L.PBT_OUT ?? 0.5));
      setRange('rxNb', S.radio.nbLevel ?? 5, String(S.radio.nbLevel ?? 5));
      setRange('rxNr', local('NR', S.radio.nrLevel), levelText('NR', local('NR', S.radio.nrLevel)));
      setRange('rxNotch', S.radio.notchFreq ?? 0, (S.radio.notchFreq ?? 0) + ' Hz');
      setRange('rxRit', S.radio.rit ?? 0, (S.radio.rit > 0 ? '+' : '') + S.radio.rit + ' Hz');
      setRange('rxXit', S.radio.xit ?? 0, (S.radio.xit > 0 ? '+' : '') + S.radio.xit + ' Hz');
      setRange('rxWidth', S.radio.width ?? 2400, (S.radio.width ?? 2400) + ' Hz');
      setVal('rxAgc', S.radio.agc || 'FAST');
      setVal('rxPreamp', String(S.radio.preamp || 0));
      setVal('rxAtt', String(S.radio.att || 0));
      setRange('txPower', local('RFPOWER', S.radio.power), levelText('RFPOWER', local('RFPOWER', S.radio.power)));
      setRange('txUsbAf', local('USB_AF', L.USB_AF ?? 0.42), levelText('USB_AF', local('USB_AF', L.USB_AF ?? 0.42)));
      setRange('txComp', local('COMP', S.radio.compLevel), levelText('COMP', local('COMP', S.radio.compLevel)));
      setRange('txMon', local('MONITOR_GAIN', S.radio.monitorGain), levelText('MONITOR_GAIN', local('MONITOR_GAIN', S.radio.monitorGain)));
      setRange('txVox', local('VOXGAIN', S.radio.voxGain), levelText('VOXGAIN', local('VOXGAIN', S.radio.voxGain)));
      setRange('txAntiVox', local('ANTIVOX', S.radio.antiVox), levelText('ANTIVOX', local('ANTIVOX', S.radio.antiVox)));
      setRange('txVoxDelay', local('VOXDELAY', S.radio.voxDelay), levelText('VOXDELAY', local('VOXDELAY', S.radio.voxDelay)));
      setRange('txKeyer', S.radio.keyerSpeed ?? 25, (S.radio.keyerSpeed ?? 25) + ' WPM');
      setRange('txPitch', S.radio.cwPitch ?? 600, (S.radio.cwPitch ?? 600) + ' Hz');
      $$('.chip[data-func]').forEach((c) => c.classList.toggle('on', !!S.funcs?.[c.dataset.func]));
    }
    if (state.settingsTab === 'scope') {
      setVal('scSpan', String(S.scope.span));
      setVal('scSpeed', S.scope.speed);
      setVal('scAvg', String(S.scope.avg));
      setVal('scDisplay', S.scope.displayMode || 'FLUID');
      setVal('scWaterfall', String(S.scope.waterfallSpeed ?? 6));
      setVal('scWfAvg', String(S.scope.waterfallAvg ?? 4));
      setVal('scPalette', S.scope.palette);
      const ref = $('#scRef');
      if (ref && document.activeElement !== ref) { ref.value = S.scope.ref ?? -10; updateRangeFill(ref); }
      setText('scRefVal', S.scope.ref ?? -10);
      const peak = $('#scPeak'); if (peak) peak.checked = !!S.scope.peak;
      const three = $('#sc3d'); if (three) three.checked = !!S.scope.spectrum3d;
      const avgSel = $('#scAvg');
      if (avgSel) avgSel.disabled = (S.scope.displayMode || 'FLUID') === 'FLUID';
      if (state.scope.avgBins && S.scope.hold) {
        $('#scHold')?.classList.add('on');
      } else {
        $('#scHold')?.classList.remove('on');
      }
    }
    setText('modalStatus', S.server.connected ? `CAT OK · ${S.server.model}` : 'CAT hors ligne');
    setText('catTabCount', state.catLog.length + ' trames');
    setText('infoFields', (S.boot?.fields?.length || 0) + ' champs');
    setText('infoLatency', (S.server.latencyMs ?? '—') + ' ms');
  }

  // ------------------------------------------------------------------ expert
  const EXPERT_READONLY = new Set(['STRENGTH', 'RAWSTR', 'SWR', 'ALC', 'COMP_METER',
    'RFPOWER_METER', 'RFPOWER_METER_WATTS', 'VD_METER', 'ID_METER', 'TEMP_METER', 'SPECTRUM_EDGE_LOW', 'SPECTRUM_EDGE_HIGH']);
  const LEVEL_FR = {
    PREAMP: 'Préamplificateur', ATT: 'Atténuateur', VOXDELAY: 'Délai VOX', AF: 'Gain AF',
    RF: 'Gain RF', SQL: 'Squelch', NR: 'Niveau NR', PBT_IN: 'PBT interne', PBT_OUT: 'PBT externe',
    CWPITCH: 'Pitch CW', RFPOWER: 'Puissance TX', MICGAIN: 'Gain micro', KEYSPD: 'Vitesse CW',
    COMP: 'Compression', BKINDL: 'Délai break-in', VOXGAIN: 'Gain VOX', ANTIVOX: 'Anti-VOX',
    MONITOR_GAIN: 'Gain moniteur', NB: 'Niveau NB', RFPOWER_METER_WATTS: 'Puissance mesurée',
    USB_AF: 'Gain audio USB', AGC_TIME: 'Constante AGC', STRENGTH: 'Force du signal', SWR: 'TOS',
    ALC: 'ALC', COMP_METER: 'Mètre compression', RFPOWER_METER: 'Mètre puissance',
    VD_METER: 'Tension drain', ID_METER: 'Courant drain', TEMP_METER: 'Température',
    NOTCHF_RAW: 'Fréquence notch', SPECTRUM_SPEED: 'Vitesse scope', SPECTRUM_REF: 'Référence scope',
    SPECTRUM_AVG: 'Moyenne scope',
  };

  function levelGroup(name) {
    if (/^SPECTRUM/.test(name)) return 'SCOPE';
    if (['RFPOWER', 'MICGAIN', 'COMP', 'VOXGAIN', 'ANTIVOX', 'VOXDELAY', 'MONITOR_GAIN', 'KEYSPD', 'CWPITCH', 'BKINDL'].includes(name)) return 'ÉMISSION / CW';
    if (['STRENGTH', 'RAWSTR', 'SWR', 'ALC', 'COMP_METER', 'RFPOWER_METER', 'RFPOWER_METER_WATTS', 'VD_METER', 'ID_METER', 'TEMP_METER'].includes(name)) return 'MÈTRES';
    return 'RÉCEPTION';
  }

  function buildExpert() {
    const S = state.snapshot;
    if (!S) return;
    const sig = `${S.caps?.modelId}-${S.caps?.levels?.length}-${S.caps?.functions?.length}`;
    if (sig === state.expertSig) return;
    state.expertSig = sig;
    const body = $('#expertBody');
    const summary = $('#capsSummary');
    if (!body) return;
    const caps = S.caps || {};
    if (summary) {
      summary.innerHTML = [
        `${caps.modelName || S.server.model} · ${caps.modelId || S.server.modelId}`,
        `${(caps.levels || []).length} niveaux`,
        `${(caps.functions || []).length} fonctions`,
        `${(caps.modes || []).length} modes`,
        caps.hamlibVersion || S.server.hamlib || '',
      ].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('');
    }
    const levels = caps.levels || [];
    const groups = { 'RÉCEPTION': [], 'ÉMISSION / CW': [], 'MÈTRES': [], 'SCOPE': [], 'AUTRES': [] };
    for (const lv of levels) {
      const g = ['RÉCEPTION', 'ÉMISSION / CW', 'MÈTRES', 'SCOPE'].includes(levelGroup(lv.name)) ? levelGroup(lv.name) : 'AUTRES';
      groups[g].push(lv);
    }
    let html = '';
    for (const [g, list] of Object.entries(groups)) {
      if (!list.length) continue;
      html += `<div class="expert-section"><h4>${esc(g)}</h4>`;
      for (const lv of list) {
        const id = 'ex-' + lv.name;
        const readOnly = EXPERT_READONLY.has(lv.name);
        let control;
        if (lv.name === 'PREAMP') {
          control = `<select data-ex-select="${lv.name}"><option value="0">OFF</option><option value="10">PRE 1</option><option value="20">PRE 2</option></select>`;
        } else if (lv.name === 'ATT') {
          control = `<select data-ex-select="${lv.name}"><option value="0">OFF</option><option value="20">20 dB</option></select>`;
        } else if (lv.name === 'AGC') {
          const opts = (caps.agcLevels || []).map((a) => `<option value="${a.value}">${a.name}</option>`).join('');
          control = `<select data-ex-select="${lv.name}">${opts}</select>`;
        } else if (lv.name === 'SPECTRUM_SPEED') {
          control = `<select data-ex-select="${lv.name}"><option value="0">Lente</option><option value="1">Moyenne</option><option value="2">Rapide</option></select>`;
        } else if (lv.name === 'SPECTRUM_AVG') {
          control = `<select data-ex-select="${lv.name}"><option value="0">OFF</option><option value="1">×2</option><option value="2">×4</option><option value="3">×8</option></select>`;
        } else if (readOnly) {
          control = `<span class="ex-val" id="${id}-val">—</span>`;
        } else {
          const step = lv.step && lv.step > 0 ? lv.step : Math.max(0.01, (lv.max - lv.min) / 100);
          control = `<input type="range" id="${id}" data-ex-level="${lv.name}" min="${lv.min}" max="${lv.max}" step="${step}"><span class="ex-val" id="${id}-val">—</span>`;
        }
        html += `<div class="expert-row" title="${esc(lv.name)} · ${lv.min}…${lv.max} / ${lv.step}">
          <span class="ex-name">${esc(LEVEL_FR[lv.name] || lv.name)}<br><small style="color:#43515d">${esc(lv.name)}</small></span>
          ${control}
        </div>`;
      }
      html += '</div>';
    }
    html += `<div class="expert-section"><h4>FONCTIONS</h4><div class="expert-funcs" id="expertFuncs">${(caps.functions || []).map((f) => `<button data-ex-func="${esc(f)}">${esc(f)}</button>`).join('')}</div></div>`;
    html += `<div class="expert-section"><h4>MODES HAMLIB</h4><div class="expert-funcs">${(caps.modes || []).map((m) => `<button data-ex-mode="${esc(m)}">${esc(MODE_LABEL[m] || m)}</button>`).join('')}</div></div>`;
    body.innerHTML = html;
    updateExpertValues(S);
  }

  function updateExpertValues(S) {
    if (!S) return;
    $$('[data-ex-level]').forEach((input) => {
      const name = input.dataset.exLevel;
      const v = S.levels?.[name];
      const out = document.getElementById(input.id + '-val');
      if (out) out.textContent = levelText(name, v);
      if (v !== undefined && document.activeElement !== input) input.value = v;
      updateRangeFill(input);
    });
    $$('[data-ex-select]').forEach((sel) => {
      const name = sel.dataset.exSelect;
      const v = S.levels?.[name];
      if (v !== undefined && document.activeElement !== sel) sel.value = String(Math.round(v));
    });
    $$('[data-ex-func]').forEach((b) => b.classList.toggle('on', !!S.funcs?.[b.dataset.exFunc]));
    $$('[data-ex-mode]').forEach((b) => b.classList.toggle('on', b.dataset.exMode === S.radio.mode));
    if (!state.expertBound) {
      state.expertBound = true;
      $('#expertBody')?.addEventListener('input', (e) => {
        const input = e.target.closest('[data-ex-level]');
        if (!input) return;
        const name = input.dataset.exLevel;
        scheduleLevel(name, Number(input.value), 60);
        const out = document.getElementById(input.id + '-val');
        if (out) out.textContent = levelText(name, Number(input.value));
        updateRangeFill(input);
      });
      $('#expertBody')?.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-ex-select]');
        if (sel) { cmd('setLevel', { name: sel.dataset.exSelect, value: Number(sel.value) }); return; }
        const input = e.target.closest('[data-ex-level]');
        if (input) scheduleLevel(input.dataset.exLevel, Number(input.value), 0);
      });
      $('#expertBody')?.addEventListener('click', (e) => {
        const f = e.target.closest('[data-ex-func]');
        if (f) { if (!ensurePower()) return; cmd('setFunc', { name: f.dataset.exFunc, value: !state.snapshot?.funcs?.[f.dataset.exFunc] }); return; }
        const m = e.target.closest('[data-ex-mode]');
        if (m) { if (!ensurePower()) return; cmd('setMode', { value: m.dataset.exMode }); }
      });
    }
  }

  // ------------------------------------------------------------- CAT console
  function appendCat(entry) {
    if (!entry) return;
    state.catLog.push(entry);
    if (state.catLog.length > 400) state.catLog.splice(0, state.catLog.length - 400);
    state.lastCat = entry;
    if (state.catOpen) renderCatLog();
    if (state.snapshot) {
      renderFooter(state.snapshot);
      setText('catTabCount', state.catLog.length + ' trames');
      const last = state.lastCat;
      if (last) setText('catTabLast', `${last.dir === 'rx' ? '←' : '→'} ${String(last.cmd || '').slice(0, 70)}`);
    }
  }

  function renderCatLog() {
    const box = $('#catLog');
    if (!box) return;
    const filter = state.catFilter.trim().toLowerCase();
    const items = state.catLog
      .filter((e) => !filter || String(e.cmd || '').toLowerCase().includes(filter))
      .slice(-120)
      .reverse();
    const lines = items.map((e) => {
      const arrow = e.dir === 'rx' ? '←' : '→';
      const flag = e.ok === false ? '✗' : e.kind === 'boot' ? '·' : ' ';
      const kind = e.kind === 'boot' ? 'INIT' : e.kind === 'raw' ? 'RAW ' : '    ';
      return `${fmtTime(e.t)}  ${flag} ${kind} ${arrow} ${String(e.cmd || '').replace(/\n/g, ' \u23ce ')}`;
    });
    const nearTop = box.scrollTop < 28;
    const text = lines.join('\n');
    if (box.value !== text) {
      box.value = text;
      if (nearTop) box.scrollTop = 0;
    }
    setText('catLogCount', `${items.length} trame${items.length > 1 ? 's' : ''}`);
  }

  async function sendRawCat() {
    const input = $('#catInput');
    if (!input) return;
    const value = input.value.trim();
    if (!value) return;
    input.value = '';
    const res = await cmd('raw', { value }, { silent: true });
    if (res && res.ok === false) toast(res.error || 'Commande CAT refusée', 'error');
    if (res && res.result) toast('CAT ▸ ' + res.result, 'info', 2400);
  }

  // --------------------------------------------------------------- mémoires
  function fmtMemoryFreq(hz) {
    const n = Math.round(Number(hz) || 0);
    if (!n) return '';
    const mhz = (n / 1_000_000).toFixed(5); // 14.07400
    const [m, frac = ''] = mhz.split('.');
    const digits = (frac + '00000').slice(0, 5);
    return `${m}.${digits.slice(0, 3)}.${digits.slice(3, 5)}`;
  }

  function parseMemoryFreq(value) {
    const text = String(value || '').trim().replace(/\s|MHz/gi, '').replace(',', '.');
    if (!text) return null;
    if (!text.includes('.')) {
      const digits = text.replace(/\D/g, '');
      if (!digits) return null;
      // Format MHz court (ex. 14) ou fréquence brute en Hz.
      const hz = digits.length >= 6 ? Number(digits) : Number(digits) * 1_000_000;
      return Number.isFinite(hz) ? hz : null;
    }
    const parts = text.split('.').filter((x) => x !== '');
    if (!parts.length || !/^\d{1,2}$/.test(parts[0])) return null;
    const mhz = Number(parts[0])
      + (Number(parts[1] || 0) / 1_000)
      + (Number(parts[2] || 0) / 100_000);
    if (!Number.isFinite(mhz)) return null;
    return Math.round(mhz * 1_000_000 / 10) * 10;
  }

  function renderMemoryEditor() {
    const box = $('#memEditor');
    if (!box) return;
    if (!state.settingsOpen || state.settingsTab !== 'memo') return;
    const S = state.snapshot;
    const memories = S?.memories || state.config?.memories || [];
    let html = `<div class="mem-head" aria-hidden="true">
      <span></span>
      <span>DÉSIGNATION DE LA MÉMOIRE</span>
      <span>FRÉQUENCE</span>
      <span>MODE</span>
      <span>FILTRE</span>
      <span>TUNER</span>
      <span></span>
    </div>`;
    for (let i = 0; i < 16; i++) {
      const m = memories[i] || { name: '', freq: null, mode: 'USB', filter: 1, width: 2400, tuner: true };
      html += `<div class="mem-row ${state.memSlot === i ? 'active' : ''}" data-mem-row="${i}">
        <span class="mem-index">M${i + 1}</span>
        <input data-mem-name value="${esc(m.name || '')}" placeholder="Nom">
        <input data-mem-freq value="${fmtMemoryFreq(m.freq)}" inputmode="decimal" placeholder="00.000.00" title="Fréquence en MHz : X ou XX.XXX.XX">
        <select data-mem-mode>${MODES.slice(0, 8).map(([tok, lab]) => `<option value="${tok}" ${tok === m.mode ? 'selected' : ''}>${lab}</option>`).join('')}</select>
        <select data-mem-filter title="Filtre associé">${[1, 2, 3].map((f) => `<option value="${f}" ${f === (m.filter || 1) ? 'selected' : ''}>FIL${f}</option>`).join('')}</select>
        <select data-mem-tuner title="Tuner validé"><option value="1" ${m.tuner !== false ? 'selected' : ''}>OUI</option><option value="0" ${m.tuner === false ? 'selected' : ''}>NON</option></select>
        <span class="mem-actions"><button data-mem-clear="${i + 1}">EFFACER</button><button data-mem-store="${i + 1}">MÉMORISER</button></span>
      </div>`;
    }
    box.innerHTML = html;
    box.onclick = (e) => {
      const row = e.target.closest('[data-mem-row]');
      if (row) state.memSlot = Number(row.dataset.memRow);
      const clear = e.target.closest('[data-mem-clear]');
      if (clear) {
        const row = e.target.closest('[data-mem-row]');
        $('[data-mem-name]', row).value = '';
        $('[data-mem-freq]', row).value = '';
        $('[data-mem-mode]', row).value = 'USB';
        $('[data-mem-filter]', row).value = '1';
        $('[data-mem-tuner]', row).value = '1';
        $('[data-mem-freq]', row).focus();
        return;
      }
      const store = e.target.closest('[data-mem-store]');
      if (store) {
        state.memSlot = Number(store.dataset.memStore) - 1;
        saveMemories();
      }
    };
    $$('.chip[data-func]').forEach((c) => c.classList.toggle('on', !!S?.funcs?.[c.dataset.func]));
  }

  async function saveMemories() {
    const rows = $$('[data-mem-row]');
    const memories = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const name = $('[data-mem-name]', row)?.value || `M${i + 1}`;
      const rawFreq = $('[data-mem-freq]', row)?.value || '';
      const freq = parseMemoryFreq(rawFreq);
      const mode = $('[data-mem-mode]', row)?.value || 'USB';
      const filter = Number($('[data-mem-filter]', row)?.value) || 1;
      const tuner = $('[data-mem-tuner]', row)?.value === '1';
      if (rawFreq.trim() && (!Number.isFinite(freq) || freq < 30_000 || freq > 74_800_000)) {
        toast(`Fréquence invalide pour M${i + 1} : ${rawFreq}`, 'error', 4200);
        $('[data-mem-freq]', row)?.focus();
        return;
      }
      memories.push({ name, freq: rawFreq.trim() ? freq : null, mode, filter, width: 2400, tone: 'voice', tuner });
    }
    try {
      const res = await api('/api/memories', { memories });
      if (res.ok) {
        toast('Mémoires enregistrées', 'info', 1800);
        setText('memSaved', 'Enregistré');
        setTimeout(() => setText('memSaved', ''), 3000);
        if (state.snapshot) state.snapshot.memories = res.memories;
        renderMemoryKeys();
      }
    } catch (err) { toast('Mémoires : ' + err.message, 'error'); }
  }

  // --------------------------------------------------------- saisie fréquence
  function bindFrequencyEntry() {
    $('#freqZone')?.addEventListener('click', openFreq);
    $('#freqClose')?.addEventListener('click', closeFreq);
    const input = $('#freqInput');
    input?.addEventListener('input', () => {
      state.freqFresh = false;
      input.value = input.value.replace(/[^0-9.]/g, '').slice(0, 12);
      updateFreqPreview();
    });
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); applyFreqEntry(); }
    });
    $('#keypad')?.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.digit !== undefined) {
        if (state.freqFresh) { input.value = ''; state.freqFresh = false; }
        input.value = (input.value + b.dataset.digit).replace(/[^0-9.]/g, '');
      } else if (b.dataset.key === 'back') {
        input.value = input.value.slice(0, -1);
      } else if (b.dataset.key === 'clear') {
        input.value = '';
      } else if (b.dataset.key === 'enter') {
        applyFreqEntry();
      }
      updateFreqPreview();
    });
    $('#freqBands')?.addEventListener('click', () => {});
  }

  function openFreq() {
    if (!state.snapshot) return;
    const m = $('#freqModal');
    m.hidden = false;
    const input = $('#freqInput');
    input.value = String(roundManualTuneHz(state.displayFreq || state.snapshot.radio.freq));
    state.freqFresh = true;
    updateFreqPreview();
    setTimeout(() => { input.focus({ preventScroll: true }); input.select(); }, 20);
  }

  function closeFreq() {
    $('#freqModal').hidden = true;
  }

  function parseFreqInput(raw) {
    let s = String(raw || '').trim().replace(/\s/g, '').replace(/,/g, '.');
    if (!s || !/^[0-9.]+$/.test(s)) return null;
    const dots = (s.match(/\./g) || []).length;
    if (dots > 1) {
      const n = Number(s.replace(/\./g, ''));
      return Number.isFinite(n) ? n : null;
    }
    if (dots === 0) {
      const n = Number(s);
      return Number.isFinite(n) ? Math.round(n) : null;
    }
    const f = Number(s);
    if (!Number.isFinite(f)) return null;
    if (f < 1000) return Math.round(f * 1e6); // MHz
    if (f < 100000) return Math.round(f * 1000); // kHz
    return Math.round(f);
  }

  function updateFreqPreview() {
    const input = $('#freqInput');
    const hz = parseFreqInput(input?.value);
    const shown = hz ? roundManualTuneHz(hz) : 0;
    const prev = $('#freqPreview');
    if (prev) prev.innerHTML = (shown ? freqHTML(shown) : '—') + ' <span class="unit">Hz</span>';
  }

  function applyFreqEntry() {
    const input = $('#freqInput');
    const hz = parseFreqInput(input?.value);
    if (!hz || hz < 1000) { toast('Fréquence invalide.', 'error'); return; }
    closeFreq();
    setFrequency(hz);
  }

  // ------------------------------------------------------------------ scan
  function toggleScan() {
    if (!ensurePower()) return;
    if (state.scanOn) { stopScan(); return; }
    state.scanOn = true;
    renderKeys(state.snapshot);
    toast('Scan CAT actif — arrêt sur signal > S6', 'info', 2200);
    state.scanTimer = setInterval(() => {
      const S = state.snapshot;
      if (!S || !state.scanOn) { stopScan(); return; }
      if (S.radio.ptt) { stopScan(); toast('Scan arrêté : émission.', 'warn'); return; }
      if ((S.meter.s || 0) >= 6.2) {
        stopScan();
        toast(`Signal détecté à ${fmtHz(roundTuneHz(S.radio.freq, S))} Hz`, 'info', 3200);
        return;
      }
      lockAutoFine(S);
      applyTune((effectiveTuneStep(S) || 1000) * 4, { scan: true });
    }, 320);
  }

  function stopScan() {
    state.scanOn = false;
    if (state.scanTimer) clearInterval(state.scanTimer);
    state.scanTimer = null;
    if (state.snapshot) renderKeys(state.snapshot);
  }

  // --------------------------------------------------------------- météo QRA
  let weatherTimer = null;
  async function refreshWeather() {
    const el = $('#weatherBadge');
    const qraEl = $('#qraBadge');
    if (!el) return;
    const configuredQra = (state.config?.station?.qra || state.snapshot?.station?.qra || '').toUpperCase();
    if (qraEl) qraEl.textContent = 'QRA ' + (configuredQra || '—');
    try {
      const d = await api('/api/weather');
      if (qraEl && d.qra) qraEl.textContent = 'QRA ' + d.qra;
      if (!d.ok) {
        el.textContent = 'EXT N/D';
        el.title = d.error || 'Température extérieure indisponible';
        el.classList.remove('online');
        return;
      }
      el.textContent = `EXT ${d.temperature.toFixed(1)} °C`;
      el.title = `Température extérieure à ${d.lat}, ${d.lon} (QRA ${d.qra}) · ${d.source}`;
      el.classList.add('online');
    } catch (err) {
      el.textContent = 'EXT N/D';
      el.title = 'Température extérieure : ' + err.message;
      el.classList.remove('online');
    }
  }

  function startWeather() {
    refreshWeather();
    if (weatherTimer) clearInterval(weatherTimer);
    weatherTimer = setInterval(refreshWeather, 10 * 60 * 1000);
  }

  // --------------------------------------------------------------- horloge
  function initClock() {
    const tick = () => {
      const d = new Date();
      const tz = stationTimezone();
      setText('utcClock', fmtUtc(d));
      setText('topDate', fmtDateLong(d, tz));
      setText('topLocalClock', fmtTimeLocal(d, tz));
      setText('topLocalZone', fmtZoneName(d, tz));
      setText('scrClock', fmtUtc(d));
      setText('scrDate', fmtDateLocal(d, tz));
      setText('scrLocalClock', fmtTimeLocal(d, tz));
      setText('scrLocalZone', fmtZoneName(d, tz));
      updateSwlCountdown();
      if (!state.snapshot && !$('#bootOverlay').classList.contains('hide')) {
        const fields = state.snapshot?.boot?.fields || [];
        if (!fields.length) setText('bootStatus', state.bootStatusText);
      }
    };
    tick();
    setInterval(tick, 1000);
  }

  // ---------------------------------------------------------------- fit
  function fitStage() {
    const rig = $('#rig');
    const scaleEl = $('#rigScale');
    const stage = $('#stage');
    if (!rig || !scaleEl || !stage) return;
    // Portrait ou carré : le châssis n'est pas réduit, les colonnes sont
    // empilées par la CSS et la page défile verticalement.
    const portrait = window.matchMedia('(orientation: portrait)').matches
      || window.innerWidth <= window.innerHeight;
    if (portrait) {
      rig.style.position = 'relative';
      rig.style.left = '';
      rig.style.top = '';
      rig.style.width = '100%';
      rig.style.maxWidth = '100%';
      scaleEl.style.position = 'static';
      scaleEl.style.width = '100%';
      scaleEl.style.height = 'auto';
      scaleEl.style.transform = 'none';
      return;
    }
    const rigW = 1500;
    const rigH = rig.offsetHeight || 800;
    const viewportW = Math.min(
      stage.clientWidth || 0,
      document.documentElement.clientWidth || 0,
      window.innerWidth || 0,
    );
    const availW = viewportW - 12;
    const availH = stage.clientHeight - 10;
    if (availW <= 0 || availH <= 0) return;
    const scale = clamp(Math.min(availW / rigW, availH / rigH), 0.45, 2.5);
    rig.style.position = 'absolute';
    rig.style.width = '';
    rig.style.maxWidth = '';
    rig.style.left = '0';
    rig.style.top = '0';
    scaleEl.style.position = 'relative';
    scaleEl.style.width = Math.round(rigW * scale) + 'px';
    scaleEl.style.height = Math.round(rigH * scale) + 'px';
    scaleEl.style.transform = `scale(${scale})`;
    scaleEl.style.transformOrigin = 'top left';
  }

  // ----------------------------------------------------------------- audio
  function drawAudioLoop(ts) {
    drawAudio(ts);
  }

  // ---------------------------------------------------------------- boucle
  let lastAudioLevel = 0;
  function loop(ts) {
    if (document.hidden) { requestAnimationFrame(loop); return; }
    animateMeter(ts);
    // En mode Fluide, le canvas est redessiné à 30 images/s pendant
    // l'interpolation entre deux trames CI-V. En Brut on garde 10 images/s.
    const sc = state.scope;
    const threeD = state.snapshot?.scope?.spectrum3d === true;
    const fluid = !threeD && scopeDisplayMode(state.snapshot) === 'FLUID';
    if (!fluid) sc.interpActive = false;
    if (sc.interpActive && ts >= sc.interpStart + sc.interpDuration) {
      sc.interpActive = false;
      sc.dirty = true;
    }
    const minDrawMs = fluid ? 16 : 90;
    if ((sc.dirty || (fluid && sc.interpActive)) && ts - (sc.lastDrawAt || 0) >= minDrawMs) {
      sc.dirty = false;
      sc.lastDrawAt = ts;
      drawScope();
    }
    if (state.audio.active) {
      drawAudioLoop(ts);
      if (ts - lastAudioLevel > 160) {
        lastAudioLevel = ts;
        if (state.snapshot) renderFooter(state.snapshot);
      }
    }
    if (state.txAudio.active) drawTxAudio(ts);
    if (state.cw.open && !state.cw.integrated) drawCwSpectrum(ts);
    if (state.rtty.open && state.modeIntegrated !== 'rtty') drawRttySpectrum(ts);
    if (state.sstv.open && state.modeIntegrated !== 'sstv') drawSstvSpectrum(ts);
    if (state.js8.open && state.modeIntegrated !== 'js8') drawJs8Spectrum(ts);
    if (state.rade.open) drawRadeSpectra(ts);
    if (ts - state.lastPotBar > 120) {
      state.lastPotBar = ts;
      updatePotBars();
      updateVuAudioMeter();
    }
    requestAnimationFrame(loop);
  }

  // --------------------------------------------------------------- toasts
  // Les anciennes barres flottantes ont été supprimées. Les messages
  // restent disponibles dans la console du navigateur pour le diagnostic.
  function toast(message, type = 'info', duration = 3200) {
    void duration;
    if (!message) return;
    const line = '[UI:' + type + '] ' + message;
    if (type === 'error') console.error(line);
    else if (type === 'warn') console.warn(line);
    else console.info(line);
  }

  // --------------------------------------------------------------- i18n
  const I18N_CATALOGS = {
    en: window.SHACKCORE_I18N_EN || null,
    es: window.SHACKCORE_I18N_ES || null,
    it: window.SHACKCORE_I18N_IT || null,
    pt: window.SHACKCORE_I18N_PT || null,
  };
  let i18nActive = false;
  let i18nCatalog = null;
  let i18nObserver = null;
  let i18nPatterns = [];

  function i18nCore(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function i18nText(text, depth = 0) {
    if (!i18nActive || !i18nCatalog) return text;
    const raw = String(text ?? '');
    const core = i18nCore(raw);
    if (!core || !/[A-Za-zÀ-ÿ]/.test(core)) return text;
    const exact = i18nCatalog.map?.[core];
    if (exact) {
      const lead = (raw.match(/^\s*/) || [''])[0];
      const trail = (raw.match(/\s*$/) || [''])[0];
      return lead + exact + trail;
    }
    for (const p of i18nPatterns) {
      if (!p.re.test(core)) continue;
      const translated = core.replace(p.re, p.en);
      return depth < 2 ? i18nText(translated, depth + 1) : translated;
    }
    return text;
  }

  function i18nSkip(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el) return false;
    return !!el.closest('script,style,code,pre,textarea,input,.cat-log,.mercury-log,.mercury-debug,.cw-decoded,.js8-log,.boot-log,.startup-log,[data-i18n-skip]');
  }

  function i18nNode(node) {
    if (!i18nActive || !node) return;
    if (node.nodeType === 3) {
      if (i18nSkip(node)) return;
      const translated = i18nText(node.nodeValue);
      if (translated !== node.nodeValue) node.nodeValue = translated;
      return;
    }
    if (node.nodeType !== 1) return;
    if (!i18nSkip(node)) {
      for (const attr of ['title', 'placeholder', 'aria-label', 'alt']) {
        const val = node.getAttribute?.(attr);
        if (val) {
          const translated = i18nText(val);
          if (translated !== val) node.setAttribute(attr, translated);
        }
      }
    }
    for (const child of node.childNodes) i18nNode(child);
  }

  function applyI18n(language) {
    const catalog = I18N_CATALOGS[language];
    if (!catalog || language === 'fr' || i18nActive) return;
    i18nActive = true;
    i18nCatalog = catalog;
    i18nPatterns = (catalog.patterns || []).map((p) => {
      try { return { re: new RegExp(p.re), en: p.en }; } catch (_) { return null; }
    }).filter(Boolean).sort((a, b) => b.re.source.length - a.re.source.length);
    document.documentElement.lang = language;
    try { tzFormatCache.clear(); } catch (_) {}
    try {
      const proto = CanvasRenderingContext2D.prototype;
      if (!proto.__i18nPatched) {
        proto.__i18nPatched = true;
        const fill = proto.fillText;
        const stroke = proto.strokeText;
        proto.fillText = function (text, ...args) { return fill.call(this, i18nText(String(text)), ...args); };
        proto.strokeText = function (text, ...args) { return stroke.call(this, i18nText(String(text)), ...args); };
      }
    } catch (_) {}
    i18nNode(document.body);
    if (document.title) document.title = i18nText(document.title);
    i18nObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'characterData') i18nNode(m.target);
        else if (m.type === 'childList') for (const n of m.addedNodes) i18nNode(n);
        else if (m.type === 'attributes') i18nNode(m.target);
      }
    });
    i18nObserver.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label', 'alt'],
    });
  }

  // --------------------------------------------------------------- helpers
  function toggle(sel, condition) {
    const el = $(sel);
    if (!el) return;
    el.hidden = !condition;
    el.classList.toggle('hidden', !condition);
  }

  function isTyping() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (!(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable)) return false;
    if (el.disabled || el.readOnly) return false;
    // Un champ situé dans une fenêtre fermée (RADE, réglages, etc.) ne doit
    // pas bloquer la barre d'espace sur l'écran principal.
    if (el.closest('[hidden]')) return false;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility()) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  // ===================== LIBELLÉS BLANCS (1.0.23) =====================
  // Les intitulés de boutons et les titres passent en blanc éclatant.
  // Les textes déjà colorés en orange/rouge/jaune (consignes, alertes,
  // boutons d'émission…) sont détectés par leur couleur calculée et
  // conservés tels quels.
  const BRIGHT_SELECTOR = [
    'button', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'label', '.field',
    '.pot-head span', '.slider-row > label', '.panel-title h3',
    '.cw-card-head h3', '.cw-card-head > span', '.io-head h4',
    '.meter-title', '.power-text', '.mode-main', '.mode-sub',
    '.mem-row label', '.knob-values span', '.audio-gains-title',
    '.rade-gains-title', '.cw-kicker', '.modal-kicker', '.topbar-title',
    '.top-clock .top-date',
  ].join(',');

  let brightObserver = null;
  let brightTimer = null;
  let brightApplying = false;
  const brightRoots = new Set();

  function directText(el) {
    if (!el) return false;
    for (const node of el.childNodes) {
      if (node.nodeType === 3 && node.textContent.trim()) return true;
    }
    return false;
  }

  function warmTextColor(value) {
    const m = String(value || '').match(/rgba?\(([^)]+)\)/);
    if (!m) return false;
    const parts = m[1].split(',').map((v) => Number(v.trim()));
    const [r, g, b] = parts;
    if (![r, g, b].every(Number.isFinite)) return false;
    // Orange, ambre, jaune et rouge : conserver la couleur sémantique.
    return r >= 140 && r > g * 1.12 && g >= b * 1.05 && (r - b) > 35;
  }

  function markBright(el) {
    if (!el || el.nodeType !== 1 || !directText(el)) return;
    if (/^(INPUT|SELECT|TEXTAREA|OPTION)$/.test(el.tagName)) return;
    if (warmTextColor(getComputedStyle(el).color)) {
      el.classList.remove('sp-bright');
    } else {
      el.classList.add('sp-bright');
    }
  }

  function applyBrightLabels(root = document.body) {
    if (!root || brightApplying) return;
    brightApplying = true;
    if (brightObserver) brightObserver.disconnect();
    try {
      const scope = root.nodeType === 1 ? root : document.body;
      if (scope.matches?.(BRIGHT_SELECTOR)) markBright(scope);
      if (scope.querySelectorAll) {
        for (const el of scope.querySelectorAll(BRIGHT_SELECTOR)) {
          markBright(el);
          for (const child of el.querySelectorAll('*')) markBright(child);
        }
      }
      markBright(scope);
    } finally {
      if (brightObserver) {
        brightObserver.observe(document.body, {
          childList: true, subtree: true, attributes: true, attributeFilter: ['class'],
        });
      }
      brightApplying = false;
    }
  }

  function scheduleBrightLabels(root = document.body) {
    if (brightTimer || document.hidden) return;
    const scope = root?.nodeType === 1 ? root : document.body;
    if (scope === document.body) brightRoots.clear();
    brightRoots.add(scope);
    brightTimer = setTimeout(() => {
      brightTimer = null;
      const roots = [...brightRoots];
      brightRoots.clear();
      if (roots.includes(document.body)) applyBrightLabels(document.body);
      else for (const r of roots) if (r.isConnected) applyBrightLabels(r);
    }, 120);
  }

  // Démarrage.
  init();
  brightObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'attributes') scheduleBrightLabels(m.target);
      for (const n of m.addedNodes || []) {
        if (n.nodeType === 1) scheduleBrightLabels(n);
      }
    }
  });
  brightObserver.observe(document.body, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['class'],
  });
  applyBrightLabels();
  window.addEventListener('resize', () => scheduleBrightLabels(document.body));

})();
