'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const {
  parseCpuSample,
  cpuPercentBetween,
  parseMemInfo,
  parseMountInfo,
  resolveMount,
  detectMediaKind,
  getSystemMetrics,
} = require('../lib/system-metrics');

test('métriques : calcul CPU par différence de /proc/stat', () => {
  const before = parseCpuSample('cpu  100 0 50 850 0 0 0 0 0 0\ncpu0 1 2 3 4\n');
  const after = parseCpuSample('cpu  150 0 50 900 0 0 0 0 0 0\ncpu0 1 2 3 4\n');
  assert.deepEqual(before, { total: 1000, idle: 850 });
  assert.deepEqual(after, { total: 1100, idle: 900 });
  assert.equal(cpuPercentBetween(before, after), 50);
  assert.equal(cpuPercentBetween(before, before), null);
});

test('métriques : RAM via MemTotal et MemAvailable', () => {
  const memory = parseMemInfo('MemTotal: 4096000 kB\nMemFree: 800000 kB\nMemAvailable: 2048000 kB\n');
  assert.equal(memory.totalBytes, 4096000 * 1024);
  assert.equal(memory.usedBytes, 2048000 * 1024);
  assert.equal(memory.percent, 50);
  const fallback = parseMemInfo('MemTotal: 4096000 kB\nMemFree: 1024000 kB\nBuffers: 512000 kB\nCached: 512000 kB\n');
  assert.equal(fallback.usedBytes, 2048000 * 1024);
});

test('métriques : point de montage le plus précis et support SD/USB/disque', () => {
  const mountinfo = [
    '20 1 8:1 / / rw,relatime shared:1 - ext4 /dev/mmcblk0p2 rw',
    '21 20 8:17 / /home rw,relatime shared:2 - ext4 /dev/sda1 rw',
  ].join('\n');
  const mounts = parseMountInfo(mountinfo);
  assert.equal(mounts.length, 2);
  assert.equal(resolveMount('/home/shacker/ShackCore', mountinfo).mountPoint, '/home');
  assert.equal(resolveMount('/tmp/other', mountinfo).mountPoint, '/');
  assert.equal(detectMediaKind('/dev/mmcblk0p2'), 'sd');
  assert.equal(detectMediaKind('/dev/sda1', () => '1\n'), 'usb');
  assert.equal(detectMediaKind('/dev/sda1', () => '0\n'), 'disk');
  assert.equal(detectMediaKind('/dev/nvme0n1p2'), 'disk');
  assert.equal(detectMediaKind('/dev/root', undefined, '/sys/devices/platform/mmc/mmc0/mmc0:0001/block/mmcblk0/mmcblk0p2'), 'sd');
  assert.equal(detectMediaKind('/dev/root', undefined, '/sys/devices/pci0000:00/0000:00:14.0/usb1/1-1/block/sda/sda1'), 'usb');
});

test('métriques : instantané serveur complet', async () => {
  const metrics = await getSystemMetrics({ mediaRoot: os.tmpdir() });
  assert.ok(metrics.cpuPercent == null || (metrics.cpuPercent >= 0 && metrics.cpuPercent <= 100));
  assert.ok(metrics.ramPercent > 0 && metrics.ramPercent <= 100);
  assert.ok(metrics.ramTotalBytes > 0);
  assert.ok(metrics.diskFreeBytes >= 0);
  assert.ok(metrics.diskTotalBytes > 0);
  assert.ok(['sd', 'usb', 'disk'].includes(metrics.mediaKind));
  assert.equal(metrics.mediaRoot, os.tmpdir());
});
