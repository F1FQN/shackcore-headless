#!/usr/bin/env node
'use strict';

/*
 * Relais PTT Bluetooth pour le PC qui exécute le navigateur, lorsque le
 * serveur ShackCore est sur une autre machine (Raspberry Pi, autre PC).
 *
 * Le serveur ne peut pas voir le Bluetooth du PC distant. Ce petit relais
 * écoute donc le HFP du B01/B02 local (journal WirePlumber/PipeWire, ou
 * moniteur HCI si CAP_NET_RAW est disponible) et transforme l'appui en une
 * pression de la barre d'espace, comme demandé, pour actionner le PTT déjà
 * géré par ShackCore dans le navigateur.
 *
 * Usage : node tools/bluetooth-ptt-client.js
 * Prérequis : Node.js, xdotool, session X11, onglet ShackCore au premier plan.
 * En cas de besoin, l'option SHACKCORE_BT_PTT_ANY_WINDOW=1 désactive le
 * contrôle du titre de la fenêtre active.
 */

const { spawn, spawnSync } = require('child_process');
const http = require('http');
const https = require('https');
const { BluetoothPtt } = require('../lib/bluetooth-ptt');

const XDOTOOL = process.env.SHACKCORE_XDOTOOL || 'xdotool';
const TITLE_MATCH = process.env.SHACKCORE_BT_PTT_TITLE || 'CAT Control Desk';
const ANY_WINDOW = process.env.SHACKCORE_BT_PTT_ANY_WINDOW === '1';
const LOCAL_HTTP_PORT = Number(process.env.SHACKCORE_BT_PTT_LOCAL_HTTP_PORT || 7300);
const LOCAL_HTTPS_PORT = Number(process.env.SHACKCORE_BT_PTT_LOCAL_HTTPS_PORT || 7388);
const LOCAL_CHECK_MS = Math.max(1000, Number(process.env.SHACKCORE_BT_PTT_LOCAL_CHECK_MS || 3000) || 3000);

let spaceDown = false;
let lastXdotoolError = 0;

function log(message) {
  console.error(`[BT-PTT client] ${message}`);
}

function spaceKeyArgs(on) {
  return [on ? 'keydown' : 'keyup', 'space'];
}

function activeWindowName() {
  const result = spawnSync(XDOTOOL, ['getactivewindow', 'getwindowname'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  if (result.status !== 0) return '';
  return String(result.stdout || '').trim();
}

function injectSpace(on) {
  if (on) {
    if (spaceDown) return true;
    if (!ANY_WINDOW) {
      const title = activeWindowName();
      if (!title.includes(TITLE_MATCH)) {
        log(`fenêtre ShackCore inactive (${title || 'titre inconnu'}) : PTT ignoré`);
        return false;
      }
    }
    spaceDown = true;
    runXdotool(spaceKeyArgs(true));
    return true;
  }
  if (!spaceDown) return false;
  spaceDown = false;
  runXdotool(spaceKeyArgs(false));
  return true;
}

function runXdotool(args) {
  const child = spawn(XDOTOOL, args, { stdio: 'ignore' });
  child.on('error', (err) => {
    const now = Date.now();
    if (now - lastXdotoolError > 60000) {
      lastXdotoolError = now;
      log(`xdotool indisponible : ${err.message}`);
    }
  });
}

function hasXdotool() {
  const result = spawnSync(XDOTOOL, ['--version'], { stdio: 'ignore' });
  return result.status === 0;
}

function getLocalHealth(port, secure, timeoutMs = 700) {
  return new Promise((resolve) => {
    if (!port) {
      resolve(null);
      return;
    }
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const options = {
      host: '127.0.0.1',
      port,
      path: '/api/health',
      method: 'GET',
      timeout: timeoutMs,
    };
    if (secure) options.rejectUnauthorized = false;
    let request;
    try {
      request = (secure ? https : http).get(options, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          if (body.length < 4096) body += chunk;
        });
        response.on('end', () => {
          if (response.statusCode !== 200) {
            done(null);
            return;
          }
          try {
            const data = JSON.parse(body);
            if (data && data.ok === true && typeof data.version === 'string' && typeof data.clients === 'number') done(data);
            else done(null);
          } catch (_) {
            done(null);
          }
        });
        response.on('error', () => done(null));
      });
    } catch (_) {
      done(null);
      return;
    }
    request.on('timeout', () => {
      try { request.destroy(); } catch (_) {}
      done(null);
    });
    request.on('error', () => done(null));
  });
}

