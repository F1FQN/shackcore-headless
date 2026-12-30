'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const manuals = ['manual.md', 'manual.en.md', 'manual.es.md', 'manual.it.md', 'manual.pt.md'];

test('Manuels : les nouveaux outils et règles sont présents dans les cinq langues', () => {
  for (const name of manuals) {
    const text = fs.readFileSync(path.join(root, 'docs', 'manual', name), 'utf8');
    assert.match(text, /^## 7\.9 /m, `${name} : section 7.9 manquante`);
    assert.match(text, /^## 9\.2 /m, `${name} : section 9.2 manquante`);
    assert.match(text, /100 Hz/, `${name} : règle des 100 Hz manquante`);
    assert.match(text, /AGC-F/, `${name} : référence AGC manquante`);
    assert.match(text, /LOG/, `${name} : bouton LOG non documenté`);
    assert.match(text, /MACROS/, `${name} : bouton MACROS non documenté`);
    assert.match(text, /AIDE|HELP|AYUDA|AIUTO|AJUDA/, `${name} : bouton AIDE non documenté`);
    assert.doesNotMatch(text, /FIL3 \(600 Hz\)|FIL3 \(600Hz\)/, `${name} : ancienne valeur FIL3 encore présente`);
    assert.match(text, /7\.100 MHz/, `${name} : fréquence de retour SWL manquante`);
    assert.match(text, /FIL1/, `${name} : retour SWL sur FIL1 manquant`);
    assert.match(text, /P\.AMP OFF/, `${name} : retour SWL sans préampli manquant`);
    assert.match(text, /300 Bd/, `${name} : vitesse RTTY étendue manquante`);
    assert.match(text, /850 Hz/, `${name} : shift RTTY étendu manquant`);
    assert.match(text, /GALERIE SSTV|SSTV GALLERY|GALERÍA SSTV|GALLERIA SSTV|GALERIA SSTV/, `${name} : galerie SSTV manquante`);
    assert.doesNotMatch(text, /bouton \*\*QSO\*\* du bandeau|QSO\*\* button in the top bar|botón \*\*QSO\*\* de la barra superior|pulsante \*\*QSO\*\* della barra superiore|botão \*\*QSO\*\* da barra superior/, `${name} : ancien bouton QSO encore présent`);
  }
});
