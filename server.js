#!/usr/bin/env node
'use strict';

const http = require('http');
const crypto = require('crypto');
const https = require('https');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { execFile, execFileSync, spawn } = require('child_process');

const {
  ROOT, CONFIG_FILE, loadConfig, saveConfig, publicConfig, deepMerge,
  DEFAULT_MEMORIES, MEMORY_SLOTS, normalizeAudioLabels, normalizeAudioProfile, normalizePrivacy, sanitizeMacros,
} = require('./lib/config');
const { RigManager } = require('./lib/rig-manager');
const { fetchManifest } = require('./lib/update-check');
const { StationReporter } = require('./lib/station-report');
const { BAND_PLAN, TUNE_STEPS } = require('./lib/radio');
const { unmuteOutput, ensureBluetoothInputs } = require('./lib/system-audio');
const { BluetoothPtt } = require('./lib/bluetooth-ptt');
const { FreeDvReporter } = require('./lib/freedv-reporter');
const { AudioBridge } = require('./lib/audio-bridge');
const { MercuryBridge } = require('./lib/mercury-bridge');
const { DiffusionPlayer } = require('./lib/diffusion');
const { ModeProfileManager } = require('./lib/mode-profiles');
const { RigClockSync } = require('./lib/rig-clock');
const { SstvWorkerRx } = require('./lib/sstv-worker-rx');
const { Js8ServerRx } = require('./lib/js8-server-rx');
const { Js8Inbox } = require('./lib/js8-inbox');
const { QsoLog } = require('./lib/qso-log');
const { RttyServerRx } = require('./lib/rtty-server-rx');
const { listGalleryImages, galleryImage, writeGalleryImage, deleteGalleryImage } = require('./lib/sstv-gallery');
const {
  resolveMediaRoot, ensureMediaTree, migrateLegacyMedia, legacySstvDir,
  listAudioFiles, listImageFiles, deleteMediaFile, resolveMediaFile, writeUniqueMediaFile,
  IMAGE_RE, imageMimeType,
} = require('./lib/media-store');
const { getSystemMetrics } = require('./lib/system-metrics');
const { CwServerRx } = require('./lib/cw-server-rx');
const { buildSwlReturnSnapshot, buildSwlStartSnapshot } = require('./lib/swl-return');
const { applyRadioSnapshot, captureRadioSnapshot } = require('./lib/radio-snapshot');
const {
  validatePassword, hashPassword, verifyPassword, passwordConfigured,
  primaryLanInfo, isLanRequest, clientIp,
} = require('./lib/auth');
const { resolveBindHost } = require('./lib/bind-host');
const { defaultCivForModel, ICOM_CIV_BY_MODEL } = require('./lib/icom-models');

const PORT = Number(process.env.PORT || 7300);
const BIND = resolveBindHost();
const HOST = BIND.host;
if (BIND.ignored) {
  console.warn(`[config] HOST=${BIND.ignored} ignoré (variable de shell) ; écoute sur ${HOST}. Définir SHACKCORE_HOST pour choisir une adresse.`);
}
const HTTPS_PORT = Number(process.env.SHACKCORE_HTTPS_PORT || 0);
const TLS_CERT = process.env.SHACKCORE_TLS_CERT || '';
const TLS_KEY = process.env.SHACKCORE_TLS_KEY || '';
const PUBLIC_DIR = path.join(ROOT, 'public');
const VERSION = process.env.SHACKCORE_VERSION || require('./package.json').version;
const IS_WINDOWS = process.platform === 'win32';
const SUPPORTED_MODEL_IDS = new Set([3056, 3061, 3062, 3063, 3067, 3070, 3073, 3075, 3078, 3081, 3085, 3094]);
const APP_NAME = 'ShackCore';
const SITE_URL = process.env.SHACKCORE_SITE_URL || 'https://shackcore.eu';
const LAUNCH_ID = crypto.randomUUID();
const PTT_MAX_MS = 3 * 60 * 1000;
const PTT_ORPHAN_MS = 12 * 1000;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.mjs': 'text/javascript; charset=utf-8',
  '.onnx': 'application/octet-stream',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function stationProfileComplete(station = {}) {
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

let config = loadConfig();
// Migration unique : les anciennes mémoires avaient toutes TUNER=NON.
if (!config.memoryTunerMigrated) {
  config.memories = (config.memories || []).map((m) => ({ ...m, tuner: true }));
  config.memoryTunerMigrated = true;
  try { saveConfig(config); } catch (err) { console.warn('[config] migration tuner non enregistrée :', err.message); }
}
// 1.0.31 : Hamlib 5 est désormais embarqué dans l'AppImage. Réactiver le
// spectre qui avait pu être désactivé automatiquement par un Hamlib système
// trop ancien (4.5.x) lors de la première utilisation.
if (!config.hamlib5SpectrumFix) {
  if (config.rig && config.rig.mode !== 'external' && config.rig.spectrum === false) {
    config.rig.spectrum = true;
  }
  config.hamlib5SpectrumFix = true;
  try { saveConfig(config); } catch (err) { console.warn('[config] migration spectre non enregistrée :', err.message); }
}
// Le profil n'est valide que si tous les champs obligatoires sont renseignés.
const profileComplete = stationProfileComplete(config.station);
if (config.setupComplete !== profileComplete) {
  config.setupComplete = profileComplete;
  try { saveConfig(config); } catch (err) { console.warn('[config] setupComplete non enregistré :', err.message); }
}

// Tous les médias dynamiques vivent dans une racine unique et portable :
// ~/ShackCore par défaut, ou SHACKCORE_MEDIA_DIR / config.mediaRoot.
const MEDIA_ROOT = resolveMediaRoot({ config });
const MEDIA_PATHS = ensureMediaTree(MEDIA_ROOT);
migrateLegacyMedia({
  mediaRoot: MEDIA_ROOT,
  legacySstv: legacySstvDir(),
  legacyCq: path.join(PUBLIC_DIR, 'cq'),
  log: (line) => console.log(line),
});
const SSTV_DIR = MEDIA_PATHS.sstvRx;
const SSTV_TX_DIR = MEDIA_PATHS.sstvTx;
const CQ_DIR = MEDIA_PATHS.cqTx;
const RECORDER_DIR = MEDIA_PATHS.recorderRx;
const DIFFUSION_DIR = MEDIA_PATHS.diffusionTx;

const manager = new RigManager(config);
const bluetoothPtt = new BluetoothPtt({
  log: (line) => console.log(line),
  onPtt: (on) => manager.setPtt(on),
});
const modeProfiles = new ModeProfileManager(manager);
const radioClock = new RigClockSync(manager, {
  getTimeZone: () => config.station?.timezone || '',
  log: (line) => console.log(line),
});
let reporterClient = null;
let reporterRefs = 0;
let reporterStationActive = false;
const diffusion = new DiffusionPlayer({
  manager,
  log: (line) => console.log(line),
});
const mercury = new MercuryBridge({
  root: ROOT,
  getConfig: () => config,
  getRigctldPort: () => {
    if (config.rig?.mode === 'external') return Number(config.rig.tcpPort) || 4533;
    return Number(manager.rig?.tcpPort) || Number(config.rig?.tcpPort) || 4533;
  },
  log: (line) => console.log(line),
});

const sseClients = new Set();
let pttStartedAt = 0;
let noClientPttTimer = null;
let cwNoClientSince = 0;
let envCache = null;
let stateJsonCache = null;
let stateJsonAt = 0;
let updateState = {
  pending: true,
  available: false,
  currentVersion: VERSION,
  latestVersion: null,
  downloadPages: {},
  checkedAt: 0,
  error: '',
};

let onPrivacyApplied = null;

async function runUpdateCheck() {
  if (config.privacy?.updateCheck === false) {
    updateState = { pending: false, available: false, currentVersion: VERSION, latestVersion: null, downloadPages: {}, checkedAt: Date.now(), error: 'disabled' };
    return updateState;
  }
  const result = await fetchManifest(SITE_URL, VERSION);
  updateState = {
    pending: false,
    available: result.ok === true && result.available === true,
    currentVersion: VERSION,
    latestVersion: result.latestVersion || null,
    downloadPages: result.downloadPages || {},
    checkedAt: result.checkedAt || Date.now(),
    error: result.ok ? '' : String(result.error || 'check_failed'),
  };
  if (updateState.available) console.log(`[mise à jour] ShackCore ${updateState.latestVersion} disponible (version installée : ${VERSION}).`);
  return updateState;
}

// ------------------------------------------------------------- accès / rôles
const AUTH_STATE_FILE = process.env.SHACKCORE_AUTH_STATE
  || path.join(path.dirname(CONFIG_FILE), 'auth-state.json');
const AUTH_LOG_FILE = process.env.SHACKCORE_AUTH_LOG
  || path.join(path.dirname(CONFIG_FILE), 'connections.log');
const AUTH_COOKIE = 'shackcore_auth';
const AUTH_LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const OWNER_GRACE_MS = 5000;
const OWNER_CONNECT_GRACE_MS = 15000;
const GUEST_GRACE_MS = 3000;
const GUEST_CONNECT_GRACE_MS = 15000;
const GUEST_MAX_MS = 15 * 60 * 1000;
const GUEST_COOLDOWN_MS = 5 * 60 * 1000;
const GUEST_EVICT_MS = 10000;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;

function emptyAuthState() {
  return {
    ownerState: null,
    startupState: null,
    guestActive: false,
    guestCooldownUntil: 0,
    guestBans: {},
    ownerRestorePending: false,
  };
}

let pendingRestoreSnapshot = null;

function loadAuthState() {
  const out = emptyAuthState();
  try {
    if (!fs.existsSync(AUTH_STATE_FILE)) return out;
    const raw = JSON.parse(fs.readFileSync(AUTH_STATE_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object') return out;
    out.ownerState = raw.ownerState && typeof raw.ownerState === 'object' ? raw.ownerState : null;
    out.startupState = raw.startupState && typeof raw.startupState === 'object' ? raw.startupState : null;
    out.guestActive = raw.guestActive === true;
    out.ownerRestorePending = raw.ownerRestorePending === true;
    out.guestCooldownUntil = Number(raw.guestCooldownUntil) || 0;
    if (raw.guestBans && typeof raw.guestBans === 'object') {
      const now = Date.now();
      for (const [ip, until] of Object.entries(raw.guestBans)) {
        if (Number(until) > now) out.guestBans[ip] = Number(until);
      }
    }
  } catch (err) {
    console.warn('[auth] état illisible :', err.message);
  }
  return out;
}

function saveAuthState() {
  try {
    const tmp = AUTH_STATE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(authState, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, AUTH_STATE_FILE);
    try { fs.chmodSync(AUTH_STATE_FILE, 0o600); } catch (_) {}
  } catch (err) {
    console.warn('[auth] état non enregistré :', err.message);
  }
}

let authState = loadAuthState();
if (authState.guestActive) {
  // Une session SWL ne survit pas au redémarrage du serveur. On revient à
  // l'état d'écoute par défaut et on démarre le blocage de 5 minutes.
  authState.guestActive = false;
  authState.guestCooldownUntil = Math.max(authState.guestCooldownUntil || 0, Date.now() + GUEST_COOLDOWN_MS);
  const returnBase = authState.ownerState || authState.startupState || null;
  authState.ownerRestorePending = !!returnBase;
  pendingRestoreSnapshot = buildSwlReturnSnapshot(returnBase);
  saveAuthState();
  appendConnectionLog('swl_restart', { profile: 'SWL', detail: 'server_restart' });
} else if (authState.ownerRestorePending) {
  // Un redémarrage après la fin d'une session SWL laisse le poste dans
  // l'état d'écoute par défaut tant que le propriétaire n'a pas repris la main.
  const returnBase = authState.ownerState || authState.startupState || null;
  if (returnBase) pendingRestoreSnapshot = buildSwlReturnSnapshot(returnBase);
  else { authState.ownerRestorePending = false; saveAuthState(); }
}

function appendConnectionLog(event, opts = {}) {
  const req = opts.req || null;
  const ip = opts.ip || (req ? clientIp(req) : 'local');
  const zone = opts.zone || (req ? (isLanRequest(req) ? 'lan' : 'remote') : 'local');
  const profile = opts.profile || 'anonymous';
  const record = {
    ts: new Date().toISOString(),
    ip: ip || 'unknown',
    zone,
    profile,
    event,
    detail: opts.detail ? String(opts.detail).slice(0, 500) : '',
  };
  try {
    fs.appendFileSync(AUTH_LOG_FILE, JSON.stringify(record) + '\n', { mode: 0o600 });
  } catch (err) {
    console.warn('[auth] journal non écrit :', err.message);
  }
}

function pruneConnectionLog() {
  try {
    if (!fs.existsSync(AUTH_LOG_FILE)) return;
    const cutoff = Date.now() - AUTH_LOG_RETENTION_MS;
    const lines = fs.readFileSync(AUTH_LOG_FILE, 'utf8').split('\n').filter(Boolean);
    const kept = [];
    for (const line of lines) {
      try {
        const rec = JSON.parse(line);
        const t = Date.parse(rec.ts);
        if (Number.isFinite(t) && t >= cutoff) kept.push(line);
      } catch (_) {}
    }
    if (kept.length !== lines.length) {
      const tmp = AUTH_LOG_FILE + '.tmp';
      fs.writeFileSync(tmp, kept.join('\n') + (kept.length ? '\n' : ''), { mode: 0o600 });
      fs.renameSync(tmp, AUTH_LOG_FILE);
      try { fs.chmodSync(AUTH_LOG_FILE, 0o600); } catch (_) {}
    }
  } catch (err) {
    console.warn('[auth] rotation du journal impossible :', err.message);
  }
}

function readConnectionLog(limit = 500) {
  pruneConnectionLog();
  try {
    if (!fs.existsSync(AUTH_LOG_FILE)) return [];
    const lines = fs.readFileSync(AUTH_LOG_FILE, 'utf8').split('\n').filter(Boolean);
    return lines.slice(-Math.max(1, Math.min(2000, limit))).map((line) => {
      try { return JSON.parse(line); } catch (_) { return null; }
    }).filter(Boolean);
  } catch (_) {
    return [];
  }
}

pruneConnectionLog();
const authLogPruneTimer = setInterval(pruneConnectionLog, 6 * 60 * 60 * 1000);
if (typeof authLogPruneTimer.unref === 'function') authLogPruneTimer.unref();

function captureOwnerSnapshot(reason = 'owner_disconnect') {
  const snap = captureRadioSnapshot(manager);
  if (!snap) return null;
  authState.ownerState = snap;
  saveAuthState();
  appendConnectionLog('owner_state_saved', { profile: 'operator', detail: reason });
  return snap;
}

async function retryPendingRestore() {
  if (!pendingRestoreSnapshot) return;
  if (!manager.getState()?.server?.connected) return;
  const snap = pendingRestoreSnapshot;
  pendingRestoreSnapshot = null;
  const ok = await applyRadioSnapshot(manager, snap);
  if (!ok) pendingRestoreSnapshot = snap;
  else markOwnerRestoreApplied(snap);
}

const authRestoreTimer = setInterval(retryPendingRestore, 2000);
if (typeof authRestoreTimer.unref === 'function') authRestoreTimer.unref();

function ensureStartupSnapshot() {
  if (authState.startupState || authState.ownerState || authState.guestActive) return;
  if (!manager.getState()?.server?.connected) return;
  const snap = captureRadioSnapshot(manager);
  if (!snap) return;
  authState.startupState = snap;
  saveAuthState();
}

const startupSnapshotTimer = setInterval(ensureStartupSnapshot, 3000);
if (typeof startupSnapshotTimer.unref === 'function') startupSnapshotTimer.unref();

let ownerSession = null;
let guestSession = null;
let ownerPresenceTimer = null;
let guestPresenceTimer = null;
let guestExpiryTimer = null;
let guestEvictionTimer = null;
const loginFailures = new Map();

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key) {
      try { out[key] = decodeURIComponent(value); } catch (_) { out[key] = value; }
    }
  }
  return out;
}

