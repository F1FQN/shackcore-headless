'use strict';

/**
 * Rapports de station ShackCore.
 *
 * Le contrôle de version et les statistiques sont indépendants. Les données
 * de station ne quittent le serveur que si l'utilisateur les a activées et
 * sont chiffrées avant l'envoi avec la clé publique de l'administrateur.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { normalizePrivacy } = require('./config');
const { compareVersions } = require('./update-check');

const AAD = Buffer.from('ShackCore-profile-v1', 'utf8');
const RIG_LABELS = new Map([
  [3056, 'IC-7800'], [3061, 'IC-7200'], [3062, 'IC-7700'], [3063, 'IC-7600'],
  [3067, 'IC-7410'], [3070, 'IC-7100'], [3073, 'IC-7300'], [3075, 'IC-7850/7851'],
  [3078, 'IC-7610'], [3081, 'IC-9700'], [3085, 'IC-705'], [3094, 'IC-7300 MK2'],
]);

const HEARTBEAT_MS = 15 * 60 * 1000;
const MONITOR_MS = 30 * 1000;
const NETWORK_TIMEOUT_MS = 6000;

function siteBase(value) {
  try {
    const url = new URL(String(value || 'https://shackcore.eu'));
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url;
  } catch (_) {
    return null;
  }
}

function readJson(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeJson(file, value) {
  try {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(tmp, file);
    try { fs.chmodSync(file, 0o600); } catch (_) {}
  } catch (_) {}
}

class StationReporter {
  constructor(options = {}) {
    this.siteUrl = siteBase(options.siteUrl) || siteBase('https://shackcore.eu');
    this.version = String(options.version || '0.0.0');
    this.configFile = options.configFile;
    this.getConfig = options.getConfig;
    this.getReadiness = options.getReadiness || (async () => false);
    this.log = options.log || (() => {});
    this.stateFile = path.join(path.dirname(this.configFile), 'privacy-state.json');
    this.installId = '';
    this.lastReportedVersion = this.version;
    this.reported = false;
    this.ready = false;
    this.lastHeartbeatAt = 0;
    this.monitor = null;
    this.running = false;
    this.ticking = false;
    this.syncing = null;
    this.syncedAt = 0;
  }

  loadState() {
    const state = readJson(this.stateFile);
    const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    this.installId = validUuid.test(String(state.installId || '')) ? String(state.installId) : crypto.randomUUID();
    this.lastReportedVersion = String(state.lastReportedVersion || this.version);
    this.reported = state.reported === true;
    this.saveState();
  }

  saveState() {
    writeJson(this.stateFile, {
      installId: this.installId,
      lastReportedVersion: this.lastReportedVersion || this.version,
      reported: this.reported === true,
    });
  }

  privacy() {
    return normalizePrivacy(this.getConfig?.()?.privacy);
  }

  profile() {
    const config = this.getConfig?.() || {};
    const station = config.station || {};
    const callsign = String(station.callsign || '').trim();
    const operator = String(station.operator || '').trim();
    const qra = String(station.qra || '').trim().toUpperCase();
    if (!callsign || !operator || !qra) return null;
    const rigModel = Math.trunc(Number(config.rig?.model) || 0);
    return {
      callsign,
      operator,
      qra,
      rigModel,
      rigLabel: RIG_LABELS.get(rigModel) || (rigModel ? `Hamlib ${rigModel}` : ''),
    };
  }

  async fetchJson(pathname, options = {}) {
    const endpoint = new URL(pathname, this.siteUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
    try {
      const response = await fetch(endpoint, {
        ...options,
        signal: controller.signal,
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          'User-Agent': `ShackCore/${this.version}`,
          ...(options.headers || {}),
        },
      });
      const text = await response.text();
      if (text.length > 128 * 1024) return { ok: false, data: null };
      let data = null;
      try { data = JSON.parse(text); } catch (_) {}
      return { ok: response.ok, status: response.status, data };
    } catch (_) {
      return { ok: false, status: 0, data: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async publicKey() {
    const response = await this.fetchJson('/api/privacy/public-key');
    if (!response.ok || response.data?.ok !== true
        || typeof response.data.publicKeyPem !== 'string'
        || typeof response.data.kid !== 'string') return null;
    try {
      const key = crypto.createPublicKey(response.data.publicKeyPem);
      if (key.asymmetricKeyType !== 'rsa') return null;
      const der = key.export({ type: 'spki', format: 'der' });
      const expected = crypto.createHash('sha256').update(der).digest('base64url');
      if (expected !== response.data.kid) return null;
      return { kid: response.data.kid, publicKeyPem: response.data.publicKeyPem };
    } catch (_) {
      return null;
    }
  }

  encryptProfile(profile, keyInfo) {
    const aesKey = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
    cipher.setAAD(AAD);
    const data = Buffer.concat([cipher.update(JSON.stringify(profile), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const wrapped = crypto.publicEncrypt({
      key: keyInfo.publicKeyPem,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    }, aesKey);
    return {
      v: 1,
      kid: keyInfo.kid,
      alg: 'RSA-OAEP-256+A256GCM',
      key: wrapped.toString('base64'),
      iv: iv.toString('base64'),
      data: data.toString('base64'),
      tag: tag.toString('base64'),
    };
  }

  reportPayload(event, extra = {}) {
    const privacy = this.privacy();
    const payload = {
      installId: this.installId,
      event,
      version: this.version,
      shareVersion: privacy.shareVersion === true,
      shareStation: privacy.shareStation === true,
      policyVersion: privacy.policyVersion,
      versionConsentAt: privacy.versionConsentAt,
      stationConsentAt: privacy.stationConsentAt,
      ...extra,
    };
    if (event === 'forget') {
      return { installId: this.installId, event };
    }
    return payload;
  }

  async postReport(event, extra = {}) {
    const response = await this.fetchJson('/api/station/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.reportPayload(event, extra)),
    });
    return response.ok && response.data?.ok === true;
  }

  async sendForget() {
    const ok = await this.postReport('forget');
    if (ok) {
      this.reported = false;
      this.lastReportedVersion = this.version;
      this.ready = false;
      this.lastHeartbeatAt = 0;
      this.saveState();
    }
    return ok;
  }

  async syncNow() {
    if (this.syncing) return this.syncing;
    this.syncing = (async () => {
      const privacy = this.privacy();
      const shareVersion = privacy.shareVersion === true;
      const shareStation = privacy.shareStation === true;
      if (!shareVersion && !shareStation) {
        if (this.reported) await this.sendForget();
        else {
          this.lastReportedVersion = this.version;
          this.saveState();
        }
        this.ready = false;
        return false;
      }
      const extra = {};
      if (shareStation) {
        const profile = this.profile();
        if (profile) {
          const key = await this.publicKey();
          if (key) {
            try { extra.profile = this.encryptProfile(profile, key); } catch (_) {}
          }
        }
      }
      const synced = await this.postReport('sync', extra);
      if (!synced) return false;
      this.reported = true;
      this.syncedAt = Date.now();
      if (!shareVersion) {
        this.lastReportedVersion = this.version;
      } else if (this.lastReportedVersion && compareVersions(this.version, this.lastReportedVersion) > 0) {
        const fromVersion = this.lastReportedVersion;
        if (await this.postReport('upgrade', { fromVersion, toVersion: this.version })) {
          this.lastReportedVersion = this.version;
        }
      } else {
        this.lastReportedVersion = this.version;
      }
      this.saveState();
      return true;
    })();
    try { return await this.syncing; } finally { this.syncing = null; }
  }

  async tick() {
    if (!this.running || this.ticking) return;
    this.ticking = true;
    try {
      const privacy = this.privacy();
      if (!privacy.shareStation) {
        this.ready = false;
        return;
      }
      if (!this.reported) {
        const ok = await this.syncNow();
        if (!ok) return;
      }
      let ready = false;
      try { ready = !!(await this.getReadiness()); } catch (_) { ready = false; }
      if (ready) {
        if (!this.ready) {
          if (await this.postReport('ready', { ready: true })) {
            this.ready = true;
            this.lastHeartbeatAt = Date.now();
          }
        } else if (Date.now() - this.lastHeartbeatAt >= HEARTBEAT_MS) {
          if (await this.postReport('heartbeat', { ready: true })) {
            this.lastHeartbeatAt = Date.now();
          }
        }
      } else if (this.ready) {
        await this.postReport('not_ready', { ready: false });
        this.ready = false;
      }
    } catch (_) {
      // La télémétrie ne doit jamais perturber le fonctionnement de la station.
    } finally {
      this.ticking = false;
    }
  }

  async onPrivacyChanged({ deleteData = false } = {}) {
    if (!this.running) return;
    if (deleteData) {
      this.ready = false;
      await this.sendForget();
      return;
    }
    const privacy = this.privacy();
    if (!privacy.shareVersion && !privacy.shareStation) {
      this.ready = false;
      await this.sendForget();
      return;
    }
    if (!privacy.shareStation) this.ready = false;
    await this.syncNow();
    await this.tick();
  }

  async start() {
    if (this.running) return;
    this.loadState();
    this.running = true;
    this.monitor = setInterval(() => { this.tick().catch(() => {}); }, MONITOR_MS);
    await this.syncNow();
    await this.tick();
  }

  stop() {
    this.running = false;
    if (this.monitor) clearInterval(this.monitor);
    this.monitor = null;
  }
}

module.exports = { StationReporter, RIG_LABELS, AAD };
