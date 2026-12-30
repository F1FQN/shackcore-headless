'use strict';
// Test de fumée CDP : interactions principales, erreurs JS, état final.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const port = process.env.CDP_PORT || '9222';
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:7300'));
  if (!page) throw new Error('page cible introuvable');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const logs = [];
  const errors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      logs.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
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
  await send('Page.reload', { ignoreCache: true });
  await wait(3000);
  const evalJs = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (res.exceptionDetails) errors.push(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result?.value;
  };
  const click = (sel) => evalJs(`document.querySelector(${JSON.stringify(sel)}).click()`);

  await click('#fnNb'); await wait(250);
  await click('#fnAgc'); await wait(250);
  await click('#fnFilter'); await wait(250);
  await click('[data-action=cycleMeter]'); await wait(250);
  await evalJs(`document.querySelector('#pillMode').click()`); await wait(200);
  await evalJs(`document.querySelector('#modePopover [data-mode=LSB]').click()`); await wait(300);
  await evalJs(`document.querySelector('[data-open-settings=conn]').click()`); await wait(350);
  for (const tab of ['rx','tx','scope','audio','media','memo','expert','cat','about']) {
    await evalJs(`document.querySelector('[data-tab=${tab}]').click()`); await wait(180);
  }
  await evalJs(`document.querySelector('#settingsClose').click()`); await wait(200);
  await evalJs(`document.querySelector('[data-action=freqInput]').click()`); await wait(200);
  await evalJs(`(()=>{const i=document.querySelector('#freqInput');i.value='7074000';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#keypad [data-key=enter]').click();})()`); await wait(500);
  await evalJs(`document.querySelector('.top-button[data-open-console]').click()`); await wait(300);
  await evalJs(`(()=>{const i=document.querySelector('#catInput');i.value='NB 1';document.querySelector('#catSend').click();})()`); await wait(500);
  await evalJs(`document.querySelector('#catDrawerClose').click()`); await wait(200);
  await evalJs(`document.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}))`); await wait(600);
  const txState = await evalJs(`({tx:document.body.classList.contains('tx'), po:document.querySelector('#poValue').textContent})`);
  await evalJs(`document.dispatchEvent(new KeyboardEvent('keyup',{code:'Space',key:' ',bubbles:true}))`); await wait(500);
  const final = await evalJs(`({
    freq: document.querySelector('#freqDisplay').textContent,
    mode: document.querySelector('#pillMode').textContent,
    nb: document.querySelector('#fnNb').classList.contains('on'),
    settingsOpen: !document.querySelector('#settingsModal').hidden,
    catOpen: !document.querySelector('#catDrawer').hidden,
    ptt: document.body.classList.contains('tx'),
    tx: document.querySelector('#pttInfo').textContent,
    toasts: [...document.querySelectorAll('.toast')].map(t=>t.textContent)
  })`);
  console.log(JSON.stringify({ txState, final, errors, logs }, null, 2));
  ws.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
