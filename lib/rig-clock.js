'use strict';

/**
 * Synchronisation de l'horloge de l'IC-7300.
 *
 * L'IC-7300 ne règle pas les secondes par CI-V (commande 1A 05 00 95 :
 * heures + minutes). On attend donc le début d'une minute pour envoyer
 * l'heure, puis l'offset UTC et la date. L'ordre heure → offset → date est
 * celui qui fonctionne sur cet IC-7300 ; l'ordre date → heure → offset
 * utilisé par certaines versions de Hamlib laisse l'heure inchangée.
 */

const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);

const IC7300_MODEL = 3073;
const HOUR_MS = 60 * 60 * 1000;
const RETRY_MS = 60 * 1000;

function bcd(value) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > 99) throw new RangeError('Valeur BCD hors plage');
  return ((Math.floor(n / 10) & 0x0f) << 4) | (n % 10);
}

function localClockParts(date = new Date(), timeZone = '') {
  const tz = String(timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const utcOffsetMinutes = Math.round((localAsUtc - date.getTime()) / 60000);
  return { year, month, day, hour, minute, second, utcOffsetMinutes, timeZone: tz };
}

function icomClockFrames(parts, model = IC7300_MODEL) {
  if (Number(model) !== IC7300_MODEL) {
    throw new Error('Réglage d’horloge CI-V automatisé disponible uniquement pour l’IC-7300.');
  }
  const year = Math.trunc(Number(parts.year));
  const month = Math.trunc(Number(parts.month));
  const day = Math.trunc(Number(parts.day));
  const hour = Math.trunc(Number(parts.hour));
  const minute = Math.trunc(Number(parts.minute));
  const offset = Math.trunc(Number(parts.utcOffsetMinutes));
  if (!(year >= 2000 && year <= 2099) || month < 1 || month > 12 || day < 1 || day > 31
      || hour < 0 || hour > 23 || minute < 0 || minute > 59 || !Number.isFinite(offset)) {
    throw new RangeError('Date/heure invalide pour l’horloge CI-V');
  }
  const absOffset = Math.abs(offset);
  const offsetHours = Math.floor(absOffset / 60);
  const offsetMinutes = absOffset % 60;
  if (offsetHours > 14 || offsetMinutes > 59) throw new RangeError('Offset UTC hors plage IC-7300');

  // Ordre important : heure, puis offset, puis date (voir en-tête).
  const time = [0x1A, 0x05, 0x00, 0x95, bcd(hour), bcd(minute)];
  const offsetFrame = [0x1A, 0x05, 0x00, 0x96, bcd(offsetHours), bcd(offsetMinutes), offset < 0 ? 1 : 0];
  const date = [0x1A, 0x05, 0x00, 0x94, bcd(Math.floor(year / 100)), bcd(year % 100), bcd(month), bcd(day)];
  return [time, offsetFrame, date];
}

function nextMinuteDelay(now = new Date(), leadMs = 100) {
  const next = new Date(now.getTime());
  next.setSeconds(0, 0);
  next.setMinutes(next.getMinutes() + 1);
  return Math.max(0, next.getTime() - now.getTime() + leadMs);
}

async function systemTimeSynchronized() {
  if (process.platform !== 'linux') return true;
  try {
    const { stdout } = await execFileAsync('timedatectl', ['show', '--property=NTPSynchronized', '--value'], { timeout: 3000 });
    return /^yes$/i.test(String(stdout).trim());
  } catch (err) {
    // Sur une installation sans timedatectl, on ne bloque pas le réglage.
    return err?.code === 'ENOENT';
  }
}

class RigClockSync {
  constructor(manager, options = {}) {
    this.manager = manager;
    this.getTimeZone = options.getTimeZone || (() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    this.intervalMs = Math.max(60 * 1000, Number(options.intervalMs) || HOUR_MS);
    this.retryMs = Math.max(1000, Number(options.retryMs) || RETRY_MS);
    this.now = options.now || (() => new Date());
    this.isTimeSynchronized = options.isTimeSynchronized || systemTimeSynchronized;
    this.log = options.log || (() => {});
    this.timer = null;
    this.running = false;
    this.busy = false;
    this.lastSyncAt = 0;
    this.lastError = '';
    this.ntpWarned = false;
    this.onStatus = (entry) => {
      if (!this.running || !entry?.connected) return;
      if (this.lastSyncAt && Date.now() - this.lastSyncAt < 5 * 60 * 1000) return;
      this._scheduleNextMinute();
    };
  }

  status() {
    return { running: this.running, lastSyncAt: this.lastSyncAt, lastError: this.lastError };
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.manager.on('status', this.onStatus);
    this._scheduleNextMinute();
  }

  stop() {
    this.running = false;
    this.manager.removeListener?.('status', this.onStatus);
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
  }

  _schedule(delay) {
    if (!this.running) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this._tick();
    }, Math.max(0, delay));
    this.timer.unref?.();
  }

  _scheduleNextMinute() {
    this._schedule(nextMinuteDelay(this.now()));
  }

  _scheduleRetry() {
    this._schedule(this.retryMs);
  }

  async _tick() {
    if (!this.running || this.busy) return;
    const rig = this.manager?.rig;
    if (!rig || !rig.connected || this.manager.pttActive) {
      this._scheduleRetry();
      return;
    }
    if (this.now().getSeconds() > 5) {
      this._scheduleNextMinute();
      return;
    }
    this.busy = true;
    try {
      if (!(await this.isTimeSynchronized())) {
        if (!this.ntpWarned) {
          this.ntpWarned = true;
          this.log('[horloge] heure système non synchronisée NTP : réglage du poste différé.');
        }
        this._scheduleRetry();
        return;
      }
      this.ntpWarned = false;
      const parts = localClockParts(this.now(), this.getTimeZone());
      const res = await this.manager.command('setClock', parts);
      if (!res?.ok) {
        this.lastError = res?.error || 'Réglage CI-V refusé';
        this.log('[horloge] échec du réglage IC-7300 : ' + this.lastError);
        this._scheduleRetry();
        return;
      }
      this.lastSyncAt = Date.now();
      this.lastError = '';
      const tz = parts.utcOffsetMinutes;
      const sign = tz < 0 ? '-' : '+';
      const abs = Math.abs(tz);
      const stamp = `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')} ${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
      this.log(`[horloge] IC-7300 réglée : ${stamp} (UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')})`);
      this._schedule(this.intervalMs);
    } catch (err) {
      this.lastError = err.message || String(err);
      this.log('[horloge] échec du réglage IC-7300 : ' + this.lastError);
      this._scheduleRetry();
    } finally {
      this.busy = false;
    }
  }
}

module.exports = {
  IC7300_MODEL, HOUR_MS, RETRY_MS,
  bcd, localClockParts, icomClockFrames, nextMinuteDelay,
  systemTimeSynchronized, RigClockSync,
};
