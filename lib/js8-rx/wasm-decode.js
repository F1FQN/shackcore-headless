'use strict';

/**
 * Décodeur JS8 serveur basé sur le codec WASM JS8Call/WFWEB déjà embarqué.
 * Il accepte plusieurs sous-modes à la fois, comme le fait JS8Call pour la
 * surveillance de bande.
 */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const varicode = require('./js8-varicode');

const RATE = 12000;
const WASM_FILE = path.join(__dirname, '..', '..', 'public', 'js8', 'js8.wasm');
const CODEC_FILE = path.join(__dirname, '..', '..', 'public', 'js8-codec.mjs');
let loading = null;

async function init() {
  if (loading) return loading;
  loading = (async () => {
    const codec = await import(pathToFileURL(CODEC_FILE).href);
    const wasmBinary = new Uint8Array(fs.readFileSync(WASM_FILE));
    const module = await codec.js8Init({ wasmBinary });
    return { codec, module };
  })();
  return loading;
}

async function decodeJs8Modes(samples, modes = []) {
  const { codec, module } = await init();
  const audio = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
  const maskFor = { 0: 1, 1: 2, 2: 4, 4: 8, 8: 16 };
  const positions = { 0: [0, 0], 1: [0, 0], 2: [0, 0], 4: [0, 0], 8: [0, 0] };
  let mask = 0;
  for (const raw of modes) {
    const id = Number(raw);
    if (!(id in maskFor)) continue;
    const slotSamples = Math.round(codec.getSubmode(id).slotSeconds * RATE);
    const size = Math.min(audio.length, slotSamples);
    if (!size) continue;
    positions[id] = [Math.max(0, audio.length - size), size];
    mask |= maskFor[id];
  }
  if (!mask) return { decodes: [], ms: 0 };
  const decoder = module.newDecoder(0);
  if (!decoder) throw new Error('Décodeur JS8 WASM indisponible');
  const started = Date.now();
  const decodes = [];
  try {
    decoder.push(audio);
    decoder.runModes(
      mask,
      positions[0][0], positions[0][1],
      positions[1][0], positions[1][1],
      positions[2][0], positions[2][1],
      positions[4][0], positions[4][1],
      positions[8][0], positions[8][1],
    );
    for (;;) {
      const ev = decoder.pop();
      if (!ev) break;
      if (ev.event !== 'decoded') continue;
      const info = varicode.decodeFrame(ev.raw, ev.type);
      decodes.push({
        freq: Number(ev.freq) || 0,
        dt: Number(ev.dt) || 0,
        snr: Number(ev.snr) || 0,
        frame: ev.raw,
        bits: Number(ev.type) || 0,
        frameType: Number(ev.frameType) || 0,
        mode: Number(ev.mode) || 0,
        quality: Number(ev.quality) || 0,
        text: String(ev.text || ''),
        info: info || {},
      });
    }
  } finally {
    try { decoder.free(); } catch (_) {}
  }
  return { decodes, ms: Date.now() - started };
}

module.exports = { init, decodeJs8Modes, RATE };
