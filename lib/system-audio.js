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

async function unmuteOutput(label) {
  const wanted = String(label ?? '').trim();
  if (!wanted) return { ok: false, error: 'Libellé de sortie manquant' };
  if (RADIO_CODEC.test(wanted)) {
    return { ok: false, error: 'Sortie du CODEC radio ignorée' };
  }
  const listed = await runPactl(['list', 'sinks']);
  if (!listed.ok) return { ok: false, error: listed.error || 'pactl indisponible' };
  const sink = matchSink(parseSinks(listed.stdout), wanted);
  if (!sink) return { ok: false, error: 'Sortie système introuvable' };
  if (!sink.mute) return { ok: true, sink: sink.name, unmuted: false };
  const applied = await runPactl(['set-sink-mute', sink.name, '0']);
  if (!applied.ok) return { ok: false, error: applied.error || 'Démutage impossible' };
  return { ok: true, sink: sink.name, unmuted: true };
}

module.exports = {
  RADIO_CODEC,
  normalizeLabel,
  parseSinks,
  matchSink,
  unmuteOutput,
};