function setAuthCookie(res, req, token) {
  const parts = [
    `${AUTH_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (req?.socket?.encrypted) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAuthCookie(res, req) {
  const parts = [`${AUTH_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=0'];
  if (req?.socket?.encrypted) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function requestTabId(req, url) {
  const header = String(req?.headers?.['x-shackcore-tab'] || '').trim();
  const query = String(url?.searchParams?.get('tab') || '').trim();
  return (header || query).slice(0, 128);
}

function makeSession(role, origin, tabId, ip) {
  return {
    id: crypto.randomUUID(),
    token: crypto.randomBytes(32).toString('hex'),
    role,
    origin,
    tabId,
    ip: ip || '',
    createdAt: Date.now(),
    lastSeen: Date.now(),
    pending: false,
    expiresAt: 0,
    evicting: false,
    sse: new Set(),
  };
}

function sessionFromRequest(req, url, options = {}) {
  const token = parseCookies(req?.headers?.cookie)[AUTH_COOKIE] || '';
  if (!token) return null;
  const tabId = requestTabId(req, url);
  if (!tabId) return null;
  const zone = isLanRequest(req) ? 'lan' : 'remote';
  let session = null;
  if (ownerSession && ownerSession.token === token) session = ownerSession;
  else if (guestSession && guestSession.token === token) session = guestSession;
  if (!session) return null;
  // Le cookie SWL est partagé par les onglets du même navigateur : l'iframe
  // de démonstration et l'onglet ouvert depuis la page du site utilisent la
  // même session. La session propriétaire reste, elle, liée à un seul onglet.
  if (session.role !== 'guest' && session.tabId !== tabId) return null;
  if (session.origin !== zone) return null;
  if (session.pending && options.allowPending !== true) return null;
  if (session.role === 'guest' && Date.now() >= session.expiresAt) return null;
  session.lastSeen = Date.now();
  return session;
}

function authStatusFor(req, url, currentOverride = null) {
  const current = currentOverride || sessionFromRequest(req, url, { allowPending: true });
  const now = Date.now();
  const ip = clientIp(req);
  const banUntil = Number(authState.guestBans[ip]) || 0;
  if (banUntil && banUntil <= now) { delete authState.guestBans[ip]; saveAuthState(); }
  const owner = ownerSession;
  const guest = guestSession;
  const cooldown = Math.max(0, Math.ceil((authState.guestCooldownUntil - now) / 1000));
  const banned = Math.max(0, Math.ceil(((Number(authState.guestBans[ip]) || 0) - now) / 1000));
  return {
    role: current?.role || 'anonymous',
    origin: current?.origin || null,
    pending: !!current?.pending,
    pendingSeconds: current?.pending ? Math.max(0, Math.ceil(((current.pendingSince || Date.now()) + GUEST_EVICT_MS - Date.now()) / 1000)) : 0,
    authenticated: !!current && !current?.pending,
    ownerPresent: !!owner,
    ownerPending: !!owner?.pending,
    ownerOrigin: owner?.origin || null,
    ownerCallsign: owner ? String(config.station?.callsign || '') : '',
    guestActive: !!guest,
    guestRemainingSeconds: guest ? Math.max(0, Math.ceil((guest.expiresAt - now) / 1000)) : 0,
    cooldownSeconds: cooldown,
    guestBannedSeconds: banned,
    swlEnabled: config.swlEnabled !== false,
    guestAvailable: config.swlEnabled !== false && !owner && !guest && cooldown <= 0 && banned <= 0,
    passwordConfigured: passwordConfigured(config),
    canManageAuth: !!current && current.role === 'owner' && current.origin === 'lan'
      && !current.pending && isLanRequest(req),
    language: ['fr','en','es','it','pt'].includes(config.language) ? config.language : 'fr',
    lan: isLanRequest(req),
  };
}

function clearTimer(ref) {
  if (ref) clearTimeout(ref);
  return null;
}

function armOwnerPresence(session, delay = OWNER_GRACE_MS) {
  ownerPresenceTimer = clearTimer(ownerPresenceTimer);
  if (!session || ownerSession !== session || session.pending) return;
  ownerPresenceTimer = setTimeout(() => {
    ownerPresenceTimer = null;
    if (ownerSession !== session) return;
    if (session.sse.size > 0 || session.pending) return;
    endOwnerSession('disconnect', { session, snapshot: true, log: true });
  }, delay);
}

function armGuestPresence(session, delay = GUEST_GRACE_MS) {
  guestPresenceTimer = clearTimer(guestPresenceTimer);
  if (!session || guestSession !== session || session.evicting) return;
  guestPresenceTimer = setTimeout(() => {
    guestPresenceTimer = null;
    if (guestSession !== session) return;
    if (session.sse.size > 0 || session.evicting) return;
    endGuestSession('disconnect', { session, reason: 'disconnect' });
  }, delay);
}

function stopTransmissionForPreemption() {
  try { manager.setPtt(false).catch(() => {}); } catch (_) {}
  try { manager.command('cwStop', { reason: 'preempt' }).catch(() => {}); } catch (_) {}
}

function endOwnerSession(reason, options = {}) {
  const session = options.session || ownerSession;
  if (!session || ownerSession !== session) return;
  clearTimer(ownerPresenceTimer); ownerPresenceTimer = null;
  for (const res of session.sse) {
    try { res.end(); } catch (_) {}
  }
  session.sse.clear();
  const capture = options.snapshot !== false && !session.pending;
  if (capture) captureOwnerSnapshot(reason);
  if (audioBridge?.dropBySession) audioBridge.dropBySession(session.id);
  ownerSession = null;
  if (options.log !== false) {
    appendConnectionLog(options.event || 'owner_disconnect', {
      req: options.req || null,
      ip: session.ip,
      zone: session.origin,
      profile: 'operator',
      detail: reason,
    });
  }
}

function activateOwnerSession() {
  if (!ownerSession) return;
  ownerSession.pending = false;
  ownerSession.pendingSince = 0;
  armOwnerPresence(ownerSession, OWNER_CONNECT_GRACE_MS);
}

function endGuestSession(reason, options = {}) {
  const session = options.session || guestSession;
  if (!session || guestSession !== session) return;
  guestSession = null;
  clearTimer(guestPresenceTimer); guestPresenceTimer = null;
  clearTimer(guestExpiryTimer); guestExpiryTimer = null;
  const wasEvicting = session.evicting;
  clearTimer(guestEvictionTimer); guestEvictionTimer = null;
  const closing = [];
  for (const res of session.sse) {
    try {
      sseSend(res, 'guest-ended', { reason: wasEvicting ? 'evicted' : reason, seconds: 0 });
    } catch (_) {}
    sseClients.delete(res);
    closing.push(res);
  }
  session.sse.clear();
  // Laisse au navigateur le temps d'afficher le message cordial avant la
  // fermeture effective du flux SSE.
  if (closing.length) setTimeout(() => {
    for (const res of closing) { try { res.end(); } catch (_) {} }
  }, 350);
  if (audioBridge?.dropBySession) audioBridge.dropBySession(session.id);
  const now = Date.now();
  authState.guestActive = false;
  authState.guestCooldownUntil = Math.max(authState.guestCooldownUntil || 0, now + GUEST_COOLDOWN_MS);
  if (session.ip) authState.guestBans[session.ip] = now + GUEST_COOLDOWN_MS;
  saveAuthState();
  appendConnectionLog(options.event || 'swl_disconnect', {
    req: options.req || null,
    ip: session.ip,
    profile: 'SWL',
    detail: reason,
  });
  appendConnectionLog('swl_cooldown_start', {
    req: options.req || null,
    ip: session.ip,
    profile: 'SWL',
    detail: '300s',
  });
  const base = authState.ownerState || authState.startupState || null;
  const ownerReturning = !!(ownerSession && ownerSession.pending);
  authState.ownerRestorePending = !!base;
  saveAuthState();
  const snapshot = ownerReturning
    ? (base ? { ...base, ownerRestore: true } : buildSwlReturnSnapshot(null))
    : buildSwlReturnSnapshot(base);
  pendingRestoreSnapshot = snapshot;
  restoreAndActivate();
}

function markOwnerRestoreApplied(snap) {
  if (snap && snap.ownerRestore === true && authState.ownerRestorePending) {
    authState.ownerRestorePending = false;
    saveAuthState();
  }
}

async function restoreAndActivate() {
  const snap = pendingRestoreSnapshot;
  if (snap) {
    const ok = await applyRadioSnapshot(manager, snap);
    if (ok) {
      pendingRestoreSnapshot = null;
      markOwnerRestoreApplied(snap);
    }
  }
  if (ownerSession?.pending) activateOwnerSession();
}

// Le propriétaire revient après une session SWL : on lui restitue le contexte
// qu'il avait laissé à la fin de sa session, pas le profil SWL par défaut.
async function restoreOwnerAfterSwl() {
  if (!authState.ownerRestorePending) return false;
  const base = authState.ownerState || authState.startupState || null;
  if (!base) {
    authState.ownerRestorePending = false;
    saveAuthState();
    return false;
  }
  const snap = { ...base, ownerRestore: true };
  pendingRestoreSnapshot = snap;
  const ok = await applyRadioSnapshot(manager, snap);
  if (ok) pendingRestoreSnapshot = null;
  markOwnerRestoreApplied(snap);
  return ok;
}

async function startGuestSession(req, tabId) {
  ensureStartupSnapshot();
  const now = Date.now();
  const session = makeSession('guest', 'remote', tabId, clientIp(req));
  session.expiresAt = now + GUEST_MAX_MS;
  guestSession = session;
  authState.guestActive = true;
  authState.guestCooldownUntil = 0;
  const returnBase = authState.ownerState || authState.startupState || null;
  authState.ownerRestorePending = !!returnBase;
  saveAuthState();
  clearTimer(guestExpiryTimer);
  guestExpiryTimer = setTimeout(() => {
    guestExpiryTimer = null;
    if (guestSession === session) endGuestSession('expired', { session, event: 'swl_expired' });
  }, GUEST_MAX_MS);
  armGuestPresence(session, GUEST_CONNECT_GRACE_MS);
  // Chaque ouverture repart sur le profil d'écoute SWL : 7.100 MHz, LSB,
  // FIL1, préampli/atténuateur et DSP anti-bruit coupés, AF transceiver à 0.
  // Le snapshot propriétaire reste intact pour sa prochaine reconnexion.
  const startSnapshot = buildSwlStartSnapshot(returnBase);
  pendingRestoreSnapshot = startSnapshot;
  const applied = await applyRadioSnapshot(manager, startSnapshot);
  if (applied && pendingRestoreSnapshot === startSnapshot) pendingRestoreSnapshot = null;
  appendConnectionLog('swl_open', { req, ip: session.ip, profile: 'SWL' });
  return session;
}

function beginGuestEviction() {
  if (!guestSession || guestEvictionTimer) return;
  const session = guestSession;
  session.evicting = true;
  clearTimer(guestPresenceTimer); guestPresenceTimer = null;
  const callsign = String(config.station?.callsign || '');
  for (const res of session.sse) {
    try { sseSend(res, 'guest-eviction', { seconds: GUEST_EVICT_MS / 1000, callsign }); } catch (_) {}
  }
  appendConnectionLog('swl_eviction_start', { ip: session.ip, profile: 'SWL', detail: 'owner_preempt' });
  guestEvictionTimer = setTimeout(() => {
    guestEvictionTimer = null;
    if (guestSession === session) {
      endGuestSession('evicted', { session, event: 'swl_evicted' });
    }
  }, GUEST_EVICT_MS);
}

function startOwnerSession(origin, tabId, ip, options = {}) {
  const session = makeSession('owner', origin, tabId, ip);
  session.pending = options.pending === true;
  if (session.pending) session.pendingSince = Date.now();
  ownerSession = session;
  if (!session.pending) armOwnerPresence(session, OWNER_CONNECT_GRACE_MS);
  return session;
}

function loginRateRemaining(ip) {
  const now = Date.now();
  const list = (loginFailures.get(ip) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  if (list.length) loginFailures.set(ip, list); else loginFailures.delete(ip);
  if (list.length < LOGIN_MAX_FAILURES) return 0;
  const oldest = Math.min(...list);
  return Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - oldest)) / 1000));
}

