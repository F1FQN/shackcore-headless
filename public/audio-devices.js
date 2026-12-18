/* ==========================================================================
   CAT Control Desk — mémoire des périphériques audio
   --------------------------------------------------------------------------
   Les identifiants (deviceId) des périphériques changent parfois d'une session
   à l'autre : autorisation micro « une seule fois », appareil rebranché,
   navigateur qui régénère ses identifiants… On mémorise donc aussi le libellé
   de chaque périphérique pour pouvoir le reconnaître et le resélectionner.
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
    return;
  }
  if (root) root.AudioDeviceMemory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const MAX_DEVICES = 32;

  function asText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  // Les navigateurs préfixent parfois les libellés (« Default - … »,
  // « Communications - … », « Défaut — … »). On ignore ces préfixes, la casse
  // et les accents pour reconnaître un même périphérique.
  function normalizeLabel(value) {
    return asText(value)
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/^(?:default|defaut|communications?|communication)\s*[-–—:|]\s*/, '')
      .replace(/\s*\((?:default|defaut|communications?)\)\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function deviceIdOf(device) {
    return asText(device && device.deviceId);
  }

  function labelOf(device) {
    return asText(device && device.label);
  }

  function isUsableDevice(device) {
    return !!(deviceIdOf(device) || labelOf(device));
  }

  // Liste compacte { id, label } à mémoriser dans localStorage.
  function remember(devices) {
    const out = [];
    const seen = new Set();
    for (const device of Array.isArray(devices) ? devices : []) {
      if (!isUsableDevice(device)) continue;
      const id = deviceIdOf(device);
      const label = labelOf(device);
      const key = id ? 'id:' + id : 'label:' + normalizeLabel(label);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ id, label });
      if (out.length >= MAX_DEVICES) break;
    }
    return out;
  }

  // Valide le cache relu depuis localStorage (contenu potentiellement corrompu).
  function sanitizeRemembered(list) {
    const out = [];
    const seen = new Set();
    for (const entry of Array.isArray(list) ? list : []) {
      if (!entry || typeof entry !== 'object') continue;
      const id = asText(entry.id);
      const label = asText(entry.label);
      if (!id && !label) continue;
      const key = id ? 'id:' + id : 'label:' + normalizeLabel(label);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ id, label });
      if (out.length >= MAX_DEVICES) break;
    }
    return out;
  }

  // Un identifiant exact gagne ; sinon on compare les libellés normalisés,
  // puis on accepte un libellé contenu dans l'autre s'il est unique.
  function findDevice(devices, saved) {
    const list = Array.isArray(devices) ? devices : [];
    const id = asText(saved && saved.id);
    if (id) {
      const byId = list.find((device) => deviceIdOf(device) === id);
      if (byId) return byId;
    }
    const wanted = normalizeLabel(saved && saved.label);
    if (!wanted) return null;
    const exact = list.filter((device) => normalizeLabel(device && device.label) === wanted);
    if (exact.length === 1) return exact[0];
    const loose = list.filter((device) => {
      const current = normalizeLabel(device && device.label);
      return !!current && (current.includes(wanted) || wanted.includes(current));
    });
    return loose.length === 1 ? loose[0] : null;
  }

  function hasLabels(devices) {
    return (Array.isArray(devices) ? devices : []).some((device) => !!labelOf(device));
  }

  return {
    MAX_DEVICES,
    normalizeLabel,
    remember,
    sanitizeRemembered,
    findDevice,
    hasLabels,
  };
});
