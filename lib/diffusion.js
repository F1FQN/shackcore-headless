'use strict';

/**
 * Diffusion d'un fichier audio WAV/MP3 vers le CODEC USB.
 *
 * Le fichier est choisi dans le navigateur puis envoyé en flux au serveur.
 * ffmpeg le décode en PCM mono 48 kHz, pacat l'envoie au CODEC USB, et le
 * PTT est piloté par le RigManager de ShackCore (donc par rigctld/CAT).
 */

const { spawn, execFile } = require('child_process');

function cleanName(value) {
  return String(value || 'diffusion').replace(/[\r\n"\\/]/g, '_').slice(0, 180);
}

class DiffusionPlayer {
  constructor({ manager, log }) {
    this.manager = manager;
    this.log = log || console.log;
    this.ffmpeg = null;
    this.pacat = null;
    this.req = null;
    this.running = false;
    this.name = '';
    this.startedAt = 0;
    this.error = '';
    this.finishing = false;
  }

  status() {
    return {
      running: this.running,
      name: this.name,
      startedAt: this.startedAt,
      error: this.error,
    };
  }

  pulseDevice(kind) {
    return new Promise((resolve) => {
      execFile('pactl', ['list', 'short', kind], { timeout: 3000 }, (err, stdout) => {
        if (err) return resolve('default');
        const lines = String(stdout || '').split('\n');
        const matches = lines.filter((line) => /codec|usb audio|pcm290/i.test(line));
        const match = matches.find((line) => !/\.monitor\b/i.test(line)) || matches[0];
        if (!match) return resolve('default');
        const parts = match.trim().split(/\s+/);
        resolve(parts[1] || 'default');
      });
    });
  }

  async start(req, rawName) {
    if (this.running) throw new Error('Une diffusion est déjà en cours.');
    if (this.manager.pttActive) throw new Error('Le PTT est déjà actif.');
    const name = cleanName(rawName);
    if (!/\.(wav|mp3)$/i.test(name)) throw new Error('Format audio attendu : WAV ou MP3.');
    const sink = await this.pulseDevice('sinks');
    this.error = '';
    this.name = name;
    this.running = true;
    this.startedAt = Date.now();
    this.req = req;

    try {
      await this.manager.setPtt(true);
    } catch (err) {
      this.running = false;
      this.req = null;
      throw new Error('PTT refusé : ' + err.message);
    }

    const ffmpeg = spawn(process.env.FFMPEG_BIN || 'ffmpeg', [
      '-hide_banner', '-loglevel', 'error',
      '-i', 'pipe:0', '-vn',
      '-ac', '1', '-ar', '48000',
      '-f', 's16le', 'pipe:1',
    ], { stdio: ['pipe', 'pipe', 'pipe'] });
    const pacat = spawn('pacat', [
      '--playback', '--format=s16le', '--rate=48000', '--channels=1',
      '--latency-msec=40', '--device=' + (sink || 'default'),
    ], { stdio: ['pipe', 'ignore', 'pipe'] });
    this.ffmpeg = ffmpeg;
    this.pacat = pacat;

    const cleanup = async (error = '') => {
      if (this.finishing) return;
      this.finishing = true;
      if (error) this.error = error;
      this.running = false;
      this.req = null;
      try { ffmpeg.kill('SIGTERM'); } catch (_) {}
      try { pacat.kill('SIGTERM'); } catch (_) {}
      this.ffmpeg = null;
      this.pacat = null;
      try { await this.manager.setPtt(false); } catch (_) {}
      this.finishing = false;
      this.log(`[diffusion] ${error ? 'arrêt : ' + error : 'terminée'} · ${name}`);
    };

    ffmpeg.on('error', (err) => cleanup(err.code === 'ENOENT' ? 'ffmpeg introuvable' : err.message));
    pacat.on('error', (err) => cleanup('pacat : ' + err.message));
    ffmpeg.stderr.on('data', (chunk) => {
      const text = String(chunk || '').trim();
      if (text) this.error = text.slice(0, 240);
    });
    pacat.stderr.on('data', (chunk) => {
      const text = String(chunk || '').trim();
      if (text) this.error = text.slice(0, 240);
    });
    req.on('aborted', () => cleanup('transfert interrompu'));
    req.on('error', () => cleanup('transfert interrompu'));
    req.pipe(ffmpeg.stdin);
    ffmpeg.stdout.pipe(pacat.stdin);
    pacat.on('close', () => cleanup());
    this.log(`[diffusion] démarrage · ${name} → ${sink || 'défaut'}`);
    return this.status();
  }

  async stop() {
    if (!this.running && !this.ffmpeg && !this.pacat) return this.status();
    this.running = false;
    this.req = null;
    try { this.ffmpeg?.kill('SIGTERM'); } catch (_) {}
    try { this.pacat?.kill('SIGTERM'); } catch (_) {}
    this.ffmpeg = null;
    this.pacat = null;
    try { await this.manager.setPtt(false); } catch (_) {}
    this.log('[diffusion] arrêt demandé');
    return this.status();
  }
}

module.exports = { DiffusionPlayer };