function recordLoginFailure(ip) {
  const now = Date.now();
  const list = (loginFailures.get(ip) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  list.push(now);
  loginFailures.set(ip, list.slice(-LOGIN_MAX_FAILURES));
}

function guestIpBanSeconds(req) {
  const ip = clientIp(req);
  const until = Number(authState.guestBans[ip]) || 0;
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}


// ---------------------------------------------------------------- utilitaires
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readRawBody(req, limit = 200 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new Error('Enregistrement trop volumineux')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function readBody(req, limit = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new Error('Corps de requête trop volumineux')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) { resolve({}); return; }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (err) { reject(new Error('JSON invalide')); }
    });
    req.on('error', reject);
  });
}

function parseModels() {
  return new Promise((resolve) => {
    execFile('rigctl', ['-l'], { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) { resolve([]); return; }
      const models = [];
      for (const line of stdout.split(/\r?\n/)) {
        const parts = line.trim().split(/\s{2,}/);
        if (parts.length < 4 || !/^\d+$/.test(parts[0])) continue;
        models.push({
          id: Number(parts[0]), mfg: parts[1], model: parts[2],
          version: parts[3], status: parts[4] || '', macro: parts[5] || '',
        });
      }
      resolve(models);
    });
  });
}

function getSerialPorts() {
  const out = [];
  const seen = new Set();
  if (IS_WINDOWS) {
    try {
      const stdout = execFileSync('powershell.exe', ['-NoProfile', '-Command',
        "Get-CimInstance Win32_SerialPort | ForEach-Object { $_.DeviceID + '|' + $_.Name }"], {
        encoding: 'utf8', timeout: 5000, windowsHide: true,
      });
      for (const line of stdout.split(/\r?\n/)) {
        const [id, name] = line.trim().split('|');
        if (id && /^COM\d+$/i.test(id)) out.push({ path: id.toUpperCase(), label: name || id, kind: 'serial' });
      }
    } catch (_) {}
    if (!out.length) out.push({ path: 'COM3', label: 'COM3 (exemple)', kind: 'suggested' });
    return out;
  }
  const add = (p, label, kind) => {
    if (!p || seen.has(p)) return;
    seen.add(p);
    out.push({ path: p, label, kind });
  };
  try {
    const dev = fs.readdirSync('/dev');
    for (const name of dev.sort()) {
      if (/^tty(USB|ACM)\d+$/.test(name)) add('/dev/' + name, name + ' (USB)', 'usb');
    }
    if (fs.existsSync('/dev/serial/by-id')) {
      for (const name of fs.readdirSync('/dev/serial/by-id').sort()) {
        const p = '/dev/serial/by-id/' + name;
        try {
          const real = fs.realpathSync(p);
          add(p, name.replace(/^usb-/, ''), 'by-id');
          add(real, real.replace('/dev/', '') + ' (USB)', 'usb');
        } catch (_) {}
      }
    }
    for (const name of dev) {
      if (/^ttyS\d+$/.test(name) && !seen.has('/dev/' + name)) {
        add('/dev/' + name, name + ' (série)', 'serial');
      }
      if (/^cu\./.test(name)) add('/dev/' + name, name, 'serial');
    }
  } catch (_) {}
  if (!out.length) out.push({ path: '/dev/ttyUSB0', label: '/dev/ttyUSB0 (exemple)', kind: 'suggested' });
  return out;
}

function getHamlibVersion() {
  return new Promise((resolve) => {
    execFile('rigctl', ['--version'], { timeout: 4000 }, (err, stdout) => {
      if (err || !stdout) { resolve(null); return; }
      resolve(stdout.split(/\r?\n/)[0].trim());
    });
  });
}

async function getEnv(force = false) {
  if (envCache && !force) return envCache;
  const [models, hamlib] = await Promise.all([parseModels(), getHamlibVersion()]);
  envCache = {
    version: VERSION,
    hamlib,
    models,
    ports: getSerialPorts(),
    bands: BAND_PLAN,
    tuneSteps: TUNE_STEPS,
    configFile: CONFIG_FILE,
    pid: process.pid,
    config: publicConfig(config),
  };
  return envCache;
}

// ------------------------------------------------------------------ config
function sanitizeConfig(raw = {}) {
  const out = {};
  if (raw.language !== undefined) out.language = ['fr','en','es','it','pt'].includes(raw.language) ? raw.language : 'fr';
  if (raw.privacy && typeof raw.privacy === 'object') {
    out.privacy = normalizePrivacy(raw.privacy);
  }
  if (raw.station && typeof raw.station === 'object') {
    out.station = {
      callsign: String(raw.station.callsign || '').slice(0, 20),
      operator: String(raw.station.operator || '').slice(0, 40),
      nationality: String(raw.station.nationality || '').slice(0, 60),
      country: String(raw.station.country || '').slice(0, 60),
      timezone: String(raw.station.timezone || '').slice(0, 64),
      qra: String(raw.station.qra || '').toUpperCase().slice(0, 10),
    };
  }
  if (raw.rig && typeof raw.rig === 'object') {
    const r = raw.rig;
    const mode = ['hamlib', 'external'].includes(r.mode) ? r.mode : 'hamlib';
    const bauds = [4800, 9600, 19200, 38400, 57600, 115200, 230400];
    const model = SUPPORTED_MODEL_IDS.has(Math.trunc(Number(r.model))) ? Math.trunc(Number(r.model)) : 3073;
    out.rig = {
      mode,
      model,
      port: String(r.port || (IS_WINDOWS ? 'COM3' : '/dev/ttyUSB0')).slice(0, 200),
      baud: bauds.includes(Number(r.baud)) ? Number(r.baud) : 115200,
      // Sans adresse explicite, prendre celle du modèle (94h pour l'IC-7300,
      // 8Eh pour l'IC-7851…) et non 94h pour tout le monde.
      civAddr: clamp(Math.trunc(Number(r.civAddr) || defaultCivForModel(model)), 0, 255),
      pollMs: clamp(Math.trunc(Number(r.pollMs) || 500), 200, 5000),
      host: String(r.host || '127.0.0.1').slice(0, 100),
      tcpPort: clamp(Math.trunc(Number(r.tcpPort) || 4533), 1, 65535),
      autoReconnect: Boolean(r.autoReconnect),
      spectrum: r.spectrum !== false,
      multicastAddr: String(r.multicastAddr || '239.255.73.73').slice(0, 64),
      multicastPort: clamp(Math.trunc(Number(r.multicastPort) || 4534), 1, 65535),
    };
  }
  if (raw.scope && typeof raw.scope === 'object') {
    const s = raw.scope;
    out.scope = {
      span: clamp(Math.trunc(Number(s.span) || 50000), 2000, 1_000_000),
      speed: ['slow', 'mid', 'fast'].includes(s.speed) ? s.speed : 'fast',
      avg: clamp(Math.trunc(Number(s.avg) || 0), 0, 8),
      ref: clamp(Math.trunc(Number(s.ref) || -10), -30, 20),
      palette: ['classic', 'neon', 'mono'].includes(s.palette) ? s.palette : 'classic',
      mode: String(s.mode || 'FIX').toUpperCase() === 'CENTER' ? 'CENTER' : 'FIX',
      displayMode: String(s.displayMode || 'FLUID').toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID',
      spectrum3d: s.spectrum3d === true,
      hold: Boolean(s.hold),
      peak: Boolean(s.peak),
      waterfallSpeed: clamp(Math.trunc(Number(s.waterfallSpeed) || 6), 1, 8),
      waterfallAvg: [0, 2, 4, 8].includes(Number(s.waterfallAvg)) ? Number(s.waterfallAvg) : 4,
    };
  }
  if (raw.filters && typeof raw.filters === 'object') {
    out.filters = {};
    for (const [mode, widths] of Object.entries(raw.filters)) {
      if (!/^[A-Z-]{2,8}$/.test(mode) || !Array.isArray(widths)) continue;
      out.filters[mode] = widths.slice(0, 3).map((w) => clamp(Math.trunc(Number(w) || 2400), 50, 12000));
    }
  }
  if (raw.ui && typeof raw.ui === 'object') {
    out.ui = {
      pttOnSpace: Boolean(raw.ui.pttOnSpace),
      scanStep: clamp(Math.trunc(Number(raw.ui.scanStep) || 1000), 10, 25000),
      sstvAutoSave: Boolean(raw.ui.sstvAutoSave),
    };
  }
  if (raw.macros && typeof raw.macros === 'object') out.macros = sanitizeMacros(raw.macros);
  if (Array.isArray(raw.memories)) {
    out.memories = Array.from({ length: MEMORY_SLOTS }, (_, i) => {
      const m = raw.memories[i] || DEFAULT_MEMORIES[i] || {};
      const rawFreq = m?.freq;
      const hasFreq = rawFreq !== null && rawFreq !== undefined && rawFreq !== '' && Number(rawFreq) > 0;
      return {
        name: String(m?.name || `M${i + 1}`).slice(0, 24),
        freq: hasFreq ? clamp(Math.trunc(Number(rawFreq)), 30_000, 74_800_000) : null,
        mode: String(m?.mode || 'USB').toUpperCase().slice(0, 8),
        filter: clamp(Math.trunc(Number(m?.filter) || 1), 1, 3),
        width: clamp(Math.trunc(Number(m?.width) || 2400), 50, 12000),
        tone: ['voice', 'cw', 'data', 'fm'].includes(m?.tone) ? m.tone : 'voice',
        tuner: m?.tuner === false ? false : true,
      };
    });
  }
  return out;
}

async function applyConfig(raw) {
  const beforeRig = JSON.stringify(config.rig);
  const sanitized = sanitizeConfig(raw);
  const next = deepMerge(config, sanitized);
  // On ne persiste pas un port TCP éphémère choisi par rigctld.
  const restartNeeded = JSON.stringify(next.rig) !== beforeRig;
  config = next;
  config.setupComplete = stationProfileComplete(config.station);
  saveConfig(config);
  manager.config = config;
  if (manager.rig) {
    manager.rig.config = config;
    if (config.memories) manager.rig.memories = config.memories;
  }
  if (restartNeeded) {
    manager.restart().catch(() => {});
  } else {
    await manager.command('setScope', config.scope);
  }
  envCache = null;
  return { ok: true, restart: restartNeeded, config: publicConfig(config) };
}

// --------------------------------------------------------------------- SSE
function sseSend(res, event, data) {
  try {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  } catch (_) {}
}

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch (_) {}
  }
}

function normalizeClientAddress(value) {
  return String(value || '').replace(/^::ffff:/i, '').replace(/%.*$/, '');
}

function serverLanAddresses() {
  const out = new Set(['127.0.0.1', '::1']);
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      // Ne pas compter les alias ajoutés sur lo (ex. 192.0.2.1 pour le tunnel
      // FRP) comme des adresses locales du serveur : un navigateur distant
      // doit garder le mode audio distant (pont serveur), pas le mode local.
      if (entry && entry.address && !entry.internal) {
        out.add(normalizeClientAddress(entry.address));
      }
    }
  }
  return out;
}

function isLocalClient(req) {
  const address = normalizeClientAddress(req?.socket?.remoteAddress || '');
  return !!address && serverLanAddresses().has(address);
}

function audioProfileKey(req) {
  return crypto.createHash('sha256').update(clientIp(req) || 'local').digest('hex').slice(0, 32);
}

function handleSse(req, res, url) {
  const session = sessionFromRequest(req, url);
  if (!session || session.pending) {
    return json(res, 401, { ok: false, error: 'authentication_required' });
  }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 1200\n\n');
  sseClients.add(res);
  session.sse.add(res);
  session.lastSeen = Date.now();
  if (session.role === 'owner') { ownerPresenceTimer = clearTimer(ownerPresenceTimer); }
  else { guestPresenceTimer = clearTimer(guestPresenceTimer); }
  if (noClientPttTimer) { clearTimeout(noClientPttTimer); noClientPttTimer = null; }
  const status = manager.getStatus();
  getEnv().then((env) => {
    sseSend(res, 'hello', {
      env,
      clientLocal: isLocalClient(req),
      role: session.role,
      auth: authStatusFor(req, url, session),
      status,
      catLog: status.rig?.catLog || [],
      version: VERSION,
    });
    sseSend(res, 'state', manager.getState());
  });
  const hb = setInterval(() => {
    try { res.write(': ping\n\n'); } catch (_) {}
  }, 15000);
  req.on('close', () => {
    clearInterval(hb);
    sseClients.delete(res);
    session.sse.delete(res);
    if (session.role === 'owner') {
      if (ownerSession === session && !session.pending) armOwnerPresence(session, OWNER_GRACE_MS);
    } else if (guestSession === session) {
      if (!session.evicting) armGuestPresence(session, GUEST_GRACE_MS);
    }
    if (sseClients.size === 0 && manager.pttActive) {
      if (noClientPttTimer) clearTimeout(noClientPttTimer);
      noClientPttTimer = setTimeout(() => {
        noClientPttTimer = null;
        if (sseClients.size === 0 && manager.pttActive) {
          console.warn('[sécurité] plus aucun client : PTT relâché');
          manager.setPtt(false).catch(() => {});
        }
      }, PTT_ORPHAN_MS);
    }
  });
}

