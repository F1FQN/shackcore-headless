'use strict';

/**
 * ShackCore desktop shell.
 *
 * The web application remains a normal client/server application. This
 * process starts the existing Node server, loads its local URL in Electron,
 * opens maximised, and keeps running in the tray when the window is closed.
 * The same server keeps serving phones and other browsers on the LAN.
 */

const { app, BrowserWindow, Tray, Menu, dialog, nativeImage, shell, session } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

const PORT = Number(process.env.SHACKCORE_PORT || 7300);
const HOST = '0.0.0.0';
const APP_URL = `http://127.0.0.1:${PORT}/`;
const IS_DEV = !app.isPackaged;

// Le CODEC USB de la radio passe par getUserMedia : autoriser explicitement
// les permissions média dans la session Electron locale.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWindow = null;
let tray = null;
let serverProcess = null;
let serverLog = null;
let quitting = false;
let serverStopping = false;

function runtimeDir() {
  return IS_DEV
    ? path.join(__dirname, 'runtime')
    : path.join(process.resourcesPath, 'runtime');
}

function userDataDir() {
  const dir = app.getPath('userData');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function startServer() {
  if (serverProcess) return;
  const runtime = runtimeDir();
  const serverJs = path.join(runtime, 'server.js');
  if (!fs.existsSync(serverJs)) {
    dialog.showErrorBox('ShackCore', `Serveur introuvable :\n${serverJs}`);
    app.quit();
    return;
  }
  const dataDir = userDataDir();
  const configFile = path.join(dataDir, 'config.json');
  serverLog = fs.createWriteStream(path.join(dataDir, 'server.log'), { flags: 'a' });
  serverLog.write(`\n--- ShackCore ${new Date().toISOString()} ---\n`);

  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    PORT: String(PORT),
    HOST,
    ICOM7300_CONFIG: configFile,
    SHACKCORE_DESKTOP: '1',
  };

  serverProcess = spawn(process.execPath, [serverJs], {
    cwd: runtime,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProcess.stdout.pipe(serverLog, { end: false });
  serverProcess.stderr.pipe(serverLog, { end: false });
  serverProcess.on('error', (err) => {
    serverLog?.write(`spawn error: ${err.message}\n`);
    dialog.showErrorBox('ShackCore', `Impossible de lancer le serveur :\n${err.message}`);
    app.quit();
  });
  serverProcess.on('exit', (code, signal) => {
    serverLog?.write(`server exit code=${code} signal=${signal}\n`);
    serverProcess = null;
    if (!quitting && !serverStopping) {
      dialog.showErrorBox('ShackCore', `Le serveur s'est arrêté (${code ?? signal}).\nConsultez ${path.join(dataDir, 'server.log')}.`);
      app.quit();
    }
  });
}

function probeServer(timeoutMs = 1200) {
  return new Promise((resolve) => {
    const req = http.get(APP_URL + 'api/env', { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

async function waitForServer(deadlineMs = 25000) {
  const started = Date.now();
  while (Date.now() - started < deadlineMs) {
    if (await probeServer()) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function stopServer() {
  if (!serverProcess) return;
  serverStopping = true;
  try { serverProcess.kill('SIGTERM'); } catch (_) {}
  const child = serverProcess;
  setTimeout(() => {
    try { if (child && !child.killed) child.kill('SIGKILL'); } catch (_) {}
  }, 2500).unref();
}

function createTray() {
  const iconPath = path.join(__dirname, 'icon-64.png');
  let icon;
  try { icon = nativeImage.createFromPath(iconPath); } catch (_) {}
  if (!icon || icon.isEmpty()) return;
  try {
    tray = new Tray(icon.resize({ width: 24, height: 24 }));
    tray.setToolTip('ShackCore — CAT / FreeDV');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Ouvrir ShackCore', click: () => showWindow() },
      { type: 'separator' },
      { label: 'Quitter complètement', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('click', () => showWindow());
    tray.on('double-click', () => showWindow());
  } catch (err) {
    // Certains environnements Linux n'ont pas de zone de notification.
    // L'application reste utilisable ; le serveur continue en arrière-plan.
    serverLog?.write(`tray unavailable: ${err.message}\n`);
    try { tray?.destroy(); } catch (_) {}
    tray = null;
  }
}

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 900,
    fullscreen: true,
    minWidth: 360,
    minHeight: 480,
    show: false,
    backgroundColor: '#04070a',
    title: 'ShackCore',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  Menu.setApplicationMenu(null);
  mainWindow.loadURL(APP_URL + '?desktop=1');
  mainWindow.once('ready-to-show', () => {
    if (!process.env.SHACKCORE_NO_MAX) {
      mainWindow.setFullScreen(true);
      mainWindow.maximize();
    }
    mainWindow.show();
  });
  mainWindow.on('close', () => {
    // En version Desktop, fermer la fenêtre quitte complètement
    // l'application et arrête le serveur.
    quitting = true;
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showWindow();
  });

  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(['media', 'audioCapture', 'videoCapture', 'notifications', 'clipboard-read', 'clipboard-write'].includes(permission));
    });
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => (
      ['media', 'audioCapture', 'videoCapture', 'notifications', 'clipboard-read', 'clipboard-write'].includes(permission)
    ));
    startServer();
    const ok = await waitForServer();
    if (!ok) {
      dialog.showErrorBox('ShackCore', `Le serveur n'a pas répondu sur ${APP_URL}.\nConsultez le journal dans le dossier de données ShackCore.`);
      app.quit();
      return;
    }
    createWindow();
    if (!process.env.SHACKCORE_NO_TRAY) createTray();
  });

  app.on('window-all-closed', () => {
    quitting = true;
    app.quit();
  });

  app.on('before-quit', () => {
    quitting = true;
    stopServer();
    if (tray) { try { tray.destroy(); } catch (_) {} tray = null; }
  });

  app.on('will-quit', () => {
    if (serverLog) { try { serverLog.end(); } catch (_) {} }
  });
}
