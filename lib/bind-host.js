'use strict';

const net = require('net');

// HOST est une variable générique que certains shells (zsh notamment)
// exportent avec le nom de la machine. La transmettre telle quelle au serveur
// le lie à cette seule adresse ; le lanceur, qui interroge ensuite 127.0.0.1,
// ne reçoit plus de réponse et croit que le serveur n'a pas démarré.
// On n'accepte donc HOST que s'il contient une adresse d'écoute explicite.
// SHACKCORE_HOST reste prioritaire et accepte aussi un nom d'hôte.
function resolveBindHost(env = process.env) {
  const dedicated = String(env.SHACKCORE_HOST || '').trim();
  const legacy = String(env.HOST || '').trim();
  const candidate = dedicated || legacy;
  if (!candidate) return { host: '0.0.0.0', ignored: '' };
  if (!dedicated && !net.isIP(candidate) && candidate !== 'localhost') {
    return { host: '0.0.0.0', ignored: candidate };
  }
  return { host: candidate, ignored: '' };
}

function probeHost(host) {
  if (!host || host === '0.0.0.0' || host === '::' || host === '0:0:0:0:0:0:0:0') return '127.0.0.1';
  return host;
}

function urlHost(host) {
  return net.isIPv6(host) ? `[${host}]` : host;
}

module.exports = { resolveBindHost, probeHost, urlHost };