manager.on('cat', (entry) => broadcast('cat', entry));
manager.on('boot', (entry) => broadcast('boot', entry));
manager.on('status', (entry) => {
  if (entry && entry.error) console.error('[CAT]', entry.error);
  else if (entry && entry.message && /connect|Données CAT|repli|reconnexion|poste/i.test(entry.message)) {
    console.log('[CAT]', entry.message);
  }
  broadcast('status', entry);
});
manager.on('memories', (memories) => broadcast('memories', memories));
manager.on('cw', (status) => broadcast('cw', status));
manager.on('ptt', (on) => {
  pttStartedAt = on ? Date.now() : 0;
  broadcast('ptt', { on, t: Date.now() });
});

// --------------------------------------------------------------- météo QRA
const weatherCache = new Map();

function qraToLatLon(qra) {
  const s = String(qra || '').trim().toUpperCase();
  if (!/^[A-R]{2}[0-9]{2}([A-X]{2})?([0-9]{2})?$/.test(s)) return null;
  let lon = (s.charCodeAt(0) - 65) * 20 - 180;
  let lat = (s.charCodeAt(1) - 65) * 10 - 90;
  lon += Number(s[2]) * 2;
  lat += Number(s[3]);
  let cellLon = 2, cellLat = 1;
  if (s.length >= 6) {
    cellLon = 5 / 60;
    cellLat = 2.5 / 60;
    lon += (s.charCodeAt(4) - 65) * cellLon;
    lat += (s.charCodeAt(5) - 65) * cellLat;
  }
  if (s.length >= 8) {
    cellLon = 5 / 600;
    cellLat = 2.5 / 600;
    lon += Number(s[6]) * cellLon;
    lat += Number(s[7]) * cellLat;
  }
  return {
    lat: Math.round((lat + cellLat / 2) * 10000) / 10000,
    lon: Math.round((lon + cellLon / 2) * 10000) / 10000,
    precision: s.length,
  };
}

