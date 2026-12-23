'use strict';

const fs = require('fs');
const path = require('path');

const MAX_ENTRIES = 5000;
const VERSION = require('../package.json').version;

function clampText(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

function normalizeUtc(value) {
  const raw = String(value ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return raw;
  const date = raw ? new Date(raw) : new Date();
  if (!Number.isFinite(date.getTime())) return new Date().toISOString().slice(0, 16);
  return date.toISOString().slice(0, 16);
}

function normalizeEntry(raw = {}) {
  const call = clampText(raw.call, 20).toUpperCase().replace(/\s+/g, '');
  if (!call) throw new Error('Indicatif requis.');
  const freq = Number(raw.freq);
  const band = clampText(raw.band, 12).toLowerCase();
  return {
    call,
    utc: normalizeUtc(raw.utc),
    band,
    freq: Number.isFinite(freq) && freq > 0 ? Math.round(freq * 1e6) / 1e6 : null,
    mode: clampText(raw.mode, 16).toUpperCase(),
    rstSent: clampText(raw.rstSent, 12).toUpperCase(),
    rstRcvd: clampText(raw.rstRcvd, 12).toUpperCase(),
    grid: clampText(raw.grid, 12).toUpperCase(),
    name: clampText(raw.name, 60),
    notes: clampText(raw.notes, 2000),
  };
}

function adifField(name, value) {
  if (value === null || value === undefined || value === '') return '';
  const text = String(value).replace(/[<>]/g, ' ').replace(/\r?\n/g, ' ');
  return `<${name}:${text.length}>${text}`;
}

function parseAdifDate(value, time) {
  const date = String(value || '').replace(/[^0-9]/g, '');
  const tm = String(time || '').replace(/[^0-9]/g, '').padEnd(6, '0');
  if (date.length < 8) return '';
  return `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${tm.slice(0, 2)}:${tm.slice(2, 4)}`;
}

function parseAdif(text) {
  const fields = [];
  const body = String(text || '');
  let pos = 0;
  while (pos < body.length) {
    const open = body.indexOf('<', pos);
    if (open < 0) break;
    const close = body.indexOf('>', open + 1);
    if (close < 0) break;
    const tag = body.slice(open + 1, close).trim();
    const nameMatch = /^([A-Za-z0-9_]+)(?::[^:]*)?$/.exec(tag);
    if (!nameMatch) { pos = close + 1; continue; }
    const name = nameMatch[1].toUpperCase();
    if (name === 'EOH' || name === 'EOR' || name === 'ADIF_VER' || name === 'PROGRAMID' || name === 'PROGRAMVERSION') {
      if (name === 'EOR' && fields.length) { fields.push({ __eor: true }); }
      pos = close + 1;
      continue;
    }
    const next = body.indexOf('<', close + 1);
    const value = (next < 0 ? body.slice(close + 1) : body.slice(close + 1, next)).trim();
    fields.push({ name, value });
    pos = next < 0 ? body.length : next;
  }
  const out = [];
  let current = {};
  for (const f of fields) {
    if (f.__eor) {
      if (current.CALL) out.push(current);
      current = {};
      continue;
    }
    current[f.name] = f.value;
  }
  if (current.CALL) out.push(current);
  return out;
}

class QsoLog {
  constructor(file) {
    this.file = file;
    this.items = [];
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.items = Array.isArray(raw?.items) ? raw.items.slice(-MAX_ENTRIES) : [];
    } catch (_) {
      this.items = [];
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ items: this.items }, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, this.file);
    try { fs.chmodSync(this.file, 0o600); } catch (_) {}
  }

  list() {
    return this.items
      .slice()
      .sort((a, b) => String(b.utc || '').localeCompare(String(a.utc || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .map((item) => ({ ...item }));
  }

  upsert(raw = {}) {
    const id = clampText(raw.id, 80);
    const normalized = normalizeEntry(raw);
    const now = new Date().toISOString();
    const index = id ? this.items.findIndex((item) => item.id === id) : -1;
    if (index >= 0) {
      const previous = this.items[index];
      const item = { ...previous, ...normalized, id: previous.id, createdAt: previous.createdAt || now, updatedAt: now };
      this.items[index] = item;
      this.save();
      return { ...item };
    }
    const item = {
      ...normalized,
      id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      createdAt: now,
      updatedAt: now,
    };
    this.items.push(item);
    if (this.items.length > MAX_ENTRIES) this.items.splice(0, this.items.length - MAX_ENTRIES);
    this.save();
    return { ...item };
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== String(id || ''));
    if (this.items.length === before) return false;
    this.save();
    return true;
  }

  toAdif() {
    const lines = [
      `ShackCore QSO log export`,
      `<ADIF_VER:5>3.1.4`,
      `<PROGRAMID:9>ShackCore`,
      `<PROGRAMVERSION:${VERSION.length}>${VERSION}`,
      '<EOH>',
    ];
    for (const item of this.items) {
      const date = String(item.utc || '').slice(0, 10).replace(/-/g, '');
      const time = String(item.utc || '').slice(11, 16).replace(':', '') + '00';
      const fields = [
        adifField('CALL', item.call),
        adifField('QSO_DATE', date),
        adifField('TIME_ON', time),
        adifField('BAND', item.band ? String(item.band).toUpperCase() : ''),
        adifField('FREQ', item.freq ?? ''),
        adifField('MODE', item.mode),
        adifField('RST_SENT', item.rstSent),
        adifField('RST_RCVD', item.rstRcvd),
        adifField('GRIDSQUARE', item.grid),
        adifField('NAME', item.name),
        adifField('COMMENT', item.notes),
        adifField('APP_SHACKCORE_ID', item.id),
      ].filter(Boolean);
      if (fields.length) lines.push(fields.join('') + '<EOR>');
    }
    return lines.join('\n') + '\n';
  }

  importAdif(text) {
    const records = parseAdif(text);
    let imported = 0;
    for (const record of records) {
      try {
        const mode = record.SUBMODE || record.MODE || '';
        const frequency = record.FREQ === undefined ? null : Number(record.FREQ);
        this.upsert({
          call: record.CALL,
          utc: parseAdifDate(record.QSO_DATE, record.TIME_ON),
          band: record.BAND || '',
          freq: Number.isFinite(frequency) ? frequency : null,
          mode,
          rstSent: record.RST_SENT || '',
          rstRcvd: record.RST_RCVD || '',
          grid: record.GRIDSQUARE || '',
          name: record.NAME || '',
          notes: record.COMMENT || record.NOTES || '',
        });
        imported++;
      } catch (_) {
        // Une entrée ADIF incomplète est ignorée sans bloquer les suivantes.
      }
    }
    return imported;
  }
}

module.exports = { QsoLog, parseAdif, normalizeEntry };
