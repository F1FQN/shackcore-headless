'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('RADE : assets et wrapper présents', () => {
  for (const p of ['public/rade.wasm', 'public/rade.mjs', 'public/rade-modem.js']) {
    assert.ok(fs.existsSync(path.join(root, p)), p);
  }
  assert.match(read('public/rade-modem.js'), /class RadeModem/);
  assert.match(read('public/rade-modem.js'), /processRx/);
  assert.match(read('public/rade-modem.js'), /processTx/);
});

test('RADE : fenêtre, bouton de mode et intégration audio déclarés', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  assert.match(html, /id="radeOverlay"/);
  assert.match(html, /data-mode-select="RADE"/);
  assert.ok(!/id="radePtt"/.test(html), 'le PTT RADE redondant doit avoir disparu');
  assert.match(html, /id="radeBand"/);
  assert.match(html, /id="radeFreqList"/);
  assert.match(html, /id="radeMonitor"/);
  assert.match(html, /id="radeCustomFreq"/);
  assert.match(html, /id="radeMessage"/);
  assert.match(html, /id="radeHelp"/);
  assert.match(html, /id="radeHelpOverlay"/);
  assert.equal((html.match(/data-mode-help=/g) || []).length, 5);
  assert.match(html, /id="modeHelpOverlay"/);
  assert.equal((html.match(/class="cw-smeter"/g) || []).length, 5);
  assert.match(html, /id="radeCq"/);
  assert.match(html, /id="radeCqFile"/);
  assert.match(html, /id="radeCqState"/);
  assert.match(html, /id="cqLoaded"/);
  assert.match(app, /indexedDB\.open/);
  assert.ok(!/id="radeStop"/.test(html), 'le bouton STOP RADE doit avoir disparu');
  assert.ok(html.indexOf('id="radeEnable"') < html.indexOf('id="radeCq"') && html.indexOf('id="radeCq"') < html.indexOf('id="radeRxOnly"'), 'ordre des boutons RADE');
  assert.match(html, /FROM MIC/);
  assert.ok(!/id="radeWaterfall"/.test(html));
  assert.ok(!/data-rade-spectrum="waterfall"/.test(html));
  assert.match(html, /id="radeMessageClear"/);
  assert.ok(!/class="rade-gains"/.test(html), 'les gains RADE dupliqués doivent avoir disparu');
  assert.ok(!/id="radeMic"/.test(html), 'le potentiomètre GAIN MIC RADE doit avoir disparu');
  assert.ok(!/id="radeOut"/.test(html), 'le potentiomètre GAIN AUDIO SORTIE RADE doit avoir disparu');
  assert.ok(!/id="radeBarMic"/.test(html), 'la jauge MIC RADE doit avoir disparu');
  assert.ok(!/id="radeBarOut"/.test(html), 'la jauge AUDIO SORTIE RADE doit avoir disparu');
  assert.match(html, /FRÉQUENCES QSY RADE V1/);
  assert.match(app, /FRÉQUENCES QSY RADE \$\{v2 \? 'V2' : 'V1'\}/);
  assert.match(app, /reporter\/message/);
  assert.match(app, /api\/rade\/message/);
  assert.match(app, /syncRadeMessage/);
  assert.match(app, /RADE_MESSAGE_KEY/);
  assert.doesNotMatch(app, /bindRadeGains|renderRadeGains/);
  assert.doesNotMatch(app, /radeStatus|radeState/);
  assert.match(app, /setRadeMessage/);
  // Le bargraphe de sortie doit voir la voix RADE et suivre le volume.
  assert.match(app, /rade\.rxGain\.connect\(rx\.outputAnalyser\)/);
  assert.match(app, /state\.rade\.rxGain[\s\S]{0,160}setTargetAtTime/);
  assert.match(html, /id="radeGo"/);
  assert.match(app, /parseRadeFrequency/);
  assert.match(app, /applyRadeCustomFrequency/);
  assert.match(app, /setRadeMonitor/);
  assert.match(app, /ÉCOUTE ANALOGIQUE/);
  assert.match(html, /RADEv1/);
  assert.match(html, /id="reporterOverlay"/);
  assert.match(html, /id="reporterContinent"/);
  assert.match(app, /gotoReporterStation/);
  assert.match(app, /PKTUSB/);
  assert.match(app, /PKTLSB/);
  assert.match(app, /reporter-target/);
  assert.match(app, /RADE_BANDS/);
  assert.match(app, /RADE_QSY_OFFSETS/);
  assert.match(app, /tuneRadeFrequency/);
  assert.match(app, /RadeModem/);
  assert.match(app, /feedRadeRx/);
  assert.match(app, /setupRadeAudio/);
  assert.match(app, /generateEooAudio/);
  // Le PTT principal doit piloter le début et la fin RADE (EOO, Reporter).
  assert.match(app, /function beginRadeTxState\(\)/);
  assert.match(app, /if \(state\.rade\.pttActive && !state\.rade\.cq\.active\) \{ radePttUp\(\); return; \}/);
  assert.match(app, /beginRadeTxState\(\);[\s\S]{0,180}radeReporterCall\('\/api\/reporter\/tx'/);
});

test('RADE : spectromètres micro et bande reçue étalonnés', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  for (const id of ['radeMicSpectrum', 'radeRxSpectrum', 'radeMicSpecLevel',
                    'radeRxSpecLevel', 'radeMicSpecVerdict', 'radeRxSpecVerdict']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  // Le module d'étalonnage doit être chargé avant app.js.
  const script = html.indexOf('src="rade-spectrum.js"');
  const main = html.indexOf('src="app.js');
  assert.ok(script > 0 && script < main, 'rade-spectrum.js avant app.js');
  assert.match(app, /RADE_SPECTRUM_LAYOUT/);
  assert.match(app, /ensureRadeSpectra/);
  assert.match(app, /drawRadeSpectra/);
  assert.match(app, /releaseRadeSpectra/);
  assert.match(app, /rade\.spectra/);
  assert.match(app, /estimateBandSnr/);
  assert.match(app, /classifyMic/);
  assert.match(app, /classifyRx/);
});

test('RADE V2 : assets, bouton principal, mode Reporter et aide comparative', () => {
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
  const modem = fs.readFileSync(path.join(root, 'public/rade-modem.js'), 'utf8');
  const reporter = fs.readFileSync(path.join(root, 'lib/freedv-reporter.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.equal(fs.existsSync(path.join(root, 'public/rade-v2.mjs')), true);
  assert.equal(fs.existsSync(path.join(root, 'public/rade-v2.wasm')), true);
  assert.match(html, /data-mode-select="RADE2"/);
  assert.match(html, /id="radeHelpBody"/);
  assert.match(html, /RADE V2/);
  assert.match(app, /RadeModem\.createV2/);
  assert.match(app, /mode: state\.rade\.version === 'v2' \? 'RADEV2' : 'RADEV1'/);
  assert.match(reporter, /this\.mode/);
  assert.match(modem, /_version === 'v2'/);
  assert.match(html, /id="radeSwitch"/);
  assert.match(app, /reporterContinentStorageKey/);
  assert.match(app, /switchRadeVersion/);
  assert.match(server, /by \$\{callsign\}/);
  assert.match(html, /id="radeRxOnly"/);
  assert.match(app, /setRadeRxOnly/);
  assert.match(server, /reporter\/rxonly/);
  assert.match(reporter, /rx_only: this\.rxOnly/);
});