async function getWeather(qra) {
  const pos = qraToLatLon(qra);
  if (!pos) return { ok: false, error: 'QRA locator invalide ou absent' };
  const key = String(qra).toUpperCase();
  const now = Date.now();
  const hit = weatherCache.get(key);
  if (hit && now - hit.at < (hit.ok ? 10 * 60 * 1000 : 2 * 60 * 1000)) return hit.data;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${pos.lat}&longitude=${pos.lon}` +
    '&current=temperature_2m,apparent_temperature,weather_code&timezone=auto';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'IC7300-CAT-Control-Desk/' + VERSION },
    });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = await res.json();
    const cur = data.current || {};
    const temp = Number(cur.temperature_2m);
    if (!Number.isFinite(temp)) throw new Error('Température absente de la réponse');
    const out = {
      ok: true, qra: key, lat: pos.lat, lon: pos.lon, precision: pos.precision,
      temperature: Math.round(temp * 10) / 10,
      apparent: Number.isFinite(Number(cur.apparent_temperature))
        ? Math.round(Number(cur.apparent_temperature) * 10) / 10 : null,
      weatherCode: Number.isFinite(Number(cur.weather_code)) ? Number(cur.weather_code) : null,
      unit: '°C', source: 'Open-Meteo', updatedAt: new Date().toISOString(),
    };
    weatherCache.set(key, { at: now, ok: true, data: out });
    return out;
  } catch (err) {
    const out = { ok: false, error: 'Météo indisponible : ' + err.message, qra: key, lat: pos.lat, lon: pos.lon };
    weatherCache.set(key, { at: now, ok: false, data: out });
    return out;
  } finally {
    clearTimeout(timer);
  }
}

// --------------------------------------------------------------- API auth
function authBodyTab(req, url, body) {
  return (requestTabId(req, url) || String(body?.tabId || '')).slice(0, 128);
}

function authHeaderStatus(req, url, session) {
  return { ok: true, ...authStatusFor(req, url, session) };
}

function notifySession(session, event, data) {
  if (!session) return;
  for (const res of session.sse) {
    try { sseSend(res, event, data); } catch (_) {}
  }
}

function guestCooldownActive(req) {
  const now = Date.now();
  return (authState.guestCooldownUntil || 0) > now || guestIpBanSeconds(req) > 0;
}

async function readAuthBody(req) {
  try { return await readBody(req).catch(() => ({})); }
  catch (_) { return {}; }
}

async function handleAuthApi(req, res, url) {
  const p = url.pathname;

  if (p === '/api/auth/status' && req.method === 'GET') {
    return json(res, 200, authHeaderStatus(req, url));
  }

  if (p === '/api/auth/session' && req.method === 'POST') {
    const body = await readAuthBody(req);
    const tabId = authBodyTab(req, url, body);
    if (!tabId) return json(res, 400, { ok: false, error: 'tab_required' });
    const existing = sessionFromRequest(req, url, { allowPending: true });
    if (existing) return json(res, 200, authHeaderStatus(req, url, existing));
    const zone = isLanRequest(req) ? 'lan' : 'remote';
    if (zone === 'remote') {
      return json(res, 200, authHeaderStatus(req, url));
    }

    // Le propriétaire local reprend immédiatement la main sur une session
    // distante. Si une session SWL est active, le propriétaire local est mis
    // en attente pendant le compte à rebours de 10 secondes.
    if (ownerSession) {
      if (ownerSession.origin === 'lan') {
        return json(res, 409, { ok: false, error: 'owner_present', ...authStatusFor(req, url) });
      }
      if (ownerSession.pending) {
        endOwnerSession('local_takeover_pending', {
          session: ownerSession, snapshot: false, log: false, req,
        });
      } else {
        stopTransmissionForPreemption();
        notifySession(ownerSession, 'owner-preempted', { reason: 'local_takeover' });
        endOwnerSession('local_takeover', {
          session: ownerSession, snapshot: false, log: true, req,
          event: 'owner_local_takeover',
        });
      }
    }

    if (guestSession) {
      const session = startOwnerSession('lan', tabId, clientIp(req), { pending: true });
      setAuthCookie(res, req, session.token);
      beginGuestEviction();
      appendConnectionLog('owner_lan_pending', { req, ip: session.ip, profile: 'operator', detail: 'guest_active' });
      return json(res, 200, authHeaderStatus(req, url, session));
    }

    await restoreOwnerAfterSwl();
    const session = startOwnerSession('lan', tabId, clientIp(req));
    setAuthCookie(res, req, session.token);
    appendConnectionLog('owner_lan_open', { req, ip: session.ip, profile: 'operator' });
    return json(res, 200, authHeaderStatus(req, url, session));
  }

  if (p === '/api/auth/login' && req.method === 'POST') {
    const body = await readAuthBody(req);
    const tabId = authBodyTab(req, url, body);
    if (!tabId) return json(res, 400, { ok: false, error: 'tab_required' });
    if (isLanRequest(req)) return json(res, 400, { ok: false, error: 'lan_owner_only' });
    if (!passwordConfigured(config)) return json(res, 403, { ok: false, error: 'password_not_configured' });
    if (!req.socket.encrypted) return json(res, 403, { ok: false, error: 'https_required' });
    if (ownerSession) {
      appendConnectionLog('owner_remote_login_denied', { req, profile: 'anonymous', detail: 'owner_present' });
      return json(res, 409, { ok: false, error: 'owner_present', ...authStatusFor(req, url) });
    }
    const ip = clientIp(req);
    const rate = loginRateRemaining(ip);
    if (rate > 0) return json(res, 429, { ok: false, error: 'rate_limited', retryAfter: rate, ...authStatusFor(req, url) });
    if (!verifyPassword(String(body.password || ''), config.auth)) {
      recordLoginFailure(ip);
      appendConnectionLog('owner_remote_login_failed', { req, profile: 'anonymous' });
      return json(res, 401, { ok: false, error: 'invalid_password', ...authStatusFor(req, url) });
    }
    if (!guestSession) await restoreOwnerAfterSwl();
    const session = startOwnerSession('remote', tabId, ip, { pending: !!guestSession });
    loginFailures.delete(ip);
    setAuthCookie(res, req, session.token);
    if (guestSession) {
      beginGuestEviction();
      appendConnectionLog('owner_remote_login_pending', { req, ip, profile: 'operator', detail: 'guest_active' });
      return json(res, 202, authHeaderStatus(req, url, session));
    }
    appendConnectionLog('owner_remote_login_ok', { req, ip, profile: 'operator' });
    return json(res, 200, authHeaderStatus(req, url, session));
  }

  if (p === '/api/auth/guest' && req.method === 'POST') {
    const body = await readAuthBody(req);
    const tabId = authBodyTab(req, url, body);
    if (!tabId) return json(res, 400, { ok: false, error: 'tab_required' });
    if (isLanRequest(req)) return json(res, 400, { ok: false, error: 'lan_owner_only' });
    if (config.swlEnabled === false) {
      appendConnectionLog('swl_denied_disabled', { req, profile: 'anonymous' });
      return json(res, 403, { ok: false, error: 'swl_disabled', ...authStatusFor(req, url) });
    }
    if (ownerSession) {
      appendConnectionLog('swl_denied_owner', { req, profile: 'anonymous', detail: 'owner_present' });
      return json(res, 409, { ok: false, error: 'owner_present', ...authStatusFor(req, url) });
    }
    if (guestSession) {
      return json(res, 409, { ok: false, error: 'guest_active', ...authStatusFor(req, url) });
    }
    if (guestCooldownActive(req)) {
      appendConnectionLog('swl_denied_cooldown', { req, profile: 'anonymous' });
      return json(res, 429, { ok: false, error: 'guest_cooldown', ...authStatusFor(req, url) });
    }
    const session = await startGuestSession(req, tabId);
    setAuthCookie(res, req, session.token);
    return json(res, 200, authHeaderStatus(req, url, session));
  }

  if (p === '/api/auth/logout' && req.method === 'POST') {
    const session = sessionFromRequest(req, url, { allowPending: true });
    if (!session) {
      clearAuthCookie(res, req);
      return json(res, 200, authHeaderStatus(req, url));
    }
    if (session.role === 'owner' && !session.pending) {
      endOwnerSession('logout', { session, snapshot: true, log: true, req, event: 'owner_logout' });
    } else if (session.role === 'guest') {
      endGuestSession('logout', { session, req, event: 'swl_logout' });
    } else {
      return json(res, 409, { ok: false, error: 'owner_pending', ...authStatusFor(req, url) });
    }
    clearAuthCookie(res, req);
    return json(res, 200, authHeaderStatus(req, url));
  }

  if (p === '/api/auth/password' && req.method === 'POST') {
    const session = sessionFromRequest(req, url);
    if (!session || session.role !== 'owner' || session.origin !== 'lan' || !isLanRequest(req)) {
      return json(res, 403, { ok: false, error: 'lan_owner_only' });
    }
    const body = await readAuthBody(req);
    const action = String(body.action || '');
    if (action === 'reset') {
      config.auth = null;
      saveConfig(config);
      appendConnectionLog('password_reset', { req, profile: 'operator' });
      return json(res, 200, { ok: true, ...authStatusFor(req, url, session) });
    }
    if (action === 'init' || action === 'change') {
      const next = String(body.next || body.password || '');
      if (action === 'init' && passwordConfigured(config)) {
        return json(res, 409, { ok: false, error: 'password_already_configured' });
      }
      if (action === 'change') {
        if (!passwordConfigured(config)) return json(res, 409, { ok: false, error: 'password_not_configured' });
        if (!verifyPassword(String(body.current || ''), config.auth)) {
          return json(res, 401, { ok: false, error: 'current_password_invalid' });
        }
      }
      const policy = validatePassword(next);
      if (policy) return json(res, 400, { ok: false, error: policy });
      config.auth = hashPassword(next);
      saveConfig(config);
      appendConnectionLog(action === 'init' ? 'password_init' : 'password_change', { req, profile: 'operator' });
      return json(res, 200, { ok: true, ...authStatusFor(req, url, session) });
    }
    return json(res, 400, { ok: false, error: 'unknown_action' });
  }

  if (p === '/api/auth/swl' && req.method === 'POST') {
    const session = sessionFromRequest(req, url);
    if (!session || session.role !== 'owner' || session.origin !== 'lan' || session.pending || !isLanRequest(req)) {
      return json(res, 403, { ok: false, error: 'lan_owner_only' });
    }
    const body = await readAuthBody(req);
    if (typeof body.enabled !== 'boolean') {
      return json(res, 400, { ok: false, error: 'invalid_swl_state' });
    }
    const next = body.enabled;
    if ((config.swlEnabled !== false) !== next) {
      config.swlEnabled = next;
      saveConfig(config);
      if (!next && guestSession) {
        // Une session SWL ne peut normalement pas coexister avec un
        // propriétaire, mais l'API doit rester cohérente si elle existe.
        endGuestSession('disabled', { req, event: 'swl_disabled_eviction' });
      }
      appendConnectionLog(next ? 'swl_enabled' : 'swl_disabled', { req, profile: 'operator' });
    }
    return json(res, 200, { ok: true, ...authStatusFor(req, url, session) });
  }

  if (p === '/api/auth/log' && req.method === 'GET') {
    const session = sessionFromRequest(req, url);
    if (!session || session.role !== 'owner' || session.origin !== 'lan' || !isLanRequest(req)) {
      return json(res, 403, { ok: false, error: 'lan_owner_only' });
    }
    const limit = Math.max(1, Math.min(2000, Number(url.searchParams.get('limit')) || 500));
    return json(res, 200, { ok: true, entries: readConnectionLog(limit) });
  }

  return json(res, 404, { ok: false, error: 'auth_api_unknown' });
}

function guestApiAllowed(req, url) {
  const p = url.pathname;
  if (req.method === 'GET') {
    return [
      '/api/state', '/api/env', '/api/status', '/api/capabilities',
      '/api/mode-profile', '/api/cw/rx/status', '/api/rtty/rx/status',
      '/api/js8/rx/status', '/api/sstv/rx/status', '/api/audio/status',
      '/api/config', '/api/rade/message', '/api/cq/files', '/api/cq/file', '/api/weather',
      '/api/reporter/stations', '/api/sstv/dir', '/api/sstv/gallery', '/api/sstv/gallery/file', '/api/diffusion/status',
      '/api/mercury/status',
    ].includes(p);
  }
  if (req.method === 'POST') {
    if (p === '/api/command') {
      return true; // le corps est contrôlé dans handleApi
    }
    if ([
      '/api/cw/rx/start', '/api/cw/rx/stop', '/api/cw/rx/pitch',
      '/api/rtty/rx/start', '/api/rtty/rx/stop', '/api/rtty/rx/reverse',
      '/api/rtty/rx/center', '/api/rtty/rx/auto-center', '/api/rtty/rx/rate',
      '/api/js8/rx/start', '/api/js8/rx/stop', '/api/js8/inbox/read',
      '/api/sstv/rx/start', '/api/sstv/rx/stop', '/api/sstv/save',
      '/api/reporter/start', '/api/reporter/stop',
      '/api/reporter/unregister', '/api/reporter/freq', '/api/reporter/rxonly',
      '/api/reporter/tx', '/api/reporter/rx', '/api/reporter/message',
    ].includes(p)) return true;
  }
  return false;
}

const GUEST_COMMAND_ACTIONS = new Set([
  'setFreq', 'tune', 'setMode', 'setFilter', 'setWidth', 'setVfo',
  'band', 'cycleBand', 'setLevel', 'setAgc', 'setFunc', 'setTuneStep',
  'meterMode', 'vfoSwap', 'recallMemory', 'setScope',
]);

// SWL est en réception seule : les filtres, la bande passante, le préampli,
// l'atténuateur et les DSP de réception sont autorisés. Tout ce qui touche à
// l'émission (puissance, micro, VOX, compresseur, tuner, PTT…) reste bloqué.
const GUEST_LEVEL_NAMES = new Set([
  'RF', 'SQL', 'PREAMP', 'ATT', 'PBT_IN', 'PBT_OUT', 'NB', 'NR', 'NOTCHF_RAW',
]);
const GUEST_FUNCTION_NAMES = new Set(['NB', 'NR', 'ANF', 'MN', 'APF']);

// ------------------------------------------------------------------- routes
async function handleApi(req, res, url) {
  const p = url.pathname;
  if (req.method === 'GET' && p === '/api/update') {
    return json(res, 200, { ...updateState, launchId: LAUNCH_ID });
  }
  if (req.method === 'GET' && p === '/api/system') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    try {
      return json(res, 200, { ok: true, ...(await getSystemMetrics({ mediaRoot: MEDIA_ROOT })) });
    } catch (err) {
      return json(res, 200, { ok: false, error: err.message });
    }
  }
  if (req.method === 'POST' && p === '/api/privacy') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    let body;
    try { body = await readBody(req, 32 * 1024); } catch (err) {
      return json(res, err.code === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, error: 'invalid_body' });
    }
    const current = normalizePrivacy(config.privacy);
    const next = { ...current };
    const now = Math.floor(Date.now() / 1000);
    for (const key of ['updateCheck', 'shareVersion', 'shareStation']) {
      if (typeof body[key] === 'boolean') next[key] = body[key];
    }
    if (body.deleteData === true) {
      next.shareVersion = false;
      next.shareStation = false;
      next.versionConsentAt = 0;
      next.stationConsentAt = 0;
    }
    if (body.promptSeen === true) next.promptSeenVersion = next.policyVersion;
    if (next.shareVersion && !current.shareVersion) next.versionConsentAt = now;
    if (!next.shareVersion) next.versionConsentAt = 0;
    if (next.shareStation && !current.shareStation) next.stationConsentAt = now;
    if (!next.shareStation) next.stationConsentAt = 0;
    const checkChanged = next.updateCheck !== current.updateCheck;
    const result = await applyConfig({ privacy: next });
    if (checkChanged) {
      if (next.updateCheck) runUpdateCheck().catch(() => {});
      else updateState = { pending: false, available: false, currentVersion: VERSION, latestVersion: null, downloadPages: {}, checkedAt: Date.now(), error: 'disabled' };
    }
    if (typeof onPrivacyApplied === 'function') onPrivacyApplied({ current, next, deleteData: body.deleteData === true });
    return json(res, 200, { ok: true, privacy: result.config?.privacy || normalizePrivacy(config.privacy) });
  }
  if (req.method === 'GET' && p === '/api/state') {
    return json(res, 200, manager.getState());
  }
  if (req.method === 'GET' && p === '/api/env') {
    return json(res, 200, await getEnv());
  }
  if (req.method === 'GET' && p === '/api/status') {
    return json(res, 200, { ...manager.getStatus(), config: publicConfig(config), version: VERSION, clientLocal: isLocalClient(req) });
  }
  if (req.method === 'GET' && p === '/api/capabilities') {
    const model = Math.trunc(Number(url.searchParams.get('model') || config.rig.model));
    return new Promise((resolve) => {
      execFile('rigctl', ['-m', String(model), '-u'], { timeout: 12000 }, async (err, stdout) => {
        if (err && !stdout) { json(res, 500, { ok: false, error: err.message }); resolve(); return; }
        const { parseCaps } = require('./lib/caps');
        json(res, 200, { ok: true, model, caps: parseCaps(stdout) });
        resolve();
      });
    });
  }
  if (req.method === 'POST' && p === '/api/mode-profile') {
    const body = await readBody(req);
    const action = String(body.action || '');
    if (action === 'apply') {
      const result = await modeProfiles.apply(body.name);
      return json(res, result.ok ? 200 : (result.busy ? 409 : 400), result);
    }
    if (action === 'restore') {
      const result = await modeProfiles.restore();
      return json(res, result.ok ? 200 : (result.busy ? 409 : 400), result);
    }
    if (action === 'default') {
      const result = await modeProfiles.applyDefault();
      return json(res, result.ok ? 200 : (result.busy ? 409 : 400), result);
    }
    if (action === 'status') return json(res, 200, { ok: true, ...modeProfiles.status() });
    return json(res, 400, { ok: false, error: 'Action de profil inconnue.' });
  }
  if (req.method === 'GET' && p === '/api/mode-profile') {
    return json(res, 200, { ok: true, ...modeProfiles.status() });
  }
  if (req.method === 'POST' && p === '/api/command') {
    const body = await readBody(req);
    const action = String(body.action || '');
    if (!action) return json(res, 400, { ok: false, error: 'Action manquante' });
    if (req.shackAccess?.role === 'guest' && !GUEST_COMMAND_ACTIONS.has(action)) {
      return json(res, 403, { ok: false, error: 'guest_forbidden' });
    }
    if (req.shackAccess?.role === 'guest' && action === 'setLevel'
        && !GUEST_LEVEL_NAMES.has(String(body.name || '').toUpperCase())) {
      return json(res, 403, { ok: false, error: 'guest_forbidden' });
    }
    if (req.shackAccess?.role === 'guest' && action === 'setFunc'
        && !GUEST_FUNCTION_NAMES.has(String(body.name || '').toUpperCase())) {
      return json(res, 403, { ok: false, error: 'guest_forbidden' });
    }
    const payload = { ...body };
    delete payload.action;
    if (action === 'setPtt') {
      const on = Boolean(body.value ?? body.on);
      const result = await manager.setPtt(on);
      return json(res, result.ok ? 200 : 500, result);
    }
    const result = await manager.command(action, payload);
    if (action === 'setScope' && result?.ok !== false) {
      let changed = false;
      if (payload.mode !== undefined) {
        const mode = String(payload.mode).toUpperCase() === 'CENTER' ? 'CENTER' : 'FIX';
        if (config.scope.mode !== mode) { config.scope.mode = mode; changed = true; }
      }
      if (payload.displayMode !== undefined) {
        const displayMode = String(payload.displayMode).toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID';
        if (config.scope.displayMode !== displayMode) { config.scope.displayMode = displayMode; changed = true; }
      }
      if (payload.waterfallAvg !== undefined) {
        const waterfallAvg = [0, 2, 4, 8].includes(Number(payload.waterfallAvg)) ? Number(payload.waterfallAvg) : 4;
        if (config.scope.waterfallAvg !== waterfallAvg) { config.scope.waterfallAvg = waterfallAvg; changed = true; }
      }
      if (payload.spectrum3d !== undefined) {
        const spectrum3d = payload.spectrum3d === true;
        if (config.scope.spectrum3d !== spectrum3d) { config.scope.spectrum3d = spectrum3d; changed = true; }
      }
      if (changed) {
        saveConfig(config);
        envCache = null;
      }
    }
    return json(res, result.ok ? 200 : 400, result);
  }
  if (req.method === 'POST' && p === '/api/ptt') {
    const body = await readBody(req);
    const on = Boolean(body.on ?? body.value);
    const result = await manager.setPtt(on);
    return json(res, result.ok ? 200 : 500, result);
  }
  if (req.method === 'POST' && p === '/api/setup') {
    const body = await readBody(req);
    const callsign = String(body.callsign || '').toUpperCase().trim().slice(0, 20);
    const operator = String(body.operator || '').trim().slice(0, 40);
    const nationality = String(body.nationality || '').trim().slice(0, 60);
    const timezone = String(body.timezone || '').trim().slice(0, 64);
    const qra = String(body.qra || '').toUpperCase().trim().slice(0, 10);
    const model = Math.trunc(Number(body.model) || 3073);
    // Conserver l'adresse déjà validée si seul l'indicatif ou le reste du
    // profil change ; sinon repartir de l'adresse usine du modèle choisi.
    const previousCiv = Number(config.rig?.civAddr) || 0;
    const civAddr = Number(config.rig?.model) === model && previousCiv
      ? previousCiv
      : (ICOM_CIV_BY_MODEL.get(model) || previousCiv || 0x94);
    if (!callsign || !operator || !nationality || !timezone) return json(res, 400, { ok: false, error: 'Indicatif, prénom, langue et fuseau horaire requis.' });
    if (!/^[A-R]{2}[0-9]{2}([A-X]{2})?$/i.test(qra)) return json(res, 400, { ok: false, error: 'QRA Maidenhead invalide (ex. JN25KT).' });
    try { new Intl.DateTimeFormat('en', { timeZone: timezone }); } catch (_) { return json(res, 400, { ok: false, error: 'Fuseau horaire invalide.' }); }
    if (!SUPPORTED_MODEL_IDS.has(model)) return json(res, 400, { ok: false, error: 'Modèle non compatible avec ce logiciel.' });
    const language = ['fr','en','es','it','pt'].includes(body.language) ? body.language : 'fr';
    const result = await applyConfig({
      language,
      station: { callsign, operator, nationality, timezone, qra },
      rig: { ...config.rig, mode: 'hamlib', model, civAddr },
    });
    config.setupComplete = true;
    saveConfig(config);
    envCache = null;
    return json(res, 200, { ...result, setupComplete: true });
  }
  if (req.method === 'POST' && p === '/api/language') {
    const body = await readBody(req);
    const language = ['fr', 'en', 'es', 'it', 'pt'].includes(body.language) ? body.language : 'fr';
    config.language = language;
    saveConfig(config);
    envCache = null;
    return json(res, 200, { ok: true, language });
  }
  if (req.method === 'POST' && p === '/api/config') {
    const body = await readBody(req);
    const result = await applyConfig(body.config || body);
    envCache = null;
    return json(res, 200, result);
  }
  if (req.method === 'POST' && p === '/api/sstv/rx/start') {
    const result = await sstvServerRx.start();
    return json(res, 200, { ok: !result.error, sstv: result });
  }
  if (req.method === 'POST' && p === '/api/sstv/rx/stop') {
    return json(res, 200, { ok: true, sstv: sstvServerRx.stop() });
  }
  if (req.method === 'POST' && p === '/api/sstv/autosave') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    const enabled = body.enabled === true || body.enabled === 1 || body.enabled === '1';
    config.ui = { ...(config.ui || {}), sstvAutoSave: enabled };
    saveConfig(config);
    let status = sstvServerRx.setAutoSave(enabled);
    if (enabled && !status.running) status = sstvServerRx.start();
    return json(res, 200, { ok: !status.error, sstv: status });
  }
  if (req.method === 'GET' && p === '/api/js8/inbox') {
    js8Inbox.setCallsign(config.station?.callsign || '');
    return json(res, 200, { ok: true, ...js8Inbox.list() });
  }
  if (req.method === 'POST' && p === '/api/js8/inbox/read') {
    const body = await readBody(req);
    return json(res, 200, { ok: true, changed: js8Inbox.markRead(String(body.id || '')), ...js8Inbox.list() });
  }
  if (req.method === 'POST' && p === '/api/js8/inbox/delete') {
    const body = await readBody(req);
    return json(res, 200, { ok: true, changed: js8Inbox.remove(String(body.id || '')), ...js8Inbox.list() });
  }
  if (req.method === 'POST' && p === '/api/js8/inbox/clear') {
    js8Inbox.clear();
    return json(res, 200, { ok: true, ...js8Inbox.list() });
  }
  if (req.method === 'POST' && p === '/api/cw/rx/start') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    return json(res, 200, { ok: true, cw: cwServerRx.start({ pitchHz: Number(body.pitchHz) || 600 }) });
  }
  if (req.method === 'POST' && p === '/api/cw/rx/stop') {
    return json(res, 200, { ok: true, cw: cwServerRx.stop() });
  }
  if (req.method === 'POST' && p === '/api/cw/rx/pitch') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    return json(res, 200, { ok: true, cw: cwServerRx.setPitch(Number(body.pitchHz) || 600) });
  }
  if (req.method === 'GET' && p === '/api/cw/rx/status') {
    return json(res, 200, { ok: true, cw: cwServerRx.status() });
  }
  if (req.method === 'POST' && p === '/api/rtty/rx/start') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    return json(res, 200, { ok: true, rtty: rttyServerRx.start({ reverse: !!body.reverse, centerHz: Number(body.centerHz) || 800, profile: body.profile, baud: body.baud, shiftHz: body.shiftHz }) });
  }
  if (req.method === 'POST' && p === '/api/rtty/rx/stop') {
    return json(res, 200, { ok: true, rtty: rttyServerRx.stop() });
  }
  if (req.method === 'POST' && p === '/api/rtty/rx/reverse') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    return json(res, 200, { ok: true, rtty: rttyServerRx.setReverse(!!body.reverse) });
  }
  if (req.method === 'POST' && p === '/api/rtty/rx/profile') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    return json(res, 200, { ok: true, rtty: rttyServerRx.setProfile(body.profile) });
  }
  if (req.method === 'POST' && p === '/api/rtty/rx/rate') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    return json(res, 200, { ok: true, rtty: rttyServerRx.setRate(body.baud, body.shiftHz) });
  }
  if (req.method === 'POST' && p === '/api/rtty/rx/center') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    return json(res, 200, { ok: true, rtty: rttyServerRx.setCenter(Number(body.centerHz) || 800) });
  }
  if (req.method === 'POST' && p === '/api/rtty/rx/auto-center') {
    return json(res, 200, { ok: true, result: rttyServerRx.autoCenter(), rtty: rttyServerRx.status() });
  }
  if (req.method === 'GET' && p === '/api/rtty/rx/status') {
    return json(res, 200, { ok: true, rtty: rttyServerRx.status() });
  }
  if (req.method === 'POST' && p === '/api/js8/rx/start') {
    js8ServerRx.setCallsign(config.station?.callsign || '');
    return json(res, 200, { ok: true, js8: js8ServerRx.start() });
  }
  if (req.method === 'POST' && p === '/api/js8/rx/stop') {
    return json(res, 200, { ok: true, js8: js8ServerRx.stop() });
  }
  if (req.method === 'GET' && p === '/api/js8/rx/status') {
    return json(res, 200, { ok: true, js8: js8ServerRx.status() });
  }
  if (req.method === 'GET' && p === '/api/sstv/rx/status') {
    return json(res, 200, { ok: true, sstv: sstvServerRx.status(), audio: audioBridge.audioStatus() });
  }
  if (req.method === 'GET' && p === '/api/audio/status') {
    return json(res, 200, {
      ok: true,
      audio: { ...audioBridge.audioStatus(), bluetoothPtt: bluetoothPtt.status() },
    });
  }
  if (p === '/api/audio/prefs') {
    const session = sessionFromRequest(req, url);
    if (!session || session.role !== 'owner' || session.pending) {
      return json(res, 403, { ok: false, error: 'owner_required' });
    }
    const key = audioProfileKey(req);
    const profiles = config.audioProfiles && typeof config.audioProfiles === 'object' ? config.audioProfiles : {};
    if (req.method === 'GET') {
      const profile = profiles[key] ? normalizeAudioProfile(profiles[key]) : null;
      return json(res, 200, { ok: true, profile });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const profile = normalizeAudioProfile(body?.profile && typeof body.profile === 'object' ? body.profile : body);
      const next = { ...profiles, [key]: profile };
      const kept = Object.entries(next)
        .sort((a, b) => (Number(b[1]?.savedAt) || 0) - (Number(a[1]?.savedAt) || 0))
        .slice(0, 8);
      config.audioProfiles = Object.fromEntries(kept);
      saveConfig(config);
      envCache = null;
      return json(res, 200, { ok: true, profile });
    }
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }
  if (req.method === 'POST' && p === '/api/audio') {
    if (!isLocalClient(req)) return json(res, 403, { ok: false, error: 'Audio USB disponible uniquement sur le PC serveur.' });
    const body = await readBody(req);
    const raw = body && typeof body.audio === 'object' && body.audio ? body.audio : body;
    config.audio = normalizeAudioLabels({ ...config.audio, ...(raw || {}) });
    saveConfig(config);
    envCache = null;
    return json(res, 200, { ok: true, audio: config.audio });
  }
  if (req.method === 'POST' && p === '/api/audio/output') {
    if (!isLocalClient(req)) return json(res, 403, { ok: false, error: 'Sortie audio du serveur non pilotable à distance.' });
    const body = await readBody(req);
    const result = await unmuteOutput(body?.label);
    return json(res, result.ok ? 200 : 503, result);
  }
  if (req.method === 'POST' && p === '/api/audio/bluetooth') {
    if (!isLocalClient(req)) return json(res, 403, { ok: false, error: 'Micro Bluetooth du serveur non pilotable à distance.' });
    const body = await readBody(req);
    const labels = Array.isArray(body?.labels) ? body.labels : (body?.label ? [body.label] : []);
    const result = await ensureBluetoothInputs(labels, { all: body?.all === true });
    return json(res, result.ok ? 200 : 503, result);
  }
  if (req.method === 'POST' && p === '/api/reconnect') {
    manager.restart().catch(() => {});
    return json(res, 200, { ok: true, restarting: true });
  }
  if (req.method === 'POST' && p === '/api/memories') {
    const body = await readBody(req);
    if (!Array.isArray(body.memories)) return json(res, 400, { ok: false, error: 'Liste de mémoires invalide' });
    const next = sanitizeConfig({ memories: body.memories }).memories;
    config.memories = next;
    saveConfig(config);
    return json(res, 200, manager.setMemories(next));
  }
  if (req.method === 'GET' && p === '/api/config') {
    return json(res, 200, publicConfig(config));
  }
  if (req.method === 'GET' && p === '/api/rade/message') {
    return json(res, 200, { ok: true, message: String(config.radeMessage ?? '').slice(0, 200) });
  }
  if (req.method === 'POST' && p === '/api/rade/message') {
    const body = await readBody(req);
    config.radeMessage = String(body.message ?? '').slice(0, 200);
    saveConfig(config);
    return json(res, 200, { ok: true, message: config.radeMessage });
  }
  if (req.method === 'GET' && p === '/api/cq/files') {
    try {
      const result = await listAudioFiles(CQ_DIR);
      const files = result.files.map((file) => ({
        ...file,
        url: '/api/cq/file?name=' + encodeURIComponent(file.name),
      }));
      return json(res, 200, { ok: true, files, total: files.length, dir: req.shackAccess?.role === 'owner' ? CQ_DIR : undefined });
    } catch (err) {
      return json(res, 200, { ok: false, files: [], total: 0, error: err.message });
    }
  }
  if (req.method === 'GET' && p === '/api/cq/file') {
    const file = await resolveMediaFile(CQ_DIR, url.searchParams.get('name') || '');
    if (!file) return json(res, 404, { ok: false, error: 'cq_file_not_found' });
    const ext = path.extname(file.name).toLowerCase();
    res.writeHead(200, {
      'Content-Type': ext === '.wav' ? 'audio/wav' : 'audio/mpeg',
      'Content-Length': file.stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    const stream = fs.createReadStream(file.path);
    stream.on('error', () => { try { res.destroy(); } catch (_) {} });
    stream.pipe(res);
    return;
  }
  if (req.method === 'POST' && p === '/api/cq/save') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    let input;
    try { input = await readRawBody(req, 20 * 1024 * 1024); } catch (err) {
      return json(res, 413, { ok: false, error: err.message });
    }
    if (!input || input.length < 32) return json(res, 400, { ok: false, error: 'Fichier CQ vide.' });
    let raw = String(req.headers['x-file-name'] || 'CQ.mp3');
    try { raw = decodeURIComponent(raw); } catch (_) {}
    let name = path.basename(raw);
    if (!/\.(mp3|wav)$/i.test(name)) {
      const type = String(req.headers['content-type'] || '').toLowerCase();
      name += type.includes('wav') ? '.wav' : '.mp3';
    }
    const saved = await writeUniqueMediaFile(CQ_DIR, name, input);
    if (!saved) return json(res, 400, { ok: false, error: 'Nom de fichier CQ invalide.' });
    return json(res, 200, { ok: true, name: saved.name, path: saved.path });
  }
  if (req.method === 'GET' && p === '/api/media/info') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    return json(res, 200, {
      ok: true,
      root: MEDIA_ROOT,
      dirs: MEDIA_PATHS,
      legacySstv: legacySstvDir(),
      legacyCq: path.join(PUBLIC_DIR, 'cq'),
    });
  }
  if (req.method === 'POST' && p === '/api/media/import') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    const target = String(url.searchParams.get('target') || '');
    const targets = {
      sstv: { dir: MEDIA_PATHS.sstvRx, re: /\.png$/i, max: 20 * 1024 * 1024 },
      'sstv-tx': { dir: MEDIA_PATHS.sstvTx, re: IMAGE_RE, max: 20 * 1024 * 1024 },
      cq: { dir: MEDIA_PATHS.cqTx, re: /\.(mp3|wav)$/i, max: 20 * 1024 * 1024 },
      recorder: { dir: MEDIA_PATHS.recorderRx, re: /\.(mp3|wav)$/i, max: 200 * 1024 * 1024 },
      diffusion: { dir: MEDIA_PATHS.diffusionTx, re: /\.(mp3|wav)$/i, max: 200 * 1024 * 1024 },
    };
    const dest = targets[target];
    if (!dest) return json(res, 400, { ok: false, error: 'Cible média inconnue.' });
    let input;
    try { input = await readRawBody(req, dest.max); } catch (err) {
      return json(res, 413, { ok: false, error: err.message });
    }
    if (!input || input.length < 16) return json(res, 400, { ok: false, error: 'Fichier trop petit.' });
    let raw = 'media';
    try { raw = decodeURIComponent(String(req.headers['x-file-name'] || 'media')); } catch (_) {}
    const name = path.basename(raw).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 180);
    if (!dest.re.test(name)) return json(res, 400, { ok: false, error: 'Extension de fichier incompatible avec la cible.' });
    const saved = await writeUniqueMediaFile(dest.dir, name, input, { extensionRe: dest.re });
    if (!saved) return json(res, 400, { ok: false, error: 'Nom de fichier média invalide.' });
    return json(res, 200, { ok: true, target, name: saved.name, path: saved.path });
  }
  if (req.method === 'GET' && p === '/api/weather') {
    const result = await getWeather(config.station?.qra || '');
    return json(res, result.ok ? 200 : (result.error?.includes('QRA') ? 400 : 502), result);
  }
  if (req.method === 'GET' && p === '/api/reporter/stations') {
    return json(res, 200, reporterClient ? reporterClient.snapshot() : {
      ok: true, connected: false, running: false, error: '', count: 0, stations: [], updatedAt: Date.now(),
    });
  }
  if (req.method === 'POST' && p === '/api/reporter/start') {
    reporterRefs++;
    if (!reporterClient) reporterClient = new FreeDvReporter();
    // Ne pas repasser un client déjà enregistré en mode « report » en simple
    // lecteur : sinon la station perd son rôle et sa version à l'ouverture
    // du tableau FreeDV Reporter.
    if (!reporterClient.running) reporterClient.start();
    return json(res, 200, reporterClient.snapshot());
  }
  if (req.method === 'POST' && p === '/api/reporter/stop') {
    reporterRefs = Math.max(0, reporterRefs - 1);
    if (reporterRefs === 0 && !reporterStationActive && reporterClient) {
      reporterClient.stop();
      reporterClient = null;
    }
    return json(res, 200, { ok: true, running: !!reporterClient, refs: reporterRefs });
  }
  if (req.method === 'POST' && p === '/api/reporter/register') {
    const body = await readBody(req);
    // FreeDV Reporter refuse l'indicatif « SWL » pour une station. Le profil
    // SWL utilise le tableau public en lecture seule, sans s'enregistrer.
    if (req.shackAccess?.role === 'guest') {
      return json(res, 403, { ok: false, error: 'guest_reporter_view_only' });
    }
    const callsign = String(body.callsign || '').toUpperCase().trim();
    const grid = String(body.grid || '').toUpperCase().trim();
    const freq = Math.round(Number(body.freq) || 0);
    const message = String(body.message || '').slice(0, 200);
    const mode = body.mode === 'RADEV2' ? 'RADEV2' : 'RADEV1';
    const rxOnly = body.rxOnly === true;
    if (!callsign || !grid) return json(res, 400, { ok: false, error: 'Indicatif et QRA requis pour FreeDV Reporter.' });
    if (!reporterClient) reporterClient = new FreeDvReporter();
    reporterStationActive = true;
    reporterClient.setStation({ callsign, grid, freq, version: `${APP_NAME} ${VERSION} by ${callsign}`, message, mode, rxOnly });
    return json(res, 200, reporterClient.snapshot());
  }
  if (req.method === 'POST' && p === '/api/reporter/rxonly') {
    const body = await readBody(req);
    if (reporterClient) reporterClient.setRxOnly(body.rxOnly === true);
    return json(res, 200, { ok: true, rxOnly: body.rxOnly === true });
  }
  if (req.method === 'POST' && p === '/api/reporter/unregister') {
    reporterStationActive = false;
    if (reporterClient) {
      reporterClient.unregister();
      if (reporterRefs === 0) { reporterClient.stop(); reporterClient = null; }
    }
    return json(res, 200, { ok: true, running: !!reporterClient });
  }
  if (req.method === 'POST' && p === '/api/reporter/freq') {
    const body = await readBody(req);
    if (reporterClient) reporterClient.reportFrequency(Number(body.freq) || 0);
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST' && p === '/api/reporter/tx') {
    const body = await readBody(req);
    if (reporterClient) reporterClient.reportTx(!!body.transmitting);
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST' && p === '/api/reporter/rx') {
    const body = await readBody(req);
    if (reporterClient) reporterClient.reportRx(body.callsign, body.snr);
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST' && p === '/api/reporter/message') {
    const body = await readBody(req);
    if (reporterClient) reporterClient.reportMessage(String(body.message || '').slice(0, 200));
    return json(res, 200, { ok: true });
  }
  if (req.method === 'GET' && p === '/api/recorder/files') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    try {
      const result = await listAudioFiles(RECORDER_DIR);
      const files = result.files.map((file) => ({
        ...file,
        url: '/api/recorder/file?name=' + encodeURIComponent(file.name),
      }));
      return json(res, 200, { ok: true, files, total: files.length, dir: RECORDER_DIR });
    } catch (err) {
      return json(res, 500, { ok: false, error: 'Lecture des enregistrements impossible : ' + err.message });
    }
  }
  if (req.method === 'GET' && p === '/api/recorder/file') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    const file = await resolveMediaFile(RECORDER_DIR, url.searchParams.get('name') || '');
    if (!file) return json(res, 404, { ok: false, error: 'recording_not_found' });
    const ext = path.extname(file.name).toLowerCase();
    const headers = {
      'Content-Type': ext === '.wav' ? 'audio/wav' : 'audio/mpeg',
      'Content-Length': file.stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (url.searchParams.get('download') === '1') {
      const ascii = file.name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
      headers['Content-Disposition'] = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`;
    }
    res.writeHead(200, headers);
    const stream = fs.createReadStream(file.path);
    stream.on('error', () => { try { res.destroy(); } catch (_) {} });
    stream.pipe(res);
    return;
  }
  if (req.method === 'POST' && p === '/api/recorder/delete') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    let body = {};
    try { body = await readBody(req); } catch (_) {}
    const deleted = await deleteMediaFile(RECORDER_DIR, body?.name);
    if (!deleted) return json(res, 404, { ok: false, error: 'recording_not_found' });
    return json(res, 200, { ok: true, name: deleted.name });
  }
  if (req.method === 'POST' && p === '/api/recorder/save') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    let input;
    try { input = await readRawBody(req, 200 * 1024 * 1024); } catch (err) {
      return json(res, 413, { ok: false, error: err.message });
    }
    if (!input || input.length < 128) return json(res, 400, { ok: false, error: 'Enregistrement vide.' });
    let raw = 'ShackCore-' + Date.now() + '.mp3';
    try { raw = decodeURIComponent(String(req.headers['x-file-name'] || raw)); } catch (_) {}
    let name = path.basename(raw).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 180);
    if (!/\.(mp3|wav)$/i.test(name)) name += '.mp3';
    const saved = await writeUniqueMediaFile(RECORDER_DIR, name, input);
    if (!saved) return json(res, 400, { ok: false, error: 'Nom de fichier audio invalide.' });
    return json(res, 200, { ok: true, name: saved.name, path: saved.path });
  }
  if (req.method === 'POST' && p === '/api/recorder/convert') {
    let input;
    try { input = await readRawBody(req, 200 * 1024 * 1024); } catch (err) {
      return json(res, 413, { ok: false, error: err.message });
    }
    if (!input || input.length < 128) return json(res, 400, { ok: false, error: 'Enregistrement vide.' });
    const ffmpeg = spawn('ffmpeg', [
      '-hide_banner', '-loglevel', 'error',
      '-i', 'pipe:0', '-vn',
      '-ac', '1', '-ar', '22050',
      '-codec:a', 'libmp3lame', '-b:a', '32k',
      '-f', 'mp3', 'pipe:1',
    ], { stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    const err = [];
    const timer = setTimeout(() => { try { ffmpeg.kill('SIGKILL'); } catch (_) {} }, 120000);
    ffmpeg.stdout.on('data', (chunk) => out.push(chunk));
    ffmpeg.stderr.on('data', (chunk) => {
      if (err.length < 20) err.push(String(chunk));
    });
    ffmpeg.on('error', (e) => {
      clearTimeout(timer);
      if (!res.headersSent) {
        json(res, e.code === 'ENOENT' ? 503 : 500, {
          ok: false,
          error: e.code === 'ENOENT' ? 'ffmpeg est absent : conversion MP3 impossible.' : e.message,
        });
      }
    });
    ffmpeg.on('close', (code) => {
      clearTimeout(timer);
      if (res.headersSent) return;
      if (code !== 0 || !out.length) {
        return json(res, 500, {
          ok: false,
          error: 'Conversion MP3 impossible : ' + (err.join('').trim().slice(0, 300) || `ffmpeg ${code}`),
        });
      }
      const body = Buffer.concat(out);
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': body.length,
        'Content-Disposition': 'attachment; filename="ShackCore-export.mp3"',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    });
    ffmpeg.stdin.on('error', () => {});
    ffmpeg.stdin.end(input);
    return;
  }
  if (req.method === 'GET' && p === '/api/qso-log') {
    return json(res, 200, { ok: true, entries: qsoLog.list() });
  }
  if (req.method === 'POST' && p === '/api/qso-log') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    try {
      const entry = qsoLog.upsert(body.entry || body);
      return json(res, 200, { ok: true, entry, entries: qsoLog.list() });
    } catch (err) {
      return json(res, 400, { ok: false, error: err.message });
    }
  }
  if (req.method === 'POST' && p === '/api/qso-log/delete') {
    let body = {}; try { body = await readBody(req); } catch (_) {}
    const changed = qsoLog.remove(String(body.id || ''));
    return json(res, 200, { ok: true, changed, entries: qsoLog.list() });
  }
  if (req.method === 'POST' && p === '/api/qso-log/import') {
    let body = {}; try { body = await readBody(req, 4 * 1024 * 1024); } catch (_) {}
    const imported = qsoLog.importAdif(String(body.adif || ''));
    return json(res, 200, { ok: true, imported, entries: qsoLog.list() });
  }
  if (req.method === 'GET' && p === '/api/qso-log/adif') {
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="ShackCore-QSO.adi"',
      'Cache-Control': 'no-store',
    });
    res.end(qsoLog.toAdif());
    return;
  }
  if (req.method === 'GET' && p === '/api/sstv/gallery') {
    const role = req.shackAccess?.role;
    const session = req.shackAccess?.session;
    const since = role === 'guest' ? Number(session?.createdAt) || 0 : 0;
    const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit')) || 200));
    try {
      const result = await listGalleryImages(SSTV_DIR, { since, limit });
      return json(res, 200, {
        ok: true,
        images: result.images,
        total: result.total,
        role,
        canDelete: role === 'owner',
        sessionOnly: role === 'guest',
        dir: role === 'owner' ? SSTV_DIR : undefined,
      });
    } catch (err) {
      return json(res, 500, { ok: false, error: 'Lecture de la galerie SSTV impossible : ' + err.message });
    }
  }
  if (req.method === 'GET' && p === '/api/sstv/gallery/file') {
    const role = req.shackAccess?.role;
    const session = req.shackAccess?.session;
    const since = role === 'guest' ? Number(session?.createdAt) || 0 : 0;
    const name = url.searchParams.get('name') || '';
    const file = await galleryImage(SSTV_DIR, name, { since });
    if (!file) return json(res, 404, { ok: false, error: 'image_not_found' });
    const headers = {
      'Content-Type': 'image/png',
      'Content-Length': file.stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (url.searchParams.get('download') === '1') {
      const ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
      headers['Content-Disposition'] = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
    }
    res.writeHead(200, headers);
    const stream = fs.createReadStream(file.path);
    stream.on('error', () => { try { res.destroy(); } catch (_) {} });
    stream.pipe(res);
    return;
  }
  if (req.method === 'POST' && p === '/api/sstv/gallery/delete') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    let body = {};
    try { body = await readBody(req); } catch (_) {}
    const deleted = await deleteGalleryImage(SSTV_DIR, body?.name);
    if (!deleted) return json(res, 404, { ok: false, error: 'image_not_found' });
    return json(res, 200, { ok: true, name: deleted.name });
  }
  if (req.method === 'GET' && p === '/api/sstv/tx/files') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    try {
      const result = await listImageFiles(SSTV_TX_DIR);
      const images = result.images.map((image) => ({
        ...image,
        url: '/api/sstv/tx/file?name=' + encodeURIComponent(image.name),
      }));
      return json(res, 200, { ok: true, images, total: images.length, dir: SSTV_TX_DIR });
    } catch (err) {
      return json(res, 500, { ok: false, error: 'Lecture des images SSTV TX impossible : ' + err.message });
    }
  }
  if (req.method === 'GET' && p === '/api/sstv/tx/file') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    const file = await resolveMediaFile(SSTV_TX_DIR, url.searchParams.get('name') || '', { extensionRe: IMAGE_RE });
    if (!file) return json(res, 404, { ok: false, error: 'image_not_found' });
    const headers = {
      'Content-Type': imageMimeType(file.name),
      'Content-Length': file.stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (url.searchParams.get('download') === '1') {
      const ascii = file.name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
      headers['Content-Disposition'] = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`;
    }
    res.writeHead(200, headers);
    const stream = fs.createReadStream(file.path);
    stream.on('error', () => { try { res.destroy(); } catch (_) {} });
    stream.pipe(res);
    return;
  }
  if (req.method === 'POST' && p === '/api/sstv/tx/delete') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    let body = {};
    try { body = await readBody(req); } catch (_) {}
    const deleted = await deleteMediaFile(SSTV_TX_DIR, body?.name, IMAGE_RE);
    if (!deleted) return json(res, 404, { ok: false, error: 'image_not_found' });
    return json(res, 200, { ok: true, name: deleted.name });
  }
  if (req.method === 'GET' && p === '/api/sstv/dir') {
    return json(res, 200, { ok: true, dir: SSTV_DIR });
  }
  if (req.method === 'POST' && p === '/api/sstv/save') {
    console.log('[SSTV] demande de sauvegarde reçue');
    let image;
    try { image = await readRawBody(req, 20 * 1024 * 1024); } catch (err) {
      return json(res, 413, { ok: false, error: err.message });
    }
    const png = Buffer.isBuffer(image) && image.length > 8
      && image[0] === 0x89 && image.toString('ascii', 1, 4) === 'PNG';
    if (!png) return json(res, 400, { ok: false, error: 'Image PNG attendue.' });
    const raw = decodeURIComponent(String(req.headers['x-file-name'] || 'sstv.png'));
    let name = path.basename(raw).replace(/[^A-Za-z0-9._-]/g, '_');
    if (!name) name = 'sstv.png';
    if (!/\.png$/i.test(name)) name += '.png';
    try {
      fs.mkdirSync(SSTV_DIR, { recursive: true });
      const saved = await writeGalleryImage(SSTV_DIR, name, image);
      if (!saved) throw new Error('Nom de fichier SSTV invalide.');
      console.log(`[SSTV] image sauvegardée : ${saved.path}`);
      return json(res, 200, { ok: true, dir: SSTV_DIR, name: saved.name, path: saved.path });
    } catch (err) {
      return json(res, 500, { ok: false, error: 'Écriture SSTV impossible : ' + err.message });
    }
  }
  if (req.method === 'GET' && p === '/api/diffusion/files') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    try {
      const result = await listAudioFiles(DIFFUSION_DIR);
      const files = result.files.map((file) => ({
        ...file,
        url: '/api/diffusion/file?name=' + encodeURIComponent(file.name),
      }));
      return json(res, 200, { ok: true, files, total: files.length, dir: DIFFUSION_DIR });
    } catch (err) {
      return json(res, 500, { ok: false, error: 'Lecture des fichiers de diffusion impossible : ' + err.message });
    }
  }
  if (req.method === 'GET' && p === '/api/diffusion/file') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    const file = await resolveMediaFile(DIFFUSION_DIR, url.searchParams.get('name') || '');
    if (!file) return json(res, 404, { ok: false, error: 'diffusion_file_not_found' });
    const ext = path.extname(file.name).toLowerCase();
    const headers = {
      'Content-Type': ext === '.wav' ? 'audio/wav' : 'audio/mpeg',
      'Content-Length': file.stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (url.searchParams.get('download') === '1') {
      const ascii = file.name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
      headers['Content-Disposition'] = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`;
    }
    res.writeHead(200, headers);
    const stream = fs.createReadStream(file.path);
    stream.on('error', () => { try { res.destroy(); } catch (_) {} });
    stream.pipe(res);
    return;
  }
  if (req.method === 'POST' && p === '/api/diffusion/delete') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    let body = {};
    try { body = await readBody(req); } catch (_) {}
    const deleted = await deleteMediaFile(DIFFUSION_DIR, body?.name);
    if (!deleted) return json(res, 404, { ok: false, error: 'diffusion_file_not_found' });
    return json(res, 200, { ok: true, name: deleted.name });
  }
  if (req.method === 'GET' && p === '/api/diffusion/status') {
    return json(res, 200, { ok: true, diffusion: diffusion.status() });
  }
  if (req.method === 'POST' && p === '/api/diffusion/start') {
    if (IS_WINDOWS) return json(res, 501, { ok: false, error: 'La diffusion audio serveur n’est pas disponible sur cette plateforme.' });
    const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'diffusion.wav'));
    try {
      const state = await diffusion.start(req, rawName);
      return json(res, 200, { ok: true, diffusion: state });
    } catch (err) {
      return json(res, 409, { ok: false, error: err.message, diffusion: diffusion.status() });
    }
  }
  if (req.method === 'POST' && p === '/api/diffusion/start-file') {
    if (req.shackAccess?.role !== 'owner') return json(res, 403, { ok: false, error: 'owner_only' });
    if (IS_WINDOWS) return json(res, 501, { ok: false, error: 'La diffusion audio serveur n’est pas disponible sur cette plateforme.' });
    let body = {};
    try { body = await readBody(req); } catch (err) {
      return json(res, 400, { ok: false, error: err.message });
    }
    const file = await resolveMediaFile(DIFFUSION_DIR, body?.name || '');
    if (!file) return json(res, 404, { ok: false, error: 'diffusion_file_not_found' });
    const stream = fs.createReadStream(file.path);
    try {
      const state = await diffusion.start(stream, file.name);
      return json(res, 200, { ok: true, diffusion: state });
    } catch (err) {
      try { stream.destroy(); } catch (_) {}
      return json(res, 409, { ok: false, error: err.message, diffusion: diffusion.status() });
    }
  }
  if (req.method === 'POST' && p === '/api/diffusion/stop') {
    try {
      const state = await diffusion.stop();
      return json(res, 200, { ok: true, diffusion: state });
    } catch (err) {
      return json(res, 500, { ok: false, error: err.message });
    }
  }
  if (req.method === 'GET' && p === '/api/mercury/status') {
    return json(res, 200, { ok: true, mercury: mercury.status() });
  }
  if (req.method === 'POST' && p === '/api/mercury') {
    if (IS_WINDOWS) return json(res, 501, { ok: false, error: 'Mercury n’est pas disponible sur cette plateforme.' });
    const body = await readBody(req).catch(() => ({}));
    const action = String(body.action || '').trim();
    try {
      let state;
      if (action === 'start') {
        await audioBridge.ensureCodecProfile().catch(() => {});
        state = await mercury.start();
      }
      else if (action === 'stop') state = await mercury.stop();
      else if (action === 'connect') state = await mercury.connect(body.call);
      else if (action === 'disconnect') state = await mercury.disconnect();
      else if (action === 'listen') state = await mercury.listen(!!body.on);
      else if (action === 'bandwidth') state = await mercury.bandwidth(body.value);
      else if (action === 'cq') state = await mercury.cq();
      else if (action === 'send') state = await mercury.send(body.text);
      else if (action === 'clear') state = mercury.clearMessages();
      else return json(res, 400, { ok: false, error: 'Action Mercury inconnue.' });
      return json(res, 200, { ok: true, mercury: state });
    } catch (err) {
      return json(res, 500, { ok: false, error: err.message, mercury: mercury.status() });
    }
  }
  if (req.method === 'GET' && p === '/api/health') {
    return json(res, 200, { ok: true, version: VERSION, uptime: process.uptime(), clients: sseClients.size });
  }
  return json(res, 404, { ok: false, error: 'API inconnue' });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const filePath = path.resolve(PUBLIC_DIR, '.' + path.normalize(rel));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Fichier introuvable');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.woff2' ? 'public, max-age=86400' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  });
}

