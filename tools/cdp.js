'use strict';
// Petit client CDP sans dépendance : évalue du JS, capture les logs et une capture d'écran.
const fs = require('fs');

async function main() {
  const args = process.argv.slice(2);
  const evalExpr = args[0] || '1+1';
  const shot = args[1] || '';
  const port = process.env.CDP_PORT || '9222';
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /127\.0\.0\.1:73\d\d/.test(t.url));
  if (!page) throw new Error('page cible introuvable');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const logs = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      logs.push('console.' + msg.params.type + ': ' + msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    } else if (msg.method === 'Log.entryAdded') {
      logs.push('LOG ' + msg.params.entry.level + ': ' + msg.params.entry.text);
    }
  };
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  if (process.env.VIEW) {
    const [w, h] = process.env.VIEW.split('x').map(Number);
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  }
  const res = await send('Runtime.evaluate', { expression: evalExpr, awaitPromise: true, returnByValue: true, userGesture: true });
  const value = res.result?.value;
  console.log('=== EVAL ===');
  console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  if (logs.length) {
    console.log('=== LOGS ===');
    console.log(logs.join('\n'));
  }
  if (shot) {
    const img = await send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: process.env.FROM_SURFACE !== '0',
      captureBeyondViewport: process.env.BEYOND === '1',
    });
    fs.writeFileSync(shot, Buffer.from(img.data, 'base64'));
    console.log('screenshot ->', shot);
  }
  ws.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
