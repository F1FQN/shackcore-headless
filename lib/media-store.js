'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const MEDIA_ROOT_NAME = 'ShackCore';
const MEDIA_SUBDIRS = {
  sstvRx: ['SSTV', 'rx'],
  sstvTx: ['SSTV', 'tx'],
  radeRx: ['RADE', 'rx'],
  radeTx: ['RADE', 'tx'],
  cqTx: ['CQ', 'tx'],
  recorderRx: ['RECORDER', 'rx'],
  diffusionTx: ['DIFFUSION', 'tx'],
};
const AUDIO_RE = /\.(mp3|wav)$/i;
const IMAGE_RE = /\.(png|jpe?g|webp)$/i;
const PROFILE_IGNORE = new Set(['server.pid', 'server.log']);
const PROFILE_MARKER = '.legacy-profile-migrated';
const MEDIA_MIGRATION_MARKER = '.legacy-media-migrated.json';

function expandUser(value, home = os.homedir()) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw === '~') return home;
  if (raw.startsWith('~/') || raw.startsWith('~\\')) return path.join(home, raw.slice(2));
  return raw;
}

function resolveMediaRoot({ config = {}, env = process.env, home = os.homedir() } = {}) {
  const fromEnv = expandUser(env.SHACKCORE_MEDIA_DIR, home);
  if (fromEnv) return path.resolve(fromEnv);
  const fromConfig = expandUser(config?.mediaRoot, home);
  if (fromConfig) return path.resolve(fromConfig);
  return path.join(home, MEDIA_ROOT_NAME);
}

function mediaPaths(root) {
  const base = path.resolve(String(root || ''));
  const out = { root: base };
  for (const [key, parts] of Object.entries(MEDIA_SUBDIRS)) out[key] = path.join(base, ...parts);
  return out;
}

function ensureMediaTree(root) {
  const paths = mediaPaths(root);
  fs.mkdirSync(paths.root, { recursive: true });
  for (const key of Object.keys(MEDIA_SUBDIRS)) fs.mkdirSync(paths[key], { recursive: true });
  return paths;
}

function legacySstvDir({ env = process.env, platform = process.platform, home = os.homedir() } = {}) {
  const configured = expandUser(env.SHACKCORE_SSTV_DIR, home);
  if (configured) return path.resolve(configured);
  return platform === 'win32'
    ? path.join(home, 'Pictures', 'ShackCore-SSTV')
    : path.join(home, 'Images', 'ShackCore-SSTV');
}

// Mode portable : marqueur "ShackCore.portable" à côté de l'AppImage, ou
// SHACKCORE_PORTABLE_DIR / SHACKCORE_PORTABLE=1. Le dossier qui contient
// l'AppImage s'appelle idéalement ShackCore ; sinon on crée ShackCore à côté.
function portableProfileRoot({ env = process.env, home = os.homedir() } = {}) {
  const explicit = expandUser(env.SHACKCORE_PORTABLE_DIR, home);
  if (explicit) return path.resolve(explicit);
  const appImage = String(env.APPIMAGE || '').trim();
  const appDir = appImage ? path.dirname(path.resolve(appImage)) : '';
  if (!appDir) return '';
  const folderIsRoot = path.basename(appDir).toLowerCase() === MEDIA_ROOT_NAME.toLowerCase();
  const forced = env.SHACKCORE_PORTABLE === '1';
  const marker = path.join(appDir, 'ShackCore.portable');
  // Le cas courant est un dossier ShackCore sur la clé contenant l'AppImage.
  // Le marqueur reste nécessaire si l'AppImage est placée ailleurs.
  if (!forced && !folderIsRoot && !fs.existsSync(marker)) return '';
  return folderIsRoot ? appDir : path.join(appDir, MEDIA_ROOT_NAME);
}

function isSafeMediaName(name, extensionRe = AUDIO_RE) {
  const value = String(name || '');
  if (!value || value.length > 255) return false;
  if (value.includes('\0') || value.includes('/') || value.includes('\\')) return false;
  if (value === '.' || value === '..' || value.startsWith('.')) return false;
  if (path.basename(value) !== value) return false;
  return extensionRe.test(value);
}

