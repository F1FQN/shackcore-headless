'use strict';

/**
 * Aide au routage audio système (Linux / PulseAudio-PipeWire).
 *
 * Le navigateur sait choisir une sortie (`setSinkId`) mais ne peut pas
 * démuter le périphérique au niveau du système : un casque fonctionne, des
 * haut-parleurs muets dans PipeWire restent silencieux. Ce module retrouve la
 * sortie correspondant au libellé vu par le navigateur et la démute.
 */

const { execFile } = require('child_process');

// Périphériques du CODEC USB de la radio : jamais utilisés comme sortie
// d'écoute du PC.
const RADIO_CODEC = /usb audio|codec|uac|pcm2901/i;

function normalizeLabel(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Analyse la sortie de `pactl list sinks` (LC_ALL=C).
function parseSinks(stdout) {
  const sinks = [];
  let current = null;
  for (const line of String(stdout || '').split('\n')) {
    const text = line.trim();
    if (text.startsWith('Name: ')) {
      if (current) sinks.push(current);
      current = { name: text.slice(6).trim(), description: '', mute: false };
    } else if (current && text.startsWith('Description: ')) {
      current.description = text.slice(13).trim();
    } else if (current && text.startsWith('Mute: ')) {
      current.mute = /^yes/i.test(text.slice(6).trim());
    }
  }
  if (current) sinks.push(current);
  return sinks;
}

// Retrouve la sortie par son libellé (identique à celui exposé par Chrome),
// puis par rapprochement si le navigateur ajoute un suffixe.
function matchSink(sinks, label) {
  const wanted = normalizeLabel(label);
  if (!wanted) return null;
  const list = Array.isArray(sinks) ? sinks : [];
  const exact = list.find((sink) => normalizeLabel(sink.description) === wanted);
  if (exact) return exact;
  const loose = list.filter((sink) => {
    const current = normalizeLabel(sink.description);
    return !!current && (current.includes(wanted) || wanted.includes(current));
  });
  return loose.length === 1 ? loose[0] : null;
}

function runPactl(args) {
  return new Promise((resolve) => {
    execFile('pactl', args, {
      timeout: 4000,
      env: { ...process.env, LC_ALL: 'C' },
    }, (err, stdout, stderr) => {
      if (err) resolve({ ok: false, error: String(stderr || err.message || '').trim() });
      else resolve({ ok: true, stdout: String(stdout || '') });
    });
  });
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Noms de profils HFP/HSP rencontrés selon PipeWire, PulseAudio ou BlueZ.
const HEADSET_PROFILES = [
  'headset-head-unit-msbc',
  'headset-head-unit',
  'headset_head_unit',
  'headset-head-unit-cvsd',
];

// Analyse la sortie de `pactl list cards` (LC_ALL=C, mais tolérante aux
// libellés français d'une sortie non localisée). Une carte Bluetooth qui ne
// propose que A2DP expose le haut-parleur mais aucune source : le microphone
// n'apparaît alors pas dans enumerateDevices(). Le profil HFP/HSP
// (`headset-head-unit`) ajoute la source et rend le micro sélectionnable.
function parseCards(stdout) {
  const cards = [];
  let card = null;
  let section = '';
  const finish = () => {
    if (card) cards.push(card);
    card = null;
  };
  for (const line of String(stdout || '').split('\n')) {
    const text = line.trim();
    if (/^(?:Card|Carte)\s*#/.test(text)) {
      finish();
      card = {
        name: '', driver: '', description: '', alias: '', bus: '', api: '',
        address: '', activeProfile: '', profiles: [],
      };
      section = '';
      continue;
    }
    if (!card) continue;
    if (/^(?:Name|Nom)\s*:/.test(text)) {
      card.name = text.replace(/^(?:Name|Nom)\s*:\s*/, '').trim();
      continue;
    }
    if (/^(?:Driver|Pilote)\s*:/.test(text)) {
      card.driver = text.replace(/^(?:Driver|Pilote)\s*:\s*/, '').trim();
      continue;
    }
    if (/^Description\s*:/.test(text)) {
      card.description = text.replace(/^Description\s*:\s*/, '').trim();
      continue;
    }
    if (/^(?:Profiles|Profils)\s*:/.test(text)) { section = 'profiles'; continue; }
    if (/^(?:Active Profile|Profil actif)\s*:/.test(text)) {
      card.activeProfile = text.replace(/^(?:Active Profile|Profil actif)\s*:\s*/, '').trim();
      section = '';
      continue;
    }
    if (/^(?:Ports|Ports)\s*:/.test(text)) { section = 'ports'; continue; }
    if (/^(?:Properties|Propriétés)\s*:/.test(text)) { section = 'properties'; continue; }
    const prop = text.match(/^(device\.description|device\.alias|device\.bus|device\.api|api\.bluez5\.address)\s*=\s*"(.*)"$/);
    if (prop) {
      const value = prop[2];
      if (prop[1] === 'device.description') card.description = value;
      else if (prop[1] === 'device.alias') card.alias = value;
      else if (prop[1] === 'device.bus') card.bus = value;
      else if (prop[1] === 'device.api') card.api = value;
      else if (prop[1] === 'api.bluez5.address') card.address = value;
      continue;
    }
    if (section === 'profiles') {
      const pm = text.match(/^([A-Za-z0-9_.:+-]+):\s+(.*)$/);
      if (!pm) continue;
      const rest = pm[2];
      const NumberOf = (re) => {
        const m = rest.match(re);
        return m ? Number(m[1]) : 0;
      };
      const availableMatch = rest.match(/(?:available|disponible)\s*:\s*(\w+)/i);
      const profile = {
        name: pm[1],
        description: rest,
        sinks: NumberOf(/(?:sinks?|sorties?)\s*:\s*(\d+)/i),
        sources: NumberOf(/(?:sources?|entrées?)\s*:\s*(\d+)/i),
        priority: NumberOf(/(?:priority|priorité)\s*:\s*(\d+)/i),
        available: !availableMatch || /^(?:yes|oui|true|1)$/i.test(availableMatch[1]),
      };
      card.profiles.push(profile);
    }
  }
  finish();
  return cards;
}

function isBluetoothCard(card) {
  if (!card) return false;
  return /bluez|bluetooth/i.test([card.name, card.driver, card.bus, card.api].join(' '));
}

function cardMatches(card, label) {
  const wanted = normalizeLabel(label);
  if (!wanted) return false;
  const labels = [card.description, card.alias, card.name].map(normalizeLabel).filter(Boolean);
  if (labels.includes(wanted)) return true;
  return labels.some((current) => current.includes(wanted) || wanted.includes(current));
}

function findBluetoothCard(cards, label) {
  const bluetooth = (Array.isArray(cards) ? cards : []).filter(isBluetoothCard);
  if (!bluetooth.length) return null;
  if (!label) {
    return bluetooth.find((card) => card.profiles.some((p) => p.available && p.sources > 0)) || bluetooth[0];
  }
  const exact = bluetooth.find((card) => cardMatches(card, label));
  if (exact) return exact;
  // Un libellé tronqué ou préfixé par le navigateur reste reconnu s'il ne
  // désigne qu'une seule carte Bluetooth.
  const wanted = normalizeLabel(label);
  const loose = bluetooth.filter((card) => [card.description, card.alias, card.name]
    .map(normalizeLabel)
    .some((current) => current && (current.includes(wanted) || wanted.includes(current))));
  return loose.length === 1 ? loose[0] : null;
}

// Choisit le meilleur profil disponible qui expose une source (micro).
// mSBC est préféré au CVSD ; un profil avec sortie est préféré pour ne pas
// couper aussi le haut-parleur du casque.
function selectInputProfile(card) {
  if (!card) return null;
  const candidates = (card.profiles || []).filter((profile) => profile.available !== false
    && profile.sources > 0 && !/^off$/i.test(profile.name));
  if (!candidates.length) return null;
  const score = (profile) => {
    const text = `${profile.name} ${profile.description}`.toLowerCase();
    let value = (Number(profile.sources) || 0) * 2 + (profile.sinks > 0 ? 1 : 0);
    const preferred = HEADSET_PROFILES.indexOf(profile.name.toLowerCase());
    if (preferred >= 0) value += 100 - preferred;
    if (/msbc/.test(text)) value += 30;
    if (/headset|hfp|hsp|head[-_ ]?unit|main[- ]?libre/.test(text)) value += 20;
    return value;
  };
  return [...candidates].sort((a, b) => score(b) - score(a))[0];
}

// Active le micro d'une carte Bluetooth (INRICO B01/B02, casque HFP…).
// `labels` sont les libellés vus par le navigateur (sortie ou micro) ; sans
// libellé, toutes les cartes Bluetooth connectées sont considérées.
async function ensureBluetoothInputs(labels, options = {}) {
  const wanted = (Array.isArray(labels) ? labels : [labels])
    .map((label) => normalizeLabel(label)).filter(Boolean);
  const listed = await runPactl(['list', 'cards']);
  if (!listed.ok) return { ok: false, error: listed.error || 'pactl indisponible', changed: false, results: [] };
  const bluetooth = parseCards(listed.stdout).filter(isBluetoothCard);
  if (!bluetooth.length) {
    return { ok: false, error: 'Aucun casque Bluetooth détecté.', changed: false, results: [] };
  }
  let matching = wanted.length
    ? bluetooth.filter((card) => wanted.some((label) => cardMatches(card, label)))
    : bluetooth;
  if (!matching.length && options.all === true) matching = bluetooth;
  if (!matching.length) {
    return { ok: false, error: 'Casque Bluetooth introuvable.', changed: false, results: [] };
  }
  const results = [];
  let changed = false;
  for (const card of matching) {
    const active = card.profiles.find((profile) => profile.name === card.activeProfile);
    if (active && active.sources > 0) {
      results.push({ ok: true, card: card.name, label: card.description || card.alias, profile: card.activeProfile, changed: false, hasInput: true });
      continue;
    }
    const preferred = selectInputProfile(card);
    if (!preferred) {
      results.push({ ok: false, card: card.name, label: card.description || card.alias, profile: card.activeProfile, error: 'Profil micro Bluetooth indisponible.' });
      continue;
    }
    const set = await runPactl(['set-card-profile', card.name, preferred.name]);
    if (!set.ok) {
      results.push({ ok: false, card: card.name, label: card.description || card.alias, profile: card.activeProfile, error: set.error || 'Bascule du profil Bluetooth impossible.' });
      continue;
    }
    changed = true;
    results.push({ ok: true, card: card.name, label: card.description || card.alias, profile: preferred.name, changed: true, hasInput: true });
  }
  let sources = [];
  if (changed) {
    // Le nouveau nœud source est créé de façon asynchrone par PipeWire.
    await wait(400);
    const sourceList = await runPactl(['list', 'short', 'sources']);
    if (sourceList.ok) {
      sources = String(sourceList.stdout || '').split('\n')
        .filter((line) => /bluez_(?:input|source)/i.test(line))
        .map((line) => line.trim().split(/\s+/)[1] || '')
        .filter(Boolean);
    }
  }
  const ok = results.some((result) => result.ok);
  const error = ok ? '' : (results.find((result) => result.error)?.error || 'Micro Bluetooth indisponible.');
  return {
    ok,
    ...(error ? { error } : {}),
    changed,
    results,
    sources,
    source: sources[0] || '',
  };
}

async function ensureBluetoothInput(label) {
  return ensureBluetoothInputs(label ? [label] : []);
}

async function unmuteOutput(label) {
  const wanted = String(label ?? '').trim();
  if (!wanted) return { ok: false, error: 'Libellé de sortie manquant' };
  if (RADIO_CODEC.test(wanted)) {
    return { ok: false, error: 'Sortie du CODEC radio ignorée' };
  }
  // Si la sortie choisie est un casque Bluetooth encore en A2DP, basculer son
  // profil en HFP avant de retrouver le sink : le microphone devient ainsi
  // visible dans le navigateur avec le même périphérique.
  const bluetooth = await ensureBluetoothInput(wanted);
  const listed = await runPactl(['list', 'sinks']);
  if (!listed.ok) return { ok: false, error: listed.error || 'pactl indisponible' };
  const sink = matchSink(parseSinks(listed.stdout), wanted);
  if (!sink) return { ok: false, error: 'Sortie système introuvable' };
  const result = { ok: true, sink: sink.name, unmuted: false };
  if (bluetooth?.results?.length) result.bluetooth = bluetooth;
  if (!sink.mute) return result;
  const applied = await runPactl(['set-sink-mute', sink.name, '0']);
  if (!applied.ok) return { ok: false, error: applied.error || 'Démutage impossible' };
  return { ...result, unmuted: true };
}

module.exports = {
  RADIO_CODEC,
  HEADSET_PROFILES,
  normalizeLabel,
  parseSinks,
  matchSink,
  parseCards,
  isBluetoothCard,
  findBluetoothCard,
  selectInputProfile,
  ensureBluetoothInput,
  ensureBluetoothInputs,
  unmuteOutput,
};
