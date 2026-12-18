/*
 * Chargeur du codec SSTV WebAssembly construit à partir de la crate MIT
 * unexcellent/sstv (v0.3.1). Le binaire et ce chargeur restent sous MIT.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SstvWasm = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  let exports = null;
  let modes = null;
  let loading = null;

  function prettyName(raw) {
    return String(raw)
      .replace(/^ScottieDX$/i, 'Scottie DX')
      .replace(/^Scottie(\d)$/i, 'Scottie S$1')
      .replace(/^Martin(\d)$/i, 'Martin M$1')
      .replace(/^Robot(\d+)$/i, 'Robot $1')
      .replace(/^WrasseSc2180$/i, 'Wraase SC2-180')
      .replace(/^PasokonP(\d)$/i, 'Pasokon P$1')
      .replace(/^PD(\d+)$/i, 'PD-$1');
  }

  async function load(url = '/sstv.wasm') {
    if (exports) return exports;
    if (loading) return loading;
    loading = (async () => {
      let instance;
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (WebAssembly.instantiateStreaming) {
          ({ instance } = await WebAssembly.instantiateStreaming(res.clone(), {}));
        } else {
          ({ instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {}));
        }
      } catch (err) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`SSTV wasm introuvable (${res.status})`);
        ({ instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {}));
      }
      exports = instance.exports;
      const n = exports.sstv_mode_count();
      modes = [];
      for (let id = 0; id < n; id++) {
        const w = exports.sstv_mode_width(id);
        const h = exports.sstv_mode_height(id);
        const vis = exports.sstv_mode_vis(id);
        const p = exports.sstv_alloc(64);
        const len = exports.sstv_mode_name(id, p, 64);
        const raw = new TextDecoder().decode(new Uint8Array(exports.memory.buffer, p, len));
        exports.sstv_free(p, 64);
        modes.push({ id, raw, name: prettyName(raw), width: w, height: h, vis });
      }
      return exports;
    })();
    return loading;
  }

  function encode(id, rgb, sampleRate = 48000) {
    if (!exports) throw new Error('SSTV wasm non chargé');
    const p = exports.sstv_alloc(rgb.length);
    if (!p) throw new Error('Allocation SSTV impossible');
    new Uint8Array(exports.memory.buffer, p, rgb.length).set(rgb);
    const len = exports.sstv_encode(id, p, sampleRate);
    exports.sstv_free(p, rgb.length);
    if (len <= 0) throw new Error('Encodage SSTV impossible');
    const ptr = exports.sstv_tx_ptr();
    const view = new Int16Array(exports.memory.buffer, ptr, len);
    const samples = new Int16Array(len);
    samples.set(view);
    return { samples, sampleRate, durationSec: len / sampleRate };
  }

  function decode(samples, sampleRate = 48000) {
    if (!exports) return null;
    const bytes = samples.length * 2;
    const p = exports.sstv_alloc(bytes);
    if (!p) return null;
    new Uint8Array(exports.memory.buffer, p, bytes).set(new Uint8Array(samples.buffer, samples.byteOffset, bytes));
    const ok = exports.sstv_decode(p, samples.length, sampleRate);
    exports.sstv_free(p, bytes);
    if (!ok) return null;
    const modeId = exports.sstv_rx_mode();
    const width = exports.sstv_rx_width();
    const height = exports.sstv_rx_height();
    const len = exports.sstv_rx_len();
    const ptr = exports.sstv_rx_ptr();
    const rgb = new Uint8ClampedArray(len);
    rgb.set(new Uint8Array(exports.memory.buffer, ptr, len));
    const info = modes.find((m) => m.id === modeId);
    return {
      modeId, mode: info?.raw, name: info?.name || `Mode ${modeId}`,
      width, height, rgb, complete: !!exports.sstv_rx_complete(),
    };
  }

  return { load, encode, decode, get modes() { return modes; }, get loaded() { return !!exports; } };
});
