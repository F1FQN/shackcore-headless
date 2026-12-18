'use strict';

/**
 * Authentification locale de ShackCore.
 *
 * - Détection du LAN fiable : même sous-réseau IPv4 que l'interface principale.
 * - Politique et hachage des mots de passe.
 *
 * Aucune donnée de session n'est stockée ici : le serveur garde les sessions
 * actives en mémoire et persiste séparément l'état propriétaire/invité.
 */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) return 'password_too_short';
  if (password.length > PASSWORD_MAX) return 'password_too_long';
  if (!/[A-Z]/.test(password)) return 'password_uppercase';
  if (!/[a-z]/.test(password)) return 'password_lowercase';
  if (!/[0-9]/.test(password)) return 'password_digit';
  if (!/[^A-Za-z0-9]/.test(password)) return 'password_special';
  return '';
}

function hashPassword(password) {
  const error = validatePassword(password);
  if (error) throw Object.assign(new Error(error), { code: error });
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  }).toString('hex');
  return {
    algo: 'scrypt',
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
}

function verifyPassword(password, stored) {
  if (!stored || stored.algo !== 'scrypt' || !stored.salt || !stored.hash) return false;
  if (typeof password !== 'string') return false;
  try {
    const derived = crypto.scryptSync(password, stored.salt, SCRYPT_KEYLEN, {
      N: Number(stored.N) || SCRYPT_N,
      r: Number(stored.r) || SCRYPT_R,
      p: Number(stored.p) || SCRYPT_P,
      maxmem: 64 * 1024 * 1024,
    });
    const expected = Buffer.from(String(stored.hash), 'hex');
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch (_) {
    return false;
  }
}

function passwordConfigured(config) {
  return !!(config && config.auth && config.auth.hash);
}

function normalizeIp(address) {
  return String(address || '').replace(/^::ffff:/i, '').replace(/%.*$/, '');
}

function ipv4ToInt(address) {
  const parts = String(address || '').split('.');
  if (parts.length !== 4) return null;
  let out = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    out = (out * 256) + n;
  }
  return out >>> 0;
}

function isLoopbackV4(address) {
  return /^127\./.test(address);
}

function defaultRouteInterface() {
  try {
    const text = fs.readFileSync('/proc/net/route', 'utf8');
    for (const line of text.split('\n').slice(1)) {
      const fields = line.trim().split(/\s+/);
      if (fields.length < 8) continue;
      if (fields[1] === '00000000' && (parseInt(fields[3], 16) & 0x1)) return fields[0];
    }
  } catch (_) {}
  return '';
}

let lanCache = { at: 0, info: null };

function primaryLanInfo() {
  const now = Date.now();
  if (lanCache.info && now - lanCache.at < 5000) return lanCache.info;
  const interfaces = os.networkInterfaces();
  const routeIface = defaultRouteInterface();
  const candidates = [];
  for (const [name, entries] of Object.entries(interfaces)) {
    for (const entry of entries || []) {
      if (!entry || entry.internal) continue;
      if (entry.family !== 'IPv4' && entry.family !== 4) continue;
      if (!entry.address || !entry.netmask) continue;
      const addr = ipv4ToInt(entry.address);
      const mask = ipv4ToInt(entry.netmask);
      if (addr === null || mask === null) continue;
      candidates.push({ name, address: entry.address, netmask: entry.netmask, network: (addr & mask) >>> 0, mask });
    }
  }
  let info = null;
  if (routeIface) info = candidates.find((c) => c.name === routeIface) || null;
  if (!info) info = candidates[0] || null;
  if (info) {
    const prefix = (info.mask >>> 0).toString(2).replace(/0/g, '').length;
    info = { ...info, cidr: `${info.address}/${prefix}` };
  }
  lanCache = { at: now, info };
  return info;
}

function isTrustedLanAddress(address) {
  const ip = normalizeIp(address);
  if (!ip) return false;
  if (ip === '::1') return true;
  if (isLoopbackV4(ip)) return true;
  const info = primaryLanInfo();
  if (!info) return false;
  const value = ipv4ToInt(ip);
  if (value === null) return false;
  return ((value & info.mask) >>> 0) === info.network;
}

function isLanRequest(req) {
  return isTrustedLanAddress(req?.socket?.remoteAddress || '');
}

function clientIp(req) {
  return normalizeIp(req?.socket?.remoteAddress || '');
}

module.exports = {
  PASSWORD_MIN,
  PASSWORD_MAX,
  validatePassword,
  hashPassword,
  verifyPassword,
  passwordConfigured,
  normalizeIp,
  ipv4ToInt,
  primaryLanInfo,
  isTrustedLanAddress,
  isLanRequest,
  clientIp,
};