let httpsReady = false;
let serverReady = false;

async function requestHandler(req, res) {
  const protocol = req.socket.encrypted ? 'https' : 'http';
  const url = new URL(req.url, `${protocol}://${req.headers.host || 'localhost'}`);
  // Les navigateurs n'autorisent micro et sortie audio que sur une origine
  // sécurisée. Sur une adresse réseau, on redirige la page HTML vers HTTPS.
  if (!req.socket.encrypted && HTTPS_PORT && httpsServer && httpsReady) {
    const hostHeader = String(req.headers.host || '');
    const hostName = hostHeader.split(':')[0].toLowerCase();
    const localHost = hostName === '127.0.0.1' || hostName === 'localhost' || hostName === '::1' || hostName === '[::1]';
    if (!localHost && req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      if (!hostName) return;
      res.writeHead(302, { Location: `https://${hostName}:${HTTPS_PORT}${url.pathname}` });
      res.end();
      return;
    }
  }
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=()');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
  ].join('; '));

  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const origin = String(req.headers.origin || '');
      if (origin) {
        const expected = `${req.socket.encrypted ? 'https' : 'http'}://${req.headers.host || ''}`;
        if (origin !== expected) return json(res, 403, { ok: false, error: 'cross_origin' });
      }
    }
    if (url.pathname === '/api/health' && req.method === 'GET') {
      // Le lanceur Headless contrôle le démarrage et HTTPS via cette route.
      // Elle reste limitée aux adresses du PC serveur et ne divulgue rien
      // d’autre que la version, le temps de fonctionnement et le nombre de flux.
      if (!isLocalClient(req)) return json(res, 401, { ok: false, error: 'authentication_required' });
      return json(res, 200, { ok: true, version: VERSION, uptime: process.uptime(), clients: sseClients.size });
    }
    if (url.pathname.startsWith('/api/auth/')) return await handleAuthApi(req, res, url);
    if (url.pathname === '/api/stream') return handleSse(req, res, url);
    if (url.pathname.startsWith('/api/')) {
      const session = sessionFromRequest(req, url);
      if (!session) return json(res, 401, { ok: false, error: 'authentication_required' });
      if (session.role === 'guest' && !guestApiAllowed(req, url)) {
        return json(res, 403, { ok: false, error: 'guest_forbidden' });
      }
      req.shackAccess = { session, role: session.role, origin: session.origin };
      return await handleApi(req, res, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405); res.end('Method Not Allowed'); return;
    }
    return serveStatic(req, res, url);
  } catch (err) {
    console.error('[http]', err);
    if (!res.headersSent) json(res, 500, { ok: false, error: err.message });
    else { try { res.end(); } catch (_) {} }
  }
}

