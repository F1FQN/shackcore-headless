'use strict';

/**
 * Worker de réception JS8 serveur. Le codec WASM JS8Call/WFWEB gère les
 * cinq sous-modes ; le worker reçoit le tampon audio et la liste des
 * sous-modes dont le créneau vient de se terminer.
 */

const { parentPort } = require('worker_threads');
const { init, decodeJs8Modes } = require('./wasm-decode');

let ready = false;
const queue = [];

async function handle(msg) {
  try {
    if (msg.type === 'decode') {
      const result = await decodeJs8Modes(msg.samples, msg.modes);
      parentPort.postMessage({ type: 'decoded', id: msg.id, decodes: result.decodes, ms: result.ms });
    }
  } catch (err) {
    parentPort.postMessage({ type: 'error', id: msg.id, error: err.message || String(err) });
  }
}

parentPort.on('message', (msg) => {
  if (!ready) { queue.push(msg); return; }
  void handle(msg);
});

init().then(() => {
  ready = true;
  parentPort.postMessage({ type: 'ready' });
  for (const msg of queue.splice(0)) void handle(msg);
}).catch((err) => {
  parentPort.postMessage({ type: 'error', error: err.message || String(err) });
});
