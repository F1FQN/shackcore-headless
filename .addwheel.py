p='public/app.js'
s=open(p).read()
needle='  function setFrequency(hz) {'
helper='''  // Molette sur la fréquence d'appel des fenêtres de mode. RADE V1/V2 est
  // volontairement exclu : sa fréquence se pilote depuis sa propre liste.
  function bindModeFrequencyWheel(id) {
    const el = document.getElementById(id);
    if (!el || el.dataset.wheelBound === '1') return;
    el.dataset.wheelBound = '1';
    el.style.cursor = 'ns-resize';
    el.title = 'Molette : régler la fréquence · Maj : 10 Hz · Ctrl : 1 kHz';
    el.addEventListener('wheel', (e) => {
      const S = state.snapshot;
      if (!S || !S.server.powered) return;
      if (S.radio.locked) return;
      if (S.radio.ptt) { toast('Réglage impossible pendant l’émission (PTT).', 'warn', 1800); return; }
      e.preventDefault();
      const base = Number(S.radio.tuneStep) || 100;
      const step = e.shiftKey ? 10 : (e.ctrlKey || e.metaKey ? 1000 : base);
      const dir = e.deltaY < 0 ? 1 : -1;
      applyTune(dir * step);
      const f = state.displayFreq || S.radio.freq;
      if (f) setText(id, fmtHz(f));
    }, { passive: false });
  }

'''
if needle not in s: raise SystemExit('setFrequency')
s=s.replace(needle, helper+needle, 1)
open(p,'w').write(s)