const server = http.createServer(requestHandler);
let httpsServer = null;
if (HTTPS_PORT && TLS_CERT && TLS_KEY) {
  try {
    httpsServer = https.createServer({
      cert: fs.readFileSync(TLS_CERT),
      key: fs.readFileSync(TLS_KEY),
    }, requestHandler);
  } catch (err) {
    console.error('[https] certificat indisponible :', err.message);
    httpsServer = null;
  }
}

const audioBridge = IS_WINDOWS ? {
  audioStatus: () => ({ active: false, input: '', output: '', inputError: 'Audio serveur distant non disponible sur cette plateforme.' }),
  readiness: async () => ({ ready: false, error: 'audio_bridge_unsupported' }),
  ensureCodecProfile: async () => ({ changed: false }),
  handleUpgrade: (_req, socket) => { try { socket.destroy(); } catch (_) {} },
  close: () => {},
} : new AudioBridge({
  log: (line) => console.log(line),
});
audioBridge.ensureCodecProfile().then((result) => {
  if (result?.changed) console.log(`[audio] profil codec USB corrigé : ${result.profile}`);
}).catch((err) => console.warn('[audio] profil codec USB :', err.message));

async function chainReadiness() {
  if (!serverReady || !httpsReady) return false;
  const status = manager.getStatus();
  if (!status.ready || !status.rig || !status.rig.connected) return false;
  try {
    const audio = await audioBridge.readiness();
    return !!(audio && audio.ready);
  } catch (_) {
    return false;
  }
}

