'use strict';

const { EventEmitter } = require('events');
const { HamlibRig, defaultRadio } = require('./hamlib-rig');
const { fallbackCaps } = require('./caps');
const { saveConfig } = require('./config');

/**
 * Chef d'orchestre : relie l'interface au moteur Hamlib/rigctld,
 * relaie les événements CAT et conserve les mémoires côté serveur.
 */
class RigManager extends EventEmitter {
  constructor(config) {
    super();
    this.config = config;
    this.rig = null;
    this.ready = false;
    this.restarting = false;
    this.lastCat = null;
  }

  async start() {
    if (this.rig) await this.stop();
    this.rig = new HamlibRig(this.config);
    this.rig.on('cat', (entry) => {
      this.lastCat = entry;
      this.emit('cat', entry);
    });
    this.rig.on('boot', (entry) => this.emit('boot', entry));
    this.rig.on('status', (entry) => this.emit('status', entry));
    this.rig.on('error', (err) => this.emit('status', { connected: false, error: err.message }));
    this.rig.on('ptt', (on) => {
      this.emit('ptt', on);
      if (on) this.pttSince = Date.now(); else this.pttSince = null;
    });
    this.rig.on('cw', (status) => this.emit('cw', status));
    this.rig.on('memories', (memories) => {
      this.config.memories = memories;
      try { saveConfig(this.config); } catch (err) { this.emit('warning', err.message); }
      this.emit('memories', memories);
    });
    await this.rig.start();
    this.ready = true;
    // Au démarrage, un poste laissé en veille doit pouvoir être rallumé
    // automatiquement. On tente le réveil CI-V une seule fois.
    if (!this.rig.connected && this.rig.lastError
        && !/introuvable|permission|refus/i.test(String(this.rig.lastError))) {
      this.emit('status', { message: 'Poste silencieux — tentative de réveil automatique…', connected: false });
      try {
        const wake = await this.rig.command('power', { value: true });
        if (wake?.ok) this.emit('status', { message: 'Poste réveillé au démarrage', connected: !!this.rig.connected });
      } catch (err) {
        console.warn('[CAT] réveil automatique impossible :', err.message);
      }
    }
    // Le moteur HamlibRig est seul responsable de l'état
    // « connecté » : on ne doit jamais annoncer CAT OK si le poste
    // ne répond pas sur le port série.
    if (!this.rig.connected && this.rig.lastError) {
      this.emit('status', { connected: false, error: this.rig.lastError });
    }
  }

  async stop() {
    this.ready = false;
    if (this.rig) {
      const rig = this.rig;
      this.rig = null;
      await rig.stop().catch(() => {});
    }
  }

  async restart() {
    if (this.restarting) return;
    this.restarting = true;
    this.emit('status', { message: 'Redémarrage de la liaison CAT…', connected: false });
    try {
      await this.stop();
      await this.start();
    } catch (err) {
      this.emit('status', { connected: false, error: err.message });
    } finally {
      this.restarting = false;
    }
  }

  getState() {
    if (!this.rig) return this.placeholderState();
    return this.rig.snapshot();
  }

  getStatus() {
    return {
      ready: this.ready,
      restarting: this.restarting,
      rig: this.rig ? this.rig.status() : null,
      lastCat: this.lastCat,
    };
  }

  placeholderState() {
    const caps = fallbackCaps();
    return {
      server: {
        mode: this.config.rig.mode, connected: false, powered: false,
        model: 'IC-7300', modelId: 3073, port: this.config.rig.port,
        baud: this.config.rig.baud, civAddr: this.config.rig.civAddr,
        pollMs: this.config.rig.pollMs, latencyMs: 0, error: 'Initialisation…',
        hamlib: '—', since: Date.now(),
      },
      radio: {
        ...defaultRadio(), freq: 14_074_000, freqTx: 14_074_000,
        band: '20m', bandLow: 14_000_000, bandHigh: 14_350_000,
        modeLabel: 'USB', ritOffset: 0, xitOffset: 0, powerWatts: 50,
      },
      meter: { s: 0, raw: 0, dbm: -127, over: null, power: 0, swr: 1, alc: 0, comp: 0, vd: 13.8, id: 0, temp: 31 },
      levels: {},
      funcs: {},
      caps,
      scope: {
        center: 14_074_000, span: this.config.scope.span, bins: [],
        speed: this.config.scope.speed, avg: this.config.scope.avg,
        ref: this.config.scope.ref, hold: false, palette: this.config.scope.palette,
        modeSetting: String(this.config.scope.mode || 'FIX').toUpperCase() === 'CENTER' ? 'CENTER' : 'FIX',
        displayMode: String(this.config.scope.displayMode || 'FLUID').toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID',
        spectrum3d: this.config.scope.spectrum3d === true,
        peak: true, waterfallAvg: this.config.scope.waterfallAvg ?? 4, source: 'none', marker: null,
      },
      audio: { level: 0, peak: 0, source: 'none', active: false },
      boot: { done: false, fields: [], progress: 0, startedAt: Date.now() },
      cat: { count: 0, last: null },
      memories: this.config.memories,
      station: this.config.station,
      timestamp: Date.now(),
    };
  }

  async command(action, payload) {
    if (!this.rig) return { ok: false, error: 'Moteur CAT non initialisé' };
    try {
      return await this.rig.command(action, payload);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async setPtt(on) {
    if (!this.rig) return { ok: false, error: 'Moteur CAT non initialisé' };
    if (on) this.pttSince = Date.now();
    try {
      const res = await this.rig.command('setPtt', { value: !!on });
      if (!res.ok) this.pttSince = null;
      return res;
    } catch (err) {
      this.pttSince = null;
      return { ok: false, error: err.message };
    }
  }

  get pttActive() {
    return !!this.rig?.radio?.ptt;
  }

  get ptt() {
    return this.pttActive;
  }

  setMemories(memories) {
    this.config.memories = memories;
    if (this.rig) this.rig.memories = memories;
    try { saveConfig(this.config); } catch (err) { this.emit('warning', err.message); }
    this.emit('memories', memories);
    return { ok: true, memories };
  }
}

module.exports = { RigManager };
