import { RadeModem } from './rade-modem.js';

let modem = null;
let initPromise = null;
let queue = [];

function postStats(detail) {
  self.postMessage({ type: 'statsUpdate', detail: detail || {} });
}

function attach(modemInstance) {
  modemInstance.addEventListener('statsUpdate', (event) => postStats(event.detail));
  modemInstance.addEventListener('rxCallsign', (event) => {
    self.postMessage({ type: 'rxCallsign', callsign: String(event.detail?.callsign || '') });
  });
  modemInstance.addEventListener('rxSpeech', (event) => {
    const samples = event.detail?.samples;
    if (samples?.length) self.postMessage({ type: 'rxSpeech', samples }, [samples.buffer]);
  });
  modemInstance.addEventListener('txReady', (event) => {
    const samples = event.detail?.samples;
    if (samples?.length) self.postMessage({ type: 'txReady', samples }, [samples.buffer]);
  });
}

function processMessage(message) {
  if (!message || typeof message !== 'object') return;
  if (message.type === 'setCallsign') {
    modem?.setTxCallsign(message.callsign);
    return;
  }
  if (message.type === 'rx') {
    if (modem) modem.processRx(message.data);
    return;
  }
  if (message.type === 'tx') {
    if (modem) modem.processTx(message.data);
    return;
  }
  if (message.type === 'eoo') {
    try {
      const samples = modem ? modem.generateEooAudio() : new Int16Array(0);
      self.postMessage({ type: 'eoo', id: message.id, samples }, samples?.buffer ? [samples.buffer] : []);
    } catch (err) {
      self.postMessage({ type: 'eoo', id: message.id, error: String(err?.message || err), samples: new Int16Array(0) });
    }
    return;
  }
  if (message.type === 'close') {
    try { modem?.close(); } catch (_) {}
    modem = null;
    initPromise = null;
    self.postMessage({ type: 'closed' });
  }
}

self.onmessage = async (event) => {
  const message = event.data || {};
  if (message.type === 'init') {
    try {
      if (modem) {
        try { modem.close(); } catch (_) {}
        modem = null;
      }
      const version = message.version === 'v2' ? 'v2' : 'v1';
      initPromise = version === 'v2' ? RadeModem.createV2() : RadeModem.create();
      const created = await initPromise;
      attach(created);
      created.init(Number(message.rate) || 48000);
      created.setTxCallsign(message.callsign || '');
      modem = created;
      self.postMessage({ type: 'ready', version });
      const pending = queue;
      queue = [];
      for (const item of pending) processMessage(item);
    } catch (err) {
      modem = null;
      initPromise = null;
      self.postMessage({ type: 'initError', error: String(err?.message || err) });
    }
    return;
  }
  if (!modem) {
    queue.push(message);
    return;
  }
  processMessage(message);
};
