'use strict';

/**
 * Émission de texte CW avec le keyer interne de l'IC-7300 via Hamlib.
 * Contrôleur indépendant, sans dépendance à un service externe.
 */

const MORSE_TABLE = {
  '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E', '..-.': 'F',
  '--.': 'G', '....': 'H', '..': 'I', '.---': 'J', '-.-': 'K', '.-..': 'L',
  '--': 'M', '-.': 'N', '---': 'O', '.--.': 'P', '--.-': 'Q', '.-.': 'R',
  '...': 'S', '-': 'T', '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X',
  '-.--': 'Y', '--..': 'Z',
  '-----': '0', '.----': '1', '..---': '2', '...--': '3', '....-': '4',
  '.....': '5', '-....': '6', '--...': '7', '---..': '8', '----.': '9',
  '.-.-.-': '.', '--..--': ',', '..--..': '?', '.----.': "'", '-.-.--': '!',
  '-..-.': '/', '-.--.': '(', '-.--.-': ')', '---...': ':', '-.-.-.': ';',
  '-...-': '=', '.-.-.': '+', '-....-': '-', '..--.-': '_', '.-..-.': '"',
  '...-..-': '$', '.--.-.': '@',
};
const MORSE = Object.fromEntries(Object.entries(MORSE_TABLE).map(([code, ch]) => [ch, code]));
const SENDABLE = /[A-Z0-9/?.,:'()=+"@ ^-]/;
const MAX_CHARS = 300;
const MAX_SECONDS = 150; // sous la limite PTT de 3 minutes
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function cleanCwText(text) {
  const upper = String(text || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const dropped = new Set();
  let out = '';
  for (const ch of upper) {
    if (SENDABLE.test(ch)) out += ch;
    else dropped.add(ch);
  }
  return { text: out.replace(/ {2,}/g, ' ').trim(), dropped: [...dropped] };
}

/** Estimation PARIS, sans tenir compte des prosignes au-delà de ^. */
function cwSeconds(text, wpm) {
  let units = 0;
  const words = String(text || '').split(' ').filter(Boolean);
  words.forEach((word, wi) => {
    if (wi > 0) units += 7;
    let joined = 0;
    [...word].forEach((ch, ci) => {
      if (ch === '^') { joined = 2; return; }
      const code = MORSE[ch];
      units += code ? [...code].reduce((n, el) => n + (el === '-' ? 3 : 1), 0) + (code.length - 1) : 10;
      const last = ci === word.length - 1;
      if (!last) units += joined === 2 ? 1 : 3;
      if (joined) joined -= 1;
    });
  });
  return (units * 1.2) / clamp(Number(wpm) || 20, 6, 48);
}

class CwTxController {
  constructor(rig) {
    this.rig = rig;
    this._token = 0;
    this._sender = null;
    this._saved = null;
    this._state = {
      active: false, status: 'idle', text: '', wpm: 20, chars: 0,
      durationSec: 0, startedAt: null, endedAt: null, error: null,
    };
  }

  status() {
    return { ...this._state };
  }

  _set(patch) {
    this._state = { ...this._state, ...patch };
    if (this.rig) this.rig.emit('cw', this.status());
  }

  async send(text, wpm) {
    if (this._state.active) return { ok: false, error: 'Une émission CW est déjà en cours' };
    const rig = this.rig;
    if (!rig || !rig.connected) return { ok: false, error: 'CAT hors ligne' };
    if (!rig.powered) return { ok: false, error: 'Poste en veille' };
    const mode = String(rig.radio.mode || '').toUpperCase();
    if (!['CW', 'CWR', 'CW-R'].includes(mode)) {
      return { ok: false, error: 'Le poste doit être en CW ou CW-R' };
    }
    const { text: clean, dropped } = cleanCwText(text);
    if (!clean) return { ok: false, error: 'Message CW vide' };
    if (clean.length > MAX_CHARS) return { ok: false, error: `Maximum ${MAX_CHARS} caractères` };
    const speed = clamp(Math.round(Number(wpm) || 20), 6, 48);
    const durationSec = cwSeconds(clean, speed);
    if (durationSec > MAX_SECONDS) {
      return { ok: false, error: `Message trop long (${Math.ceil(durationSec / 60)} min) : limite ${MAX_SECONDS / 60} min` };
    }
    if (!rig.caps.functions.includes('SEND_MORSE')) {
      return { ok: false, error: 'Le keyer CW Hamlib n’est pas disponible sur ce poste' };
    }

    const token = ++this._token;
    this._set({
      active: true, status: 'sending', text: clean, wpm: speed,
      chars: clean.length, durationSec, startedAt: Date.now(),
      endedAt: null, error: null,
    });

    let prevSpeed = null;
    let prevBreakIn = null;
    let changedSpeed = false;
    let changedBreakIn = false;
    try {
      prevSpeed = await rig.getLevel('KEYSPD').catch(() => null);
      if (prevSpeed === null && rig.levels.KEYSPD !== undefined) prevSpeed = rig.levels.KEYSPD;
      if (rig.caps.functions.includes('SBKIN')) {
        prevBreakIn = await rig.getFunc('SBKIN').catch(() => null);
      }
      const speedRes = await rig.setLevel('KEYSPD', speed);
      if (!speedRes.ok) throw new Error(speedRes.error || 'Réglage de vitesse CW refusé');
      changedSpeed = true;
      if (rig.caps.functions.includes('SBKIN')) {
        const bkin = await rig.setFunc('SBKIN', 1);
        if (!bkin.ok) throw new Error(bkin.error || 'Activation du break-in refusée');
        changedBreakIn = true;
      }
      this._saved = { changedSpeed, changedBreakIn, prevSpeed, prevBreakIn, speed };
      if (!this._state.active || this._token !== token) throw new Error('Émission CW annulée');
      const sent = await rig.request(`b ${clean}`, 1, { log: true, timeout: 5000 });
      if (!sent.ok) throw new Error(sent.error || 'Envoi CW refusé par le poste');
      // Le keyer travaille en arrière-plan ; on suit l'état PTT jusqu'au retour au repos.
      this._sender = this._monitor(token, changedSpeed, changedBreakIn, prevSpeed, prevBreakIn, speed);
      return { ok: true, ...this.status(), dropped };
    } catch (err) {
      await this._restore(changedSpeed, changedBreakIn, prevSpeed, prevBreakIn, speed, token);
      this._saved = null;
      this._set({ active: false, status: 'error', error: err.message, endedAt: Date.now() });
      return { ok: false, error: err.message };
    }
  }

  async _monitor(token, changedSpeed, changedBreakIn, prevSpeed, prevBreakIn, speed) {
    const deadline = Date.now() + this._state.durationSec * 1000 + 20000;
    let sawTx = false;
    try {
      while (this._token === token && this._state.active && Date.now() < deadline) {
        const t = await this.rig.request('t', 1, { timeout: 2000 }).catch(() => null);
        if (t && t.ok) {
          const on = String(t.lines[0] || '').trim() !== '0';
          if (on) sawTx = true;
          else if (sawTx) break;
        }
        await sleep(300);
      }
      if (this._token !== token) return;
      await this._restore(changedSpeed, changedBreakIn, prevSpeed, prevBreakIn, speed, token);
      if (this._token !== token) return;
      this._saved = null;
      this._set({
        active: false,
        status: sawTx ? 'sent' : 'error',
        endedAt: Date.now(),
        error: sawTx ? null : 'Fin d’émission non confirmée par le poste',
      });
    } catch (err) {
      if (this._token === token) {
        this._set({ active: false, status: 'error', error: err.message, endedAt: Date.now() });
      }
    } finally {
      if (this._token === token) this._sender = null;
    }
  }

  async _restore(changedSpeed, changedBreakIn, prevSpeed, prevBreakIn, speed, token) {
    const rig = this.rig;
    if (!rig) return;
    // Ne pas toucher aux réglages tant que le poste émet.
    for (let i = 0; i < 12; i++) {
      const t = await rig.request('t', 1, { timeout: 1200 }).catch(() => null);
      if (!t || !t.ok || String(t.lines[0] || '').trim() === '0') break;
      await sleep(250);
    }
    if (changedSpeed && prevSpeed !== null && Number.isFinite(Number(prevSpeed))) {
      await rig.setLevel('KEYSPD', Number(prevSpeed)).catch(() => {});
    }
    if (changedBreakIn && prevBreakIn !== null && Number.isFinite(Number(prevBreakIn))) {
      await rig.setFunc('SBKIN', Number(prevBreakIn) ? 1 : 0).catch(() => {});
    }
    if (token !== undefined && this._token !== token) return;
  }

  async stop(reason = 'stopped') {
    if (!this._state.active) {
      this._set({ status: 'idle', active: false, error: null });
      return { ok: true };
    }
    const token = ++this._token;
    const saved = this._saved;
    this._set({ active: false, status: reason === 'sent' ? 'sent' : 'stopped', endedAt: Date.now() });
    const rig = this.rig;
    if (rig) {
      await rig.request('\\stop_morse', 1, { timeout: 2000 }).catch(() => null);
      // Sécurité : si le keyer ne s'arrête pas, on relâche le PTT.
      await sleep(250);
      const t = await rig.request('t', 1, { timeout: 1200 }).catch(() => null);
      if (t && t.ok && String(t.lines[0] || '').trim() !== '0') {
        await rig.setPtt(false).catch(() => {});
      }
      if (saved) {
        await this._restore(saved.changedSpeed, saved.changedBreakIn,
          saved.prevSpeed, saved.prevBreakIn, saved.speed, token);
      }
    }
    this._saved = null;
    this._sender = null;
    return { ok: true };
  }
}

module.exports = { CwTxController, cleanCwText, cwSeconds };
