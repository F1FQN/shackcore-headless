'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('SSTV WebAssembly : 18 modes et aller-retour', async () => {
  const bytes = fs.readFileSync(path.join(__dirname, '..', 'public', 'sstv.wasm'));
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports;
  assert.equal(e.sstv_mode_count(), 18);
  const id = 3; // Martin 1
  const W = e.sstv_mode_width(id), H = e.sstv_mode_height(id);
  const p = e.sstv_alloc(W * H * 3);
  const mem = new Uint8Array(e.memory.buffer);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3;
    mem[p + o] = Math.round((x / W) * 255);
    mem[p + o + 1] = Math.round((y / H) * 255);
    mem[p + o + 2] = 128;
  }
  const len = e.sstv_encode(id, p, 12000);
  assert.ok(len > 0);
  e.sstv_free(p, W * H * 3);
  const samples = new Int16Array(len);
  samples.set(new Int16Array(e.memory.buffer, e.sstv_tx_ptr(), len));
  const inPtr = e.sstv_alloc(len * 2);
  new Uint8Array(e.memory.buffer, inPtr, len * 2).set(new Uint8Array(samples.buffer));
  assert.equal(e.sstv_decode(inPtr, len, 12000), 1);
  assert.equal(e.sstv_rx_width(), W);
  assert.equal(e.sstv_rx_height(), H);
  assert.equal(e.sstv_rx_complete(), 1);
  e.sstv_free(inPtr, len * 2);
});
