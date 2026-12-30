'use strict';

const fs = require('fs');
const path = require('path');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_LIMIT = 500;

function isSafeGalleryName(name) {
  const value = String(name || '');
  if (!value || value.length > 255) return false;
  if (value.includes('\0') || value.includes('/') || value.includes('\\')) return false;
  if (value === '.' || value === '..' || value.startsWith('.')) return false;
  if (path.basename(value) !== value) return false;
  return /\.png$/i.test(value);
}

function resolveGalleryPath(dir, name) {
  if (!isSafeGalleryName(name)) return null;
  const root = path.resolve(String(dir || ''));
  const target = path.resolve(root, name);
  if (path.dirname(target) !== root) return null;
  return target;
}

async function pngSize(file) {
  let handle;
  try {
    handle = await fs.promises.open(file, 'r');
    const buf = Buffer.alloc(24);
    const { bytesRead } = await handle.read(buf, 0, 24, 0);
    if (bytesRead < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) return {};
    if (buf.toString('ascii', 12, 16) !== 'IHDR') return {};
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (!width || !height || width > 20000 || height > 20000) return {};
    return { width, height };
  } catch (_) {
    return {};
  } finally {
    try { await handle?.close(); } catch (_) {}
  }
}

async function galleryImage(dir, name, { since = 0 } = {}) {
  const target = resolveGalleryPath(dir, name);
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

async function listGalleryImages(dir, { since = 0, limit = MAX_LIMIT } = {}) {
  let entries;
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return { images: [], total: 0 };
    throw err;
  }
  const max = Math.max(1, Math.min(MAX_LIMIT, Number(limit) || MAX_LIMIT));
  const rows = await Promise.all(entries
    .filter((entry) => entry.isFile() && isSafeGalleryName(entry.name))
    .map(async (entry) => {
      const file = path.join(dir, entry.name);
      try {
        const stat = await fs.promises.stat(file);
        if (!stat.isFile() || (since && stat.mtimeMs < since)) return null;
        const size = await pngSize(file);
        return {
          name: entry.name,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          mtime: stat.mtime.toISOString(),
          width: size.width || null,
          height: size.height || null,
        };
      } catch (_) {
        return null;
      }
    }));
  const images = rows.filter(Boolean)
    .sort((a, b) => (b.mtimeMs - a.mtimeMs) || a.name.localeCompare(b.name));
  return { images: images.slice(0, max), total: images.length };
}

async function writeGalleryImage(dir, name, data) {
  if (!resolveGalleryPath(dir, name)) return null;
  const ext = path.extname(name);
  const base = name.slice(0, -ext.length);
  for (let n = 1; n <= 1000; n++) {
    const candidate = n === 1 ? name : `${base}-${n}${ext}`;
    const target = resolveGalleryPath(dir, candidate);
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

async function deleteGalleryImage(dir, name) {
  const target = resolveGalleryPath(dir, name);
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

module.exports = {
  isSafeGalleryName, resolveGalleryPath, listGalleryImages, galleryImage, writeGalleryImage, deleteGalleryImage,
};
