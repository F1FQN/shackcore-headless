import fs from 'node:fs';
import { parentPort } from 'node:worker_threads';

// Adaptateur minimal du Worker navigateur de WFWEB (GPL-3.0) pour Node.
const self = {
  onmessage: null,
  SSTV_WASM_BYTES: new Uint8Array(fs.readFileSync(new URL('./wfweb-sstv/wasm/sstv.wasm', import.meta.url))),
  postMessage(message, transfer) {
    parentPort.postMessage(message, transfer || []);
  },
};
globalThis.self = self;
const pending = [];
parentPort.on('message', (data) => {
  if (self.onmessage) self.onmessage({ data });
  else pending.push(data);
});
await import('./wfweb-sstv/sstv-worker.mjs');
if (self.onmessage) for (const data of pending.splice(0)) self.onmessage({ data });
