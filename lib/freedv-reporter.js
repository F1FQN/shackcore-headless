'use strict';

/**
 * FreeDV Reporter (qso.freedv.org) viewer client.
 *
 * The public FreeDV Reporter dashboard is a Socket.IO/Engine.IO service.
 * This module connects as a read-only viewer (role "view"), keeps the
 * station table in memory, and exposes a JSON snapshot to the web UI.
 *
 * No third-party npm dependency is used: Node 22+ provides the global
 * WebSocket client.  The reporter is started only when the dashboard asks
 * for it, never at boot.
 */

const DEFAULT_URL = 'ws://qso.freedv.org:80/socket.io/?EIO=4&transport=websocket';
const MAX_STATIONS = 500;
const STALE_MS = 10 * 60 * 1000;

const CONTINENTS = ['Europe', 'Amérique du Nord', 'Amérique du Sud', 'Afrique', 'Asie', 'Océanie', 'Antarctique', 'Inconnu'];

function continentFromGrid(grid) {
  const g = String(grid || '').toUpperCase().replace(/\s+/g, '');
  if (!/^[A-R]{2}[0-9]{2}/.test(g)) return 'Inconnu';
  let lon = (g.charCodeAt(0) - 65) * 20 - 180;
  let lat = (g.charCodeAt(1) - 65) * 10 - 90;
  lon += Number(g[2]) * 2;
  lat += Number(g[3]);
  if (g.length >= 6 && /^[A-X]{2}$/.test(g.slice(4, 6))) {
    lon += (g.charCodeAt(4) - 65) * (5 / 60);
    lat += (g.charCodeAt(5) - 65) * (2.5 / 60);
  }
  lon += 1 / 60;
  lat += 1 / 120;
  if (lat < -60) return 'Antarctique';
  if (lon >= 110 && lat <= 5) return 'Océanie';
  if (lon >= -25 && lon <= 45 && lat >= 35 && lat <= 72) return 'Europe';
  if (lon >= -170 && lon <= -30 && lat >= 10) return 'Amérique du Nord';
  if (lon >= -90 && lon <= -30 && lat < 15 && lat >= -60) return 'Amérique du Sud';
  if (lon >= -20 && lon <= 55 && lat >= -40 && lat < 35) return 'Afrique';
  if (lon > 45 && lon <= 180 && lat >= -10 && lat <= 80) return 'Asie';
  if (lon >= 110 && lat <= 5) return 'Océanie';
  return 'Inconnu';
}

class FreeDvReporter {
  constructor() {
    this.ws = null;
    this.running = false;
    this.connected = false;
    this.error = '';
    this.stations = new Map();
    this.reconnectTimer = null;
    this.reconnectDelay = 2000;
    this.startedAt = 0;
    this.lastEventAt = 0;
    this.pingTimer = null;
    this.role = 'view';
    this.callsign = '';
    this.grid = '';
    this.version = 'ShackCore';
    this.stationFreq = 0;
    this.stationTx = false;
    this.stationMessage = '';
    this.mode = 'RADEV1';
    this.rxOnly = false;
  }

  start(role = 'view', station = null) {
    if (station) {
      this.role = 'report';
      this.callsign = String(station.callsign || '').toUpperCase().trim();
      this.grid = String(station.grid || '').toUpperCase().trim();
      if (station.version) this.version = String(station.version);
      if (Number(station.freq) > 0) this.stationFreq = Math.round(Number(station.freq));
    } else {
      this.role = role;
    }
    if (this.running) {
      if (this.role === 'report' && this.ws) { try { this.ws.close(); } catch (_) {} }
      return;
    }
    if (typeof WebSocket !== 'function') {
      this.error = 'FreeDV Reporter nécessite Node.js 22 ou supérieur (WebSocket global).';
      return;
    }
    this.running = true;
    this.error = '';
    this.startedAt = Date.now();
    this._connect();
  }

  stop() {
    this.running = false;
    this.connected = false;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    this.reconnectTimer = null;
    this.pingTimer = null;
    if (this.ws) {
      try { this.ws.close(); } catch (_) {}
      this.ws = null;
    }
    this.stations.clear();
  }