function mediaFilePath(dir, name, extensionRe = AUDIO_RE) {
  if (!isSafeMediaName(name, extensionRe)) return null;
  const root = path.resolve(String(dir || ''));
  const target = path.resolve(root, name);
  if (path.dirname(target) !== root) return null;
  return target;
}

function imageMimeType(name) {
  const ext = path.extname(String(name || '')).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'application/octet-stream';
}

function isRegularFile(file) {
  try { return fs.lstatSync(file).isFile(); } catch (_) { return false; }
}

function copyLegacyFiles(sourceDir, targetDir, extensionRe) {
  if (!sourceDir || !targetDir) return 0;
  const source = path.resolve(sourceDir);
  const target = path.resolve(targetDir);
  if (source === target) return 0;
  let entries;
  try { entries = fs.readdirSync(source, { withFileTypes: true }); } catch (_) { return 0; }
  fs.mkdirSync(target, { recursive: true });
  let copied = 0;
  for (const entry of entries) {
    if (!entry.isFile() || !extensionRe.test(entry.name)) continue;
    const src = path.join(source, entry.name);
    let name = entry.name;
    let dst = path.join(target, name);
    if (fs.existsSync(dst)) {
      try {
        if (isRegularFile(dst) && fs.statSync(dst).size === fs.statSync(src).size) continue;
      } catch (_) {}
      const ext = path.extname(name);
      const base = name.slice(0, -ext.length);
      let n = 2;
      while (fs.existsSync(path.join(target, `${base}-legacy-${n}${ext}`))) n += 1;
      name = `${base}-legacy-${n}${ext}`;
      dst = path.join(target, name);
    }
    try {
      fs.copyFileSync(src, dst);
      copied += 1;
    } catch (_) {}
  }
  return copied;
}

/**
 * Recopie les médias des anciens emplacements vers le nouveau media root.
 * Les sources ne sont jamais supprimées : la migration reste réversible.
 */
function migrateLegacyMedia({ mediaRoot, legacySstv, legacyCq, log = () => {} } = {}) {
  const paths = ensureMediaTree(mediaRoot);
  const markerFile = path.join(paths.root, MEDIA_MIGRATION_MARKER);
  let marker = {};
  try { marker = JSON.parse(fs.readFileSync(markerFile, 'utf8')) || {}; } catch (_) {}
  const sstvSource = legacySstv ? path.resolve(legacySstv) : '';
  const cqSource = legacyCq ? path.resolve(legacyCq) : '';
  const sstvDone = sstvSource && marker.sstv?.source === sstvSource;
  const cqDone = cqSource && marker.cq?.source === cqSource;
  const sstv = sstvSource && !sstvDone && fs.existsSync(sstvSource)
    ? copyLegacyFiles(sstvSource, paths.sstvRx, /\.png$/i) : 0;
  const cq = cqSource && !cqDone && fs.existsSync(cqSource)
    ? copyLegacyFiles(cqSource, paths.cqTx, AUDIO_RE) : 0;
  if (sstvSource && !sstvDone && fs.existsSync(sstvSource)) marker.sstv = { source: sstvSource, migratedAt: new Date().toISOString() };
  if (cqSource && !cqDone && fs.existsSync(cqSource)) marker.cq = { source: cqSource, migratedAt: new Date().toISOString() };
  if (marker.sstv || marker.cq) {
    try { fs.writeFileSync(markerFile, JSON.stringify(marker, null, 2) + '\n', { mode: 0o600 }); } catch (_) {}
  }
  if (sstv || cq) log(`[media] migration : ${sstv} image(s) SSTV, ${cq} fichier(s) CQ recopiés`);
  return { sstv, cq, paths };
}

function copyLegacyProfile(targetDataDir, legacyDataDir) {
  const target = path.resolve(targetDataDir);
  const legacy = path.resolve(legacyDataDir);
  if (target === legacy) return false;
  const marker = path.join(target, PROFILE_MARKER);
  if (fs.existsSync(marker) || fs.existsSync(path.join(target, 'config.json'))) return false;
  if (!fs.existsSync(path.join(legacy, 'config.json'))) return false;
  fs.mkdirSync(target, { recursive: true });
  let entries;
  try { entries = fs.readdirSync(legacy, { withFileTypes: true }); } catch (_) { return false; }
  let copied = 0;
  for (const entry of entries) {
    if (PROFILE_IGNORE.has(entry.name) || entry.name.endsWith('.tmp') || entry.name === PROFILE_MARKER) continue;
    const src = path.join(legacy, entry.name);
    const dst = path.join(target, entry.name);
    if (fs.existsSync(dst)) continue;
    try {
      fs.cpSync(src, dst, { recursive: true, force: false, errorOnExist: false });
      copied += 1;
    } catch (_) {}
  }
  try { fs.writeFileSync(marker, `${new Date().toISOString()}\n${legacy}\n`, { mode: 0o600 }); } catch (_) {}
  return copied > 0;
}

