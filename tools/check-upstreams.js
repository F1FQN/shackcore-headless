#!/usr/bin/env node
'use strict';

/*
 * Veille des sources amont. Lecture seule : aucune mise à jour n'est appliquée.
 * Usage : npm run upstream
 */

const https = require('https');

const INSTALLED = {
  mercury: { repo: 'Rhizomatica/mercury', current: 'v1.9.28', kind: 'release' },
  js8call: { repo: 'js8call/js8call', current: 'v2.3.1', kind: 'release' },
  wfweb: { repo: 'adecarolis/wfweb', current: '6c19b3729d7b0f3c3474348afdc0e0b4e0c3ea26', kind: 'commit', note: 'v0.9.6' },
  deepcw: { repo: 'e04/deepcw-engine', current: 'a0ec8524a659', kind: 'commit', note: 'modèle amont; worker WFWEB' },
  deeprtty: { repo: 'e04/DeepRTTY', current: '9cc243b730f9', kind: 'commit', note: 'modèle amont' },
  radeV1: { repo: 'peterbmarks/radae_nopy', current: '9332f3c0f67c', kind: 'commit', note: 'snapshot WFWEB' },
  radeV2: { repo: 'freedv/rade_c', current: '79e3374', kind: 'commit', note: 'waveform inchangée en amont' },
  sstv: { repo: 'unexcellent/sstv', current: 'v0.3.1', kind: 'release' },
  hamlib: { repo: 'Hamlib/Hamlib', current: '1b3fb4a6a', kind: 'commit', note: 'binaire embarqué constaté; build 2026-11-11' },
  onnx: { repo: 'microsoft/onnxruntime', current: 'v1.31.1', kind: 'release', note: 'dernier paquet web stable' },
  piro: { repo: 'VK3TR/piro', current: 'f08c380f10e4', kind: 'commit', note: 'codec JS8 local identique' },
};

function getJson(path) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.github.com', path, method: 'GET',
      headers: { 'User-Agent': 'ShackCore-upstream-watch', Accept: 'application/vnd.github+json' },
      timeout: 15000,
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(new Error(`Réponse GitHub invalide (${res.statusCode})`)); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Timeout GitHub')));
    req.end();
  });
}

async function latest(component) {
  const base = `/repos/${component.repo}`;
  if (component.kind === 'release') {
    try {
      const r = await getJson(`${base}/releases/latest`);
      if (r && r.tag_name) return r.tag_name;
    } catch (_) {}
    const tags = await getJson(`${base}/tags?per_page=1`);
    return Array.isArray(tags) && tags[0] ? tags[0].name : '—';
  }
  const commits = await getJson(`${base}/commits?per_page=1`);
  return Array.isArray(commits) && commits[0] ? commits[0].sha.slice(0, 12) : '—';
}

(async () => {
  console.log('Veille amont ShackCore — lecture seule');
  console.log('Composant        Installé                         Amont');
  console.log('----------------------------------------------------------------');
  for (const [name, c] of Object.entries(INSTALLED)) {
    let value = '—';
    try { value = await latest(c); } catch (e) { value = `erreur: ${e.message}`; }
    const normalized = String(value).replace(/^v/, '');
    const current = String(c.current).replace(/^v/, '');
    const same = normalized === current || normalized.startsWith(current) || current.startsWith(normalized);
    const note = c.note ? `  [${c.note}]` : (same ? '  (identique)' : '  (à examiner)');
    console.log(`${name.padEnd(15)} ${c.current.padEnd(32)} ${value}${note}`);
  }
  console.log('');
  console.log('Aucune mise à jour appliquée. Voir docs/upstream-watch.md.');
})().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
