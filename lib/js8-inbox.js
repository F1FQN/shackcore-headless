'use strict';

const fs = require('fs');
const path = require('path');

/** Boîte de réception JS8 persistante, stockée en JSON à côté de la config. */
class Js8Inbox {
  constructor(file, callsign = '') {
    this.file = file;
    this.callsign = String(callsign || '').toUpperCase();
    this.items = [];
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (Array.isArray(raw?.items)) this.items = raw.items.slice(-500);
    } catch (_) {}
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ items: this.items }, null, 2));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('[js8-inbox] sauvegarde :', err.message);
    }
  }

  setCallsign(callsign) {
    this.callsign = String(callsign || '').toUpperCase();
  }

  add(from, text, at = Date.now()) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return null;
    const msg = {
      id: 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      at,
      from: String(from || '?').toUpperCase(),
      to: this.callsign,
      text: clean,
      read: false,
    };
    this.items.push(msg);
    if (this.items.length > 500) this.items.splice(0, this.items.length - 500);
    this.save();
    return msg;
  }

  list() {
    return { callsign: this.callsign, unread: this.items.filter((m) => !m.read).length, items: this.items.slice().reverse() };
  }

  markRead(id) {
    const m = this.items.find((x) => x.id === id);
    if (!m) return false;
    m.read = true; this.save(); return true;
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((x) => x.id !== id);
    if (this.items.length !== before) { this.save(); return true; }
    return false;
  }

  clear() {
    this.items = []; this.save();
  }
}

module.exports = { Js8Inbox };