async function findLocalShackCore(options = {}) {
  const httpPort = options.httpPort !== undefined ? Number(options.httpPort) : LOCAL_HTTP_PORT;
  const httpsPort = options.httpsPort !== undefined ? Number(options.httpsPort) : LOCAL_HTTPS_PORT;
  const timeoutMs = Number(options.timeoutMs || 700) || 700;
  const viaHttp = await getLocalHealth(httpPort, false, timeoutMs);
  if (viaHttp) {
    return { port: httpPort, secure: false, clients: viaHttp.clients, version: viaHttp.version };
  }
  const viaHttps = await getLocalHealth(httpsPort, true, timeoutMs);
  if (viaHttps) {
    return { port: httpsPort, secure: true, clients: viaHttps.clients, version: viaHttps.version };
  }
  return null;
}

class RelayModeController {
  constructor({ ptt, checkLocal, log, intervalMs = LOCAL_CHECK_MS }) {
    this.ptt = ptt;
    this.checkLocal = checkLocal;
    this.log = log;
    this.intervalMs = intervalMs;
    this.timer = null;
    this.busy = false;
    this.local = null;
    this.stopped = false;
  }

  async refresh() {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      const local = await this.checkLocal();
      if (local) {
        if (!this.local) {
          const detail = `port ${local.port}${local.secure ? ' (HTTPS)' : ''}`
            + `${local.version ? `, version ${local.version}` : ''}`
            + `${typeof local.clients === 'number' ? `, ${local.clients} client(s)` : ''}`;
          this.log(`serveur ShackCore local détecté (${detail}) — relais PTT Bluetooth local suspendu`);
          this.local = local;
          if (this.ptt.started) await this.ptt.pause();
        } else {
          this.local = local;
        }
        return;
      }
      if (this.local) {
        this.log('serveur ShackCore local absent — relais PTT Bluetooth local réactivé');
      }
      this.local = null;
      if (!this.ptt.started) {
        await this.ptt.start();
        if (this.ptt.started) this.log('relais PTT Bluetooth local actif');
      }
    } catch (err) {
      this.log(`surveillance du serveur local : ${err.message}`);
    } finally {
      this.busy = false;
    }
  }

  async start() {
    this.stopped = false;
    await this.refresh();
    // Ce minuteur ne doit pas être unref : il maintient le processus en vie
    // lorsque le relais Bluetooth est suspendu en mode serveur local.
    this.timer = setInterval(() => {
      this.refresh().catch((err) => this.log(err.message));
    }, this.intervalMs);
  }

  async stop() {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await this.ptt.stop();
  }
}

async function main() {
  if (!hasXdotool()) {
    log('xdotool est absent. Installez-le (sudo apt install xdotool).');
    process.exit(1);
  }
  if (!process.env.DISPLAY) {
    log('DISPLAY est absent : lancez le relais dans la session graphique du navigateur.');
    process.exit(1);
  }
  log('démarrage — gardez l’onglet ShackCore actif');
  log(`fenêtre cible : titre contenant « ${TITLE_MATCH} »${ANY_WINDOW ? ' (contrôle désactivé)' : ''}`);

  const ptt = new BluetoothPtt({
    log: (line) => console.error(line),
    onPtt: (on) => {
      const injected = injectSpace(on);
      if (!injected && on) return;
      if (on) log('appui PTT → barre d’espace');
      else if (injected) log('relâchement PTT → relâchement de la barre d’espace');
    },
  });

  if (!ptt.enabled) {
    log('relais désactivé (SHACKCORE_BT_PTT=0).');
    process.exit(0);
  }
  const controller = new RelayModeController({
    ptt,
    checkLocal: () => findLocalShackCore(),
    log,
    intervalMs: LOCAL_CHECK_MS,
  });

  let stopping = false;
  async function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    log(`arrêt (${signal})`);
    try {
      await controller.stop();
    } catch (err) {
      log(err.message);
    }
    if (spaceDown) {
      spaceDown = false;
      runXdotool(spaceKeyArgs(false));
    }
    process.exit(0);
  }

  process.on('SIGINT', () => { shutdown('SIGINT'); });
  process.on('SIGTERM', () => { shutdown('SIGTERM'); });
  process.on('SIGHUP', () => { shutdown('SIGHUP'); });
  process.on('uncaughtException', (err) => {
    log(`erreur : ${err.stack || err.message}`);
    process.exit(1);
  });
  process.on('unhandledRejection', (err) => {
    log(`erreur : ${err?.stack || err}`);
    process.exit(1);
  });
  process.on('exit', () => {
    if (!spaceDown) return;
    spaceDown = false;
    spawnSync(XDOTOOL, spaceKeyArgs(false), { stdio: 'ignore' });
  });

  try {
    await controller.start();
    log('prêt : surveillance du serveur local active ; les appuis du B01/B02 seront envoyés comme barre d’espace hors mode serveur local.');
  } catch (err) {
    log(err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  spaceKeyArgs, activeWindowName, injectSpace, hasXdotool, TITLE_MATCH, ANY_WINDOW,
  getLocalHealth, findLocalShackCore, RelayModeController,
};