const stationReporter = new StationReporter({
  siteUrl: SITE_URL,
  version: VERSION,
  configFile: CONFIG_FILE,
  getConfig: () => config,
  getReadiness: chainReadiness,
  log: (line) => console.log(line),
});

onPrivacyApplied = (change) => {
  stationReporter.onPrivacyChanged(change).catch(() => {});
};
const cwServerRx = new CwServerRx({
  audioBridge,
  log: (line) => console.log(line),
});
const rttyServerRx = new RttyServerRx({
  audioBridge,
  log: (line) => console.log(line),
});
const js8Inbox = new Js8Inbox(
  path.join(path.dirname(CONFIG_FILE), 'js8-inbox.json'),
  config.station?.callsign || '',
);
const qsoLog = new QsoLog(path.join(path.dirname(CONFIG_FILE), 'qso-log.json'));
const js8ServerRx = new Js8ServerRx({
  audioBridge,
  inbox: js8Inbox,
  log: (line) => console.log(line),
});

const sstvServerRx = new SstvWorkerRx({
  audioBridge,
  saveDir: SSTV_DIR,
  log: (line) => console.log(line),
});

function handleAudioUpgrade(req, socket) {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const session = sessionFromRequest(req, url);
    if (!session || session.pending) { socket.destroy(); return; }
    audioBridge.handleUpgrade(req, socket, { role: session.role, sessionId: session.id });
  } catch (_) {
    try { socket.destroy(); } catch (_) {}
  }
}
server.on('upgrade', handleAudioUpgrade);
if (httpsServer) httpsServer.on('upgrade', handleAudioUpgrade);

// --------------------------------------------------------------- broadcasts
let lastStateBroadcast = 0;
setInterval(() => {
  if (!sseClients.size) return;
  const now = Date.now();
  const tx = !!manager.pttActive;
  const cadence = tx ? 50 : 100;
  if (now - lastStateBroadcast < cadence) return;
  lastStateBroadcast = now;
  if (!stateJsonCache || now - stateJsonAt > (tx ? 25 : 80)) {
    // Les capacités Hamlib sont statiques : elles sont envoyées une fois dans
    // l'état initial, puis omises du flux périodique pour alléger le JSON.
    const { caps, ...lightState } = manager.getState();
    stateJsonCache = JSON.stringify(lightState);
    stateJsonAt = now;
  }
  const payload = `event: state\ndata: ${stateJsonCache}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch (_) {}
  }
}, 50);

// Sécurité PTT : coupure automatique après 3 minutes, et si plus aucun
// navigateur n'est connecté.
setInterval(async () => {
  try {
    if (!manager.pttActive) { pttStartedAt = 0; return; }
    if (!pttStartedAt) pttStartedAt = Date.now();
    // Une diffusion de fichier peut dépasser la limite PTT manuelle : elle
    // possède son propre STOP et se termine avec le fichier.
    if (diffusion.running) { pttStartedAt = Date.now(); return; }
    const pttMaxMs = modeProfiles.txTimeoutMs || PTT_MAX_MS;
    if (Date.now() - pttStartedAt > pttMaxMs) {
      console.warn('[sécurité] PTT maintenu trop longtemps : coupure automatique');
      broadcast('status', { warning: 'PTT coupé automatiquement (limite de 3 minutes)' });
      await manager.setPtt(false);
      pttStartedAt = 0;
    }
    if (sseClients.size === 0 && Date.now() - pttStartedAt > PTT_ORPHAN_MS) {
      console.warn('[sécurité] PTT sans client : coupure automatique');
      await manager.setPtt(false);
      pttStartedAt = 0;
    }
    const cwActive = !!manager.rig?.cwTx?.active;
    if (cwActive && sseClients.size === 0) {
      if (!cwNoClientSince) cwNoClientSince = Date.now();
      else if (Date.now() - cwNoClientSince > PTT_ORPHAN_MS) {
        console.warn('[sécurité] CW sans client : arrêt automatique');
        await manager.command('cwStop', { reason: 'no-client' }).catch(() => {});
        cwNoClientSince = 0;
      }
    } else {
      cwNoClientSince = 0;
    }
  } catch (_) {}
}, 1000);

// ------------------------------------------------------------------- démarrage
server.listen(PORT, HOST, async () => {
  serverReady = true;
  const url = `http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`;
  const networkUrl = HOST === '0.0.0.0' ? `0.0.0.0:${PORT} (toutes les interfaces)` : `${HOST}:${PORT}`;
  console.log('');
  console.log('  ╔════════════════════════════════════════════════════════╗');
  console.log('  ║   HAMLIB · CAT CONTROL DESK                      ║');
  console.log('  ╚════════════════════════════════════════════════════════╝');
  console.log(`  Interface   : ${url}`);
  console.log(`  Réseau      : ${networkUrl}`);
  console.log(`  Mode CAT    : ${config.rig.mode}`);
  {
    console.log(`  Port série  : ${config.rig.port} @ ${config.rig.baud} bauds, CI-V ${config.rig.civAddr}`);
  }
  console.log(`  Config      : ${CONFIG_FILE}`);
  console.log(`  Médias      : ${MEDIA_ROOT}`);
  console.log('  Arrêt       : Ctrl+C');
  console.log('');
  if (httpsServer) {
    console.log(`  Audio HTTPS : https://<IP-du-PC>:${HTTPS_PORT}`);
  }
  radioClock.start();
  manager.start().catch((err) => {
    console.error('[CAT] démarrage impossible :', err.message);
    broadcast('status', { connected: false, error: err.message });
  });
  bluetoothPtt.start().catch((err) => {
    console.error('[BT-PTT] démarrage impossible :', err.message);
  });
  if (config.ui?.sstvAutoSave === true) {
    sstvServerRx.setAutoSave(true);
    sstvServerRx.start();
  }
  runUpdateCheck().catch((err) => {
    updateState = { ...updateState, pending: false, available: false, checkedAt: Date.now(), error: err.message };
  });
  stationReporter.start().catch(() => {});
});

if (httpsServer) {
  httpsServer.on('error', (err) => {
    httpsReady = false;
    console.error(`[https] port ${HTTPS_PORT} indisponible :`, err.message);
  });
  httpsServer.listen(HTTPS_PORT, HOST, () => {
    httpsReady = true;
    console.log(`  HTTPS audio : https://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${HTTPS_PORT}`);
  });
}

async function shutdown(signal) {
  console.log(`\n[${signal}] arrêt…`);
  try {
    if (manager.pttActive) await manager.setPtt(false);
  } catch (_) {}
  try { stationReporter.stop(); } catch (_) {}
  try { radioClock.stop(); } catch (_) {}
  try { await bluetoothPtt.stop(); } catch (_) {}
  try { audioBridge.close(); } catch (_) {}
  try { await diffusion.stop(); } catch (_) {}
  try { await mercury.stop(); } catch (_) {}
  await manager.stop();
  for (const res of sseClients) { try { res.end(); } catch (_) {} }
  sseClients.clear();
  let closed = 0;
  const done = () => { closed++; if (closed >= (httpsServer ? 2 : 1)) process.exit(0); };
  server.close(done);
  if (httpsServer) httpsServer.close(done);
  setTimeout(() => process.exit(0), 1500);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGBREAK', () => shutdown('SIGBREAK'));
process.on('uncaughtException', (err) => {
  console.error('[uncaught]', err);
});
