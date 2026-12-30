'use strict';

// Métriques système du serveur ShackCore.
// CPU : delta /proc/stat entre deux échantillons (lissé sur ~2 s côté client).
// RAM : MemTotal - MemAvailable.
// Stockage : espace libre de la racine média (SD, USB ou disque).
const fs = require('fs');
const os = require('os');
const path = require('path');

const CPU_WINDOW_MS = 500;

let cpuSample = readCpuSample();
let cpuSampledAt = Date.now();
let cpuInFlight = null;

function parseCpuSample(text) {
  const line = String(text || '').split(/\r?\n/).find((item) => /^cpu\s/.test(item));
  if (!line) return null;
  const parts = line.trim().split(/\s+/).slice(1).map(Number);
  if (parts.length < 4 || parts.some((value) => !Number.isFinite(value))) return null;
  // user nice system idle iowait irq softirq steal ; guest et guest_nice
  // sont déjà comptés dans user/nice et ne sont pas ajoutés au total.
  const total = parts.slice(0, 8).reduce((sum, value) => sum + value, 0);
  const idle = (parts[3] || 0) + (parts[4] || 0);
  return { total, idle };
}

function readCpuSample() {
  try {
    return parseCpuSample(fs.readFileSync('/proc/stat', 'utf8'));
  } catch (_) {
    return null;
  }
}

function cpuPercentBetween(previous, current) {
  if (!previous || !current) return null;
  const total = current.total - previous.total;
  const idle = current.idle - previous.idle;
  if (!(total > 0)) return null;
  return Math.max(0, Math.min(100, (1 - idle / total) * 100));
}

function parseMemInfo(text) {
  const values = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z0-9_()]+):\s+(\d+)/);
    if (match) values[match[1]] = Number(match[2]);
  }
  if (!Number.isFinite(values.MemTotal) || values.MemTotal <= 0) return null;
  const available = Number.isFinite(values.MemAvailable)
    ? values.MemAvailable
    : (values.MemFree || 0) + (values.Buffers || 0) + (values.Cached || 0);
  const totalBytes = values.MemTotal * 1024;
  const availableBytes = Math.max(0, Math.min(values.MemTotal, available)) * 1024;
  const usedBytes = Math.max(0, totalBytes - availableBytes);
  return {
    totalBytes,
    usedBytes,
    percent: totalBytes > 0 ? (usedBytes / totalBytes) * 100 : null,
  };
}

function readMemory() {
  try {
    const memory = parseMemInfo(fs.readFileSync('/proc/meminfo', 'utf8'));
    if (memory) return memory;
  } catch (_) {}
  const totalBytes = os.totalmem();
  const usedBytes = Math.max(0, totalBytes - Math.max(0, os.freemem()));
  return { totalBytes, usedBytes, percent: totalBytes > 0 ? (usedBytes / totalBytes) * 100 : null };
}

function decodeMountField(value) {
  return String(value || '')
    .replace(/\\040/g, ' ')
    .replace(/\\011/g, '\t')
    .replace(/\\012/g, '\n')
    .replace(/\\134/g, '\\');
}

function parseMountInfo(text) {
  const mounts = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const fields = line.trim().split(' ');
    if (fields.length < 8) continue;
    const separator = fields.indexOf('-');
    if (separator < 0 || separator + 2 >= fields.length) continue;
    mounts.push({
      mountPoint: decodeMountField(fields[4]),
      fsType: decodeMountField(fields[separator + 1]),
      source: decodeMountField(fields[separator + 2]),
      deviceId: fields[2],
    });
  }
  return mounts;
}

function resolveMount(target, text) {
  const resolved = path.resolve(String(target || '/'));
  const mounts = parseMountInfo(text);
  let best = null;
  for (const mount of mounts) {
    const point = path.resolve(mount.mountPoint);
    if (resolved !== point && !resolved.startsWith(point.endsWith(path.sep) ? point : point + path.sep)) continue;
    if (!best || point.length > best.mountPoint.length) best = { ...mount, mountPoint: point };
  }
  return best || { mountPoint: path.parse(resolved).root || '/', fsType: '', source: '', deviceId: '' };
}