  _connect() {
    if (!this.running) return;
    let ws;
    try {
      ws = new WebSocket(DEFAULT_URL);
    } catch (err) {
      this.error = err.message || String(err);
      this._scheduleReconnect();
      return;
    }
    this.ws = ws;
    this.error = '';
    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.connected = false;
      this.lastEventAt = Date.now();
    });
    ws.addEventListener('message', (event) => {
      if (this.ws !== ws) return;
      const text = typeof event.data === 'string' ? event.data : '';
      if (text) this._onMessage(text);
    });
    ws.addEventListener('error', () => {
      if (this.ws !== ws) return;
      this.error = 'Connexion qso.freedv.org impossible';
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.connected = false;
      clearInterval(this.pingTimer);
      this.pingTimer = null;
      if (this.running) this._scheduleReconnect();
    });
  }

  _scheduleReconnect() {
    if (!this.running || this.reconnectTimer) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(30000, this.reconnectDelay * 2);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this._connect();
    }, delay);
  }

  _send(text) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try { this.ws.send(text); return true; } catch (_) { return false; }
  }

  _onMessage(text) {
    this.lastEventAt = Date.now();
    const type = text[0];
    if (type === '0') {
      // Engine.IO open: authenticate as a read-only viewer.
      const auth = this.role === 'report' && this.callsign && this.grid
        ? {
            role: 'report', callsign: this.callsign, grid_square: this.grid,
            version: this.version, rx_only: this.rxOnly, os: 'linux', protocol_version: 2,
          }
        : { role: 'view', protocol_version: 2 };
      this._send('40' + JSON.stringify(auth));
      return;
    }
    if (type === '2') { this._send('3'); return; }
    if (type !== '4' || text[1] !== '2') return;
    let packet;
    try { packet = JSON.parse(text.slice(2)); } catch (_) { return; }
    if (!Array.isArray(packet) || !packet[0]) return;
    const event = packet[0];
    const data = packet[1];
    if (event === 'bulk_update' && Array.isArray(data)) {
      for (const pair of data) {
        if (Array.isArray(pair) && pair[0]) this._handleEvent(pair[0], pair[1] || {});
      }
      return;
    }
    this._handleEvent(event, data || {});
  }

  _handleEvent(event, data) {
    switch (event) {
      case 'connection_successful':
        this.connected = true;
        this.reconnectDelay = 2000;
        if (this.role === 'report' && this.callsign && this.grid) {
          this.reportFrequency(this.stationFreq || 0);
          this.reportTx(this.stationTx);
          if (this.stationMessage) this.reportMessage(this.stationMessage);
        }
        break;
      case 'new_connection': {
        const sid = String(data.sid || '');
        if (!sid) break;
        const existing = this.stations.get(sid);
        const station = existing || {
          sid, callsign: '', grid: '', freqMHz: 0, mode: '', status: 'RX',
          rxOnly: false, version: '', message: '', snr: null, heardSnr: null,
          heardBy: '', rxCallsign: '', lastUpdate: Date.now(), connectTime: 0,
        };
        station.callsign = String(data.callsign || station.callsign || '').toUpperCase().trim();
        station.grid = String(data.grid_square || station.grid || '').toUpperCase().trim();
        station.rxOnly = !!data.rx_only;
        station.version = String(data.version || station.version || '');
        station.status = station.rxOnly ? 'RX Only' : (station.status || 'RX');
        station.connectTime = Date.parse(data.connect_time || '') || station.connectTime;
        station.lastUpdate = Date.now();
        this.stations.set(sid, station);
        break;
      }
      case 'freq_change': {
        const sid = String(data.sid || '');
        if (!sid) break;
        let station = this.stations.get(sid);
        if (!station) {
          station = { sid, callsign: '', grid: '', freqMHz: 0, mode: '', status: 'RX', rxOnly: false, version: '', message: '', snr: null, heardSnr: null, heardBy: '', rxCallsign: '', lastUpdate: Date.now(), connectTime: 0 };
          this.stations.set(sid, station);
        }
        if (data.callsign) station.callsign = String(data.callsign).toUpperCase().trim();
        if (data.grid_square) station.grid = String(data.grid_square).toUpperCase().trim();
        const hz = Number(data.freq) || 0;
        station.freqMHz = hz > 0 ? hz / 1e6 : 0;
        if (station.status !== 'TX' && !station.rxOnly) station.status = 'RX';
        station.lastUpdate = Date.now();
        break;
      }
      case 'tx_report': {
        const sid = String(data.sid || '');
        const station = this.stations.get(sid);
        if (!station) break;
        if (data.mode) station.mode = String(data.mode);
        if (!station.rxOnly) station.status = data.transmitting ? 'TX' : 'RX';
        station.lastUpdate = Date.now();
        break;
      }
      case 'rx_report': {
        const sid = String(data.sid || '');
        const txCall = String(data.callsign || '').toUpperCase().trim();
        const receiverCall = String(data.receiver_callsign || '').toUpperCase().trim();
        const snr = Number.isFinite(Number(data.snr)) ? Number(data.snr) : null;
        const mode = String(data.mode || '');
        if (sid) {
          const station = this.stations.get(sid);
          if (station) {
            station.rxCallsign = txCall;
            station.lastSnrAt = Date.now();
            if (mode || txCall) station.snr = snr;
            else station.snr = null;
            if (mode) station.mode = mode;
            station.lastUpdate = Date.now();
          }
        }
        if (txCall && snr !== null && mode) {
          const heard = [...this.stations.values()].find((s) => s.callsign === txCall);
          if (heard) {
            heard.heardSnr = snr;
            heard.heardBy = receiverCall;
            heard.heardAt = Date.now();
          }
        }
        break;
      }
      case 'message_update': {
        const station = this.stations.get(String(data.sid || ''));
        if (station) {
          station.message = String(data.message || '');
          station.lastUpdate = Date.now();
        }
        break;
      }
      case 'remove_connection': {
        const sid = String(data.sid || '');
        if (sid) this.stations.delete(sid);
        break;
      }
      default:
        break;
    }
  }

  setStation(station) {
    const nextCallsign = String(station.callsign || '').toUpperCase().trim();
    const nextGrid = String(station.grid || '').toUpperCase().trim();
    const nextVersion = station.version ? String(station.version) : '';
    const nextMode = (station.mode === 'RADEV2' || station.mode === 'RADEV1') ? station.mode : '';
    const nextRxOnly = station.rxOnly === true;
    // La version n'est transmise qu'à l'authentification Socket.IO : un
    // changement de version ou de mode doit donc forcer une reconnexion.
    const changed = this.role !== 'report'
      || this.callsign !== nextCallsign
      || this.grid !== nextGrid
      || (nextVersion && nextVersion !== this.version)
      || (nextMode && nextMode !== this.mode)
      || nextRxOnly !== this.rxOnly;
    this.callsign = nextCallsign;
    this.grid = nextGrid;
    if (nextVersion) this.version = nextVersion;
    if (Number(station.freq) > 0) this.stationFreq = Math.round(Number(station.freq));
    if (station.message !== undefined) this.stationMessage = String(station.message || '');
    if (nextMode) this.mode = nextMode;
    this.rxOnly = nextRxOnly;
    this.role = 'report';
    if (!this.running) { this.start('report', station); return; }
    if (changed) {
      if (this.ws) { try { this.ws.close(); } catch (_) {} }
      else this._connect();
    } else if (this.connected) {
      this.reportFrequency(this.stationFreq || 0);
      this.reportTx(this.stationTx);
    }
  }

  setRxOnly(value) {
    const next = !!value;
    if (next === this.rxOnly) return;
    this.rxOnly = next;
    if (this.role === 'report' && this.running) {
      // rx_only n'est transmis que dans l'authentification Socket.IO.
      if (this.ws) { try { this.ws.close(); } catch (_) {} }
      else this._connect();
    }
  }

  reportFrequency(hz) {
    this.stationFreq = Math.max(0, Math.round(Number(hz) || 0));
    if (this.role === 'report' && this.connected) {
      this._send('42' + JSON.stringify(['freq_change', { freq: this.stationFreq }]));
    }
  }

  reportTx(transmitting) {
    this.stationTx = !!transmitting;
    if (this.role === 'report' && this.connected) {
      this._send('42' + JSON.stringify(['tx_report', { mode: this.mode, transmitting: this.stationTx }]));
    }
  }

  reportRx(callsign, snr) {
    const call = String(callsign || '').toUpperCase().trim();
    const value = Number(snr);
    if (!call || !Number.isFinite(value)) return;
    if (this.role === 'report' && this.connected) {
      this._send('42' + JSON.stringify(['rx_report', { callsign: call, mode: this.mode, snr: Math.round(value) }]));
    }
  }

  reportMessage(message) {
    this.stationMessage = String(message || '');
    if (this.role === 'report' && this.connected) {
      this._send('42' + JSON.stringify(['message_update', { message: this.stationMessage }]));
    }
  }

  unregister() {
    if (this.role !== 'report') return;
    if (this.connected) {
      this._send('42' + JSON.stringify(['freq_change', { freq: 0 }]));
      this._send('42' + JSON.stringify(['tx_report', { mode: this.mode, transmitting: false }]));
    }
    this.role = 'view';
    this.callsign = '';
    this.grid = '';
    this.stationFreq = 0;
    this.stationTx = false;
    this.stationMessage = '';
    if (this.running && this.ws) {
      try { this.ws.close(); } catch (_) {}
    }
  }

  snapshot() {
    const now = Date.now();
    for (const [sid, station] of this.stations) {
      if (!station.callsign || !station.freqMHz || now - station.lastUpdate > STALE_MS) this.stations.delete(sid);
    }
    const stations = [...this.stations.values()]
      .sort((a, b) => (b.heardSnr ?? b.snr ?? -99) - (a.heardSnr ?? a.snr ?? -99) || a.callsign.localeCompare(b.callsign))
      .slice(0, MAX_STATIONS)
      .map((s) => ({
        sid: s.sid, callsign: s.callsign, grid: s.grid, freqMHz: s.freqMHz,
        mode: s.mode, status: s.status, rxOnly: s.rxOnly, version: s.version,
        message: s.message, snr: s.snr, heardSnr: s.heardSnr, heardBy: s.heardBy,
        rxCallsign: s.rxCallsign, lastUpdate: s.lastUpdate, continent: continentFromGrid(s.grid),
      }));
    return {
      ok: true,
      connected: this.connected,
      running: this.running,
      error: this.error,
      count: stations.length,
      stations,
      updatedAt: now,
    };
  }
}

module.exports = { FreeDvReporter, continentFromGrid, CONTINENTS };