function migrateLegacyProfile({ targetDataDir, legacyDataDir, log = () => {} }) {
  const copied = copyLegacyProfile(targetDataDir, legacyDataDir);
  if (copied) log(`[media] profil recopié de ${legacyDataDir} vers ${targetDataDir}`);
  return copied;
}

async function listAudioFiles(dir) {
  let entries;
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return { files: [], total: 0 };
    throw err;
  }
  const files = [];
  for (const entry of entries) {
    if (!entry.isFile() || !isSafeMediaName(entry.name, AUDIO_RE)) continue;
    try {
      const stat = await fs.promises.stat(path.join(dir, entry.name));
      files.push({ name: entry.name, size: stat.size, mtimeMs: stat.mtimeMs, mtime: stat.mtime.toISOString() });
    } catch (_) {}
  }
  files.sort((a, b) => (b.mtimeMs - a.mtimeMs) || a.name.localeCompare(b.name));
  return { files, total: files.length };
}

async function listImageFiles(dir) {
  let entries;
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return { images: [], total: 0 };
    throw err;
  }
  const images = [];
  for (const entry of entries) {
    if (!entry.isFile() || !isSafeMediaName(entry.name, IMAGE_RE)) continue;
    try {
      const stat = await fs.promises.stat(path.join(dir, entry.name));
      images.push({
        name: entry.name,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
        mtime: stat.mtime.toISOString(),
        type: imageMimeType(entry.name),
      });
    } catch (_) {}
  }
  images.sort((a, b) => (b.mtimeMs - a.mtimeMs) || a.name.localeCompare(b.name));
  return { images, total: images.length };
}

async function deleteMediaFile(dir, name, extensionRe = AUDIO_RE) {
  const target = mediaFilePath(dir, name, extensionRe);
  if (!target) return null;
  try {
    const stat = await fs.promises.lstat(target);
    if (!stat.isFile()) return null;
    await fs.promises.unlink(target);
    return { name, path: target };
  } catch (_) {
    return null;
  }
}

async function resolveMediaFile(dir, name, { extensionRe = AUDIO_RE, since = 0 } = {}) {
  const target = mediaFilePath(dir, name, extensionRe);
  if (!target) return null;
  try {
    const stat = await fs.promises.lstat(target);
    if (!stat.isFile()) return null;
    if (since && stat.mtimeMs < since) return null;
    return { name, path: target, stat };
  } catch (_) {
    return null;
  }
}

async function writeUniqueMediaFile(dir, name, data, { extensionRe = AUDIO_RE, max = 1000 } = {}) {
  if (!mediaFilePath(dir, name, extensionRe)) return null;
  const ext = path.extname(name);
  const base = name.slice(0, -ext.length);
  for (let n = 1; n <= max; n += 1) {
    const candidate = n === 1 ? name : `${base}-${n}${ext}`;
    const target = mediaFilePath(dir, candidate, extensionRe);
    if (!target) return null;
    try {
      await fs.promises.writeFile(target, data, { flag: 'wx' });
      return { name: candidate, path: target };
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
  return null;
}

module.exports = {
  MEDIA_ROOT_NAME, MEDIA_SUBDIRS, AUDIO_RE, IMAGE_RE, MEDIA_MIGRATION_MARKER,
  expandUser, resolveMediaRoot, mediaPaths, ensureMediaTree, legacySstvDir,
  portableProfileRoot, isSafeMediaName, mediaFilePath, imageMimeType, migrateLegacyMedia,
  copyLegacyProfile, migrateLegacyProfile, listAudioFiles, listImageFiles, deleteMediaFile,
  resolveMediaFile, writeUniqueMediaFile,
};