function readMount(target) {
  try {
    return resolveMount(target, fs.readFileSync('/proc/self/mountinfo', 'utf8'));
  } catch (_) {
    return { mountPoint: path.parse(path.resolve(String(target || '/'))).root || '/', fsType: '', source: '' };
  }
}

function detectMediaKind(device, reader = fs.readFileSync, sysfsPath = '') {
  const source = String(device || '');
  const hint = String(sysfsPath || '');
  if (/mmcblk/.test(hint) || /mmcblk/.test(source)) return 'sd';
  if (/\/usb\d*\//.test(hint) || /\/usb/i.test(source)) return 'usb';
  if (!source) return 'disk';
  const match = source.match(/^\/dev\/(sd[a-z])\d*$/);
  if (match) {
    try {
      if (reader(`/sys/block/${match[1]}/removable`, 'utf8').trim() === '1') return 'usb';
    } catch (_) {}
    return 'disk';
  }
  return 'disk';
}

function readDisk(mediaRoot) {
  const root = path.resolve(String(mediaRoot || '/'));
  try {
    const mount = readMount(root);
    let device = mount.source || '';
    let sysfsPath = '';
    try { device = fs.realpathSync(device); } catch (_) {}
    if (mount.deviceId && (device === '/dev/root' || device === 'rootfs' || !device || !fs.existsSync(device))) {
      try {
        sysfsPath = fs.realpathSync(`/sys/dev/block/${mount.deviceId}`);
        const base = path.basename(sysfsPath);
        if (base) device = `/dev/${base}`;
      } catch (_) {}
    }
    const stats = fs.statfsSync(root);
    const blockSize = Number(stats.bsize) || 0;
    const totalBytes = Number(stats.blocks) * blockSize;
    const freeBytes = Number(stats.bavail) * blockSize;
    return {
      freeBytes,
      totalBytes,
      freePercent: totalBytes > 0 ? (freeBytes / totalBytes) * 100 : null,
      device,
      mountPoint: mount.mountPoint,
      kind: detectMediaKind(device, fs.readFileSync, sysfsPath),
    };
  } catch (_) {
    return null;
  }
}

async function sampleCpuPercent() {
  if (cpuInFlight) return cpuInFlight;
  cpuInFlight = (async () => {
    const wait = Math.max(0, CPU_WINDOW_MS - (Date.now() - cpuSampledAt));
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    const previous = cpuSample;
    const current = readCpuSample();
    if (!current) return null;
    cpuSample = current;
    cpuSampledAt = Date.now();
    return cpuPercentBetween(previous, current);
  })();
  try {
    return await cpuInFlight;
  } finally {
    cpuInFlight = null;
  }
}

async function getSystemMetrics({ mediaRoot } = {}) {
  const cpu = await sampleCpuPercent();
  const memory = readMemory();
  const disk = readDisk(mediaRoot);
  return {
    cpuPercent: cpu == null ? null : Math.round(cpu * 10) / 10,
    loadAvg: os.loadavg().slice(0, 3),
    ramPercent: memory.percent == null ? null : Math.round(memory.percent * 10) / 10,
    ramUsedBytes: memory.usedBytes,
    ramTotalBytes: memory.totalBytes,
    diskFreeBytes: disk?.freeBytes ?? null,
    diskTotalBytes: disk?.totalBytes ?? null,
    diskFreePercent: disk?.freePercent == null ? null : Math.round(disk.freePercent * 10) / 10,
    mediaRoot: path.resolve(String(mediaRoot || '/')),
    mediaMount: disk?.mountPoint ?? null,
    mediaDevice: disk?.device ?? null,
    mediaKind: disk?.kind ?? 'disk',
  };
}

module.exports = {
  parseCpuSample,
  readCpuSample,
  cpuPercentBetween,
  parseMemInfo,
  readMemory,
  parseMountInfo,
  resolveMount,
  detectMediaKind,
  readDisk,
  getSystemMetrics,
};
