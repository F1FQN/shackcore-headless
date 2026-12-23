'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { estimateSlant, applySlant } = require('../lib/sstv-auto-slant');
const { encodePng } = require('../lib/png');
const { SstvWorkerRx } = require('../lib/sstv-worker-rx');

function bars(width, height) {
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = (x % 32) < 8 ? 230 : ((x % 32) > 15 && (x % 32) < 24 ? 140 : 20);
      const p = (y * width + x) * 3;
      rgb[p] = v; rgb[p + 1] = v; rgb[p + 2] = v;
    }
  }
  return rgb;
}

test('SSTV : estimation automatique du slant', () => {
  const width = 320;
  const height = 240;
  const upright = bars(width, height);
  for (const slant of [3, 10, 25, -20]) {
    const slanted = applySlant(upright, width, height, slant);
    assert.equal(estimateSlant(slanted, width, height), -slant);
  }
});

test('SSTV : encodeur PNG RGB', () => {
  const png = encodePng(8, 4, new Uint8Array(8 * 4 * 3).fill(128));
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.match(png.toString('ascii', 12, 16), /IHDR/);
});

test('SSTV : sauvegarde automatique serveur sans navigateur', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shackcore-sstv-'));
  try {
    const rx = new SstvWorkerRx({ audioBridge: {}, log: () => {}, autoSave: true, saveDir: dir });
    rx.modes = new Map([[1, { name: 'Martin 1' }]]);
    const width = 320;
    const height = 240;
    const rgb = applySlant(bars(width, height), width, height, 12);
    rx.onMessage({ type: 'image', mode: 1, w: width, h: height });
    for (let y = 0; y < height; y++) {
      rx.onMessage({ type: 'row', index: y, rgb: rgb.subarray(y * width * 3, (y + 1) * width * 3) });
    }
    rx.onMessage({ type: 'done', complete: true });
    assert.equal(rx.lastImage.autoSlant, -12);
    await new Promise((resolve) => setTimeout(resolve, 150));
    const files = fs.readdirSync(dir).filter((name) => name.endsWith('.png'));
    assert.equal(files.length, 1);
    const png = fs.readFileSync(path.join(dir, files[0]));
    assert.equal(png[0], 0x89);
    assert.equal(rx.autoSaveSaved, 1);
    assert.equal(rx.autoSaveError, '');
    assert.equal(rx.lastSaved.slant, -12);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
